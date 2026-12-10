#!/usr/bin/env node
// Rend une vidéo verticale 1080x1920 à partir d'une fiche JSON.
//   node usine/render.mjs usine/videos/radagast.json [--audio fichier.mp3] [--still 9.2] [--fps 30]
import { createRequire } from 'module';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : null; };
const cfgPath = args.find((a) => a.endsWith('.json'));
if (!cfgPath) { console.error('Usage : node usine/render.mjs fiche.json [--audio fichier] [--still secondes]'); process.exit(1); }
const data = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const fps = Number(opt('fps') || 30);
const audio = opt('audio');
const still = opt('still');
const name = path.basename(cfgPath, '.json');
data.fps = fps;
if (opt('style')) data.style = opt('style'); // barres (défaut), orbe, fumee, cercle
if (audio) {
  // Cale le drop, l'égaliseur et la forme d'onde sur le vrai son.
  const A = await import('./analyze.mjs');
  const pcm = A.decode(audio);
  data.trackDuration = pcm.length / 22050;
  data.peaks = A.peaks(pcm);
  if (data.audioStart == null) {
    const drop = A.findDrop(pcm, data.bpm);
    data.audioStart = Math.max(0, drop - data.dropAt);
    data.dropAt = drop - data.audioStart; // intro plus courte que prévu : le drop arrive plus tôt dans la vidéo
  }
  Object.assign(data, A.analyze(pcm, { start: data.audioStart, duration: data.duration, fps }));
} else if (data.audioStart == null) {
  // Sans audio : estimation du drop d'après la forme d'onde du site.
  const i = data.peaks.findIndex((p) => p > 0.6);
  data.audioStart = Math.max(0, (i < 0 ? 0 : i) * data.trackDuration / data.peaks.length - data.dropAt);
}
const outDir = path.join(here, 'out');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const t0 = Date.now();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.join(here, 'template.html')).href);
await page.evaluate((d) => window.init(d), data);
const frame = async (t) => { await page.evaluate((x) => window.renderAt(x), t); return page.locator('#c').screenshot({ type: 'png' }); };

if (still !== null) {
  for (const s of still.split(',')) {
    const f = path.join(outDir, `${name}-${s}s.png`);
    fs.writeFileSync(f, await frame(Number(s)));
    console.log(f);
  }
  await browser.close();
  process.exit(0);
}

const out = opt('out') || path.join(outDir, `${name}.mp4`);
const ff = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-'];
if (audio) ff.push('-ss', String(data.audioStart), '-t', String(data.duration), '-i', audio,
  '-af', `afade=t=in:d=0.3,afade=t=out:st=${data.duration - 0.6}:d=0.6`, '-c:a', 'aac', '-b:a', '256k');
ff.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', '-shortest', out);
const proc = spawn('ffmpeg', ff, { stdio: ['pipe', 'inherit', 'inherit'] });
const total = Math.round(data.duration * fps);
for (let i = 0; i < total; i++) {
  const buf = await frame(i / fps);
  if (!proc.stdin.write(buf)) await new Promise((r) => proc.stdin.once('drain', r));
}
proc.stdin.end();
await new Promise((r) => proc.on('close', r));
await browser.close();
console.log(`\n${out}${audio ? '' : '  (sans son : ajoute --audio fichier.mp3)'}`);
