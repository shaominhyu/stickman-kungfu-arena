// Headless 1080x1920 @ 60FPS Deterministic MP4 Production Exporter
// Uses Google Chrome (Puppeteer) + WebCodecs / OfflineAudioContext + FFmpeg universal H.264/AAC faststart mastering

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createStaticServer } from './dev-server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('未找到 Chrome / Chromium 可执行文件，请设置 CHROME_PATH 环境变量。');
}

async function main() {
  fs.mkdirSync(DIST, { recursive: true });
  const server = createStaticServer(ROOT);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/`;

  const chromePath = findChromeExecutable();
  console.log(`🚀 Launching Headless Chrome: ${chromePath}`);
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--enable-features=WebCodecs',
      '--autoplay-policy=no-user-gesture-required'
    ]
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 960, deviceScaleFactor: 1 });

    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error('[Browser Error]', msg.text());
    });

    await page.goto(url, { waitUntil: 'networkidle0' });
    const meta = await page.evaluate(() => window.__STICKMAN_STUDIO__.ready());
    console.log(`🎬 Loaded Episode: ${meta.episodeId} (${meta.duration}s @ ${meta.fps}fps = ${meta.totalFrames} frames)`);

    // 1. Export deterministic WebCodecs MP4 in-browser (verifies the HTML UI's one-click MP4 export!)
    console.log('⚡ Running in-browser WebCodecs 1080x1920@60fps video + OfflineAudioContext render...');
    const rawWebCodecsPath = path.join(DIST, `${meta.episodeId}.webcodecs.mp4`);
    const wavPath = path.join(DIST, `${meta.episodeId}.mix.wav`);
    const finalMp4Path = path.join(DIST, `${meta.episodeId}.mp4`);

    // Transfer binary buffers via Base64 chunks safely
    const mp4Base64 = await page.evaluate(async () => {
      const bytes = await window.__STICKMAN_STUDIO__.exportMp4Bytes();
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return btoa(binary);
    });
    fs.writeFileSync(rawWebCodecsPath, Buffer.from(mp4Base64, 'base64'));

    const wavBase64 = await page.evaluate(async () => {
      const bytes = await window.__STICKMAN_STUDIO__.exportOfflineWavBytes();
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return btoa(binary);
    });
    fs.writeFileSync(wavPath, Buffer.from(wavBase64, 'base64'));

    // 2. Master universal Douyin-ready MP4 (yuv420p H.264 + 192kbps AAC-LC + faststart) via FFmpeg
    console.log('🎚️ Mastering universal Douyin H.264 (yuv420p) + AAC-LC 48kHz MP4...');
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-v', 'error',
        '-i', rawWebCodecsPath,
        '-i', wavPath,
        '-map', '0:v:0',
        '-map', '1:a:0',
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', '18',
        '-pix_fmt', 'yuv420p',
        '-r', String(meta.fps),
        '-c:a', 'aac',
        '-b:a', '192k',
        '-ar', '48000',
        '-movflags', '+faststart',
        '-shortest',
        finalMp4Path
      ],
      { stdio: 'inherit' }
    );

    // Clean temporary intermediate files
    fs.rmSync(rawWebCodecsPath, { force: true });
    fs.rmSync(wavPath, { force: true });

    const sizeMb = (fs.statSync(finalMp4Path).size / (1024 * 1024)).toFixed(2);
    console.log(`✅ Exported Douyin Master MP4: ${finalMp4Path} (${sizeMb} MB)`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error('❌ Export failed:', err);
  process.exit(1);
});
