#!/usr/bin/env node
// Monte les vidéos de toutes les prods de catalogue.tsv (colonne 5 = univers d'images, voir pools.json).
//   node usine/batch-clips.mjs <dossier des MP3> [--pool nuit] [--only slug1,slug2] [--jobs 2] [--force] [--variant 2|3]
import { spawn, execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const dir = args[0], jobs = Number(opt('jobs') || 2), only = opt('only')?.split(','), onlyPool = opt('pool'), force = args.includes('--force'), variant = Number(opt('variant') || 1);
const pools = JSON.parse(fs.readFileSync(path.join(here, 'pools.json'), 'utf8'));
const files = {}; // id → fichier, durée
for (const th of fs.readdirSync(path.join(here, 'footage'), { withFileTypes: true })) if (th.isDirectory())
  for (const f of fs.readdirSync(path.join(here, 'footage', th.name))) if (f.endsWith('.mp4')) files[f.slice(0, -4)] ??= path.join(here, 'footage', th.name, f);
const dur = {}, duration = (f) => (dur[f] ??= Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString()));
const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (str) => [...str].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
const rows = fs.readFileSync(path.join(here, 'catalogue.tsv'), 'utf8').trim().split('\n').map((l) => l.split('\t'));
const todo = [];
for (const [slug, title, bpm, key, pool] of rows) {
  if ((only && !only.includes(slug)) || (onlyPool && pool !== onlyPool)) continue;
  const name = slug + (variant > 1 ? '-v' + variant : '');
  const audio = path.join(dir, slug + '.mp3'), out = path.join(here, 'out', name + '.mp4');
  if (!fs.existsSync(audio)) { console.log('MP3 absent :', slug); continue; }
  if (fs.existsSync(out) && !force) continue;
  const min = 2 * 240 / Number(bpm) + 0.8; // un plan doit tenir 2 mesures
  const list = (pools[pool] || []).map((id) => files[id]).filter((f) => f && duration(f) >= min);
  if (list.length < 8) { console.log(`Pas assez de plans pour « ${pool} » :`, slug); continue; }
  const r = rng(hash(slug));
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  // Les variantes prennent d'autres plans : on décale de 14 dans la liste mélangée.
  const shift = ((variant - 1) * 14) % list.length, picked = [...list.slice(shift), ...list.slice(0, shift)].slice(0, 14);
  const cfg = path.join(here, 'videos', name + '.json');
  fs.writeFileSync(cfg, JSON.stringify({ slug: name, title, bpm: Number(bpm), meta: [key, bpm + ' BPM'], duration: 20, dropAt: 8, pool, ...(variant > 1 ? { variant } : {}) }, null, 2) + '\n');
  todo.push({ slug: name, cfg, audio, out, clips: picked });
}
let done = 0; const failed = [];
const run = (j) => new Promise((res) => {
  const tmp = j.out.replace(/\.mp4$/, '.part.mp4');
  const p = spawn('node', [path.join(here, 'clip.mjs'), j.cfg, '--audio', j.audio, '--clips', j.clips.join(','), '--out', tmp], { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; p.stderr.on('data', (d) => (err += d));
  p.on('close', (code) => { if (code === 0 && fs.existsSync(tmp)) fs.renameSync(tmp, j.out); else { failed.push(j.slug); console.log('ÉCHEC', j.slug, err.slice(-300)); } console.log(`${++done}/${todo.length} ${j.slug}`); res(); });
});
const queue = [...todo];
await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await run(queue.shift()); }));
console.log('Terminé.', failed.length ? 'Échecs : ' + failed.join(', ') : 'Aucun échec.');
