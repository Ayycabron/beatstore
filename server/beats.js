import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { config, beatsSource, beatOverrides, licenses, collabList } from './config.js';
import { detectCollabs, cleanTitle } from '../shared/collabs.js';
import { stripMe } from '../shared/me.js';
import { isMood, cleanList } from '../shared/keywords.js';
import { dropbox, temporaryLink } from './dropbox.js';
import { listBeatFiles, readBlob } from './blob.js';

const AUDIO = /\.(mp3|m4a|ogg)$/i;
const IMAGE = /\.(jpe?g|png|webp)$/i;

export const slugify = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

// Convention : TITRE_140bpm_Am_TRAP.mp3  (tout après le titre est optionnel, dans n'importe quel ordre)
// Collab : le nom d'un collaborateur (config/collabs.json) n'importe où, ex. « TITRE x KANDY_140bpm.mp3 »
export function parseBeatFilename(filename, collabs = collabList()) {
  // « @to.hml », « prod theo hamel »… : c'est toi, pas un collab ni un style → retiré du nom
  const base = stripMe(filename.replace(/\.[^.]+$/, ''));
  const [rawTitle, ...segments] = base.split('_').map((p) => p.trim()).filter(Boolean);
  const found = new Set();
  const inTitle = detectCollabs(rawTitle || base, collabs);
  inTitle.collabs.forEach((c) => found.add(c));
  const title = cleanTitle(inTitle.rest || rawTitle || base).toUpperCase();
  const rest = [];
  for (const seg of segments) {
    const d = detectCollabs(seg, collabs);
    d.collabs.forEach((c) => found.add(c));
    if (d.rest) rest.push(d.collabs.length ? d.rest : seg);
  }
  let bpm = null;
  let key = null;
  const tags = [];
  const moods = [];
  for (const part of rest) {
    const bpmMatch = part.match(/^(\d{2,3})\s*bpm$/i) || (!bpm && part.match(/^(\d{2,3})$/));
    if (bpmMatch && Number(bpmMatch[1]) >= 50 && Number(bpmMatch[1]) <= 220) {
      bpm = Number(bpmMatch[1]);
    } else if (/^[A-G](#|b|♯|♭|s)?(m|min|maj)?$/.test(part) || /^[a-g](#|b|♯|♭)?(m|min|maj)?$/i.test(part)) {
      // « Fsm » = F#m (le # ne peut pas être dans un nom de fichier stocké)
      key = part.charAt(0).toUpperCase() + part.slice(1).replace(/^[s♯]/, '#').replace('♭', 'b');
    } else if (/^[A-G] (m|min|maj)?$/i.test(part)) {
      key = part.charAt(0).toUpperCase() + '#' + part.slice(2); // « F m » = F#m dont le # a été remplacé à l'envoi
    } else if (/^\d+(€|eur)?$/i.test(part)) {
      // ancien segment "prix" (ex: _30) : ignoré, les prix sont dans config/licenses.json
    } else if (isMood(part)) {
      moods.push(part.toLowerCase()); // « _DARK » dans le nom → ambiance, pas style
    } else {
      tags.push(part.toUpperCase().replace(/^HIPHOP$/, 'HIP-HOP'));
    }
  }
  // slug calculé sur le titre d'origine : l'adresse de la prod ne change pas si la collab est détectée après coup
  // (les @pseudo, « prod by… » et « (1) » en sont retirés pour une adresse propre ; legacySlug = ancienne adresse)
  const legacySlug = slugify((rawTitle || base).toUpperCase());
  return { title, slug: slugify(cleanTitle(rawTitle || base).toUpperCase()) || legacySlug, legacySlug, bpm, key, tags, moods, collabs: [...found] };
}

async function listEntries() {
  if (beatsSource === 'blob') return listBeatFiles();
  if (beatsSource === 'dropbox') {
    let res = await dropbox.filesListFolder({ path: config.dropbox.beatsDir });
    let entries = res.result.entries;
    while (res.result.has_more) {
      res = await dropbox.filesListFolderContinue({ cursor: res.result.cursor });
      entries = entries.concat(res.result.entries);
    }
    return entries
      .filter((e) => e['.tag'] === 'file')
      .map((e) => ({ name: e.name, ref: e.path_lower, modified: e.server_modified }));
  }
  try {
    const files = await readdir(config.localBeatsDir, { withFileTypes: true });
    return files
      .filter((f) => f.isFile())
      .map((f) => ({ name: f.name, ref: path.join(config.localBeatsDir, f.name), modified: null }));
  } catch {
    return [];
  }
}

let cache = null;
let cacheAt = 0;
// Blob : chaque listing compte dans le quota gratuit → cache plus long (BeatPilot le vide après une publication)
const TTL = (beatsSource === 'blob' ? 3 : 1) * 60 * 1000;

export function invalidateBeats() {
  cache = null;
}

// Prods vendues en exclu depuis le site (paiement Stripe) et mots-clés envoyés par BeatPilot :
// gardés dans la base, relus avec le catalogue.
let soldOnline = {};
let beatMeta = {};
let beatEdits = {};
async function loadSoldOnline() {
  try {
    const { read } = await import('./store.js');
    const db = await read();
    soldOnline = db.sold || {};
    beatMeta = db.beatMeta || {};
    beatEdits = db.beatEdits || {};
  } catch (err) {
    console.error('[beats] ventes exclu illisibles :', err?.message || err);
  }
}

const exclusiveDefault = licenses.licenses.find((l) => l.exclusive);

export async function getBeats({ includeSold = false } = {}) {
  if (!cache || Date.now() - cacheAt > TTL) {
    try {
      const entries = await listEntries();
      const images = entries.filter((e) => IMAGE.test(e.name));
      cache = entries
        .filter((e) => AUDIO.test(e.name))
        .map((e) => {
          const meta = parseBeatFilename(e.name);
          const base = e.name.replace(/\.[^.]+$/, '').toLowerCase();
          const titleBase = base.split('_')[0];
          const cover =
            images.find((i) => i.name.replace(/\.[^.]+$/, '').toLowerCase() === base) ||
            images.find((i) => i.name.replace(/\.[^.]+$/, '').toLowerCase().split('_')[0] === titleBase);
          return { ...meta, audioRef: e.ref, coverRef: cover ? cover.ref : null, modified: e.modified };
        })
        .sort((a, b) => String(b.modified || '').localeCompare(String(a.modified || '')) || a.title.localeCompare(b.title));
      const seen = new Set();
      for (const b of cache) {
        if (seen.has(b.slug)) b.slug = seen.has(b.legacySlug) ? `${b.slug}-${seen.size}` : b.legacySlug;
        seen.add(b.slug);
      }
      cacheAt = Date.now();
      await loadSoldOnline();
    } catch (err) {
      console.error('[beats] lecture impossible :', err?.message || err);
      cache = cache || [];
    }
  }
  const overrides = beatOverrides();
  return cache
    .map((b) => {
      const o = overrides[b.slug] || {};
      const m = beatMeta[b.slug] || beatMeta[b.legacySlug] || {};
      const ed = beatEdits[b.slug] || beatEdits[b.legacySlug] || {}; // corrections faites dans l'admin : priment sur tout
      const up = (t) => t.toUpperCase().replace(/^HIPHOP$/, 'HIP-HOP');
      const autoTags = cleanList([...b.tags, ...(m.genres || []).map(up)]);
      const autoMoods = cleanList([...(m.moods || []), ...(b.moods || [])].map((x) => x.toLowerCase()));
      const autoCollabs = Array.isArray(o.collabs) ? o.collabs : b.collabs; // config/beats.json peut corriger la détection
      return {
        ...b,
        title: ed.title || b.title,
        tags: Array.isArray(ed.tags) ? ed.tags : autoTags,
        moods: Array.isArray(ed.moods) ? ed.moods : autoMoods,
        auto: { title: b.title, tags: autoTags, moods: autoMoods, collabs: autoCollabs },
        edited: Object.keys(ed).length > 0,
        instruments: cleanList(m.instruments || []),
        keywords: cleanList(m.keywords || [], 30),
        exclusivePrice: o.exclusivePrice || exclusiveDefault?.price || null,
        sold: !!o.sold || !!soldOnline[b.slug],
        collabs: Array.isArray(ed.collabs) ? ed.collabs : autoCollabs,
        featured: !!o.featured,
        deliveryLink: o.deliveryLink || null,
        deliveryLinkExpires: o.deliveryLinkExpires || null,
      };
    })
    .filter((b) => includeSold || !b.sold);
}

export async function findBeat(slug) {
  return (await getBeats({ includeSold: true })).find((b) => b.slug === slug) || null;
}

export function publicBeat(b) {
  return {
    slug: b.slug,
    title: b.title,
    bpm: b.bpm,
    key: b.key,
    tags: b.tags,
    moods: b.moods || [],
    instruments: b.instruments || [],
    keywords: b.keywords || [],
    collabs: b.collabs || [],
    featured: b.featured,
    exclusivePrice: b.exclusivePrice,
    cover: b.coverRef ? `/api/cover/${b.slug}` : null,
    stream: `/api/stream/${b.slug}`,
  };
}

const MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const mimeOf = (ref) => MIME[ref.split('.').pop().toLowerCase()] || 'application/octet-stream';

// Envoie un fichier (local ou Dropbox) en respectant les requêtes Range (lecture/seek dans le player).
export async function pipeFile(ref, req, res, { cacheControl }) {
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (beatsSource === 'blob') {
    const r = await readBlob(ref, { range: req.headers.range });
    if (!r) return res.status(404).end();
    const range = r.headers.get('content-range');
    res.status(range ? 206 : 200);
    res.setHeader('Content-Type', mimeOf(ref));
    res.setHeader('Accept-Ranges', 'bytes');
    for (const h of ['content-length', 'content-range']) {
      const val = r.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    Readable.fromWeb(r.stream).pipe(res);
    return;
  }
  if (beatsSource !== 'dropbox') {
    return res.sendFile(ref, { headers: { 'Content-Type': mimeOf(ref) }, cacheControl: false });
  }
  const url = await temporaryLink(ref);
  const headers = req.headers.range ? { Range: req.headers.range } : {};
  const upstream = await fetch(url, { headers });
  if (!upstream.ok && upstream.status !== 206) {
    res.status(502).end();
    return;
  }
  res.status(upstream.status);
  res.setHeader('Content-Type', mimeOf(ref));
  for (const h of ['content-length', 'content-range', 'accept-ranges']) {
    const val = upstream.headers.get(h);
    if (val) res.setHeader(h, val);
  }
  Readable.fromWeb(upstream.body).pipe(res);
}
