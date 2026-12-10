// Stickman Kung-Fu Arena — Interactive 60FPS Studio Controller & Exporter Hook

import { CombatScene } from './engine/scene.js';
import { SfxEngine } from './audio/sfxEngine.js';
import { exportEpisodeToMp4, audioBufferToWavBytes } from './export/mp4Exporter.js';
import { EPISODES, getEpisodeById } from './episodes/index.js';

const canvas = document.getElementById('stageCanvas');
const ctx = canvas.getContext('2d', { alpha: false });

const tapStartBtn = document.getElementById('tapStartBtn');
const playPauseBtn = document.getElementById('playPauseBtn');
const restartBtn = document.getElementById('restartBtn');
const prevFrameBtn = document.getElementById('prevFrameBtn');
const nextFrameBtn = document.getElementById('nextFrameBtn');
const speedSelect = document.getElementById('speedSelect');
const timelineSlider = document.getElementById('timelineSlider');
const telemetryText = document.getElementById('telemetryText');
const actChips = document.getElementById('actChips');
const safeZoneToggle = document.getElementById('safeZoneToggle');
const douyinOverlay = document.getElementById('douyinOverlay');
const sfxVolSlider = document.getElementById('sfxVolSlider');
const bgmVolSlider = document.getElementById('bgmVolSlider');
const sfxVolVal = document.getElementById('sfxVolVal');
const bgmVolVal = document.getElementById('bgmVolVal');
const exportMp4Btn = document.getElementById('exportMp4Btn');
const exportProgressWrap = document.getElementById('exportProgressWrap');
const exportProgressFill = document.getElementById('exportProgressFill');
const exportStatusText = document.getElementById('exportStatusText');
const episodeSelect = document.getElementById('episodeSelect');
const epTitle = document.getElementById('epTitle');
const epSubtitle = document.getElementById('epSubtitle');

let currentEpisode = EPISODES[0];
const scene = new CombatScene(currentEpisode);
const sfx = new SfxEngine();

let isPlaying = false;
let playbackRate = 1.0;
let playStartWallMs = 0;
let playStartOffsetSec = 0;
let currentFrame = 0;
let bgmReadyPromise = null;

function initEpisodeUI(ep) {
  currentEpisode = ep;
  scene.setEpisode(ep);
  epTitle.textContent = ep.title;
  epSubtitle.textContent = `${ep.subtitle} · ${ep.duration.toFixed(1)}s 抖音黄金时长`;
  timelineSlider.max = String(scene.totalFrames - 1);
  timelineSlider.value = '0';

  actChips.innerHTML = '';
  for (const act of ep.acts || []) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'act-chip';
    chip.textContent = `${act.label} (${act.time.toFixed(1)}s)`;
    chip.addEventListener('click', () => {
      seekToTime(act.time, isPlaying);
    });
    actChips.appendChild(chip);
  }

  bgmReadyPromise = sfx.loadBgm(ep.bgmUrl).catch((err) => {
    console.warn('BGM preload warning:', err);
  });

  currentFrame = 0;
  renderAtFrame(0, false);
}

function populateEpisodes() {
  episodeSelect.innerHTML = '';
  for (const ep of EPISODES) {
    const opt = document.createElement('option');
    opt.value = ep.id;
    opt.textContent = ep.title;
    episodeSelect.appendChild(opt);
  }
  episodeSelect.addEventListener('change', () => {
    pausePlayback();
    initEpisodeUI(getEpisodeById(episodeSelect.value));
  });
}

function updateTelemetry(frameIdx) {
  const t = frameIdx / scene.fps;
  const beatDur = 60 / (currentEpisode.bpm || 132);
  const beatNum = (t - (currentEpisode.dropTime || 0)) / beatDur;
  telemetryText.textContent = `${t.toFixed(2).padStart(5, '0')}s / ${currentEpisode.duration.toFixed(2)}s · F${frameIdx} · Beat ${beatNum.toFixed(1)}`;
  timelineSlider.value = String(frameIdx);
}

function renderAtFrame(frameIdx, withLiveAudio = false) {
  currentFrame = Math.max(0, Math.min(scene.totalFrames - 1, Math.floor(frameIdx)));
  scene.renderFrame(ctx, currentFrame, withLiveAudio ? (ev) => sfx.triggerLiveEvent(ev) : null);
  updateTelemetry(currentFrame);
}

async function startPlayback(fromSec = currentFrame / scene.fps) {
  tapStartBtn.classList.add('hidden');
  if (fromSec >= currentEpisode.duration - 0.05) {
    fromSec = 0;
    scene.reset();
  }
  sfx.ensureLiveContext();
  if (bgmReadyPromise) await bgmReadyPromise;

  isPlaying = true;
  playPauseBtn.textContent = '⏸ 暂停';
  playStartOffsetSec = fromSec;
  playStartWallMs = performance.now();
  await sfx.startLiveBgm(fromSec, playbackRate);
}

function pausePlayback() {
  isPlaying = false;
  playPauseBtn.textContent = '▶ 播放';
  sfx.stopLiveBgm();
}

function seekToTime(sec, resumePlay = false) {
  const targetF = Math.round(sec * scene.fps);
  pausePlayback();
  renderAtFrame(targetF, false);
  if (resumePlay) {
    startPlayback(targetF / scene.fps);
  }
}

function tickLoop(nowMs) {
  if (isPlaying) {
    const elapsedSec = ((nowMs - playStartWallMs) / 1000) * playbackRate;
    const targetSec = playStartOffsetSec + elapsedSec;
    const targetFrame = Math.floor(targetSec * scene.fps);

    if (targetFrame >= scene.totalFrames) {
      renderAtFrame(scene.totalFrames - 1, true);
      pausePlayback();
    } else if (targetFrame > currentFrame) {
      // Step frame-by-frame up to targetFrame so live procedural SFX never skip an event
      const maxCatchup = Math.min(targetFrame, currentFrame + 4);
      for (let f = currentFrame + 1; f <= maxCatchup; f++) {
        renderAtFrame(f, true);
      }
      if (targetFrame > maxCatchup) {
        renderAtFrame(targetFrame, false);
      }
    }
  }
  requestAnimationFrame(tickLoop);
}

// UI Bindings
tapStartBtn.addEventListener('click', () => startPlayback(0));

playPauseBtn.addEventListener('click', () => {
  if (isPlaying) pausePlayback();
  else startPlayback(currentFrame / scene.fps);
});

restartBtn.addEventListener('click', () => {
  scene.reset();
  startPlayback(0);
});

prevFrameBtn.addEventListener('click', () => {
  pausePlayback();
  renderAtFrame(currentFrame - 1, false);
});

nextFrameBtn.addEventListener('click', () => {
  pausePlayback();
  renderAtFrame(currentFrame + 1, true);
});

speedSelect.addEventListener('change', () => {
  playbackRate = parseFloat(speedSelect.value) || 1.0;
  if (isPlaying) {
    startPlayback(currentFrame / scene.fps);
  }
});

timelineSlider.addEventListener('input', () => {
  const f = parseInt(timelineSlider.value, 10) || 0;
  pausePlayback();
  renderAtFrame(f, false);
});

safeZoneToggle.addEventListener('change', () => {
  douyinOverlay.classList.toggle('hidden', !safeZoneToggle.checked);
});

sfxVolSlider.addEventListener('input', () => {
  const pct = parseInt(sfxVolSlider.value, 10);
  sfxVolVal.textContent = `${pct}%`;
  sfx.setVolumes({ sfx: pct / 100 });
});

bgmVolSlider.addEventListener('input', () => {
  const pct = parseInt(bgmVolSlider.value, 10);
  bgmVolVal.textContent = `${pct}%`;
  sfx.setVolumes({ bgm: pct / 100 });
});

document.querySelectorAll('[data-sfx-test]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const type = btn.getAttribute('data-sfx-test');
    sfx.triggerLiveEvent({
      type: 'impact',
      sfx: type,
      x: 540,
      power: 1.35,
      pitchShift: 1.08
    });
  });
});

exportMp4Btn.addEventListener('click', async () => {
  pausePlayback();
  tapStartBtn.classList.add('hidden');
  exportMp4Btn.disabled = true;
  exportProgressWrap.classList.remove('hidden');
  exportProgressFill.style.width = '1%';
  exportStatusText.textContent = '准备离线渲染管线...';

  try {
    if (bgmReadyPromise) await bgmReadyPromise;
    const blob = await exportEpisodeToMp4({
      episode: currentEpisode,
      sfxEngine: sfx,
      bitrate: 12_000_000,
      onProgress: ({ progress, text }) => {
        exportProgressFill.style.width = `${Math.round(progress * 100)}%`;
        exportStatusText.textContent = text;
      }
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentEpisode.exportFilename || `${currentEpisode.id}.mp4`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);

    exportStatusText.textContent = `✅ 已导出 ${ (blob.size / (1024 * 1024)).toFixed(2) } MB 60FPS 高清 MP4！`;
  } catch (err) {
    console.error(err);
    exportStatusText.textContent = `❌ 导出失败：${err.message || err}`;
  } finally {
    exportMp4Btn.disabled = false;
  }
});

// Expose deterministic automation hooks for headless CLI batch export & frame inspection
window.__STICKMAN_STUDIO__ = {
  ready: async () => {
    if (bgmReadyPromise) await bgmReadyPromise;
    return {
      episodeId: currentEpisode.id,
      fps: scene.fps,
      totalFrames: scene.totalFrames,
      duration: currentEpisode.duration
    };
  },
  seekFrame: (f) => {
    pausePlayback();
    renderAtFrame(f, false);
    return currentFrame;
  },
  exportMp4Bytes: async (onProg) => {
    if (bgmReadyPromise) await bgmReadyPromise;
    const blob = await exportEpisodeToMp4({
      episode: currentEpisode,
      sfxEngine: sfx,
      bitrate: 12_000_000,
      onProgress: onProg || (() => {})
    });
    const ab = await blob.arrayBuffer();
    return new Uint8Array(ab);
  },
  exportOfflineWavBytes: async () => {
    if (bgmReadyPromise) await bgmReadyPromise;
    const audioBuf = await sfx.renderOfflineAudio(currentEpisode);
    return audioBufferToWavBytes(audioBuf);
  }
};

populateEpisodes();
initEpisodeUI(EPISODES[0]);
requestAnimationFrame(tickLoop);
