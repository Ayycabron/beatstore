#!/usr/bin/env node
// Rend toutes les prods de catalogue.tsv dont le MP3 est présent.
//   node usine/batch.mjs <dossier des MP3> [--jobs 4] [--only slug1,slug2] [--force]
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const dir = args[0], jobs = Number(opt('jobs') || 4), only = opt('only')?.split(','), force = args.includes('--force');
const rows = fs.readFileSync(path.join(here, 'catalogue.tsv'), 'utf8').trim().split('\n').map((l) => l.split('\t'));
const todo = [];
for (const [slug, title, bpm, key] of rows) {
  if (only && !only.includes(slug)) continue;
  const audio = path.join(dir, slug + '.mp3'), out = path.join(here, 'out', slug + '.mp4');
  if (!fs.existsSync(audio)) { console.log('MP3 absent :', slug); continue; }
  if (fs.existsSync(out) && !force) continue;
  const cfg = path.join(here, 'videos', slug + '.json');
  fs.writeFileSync(cfg, JSON.stringify({ slug, title, bpm: Number(bpm), meta: [key, bpm + ' BPM'], duration: 20, dropAt: 8 }, null, 2) + '\n');
  todo.push({ slug, cfg, audio, out });
}
let done = 0, failed = [];
const run = (j) => new Promise((res) => {
  const tmp = j.out + '.part.mp4';
  const p = spawn('node', [path.join(here, 'render.mjs'), j.cfg, '--audio', j.audio, '--out', tmp], { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; p.stderr.on('data', (d) => (err += d));
  p.on('close', (code) => { if (code === 0 && fs.existsSync(tmp)) fs.renameSync(tmp, j.out); else { failed.push(j.slug); console.log('ÉCHEC', j.slug, err.slice(-300)); } console.log(`${++done}/${todo.length} ${j.slug}`); res(); });
});
const queue = [...todo];
await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await run(queue.shift()); }));
console.log('Terminé.', failed.length ? 'Échecs : ' + failed.join(', ') : 'Aucun échec.');
