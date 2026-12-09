// Mini base de données JSON : { requests, links, orders, sold, users, studio, beatMeta }
// Stockée dans Vercel Blob ou Dropbox si configuré (persistant même sur un hébergeur gratuit), sinon dans data/db.json.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { config, storageBackend } from './config.js';
import { dropbox } from './dropbox.js';
import { readBlobBytes, writeBlob, DATA_PATH } from './blob.js';

let db = null;
let queue = Promise.resolve();

async function load() {
  if (db) return db;
  try {
    if (storageBackend === 'blob') {
      // fresh : on relit toujours la dernière version (pas celle du cache CDN)
      const bytes = await readBlobBytes(DATA_PATH, { fresh: true });
      if (!bytes) throw Object.assign(new Error('absent'), { code: 'ENOENT' });
      db = JSON.parse(new TextDecoder().decode(bytes));
    } else if (storageBackend === 'dropbox') {
      const res = await dropbox.filesDownload({ path: config.dropbox.dataPath });
      const buf = res.result.fileBinary;
      db = JSON.parse(Buffer.isBuffer(buf) ? buf.toString('utf8') : new TextDecoder().decode(buf));
    } else {
      db = JSON.parse(await readFile(config.localDataPath, 'utf8'));
    }
  } catch (err) {
    const notFound = err?.code === 'ENOENT' || err?.status === 409;
    if (!notFound) console.error('[store] lecture impossible, base vide utilisée :', err?.message || err);
    db = {};
  }
  db.requests ||= [];
  db.links ||= {};
  db.orders ||= [];
  db.sold ||= {};
  db.users ||= {};
  db.studio ||= [];
  db.beatMeta ||= {}; // mots-clés envoyés par BeatPilot, par slug
  db.beatEdits ||= {}; // corrections faites dans l'admin (titre, collabs, styles, ambiances)
  db.offers ||= []; // offres d'exclu proposées par les rappeurs
  return db;
}

async function persist() {
  const body = JSON.stringify(db, null, 2);
  if (storageBackend === 'blob') {
    await writeBlob(DATA_PATH, body, 'application/json');
  } else if (storageBackend === 'dropbox') {
    await dropbox.filesUpload({ path: config.dropbox.dataPath, contents: body, mode: { '.tag': 'overwrite' }, mute: true });
  } else {
    await mkdir(path.dirname(config.localDataPath), { recursive: true });
    await writeFile(config.localDataPath, body);
  }
}

// Sur un hébergeur serverless, plusieurs copies du site tournent en parallèle :
// avec un stockage distant on relit la base avant chaque lecture admin et chaque écriture.
const remote = storageBackend !== 'local';

export async function read() {
  if (remote) await queue.then(() => (db = null));
  return load();
}

// Les écritures passent dans une file pour ne jamais se chevaucher.
export function update(mutator) {
  const run = queue.then(async () => {
    if (remote) db = null;
    await load();
    const result = await mutator(db);
    await persist();
    return result;
  });
  queue = run.catch(() => {});
  return run;
}
