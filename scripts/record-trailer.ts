// Records the trailer to dist/tracebound-trailer.mp4: opens the built page in Chromium at
// 1920×1080, steps its clock frame by frame (`?capture`), and pipes each frame into ffmpeg.
// Run `npm run build:trailer` first. Needs ffmpeg on the PATH.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const dist = join(import.meta.dirname, '..', 'dist');
const fps = Number(process.env.FPS ?? 30);
const out = join(dist, 'tracebound-trailer.mp4');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(`${pathToFileURL(join(dist, 'tracebound-trailer.html')).href}?capture`);
await page.evaluate(() => window.trailer.ready);
const duration = await page.evaluate(() => window.trailer.duration);

const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const frames = Math.round(duration * fps);
for (let i = 0; i < frames; i++) {
  await page.evaluate(t => window.trailer.seek(t), i / fps);
  const png = await page.screenshot({ type: 'png' });
  if (!ffmpeg.stdin.write(png)) await new Promise(r => ffmpeg.stdin.once('drain', r));
  if (i % fps === 0) process.stdout.write(`\r${(i / fps).toFixed(0)}s / ${duration}s`);
}
ffmpeg.stdin.end();
await new Promise<void>((resolve, reject) => ffmpeg.on('close', code => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`)))));
await browser.close();
console.log(`\nWrote ${out}`);
