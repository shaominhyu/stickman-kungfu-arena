// Deterministic 60 FPS 1080x1920 HTML5 Canvas + OfflineAudioContext -> H.264 MP4 Exporter
// Powered by WebCodecs (VideoEncoder + AudioEncoder) & local vendor/mp4-muxer.mjs

import { Muxer, ArrayBufferTarget } from '../../vendor/mp4-muxer.mjs';
import { CombatScene } from '../engine/scene.js';

async function pickSupportedVideoCodec(width, height, fps, bitrate) {
  // 1080x1920 @ 60fps requires H.264 Level 4.2 (0x2a) or Level 5.0 (0x32)
  const candidates = [
    'avc1.64002a', // High Profile Level 4.2
    'avc1.640032', // High Profile Level 5.0
    'avc1.4d002a', // Main Profile Level 4.2
    'avc1.42002a', // Baseline Profile Level 4.2
    'avc1.420032'  // Baseline Profile Level 5.0
  ];
  for (const codec of candidates) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps
      });
      if (res.supported) return res.config;
    } catch (_) {}
  }
  throw new Error('当前浏览器不支持 WebCodecs H.264 1080x1920@60fps 硬件/软件编码，请使用最新版 Chrome / Edge。');
}

async function pickSupportedAudioCodec(sampleRate = 48000, numberOfChannels = 2) {
  const candidates = [
    { webCodec: 'mp4a.40.2', muxCodec: 'aac', bitrate: 192000 },
    { webCodec: 'opus', muxCodec: 'opus', bitrate: 160000 }
  ];
  for (const c of candidates) {
    try {
      const res = await AudioEncoder.isConfigSupported({
        codec: c.webCodec,
        sampleRate,
        numberOfChannels,
        bitrate: c.bitrate
      });
      if (res.supported) return c;
    } catch (_) {}
  }
  return null;
}

// Encode an OfflineAudioContext AudioBuffer into 16-bit PCM WAV Uint8Array (useful for CLI FFmpeg mastering)
export function audioBufferToWavBytes(audioBuffer) {
  const numChannels = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const numFrames = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels = [];
  for (let c = 0; c < numChannels; c++) channels.push(audioBuffer.getChannelData(c));

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Uint8Array(buffer);
}

export async function exportEpisodeToMp4({
  episode,
  sfxEngine,
  bitrate = 12_000_000,
  onProgress = () => {},
  signal = null
}) {
  if (typeof VideoEncoder === 'undefined') {
    throw new Error('当前环境未启用 WebCodecs VideoEncoder，请通过 localhost 或 HTTPS 在 Chrome/Edge 中打开。');
  }

  const width = 1080;
  const height = 1920;
  const fps = episode.fps || 60;
  const totalFrames = Math.ceil(episode.duration * fps);

  onProgress({ phase: 'audio', progress: 0.02, text: '正在离线合成 48kHz 功夫打击音效与配乐混音...' });

  const renderedAudio = await sfxEngine.renderOfflineAudio(episode);
  const audioCodecChoice =
    typeof AudioEncoder !== 'undefined'
      ? await pickSupportedAudioCodec(renderedAudio.sampleRate, renderedAudio.numberOfChannels)
      : null;

  const videoConfig = await pickSupportedVideoCodec(width, height, fps, bitrate);

  const muxerOptions = {
    target: new ArrayBufferTarget(),
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: fps
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset'
  };

  if (audioCodecChoice) {
    muxerOptions.audio = {
      codec: audioCodecChoice.muxCodec,
      sampleRate: renderedAudio.sampleRate,
      numberOfChannels: renderedAudio.numberOfChannels
    };
  }

  const muxer = new Muxer(muxerOptions);

  let encoderError = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encoderError = err;
      console.error('VideoEncoder error:', err);
    }
  });
  videoEncoder.configure(videoConfig);

  // Encode audio in 100ms planar chunks so encoder queues never overflow
  if (audioCodecChoice) {
    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        encoderError = err;
        console.error('AudioEncoder error:', err);
      }
    });
    audioEncoder.configure({
      codec: audioCodecChoice.webCodec,
      sampleRate: renderedAudio.sampleRate,
      numberOfChannels: renderedAudio.numberOfChannels,
      bitrate: audioCodecChoice.bitrate
    });

    const sr = renderedAudio.sampleRate;
    const chCount = renderedAudio.numberOfChannels;
    const chunkFrames = 4800;
    for (let start = 0; start < renderedAudio.length; start += chunkFrames) {
      const len = Math.min(chunkFrames, renderedAudio.length - start);
      const planar = new Float32Array(len * chCount);
      for (let c = 0; c < chCount; c++) {
        planar.set(renderedAudio.getChannelData(c).subarray(start, start + len), c * len);
      }
      const ad = new AudioData({
        format: 'f32-planar',
        sampleRate: sr,
        numberOfFrames: len,
        numberOfChannels: chCount,
        timestamp: Math.round((start / sr) * 1_000_000),
        data: planar
      });
      audioEncoder.encode(ad);
      ad.close();
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }

  // Dedicated deterministic offscreen render scene
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = width;
  exportCanvas.height = height;
  const ctx = exportCanvas.getContext('2d', { alpha: false });
  const exportScene = new CombatScene(episode);
  exportScene.reset();

  for (let i = 0; i < totalFrames; i++) {
    if (signal?.aborted) {
      videoEncoder.close();
      throw new Error('导出已取消');
    }
    if (encoderError) throw encoderError;

    exportScene.renderFrame(ctx, i, null);

    const timestampUs = Math.round((i * 1_000_000) / fps);
    const durationUs = Math.round(1_000_000 / fps);
    const vf = new VideoFrame(exportCanvas, {
      timestamp: timestampUs,
      duration: durationUs
    });
    videoEncoder.encode(vf, { keyFrame: i % (fps * 2) === 0 });
    vf.close();

    // Respect encoder backpressure & keep browser UI silky responsive
    while (videoEncoder.encodeQueueSize > 10) {
      await new Promise((r) => setTimeout(r, 2));
    }
    if (i % 15 === 0 || i === totalFrames - 1) {
      const pct = 0.08 + (i / totalFrames) * 0.88;
      onProgress({
        phase: 'video',
        progress: pct,
        frame: i + 1,
        totalFrames,
        text: `正在渲染 60fps 高清帧 ${i + 1} / ${totalFrames} (${Math.round(pct * 100)}%)`
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress({ phase: 'mux', progress: 0.98, text: '正在封装 H.264 MP4 视频流...' });
  await videoEncoder.flush();
  videoEncoder.close();
  muxer.finalize();

  onProgress({ phase: 'done', progress: 1.0, text: '导出完成！' });
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}
