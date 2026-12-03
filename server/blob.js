// Stockage Vercel Blob (privé) : les prods (prods/*.mp3, covers) et la base des demandes (data/db.json).
// Activé dès que le store est connecté au projet Vercel (variable BLOB_READ_WRITE_TOKEN ou BLOB_STORE_ID).
import { list, get, put, del, issueSignedToken, presignUrl, parseStoreIdFromDelegationToken } from '@vercel/blob';

export const BEATS_PREFIX = 'prods/';
export const DATA_PATH = 'data/db.json';
const access = 'private';

// Liste les fichiers du dossier prods/ (sans sous-dossiers).
export async function listBeatFiles() {
  const out = [];
  let cursor;
  do {
    const page = await list({ prefix: BEATS_PREFIX, cursor, limit: 1000 });
    out.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out
    .map((b) => ({ name: b.pathname.slice(BEATS_PREFIX.length), ref: b.pathname, modified: new Date(b.uploadedAt).toISOString() }))
    .filter((e) => e.name && !e.name.includes('/'));
}

// Lecture (avec Range pour le lecteur). fresh = contourne le cache CDN (base de données).
export async function readBlob(pathname, { range, fresh = false } = {}) {
  const r = await get(pathname, { access, useCache: !fresh, headers: range ? { Range: range } : undefined });
  if (!r || r.statusCode !== 200) return null;
  return r;
}

export async function readBlobBytes(pathname, opts) {
  const r = await readBlob(pathname, opts);
  if (!r) return null;
  return new Uint8Array(await new Response(r.stream).arrayBuffer());
}

export function writeBlob(pathname, body, contentType) {
  return put(pathname, body, { access, contentType, allowOverwrite: true, addRandomSuffix: false });
}

export const deleteBlob = (pathname) => del(pathname);

// URL d'envoi direct (pour BeatPilot) : le fichier part du PC vers le stockage sans passer par le site
// (les fonctions Vercel limitent les envois à 4,5 Mo). Valable 15 min, limitée à ce chemin.
const MAX_UPLOAD = 60 * 1024 * 1024;
export async function presignedUpload(pathname, contentType) {
  const validUntil = Date.now() + 15 * 60 * 1000;
  const token = await issueSignedToken({
    pathname,
    operations: ['put'],
    validUntil,
    allowedContentTypes: [contentType],
    maximumSizeInBytes: MAX_UPLOAD,
  });
  const { presignedUrl } = await presignUrl(token, {
    operation: 'put',
    pathname,
    access,
    validUntil,
    allowOverwrite: true,
    addRandomSuffix: false,
  });
  return {
    method: 'PUT',
    url: presignedUrl,
    headers: {
      'x-api-version': '13',
      'x-vercel-blob-access': access,
      'x-content-type': contentType,
      'x-vercel-blob-store-id': parseStoreIdFromDelegationToken(token.delegationToken),
    },
  };
}
