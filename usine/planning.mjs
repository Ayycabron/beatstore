#!/usr/bin/env node
// Planning de publication : une vidéo par jour, univers alternés.
//   node usine/planning.mjs [--debut 2026-12-14] [--zip]
// Écrit usine/out/planning/planning.csv et, avec --zip, une archive par semaine
// (vidéos renommées dans l'ordre de publication).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const debut = arg('debut', '2026-12-14');
const zip = process.argv.includes('--zip');

const TAGS = {
  nuit: '#trap #darktypebeat', crepuscule: '#trapmelo #melodictypebeat',
  afro: '#afro #afrotypebeat', boombap: '#boombap #oldschool', house: '#house #club',
};
const HEURE = { semaine: '18:30', weekend: '12:00' };
const JOURS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];

const rows = fs.readFileSync(path.join(here, 'catalogue.tsv'), 'utf8').trim().split('\n')
  .map(l => { const [slug, title, bpm, key, pool] = l.split('\t'); return { slug, title, bpm, key, pool }; });

// Alternance proportionnelle : à chaque jour, l'univers le plus « en retard ».
const queues = {};
for (const r of rows) (queues[r.pool] ??= []).push(r);
const total = Object.fromEntries(Object.entries(queues).map(([p, q]) => [p, q.length]));
const order = [];
let prev = null;
while (order.length < rows.length) {
  const n = order.length + 1;
  const cands = Object.keys(queues).filter(p => queues[p].length)
    .map(p => ({ p, retard: n * total[p] / rows.length - (total[p] - queues[p].length) }))
    .sort((a, b) => b.retard - a.retard);
  const pick = (cands.find(c => c.p !== prev) ?? cands[0]).p;
  order.push(queues[pick].shift());
  prev = pick;
}

const outDir = path.join(here, 'out', 'planning');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const d0 = new Date(debut + 'T12:00:00Z');
const pad = n => String(n).padStart(2, '0');
const lines = [['N°', 'Semaine', 'Jour', 'Date', 'Heure', 'Titre', 'Gamme', 'BPM', 'Univers', 'Fichier', 'Légende', 'Posté'].join(';')];
const weeks = {};
order.forEach((r, i) => {
  const d = new Date(d0.getTime() + i * 864e5);
  const dow = d.getUTCDay();
  const week = Math.floor(i / 7) + 1;
  const date = `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  const file = `${pad(i + 1)} - ${JOURS[dow]} ${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)} - ${r.title}.mp4`;
  const legende = `${r.title} · ${r.key} · ${r.bpm} BPM — dispo sur mon site, lien en bio #typebeat #instru #beatmaker ${TAGS[r.pool]}`;
  lines.push([i + 1, week, JOURS[dow], date, dow === 0 || dow === 6 ? HEURE.weekend : HEURE.semaine,
    r.title, r.key, r.bpm, r.pool, file, legende, ''].join(';'));
  (weeks[week] ??= []).push({ src: path.join(here, 'out', r.slug + '.mp4'), file });
});
const csv = path.join(outDir, 'planning.csv');
fs.writeFileSync(csv, '﻿' + lines.join('\r\n') + '\r\n');
console.log(csv, '—', order.length, 'vidéos, du', lines[1].split(';')[3], 'au', lines.at(-1).split(';')[3]);

if (zip) {
  for (const [w, items] of Object.entries(weeks)) {
    const dir = path.join(outDir, `Semaine ${pad(w)}`);
    fs.mkdirSync(dir);
    for (const it of items) fs.linkSync(it.src, path.join(dir, it.file));
    execFileSync('zip', ['-0', '-q', '-r', `Semaine ${pad(w)}.zip`, `Semaine ${pad(w)}`], { cwd: outDir });
    fs.rmSync(dir, { recursive: true });
    console.log(`Semaine ${pad(w)}.zip`, items.length);
  }
}
