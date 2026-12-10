#!/usr/bin/env node
// Monte une vidéo verticale : plans réels en fond, coupés sur les mesures, + nom / gamme / BPM.
//   node usine/clip.mjs usine/videos/<slug>.json --audio prod.mp3 --clips a.mp4,b.mp4,... [--out sortie.mp4]
// Les plans avant le drop durent 2 mesures, ceux d'après 1 mesure. L'ordre de --clips est l'ordre du montage.
import { createRequire } from 'module';
import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { decode, findDrop, analyze } from './analyze.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const cfg = JSON.parse(fs.readFileSync(args.find((a) => a.endsWith('.json')), 'utf8'));
const audio = opt('audio'), clips = (opt('clips') || '').split(',').filter(Boolean);
if (!audio || !clips.length) { console.error('Il faut --audio et --clips.'); process.exit(1); }
const W = 1080, H = 1920, FPS = 30, DUR = cfg.duration || 20;
const out = opt('out') || path.join(here, 'out', cfg.slug + '.mp4');
fs.mkdirSync(path.dirname(out), { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-'));

// 1. Son : drop, extrait, impulsion des basses
const pcm = decode(audio), drop = findDrop(pcm, cfg.bpm);
// Variante 1 : le drop arrive à dropAt. Variantes 2 et 3 : l'extrait démarre sur une mesure, après le drop
// (variante 2 : sur le drop, ou 8 mesures plus loin si la prod n'a pas d'intro ; variante 3 : 16 mesures après la 2).
let audioStart = Math.max(0, drop - (cfg.dropAt ?? 8)), dropAt = drop - audioStart;
if ((cfg.variant ?? 1) > 1) {
  const b = 240 / cfg.bpm, total = pcm.length / 22050;
  audioStart = drop + ((drop >= 4 ? 0 : 8) + (cfg.variant - 2) * 16) * b;
  while (audioStart + DUR > total - 1 && audioStart - 4 * b >= 0) audioStart -= 4 * b;
  dropAt = 0;
}
const { kick } = analyze(pcm, { start: audioStart, duration: DUR, fps: FPS });

// 2. Découpage sur les mesures
const bar = 240 / cfg.bpm, cuts = [];
for (let t = dropAt; t < DUR - 0.4; t += bar) cuts.push(t);
for (let t = dropAt - 2 * bar; t > 0.8; t -= 2 * bar) cuts.unshift(t);
if (cuts[0] > 0.01) cuts.unshift(0);
const segs = cuts.map((t, i) => ({ start: t, len: (cuts[i + 1] ?? DUR) - t }));

// 3. Texte (PNG transparent)
const overlay = path.join(tmp, 'texte.png'), overlayCta = path.join(tmp, 'cta.png');
const cta = cfg.cta ?? ['DISPO SUR MON SITE', 'LIEN EN BIO'], ctaAt = 0.25; // affiché du début à la fin, avec le titre // [] pour ne rien afficher
{
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const font = (f) => 'data:font/ttf;base64,' + fs.readFileSync(path.join(here, 'fonts', f)).toString('base64');
  const words = cfg.title.split(' '), len = cfg.title.length, nl = Math.min(words.length, len <= 10 ? 1 : len <= 20 ? 2 : 3);
  let best = null;
  const cut = (i, left, acc) => { if (left === 1) { const c = [...acc, words.slice(i).join(' ')], m = Math.max(...c.map((x) => x.length)); if (!best || m < best.m) best = { m, c }; return; } for (let j = i + 1; j <= words.length - left + 1; j++) cut(j, left - 1, [...acc, words.slice(i, j).join(' ')]); };
  cut(0, nl, []);
  await page.setContent(`<style>
    @font-face{font-family:BS;src:url("${font('BigShoulders.ttf')}");font-weight:100 900}
    html,body{margin:0;background:transparent}
    .wrap{position:absolute;left:0;right:0;top:980px;text-align:center;color:#fff;font-family:BS;text-transform:uppercase}
    .shade{position:absolute;left:0;right:0;top:720px;height:1100px;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.38) 45%,rgba(0,0,0,.38) 60%,rgba(0,0,0,0))}
    h1{margin:0;font-weight:900;line-height:.88;letter-spacing:.01em;text-shadow:0 6px 40px rgba(0,0,0,.65)}
    h1 span{display:block;white-space:nowrap}h1 b{display:inline-block;font-weight:900}
    p{text-transform:none;margin:34px 0 0;font-weight:700;font-size:62px;letter-spacing:.16em;opacity:.92;text-shadow:0 3px 20px rgba(0,0,0,.7)}
    .cta{margin-top:64px;visibility:hidden}.cta div{font-weight:700;font-size:40px;letter-spacing:.14em;text-shadow:0 3px 20px rgba(0,0,0,.7)}
    .cta strong{display:inline-block;margin-top:18px;padding:11px 30px 8px;background:#fff;color:#0a0a0a;font-weight:900;font-size:50px;letter-spacing:.08em}
    body.cta-only .shade,body.cta-only h1,body.cta-only p{visibility:hidden}body.cta-only .cta{visibility:visible}
    i{display:inline-block;width:10px;height:10px;background:#fff;margin:0 26px 12px;vertical-align:middle}
  </style><div class="shade"></div><div class="wrap"><h1 id="t">${best.c.map((l) => `<span><b>${l}</b></span>`).join('')}</h1><p>${cfg.meta.join('<i></i>')}</p>${cta.length ? `<div class="cta"><div>${cta[0]}</div>${cta[1] ? `<strong>${cta[1]}</strong>` : ''}</div>` : ''}</div>`);
  await page.evaluate(async (lines) => {
    await document.fonts.load('900 100px BS'); await document.fonts.load('700 54px BS'); await document.fonts.ready; const h = document.getElementById('t');
    let size = lines === 1 ? 280 : lines === 2 ? 220 : 170; h.style.fontSize = size + 'px';
    while (Math.max(...[...h.querySelectorAll('b')].map((s) => s.offsetWidth)) > 940 && size > 60) { size -= 4; h.style.fontSize = size + 'px'; }
  }, best.c.length);
  await page.screenshot({ path: overlay, omitBackground: true });
  await page.evaluate(() => document.body.classList.add('cta-only'));
  await page.screenshot({ path: overlayCta, omitBackground: true });
  await browser.close();
}

// 4. Variation de luminosité sur les basses
const cmds = path.join(tmp, 'pulse.txt');
fs.writeFileSync(cmds, kick.map((k, f) => `${(f / FPS).toFixed(4)} eq@pulse brightness ${(f / FPS >= dropAt ? 0.08 * k : 0.02 * k).toFixed(4)};`).join('\n'));

// 5. Montage
const probe = (f) => { const [w, h, d] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'csv=p=0', f]).toString().trim().split(/[\n,]+/).map(Number); return { w, h, d }; };
const inputs = [], chains = [];
segs.forEach((s, i) => {
  const file = clips[i % clips.length], { d } = probe(file), need = s.len + 0.2;
  const turn = Math.floor(i / clips.length), room = Math.max(0, d - need - 0.3);
  const ss = Math.min(room, 0.3 + (room * ((turn * 0.37 + 0.2) % 1)));
  inputs.push('-ss', ss.toFixed(3), '-t', need.toFixed(3), '-i', file);
  const n = Math.round(s.len * FPS);
  chains.push(`[${i}:v]fps=${FPS},scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},zoompan=z='1+0.07*on/${n}':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${W}x${H}:fps=${FPS},trim=end_frame=${n},setpts=PTS-STARTPTS,setsar=1[v${i}]`);
});
const N = segs.length, iText = N, iCta = N + 1, iAudio = N + 2;
const graph = [
  ...chains,
  `${segs.map((_, i) => `[v${i}]`).join('')}concat=n=${N}:v=1:a=0[cat]`,
  `[cat]eq=contrast=1.08:saturation=0.85:gamma=1.12,sendcmd=f='${cmds}',eq@pulse=brightness=0,vignette=PI/5,noise=alls=4:allf=t[bg]`,
  `color=white:s=${W}x${H}:r=${FPS}:d=${DUR},format=rgba,colorchannelmixer=aa=0.7,fade=t=out:st=${dropAt.toFixed(3)}:d=0.35:alpha=1[flash]`,
  `[bg][flash]overlay=enable='between(t,${dropAt.toFixed(3)},${(dropAt + 0.35).toFixed(3)})'[bf]`,
  `[${iText}:v]format=rgba,fade=t=in:st=0.25:d=0.6:alpha=1[txt]`,
  `[${iCta}:v]format=rgba,fade=t=in:st=${ctaAt.toFixed(3)}:d=0.6:alpha=1[cta]`,
  `[bf][txt]overlay[bt]`,
  `[bt][cta]overlay,fade=t=in:d=0.3,fade=t=out:st=${DUR - 0.5}:d=0.5,format=yuv420p[v]`,
  `[${iAudio}:a]afade=t=in:d=0.3,afade=t=out:st=${DUR - 0.6}:d=0.6[a]`,
].join(';');
const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-loop', '1', '-t', String(DUR), '-i', overlay, '-loop', '1', '-t', String(DUR), '-i', overlayCta,
  '-ss', audioStart.toFixed(3), '-t', String(DUR), '-i', audio, '-filter_complex', graph, '-map', '[v]', '-map', '[a]',
  '-t', String(DUR), '-r', String(FPS), '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-maxrate', '14M', '-bufsize', '28M', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out], { stdio: 'inherit' });
fs.rmSync(tmp, { recursive: true, force: true });
if (r.status !== 0) process.exit(1);
console.log(`${out}  (drop à ${dropAt.toFixed(2)} s, ${N} plans)`);
