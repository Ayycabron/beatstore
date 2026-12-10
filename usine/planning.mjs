#!/usr/bin/env node
// Planning de publication : 3 vidéos par jour (3 versions par prod), univers alternés.
// Les 74 prods passent en version 1, puis en version 2, puis en version 3 : une prod revient environ tous les 25 jours.
//   node usine/planning.mjs [--debut 2026-12-14] [--zip]
// Écrit usine/out/planning/planning.csv et, avec --zip, deux archives par semaine
// (un dossier par jour, vidéos renommées dans l'ordre de publication).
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
const HEURES = ['12:00', '18:00', '21:00'];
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

const posts = [1, 2, 3].flatMap(v => order.map(r => ({ ...r, v })));
const d0 = new Date(debut + 'T12:00:00Z');
const pad = n => String(n).padStart(2, '0');
const lines = [['N°', 'Semaine', 'Jour', 'Date', 'Heure', 'Titre', 'Version', 'Gamme', 'BPM', 'Univers', 'Fichier', 'Légende', 'Posté'].join(';')];
const weeks = {};
posts.forEach((r, i) => {
  const day = Math.floor(i / 3), d = new Date(d0.getTime() + day * 864e5);
  const dow = d.getUTCDay(), week = Math.floor(day / 7) + 1, heure = HEURES[i % 3];
  const dm = `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}`;
  const date = `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  const dir = `Jour ${pad(day + 1)} - ${JOURS[dow]} ${dm}`;
  const file = `${i % 3 + 1} - ${heure.replace(':', 'h')} - ${r.title} (v${r.v}).mp4`;
  const legende = `${r.title} · ${r.key} · ${r.bpm} BPM — dispo sur mon site, lien en bio #typebeat #instru #beatmaker ${TAGS[r.pool]}`;
  lines.push([i + 1, week, JOURS[dow], date, heure, r.title, 'v' + r.v, r.key, r.bpm, r.pool, `${dir}/${file}`, legende, ''].join(';'));
  // Deux archives par semaine (lun-jeu, ven-dim) pour rester sous 400 Mo.
  (weeks[`${pad(week)}${day % 7 < 4 ? 'a' : 'b'}`] ??= []).push({ src: path.join(here, 'out', r.slug + (r.v > 1 ? '-v' + r.v : '') + '.mp4'), dir, file });
});
const csv = path.join(outDir, 'planning.csv');
fs.writeFileSync(csv, '﻿' + lines.join('\r\n') + '\r\n');
console.log(csv, '—', posts.length, 'vidéos, du', lines[1].split(';')[3], 'au', lines.at(-1).split(';')[3]);

if (zip) {
  for (const [w, items] of Object.entries(weeks)) {
    const root = path.join(outDir, `Semaine ${w}`);
    for (const it of items) {
      fs.mkdirSync(path.join(root, it.dir), { recursive: true });
      fs.linkSync(it.src, path.join(root, it.dir, it.file));
    }
    execFileSync('zip', ['-0', '-q', '-r', `Semaine ${w}.zip`, `Semaine ${w}`], { cwd: outDir });
    fs.rmSync(root, { recursive: true });
    console.log(`Semaine ${w}.zip`, items.length);
  }
}
