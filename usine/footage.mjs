#!/usr/bin/env node
// Télécharge des plans libres de droits depuis Mixkit (licence « Stock Video Free » uniquement).
//   node usine/footage.mjs <thème mixkit> [nombre]     ex. : node usine/footage.mjs street-night 8
// Les fichiers vont dans usine/footage/<thème>/ ; sources.json garde l'origine et la licence de chaque plan.
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const [theme, max = '8'] = process.argv.slice(2);
if (!theme) { console.error('Usage : node usine/footage.mjs <thème> [nombre]'); process.exit(1); }
// Une requête à la fois, espacée : Mixkit limite les rafales (HTTP 429).
const get = (url, out) => {
  execFileSync('sleep', ['2.5']);
  return execFileSync('curl', ['-sSL', '-m', '180', '-A', 'Mozilla/5.0', ...(out ? ['-o', out, '-w', '%{http_code}'] : []), url], { maxBuffer: 1 << 28 }).toString();
};
const dir = path.join(here, 'footage', theme);
fs.mkdirSync(dir, { recursive: true });
const manifestPath = path.join(here, 'footage', 'sources.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
const list = get(`https://mixkit.co/free-stock-video/${theme}/`);
if (/Just a moment/.test(list)) { console.error('Mixkit limite les requêtes pour le moment, réessaie plus tard.'); process.exit(2); }
const items = [...new Set([...list.matchAll(/href="(\/free-stock-video\/[^"]*-(\d+)\/)"/g)].map((m) => m[1]))];
let n = 0;
for (const href of items) {
  if (n >= Number(max)) break;
  const id = href.match(/-(\d+)\/$/)[1], file = path.join(dir, id + '.mp4');
  if (fs.existsSync(file)) { manifest[id] ??= { theme, page: 'https://mixkit.co' + href, licence: 'Mixkit Stock Video Free License' }; n++; continue; }
  const page = get('https://mixkit.co' + href);
  if (!/data-license="videoFree"/.test(page)) { console.log('licence restreinte, ignoré :', id); continue; }
  const base = (page.match(/https:\/\/assets\.mixkit\.co\/[^"]*?-(?:360|720)\.mp4/) || [])[0];
  if (!base) continue;
  let ok = false;
  for (const res of ['1080', '720']) {
    const code = get(base.replace(/-(360|720)\.mp4$/, `-${res}.mp4`), file);
    if (code === '200') { ok = true; break; }
  }
  if (!ok) { fs.rmSync(file, { force: true }); continue; }
  manifest[id] = { theme, page: 'https://mixkit.co' + href, licence: 'Mixkit Stock Video Free License' };
  n++; console.log(theme, id);
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
