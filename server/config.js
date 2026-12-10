import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const readJson = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'));

export const site = readJson('config/site.json');
export const licenses = readJson('config/licenses.json');

// Identité du vendeur pour les contrats seulement : adresse, ville et SIRET viennent des variables
// d'environnement (LEGAL_ADDRESS, LEGAL_CITY, LEGAL_SIRET) et ne sont jamais affichés sur les pages publiques.
export const contractLegal = {
  ...site.legal,
  address: (process.env.LEGAL_ADDRESS || site.legal?.address || '').trim(),
  city: (process.env.LEGAL_CITY || site.legal?.city || '').trim(),
  siret: (process.env.LEGAL_SIRET || site.legal?.siret || '').trim(),
};
export function beatOverrides() {
  // relu à chaque appel : tu peux modifier config/beats.json sans redémarrer en local
  try {
    return readJson('config/beats.json').beats || {};
  } catch {
    return {};
  }
}

// Collaborateurs (détection auto dans le nom des fichiers), relu à chaque appel comme beats.json
export function collabList() {
  try {
    return readJson('config/collabs.json').collabs || [];
  } catch {
    return [];
  }
}

const env = process.env;

export const config = {
  port: Number(env.PORT) || 3000,
  siteUrl: (env.SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`) || `http://localhost:${Number(env.PORT) || 3000}`).replace(/\/$/, ''),
  adminPassword: (env.ADMIN_PASSWORD || '').trim(),
  producerEmail: env.PRODUCER_EMAIL || '',
  paymentInfo: env.PAYMENT_INFO || '',
  dropbox: {
    accessToken: env.DROPBOX_ACCESS_TOKEN || '',
    refreshToken: env.DROPBOX_REFRESH_TOKEN || '',
    appKey: env.DROPBOX_APP_KEY || '',
    appSecret: env.DROPBOX_APP_SECRET || '',
    beatsDir: env.DROPBOX_BEATS_DIR || '/beatstore/prods',
    dataPath: env.DROPBOX_DATA_PATH || '/beatstore/data/db.json',
  },
  localBeatsDir: path.resolve(ROOT, env.LOCAL_BEATS_DIR || 'beats'),
  // Sur Vercel le disque est en lecture seule, sauf /tmp (effacé à chaque redémarrage : prends Dropbox pour garder les demandes)
  localDataPath: path.resolve(ROOT, env.LOCAL_DATA_PATH || (env.VERCEL ? '/tmp/beatstore/db.json' : 'data/db.json')),
  stripe: {
    secretKey: env.STRIPE_SECRET_KEY || '',
    webhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
    apiBase: env.STRIPE_API_BASE || '', // tests uniquement (faux serveur Stripe local)
  },
  // Signature des liens de connexion : AUTH_SECRET, sinon dérivé du mot de passe admin
  authSecret: env.AUTH_SECRET || (env.ADMIN_PASSWORD ? `admin:${env.ADMIN_PASSWORD}` : ''),
  smtp: (() => {
    // Valeurs collées dans Vercel : espaces, retours à la ligne, guillemets, « smtp:// » ou « :465 » retirés
    const clean = (v) => String(v || '').trim().replace(/^["']+|["']+$/g, '').trim();
    let host = clean(env.SMTP_HOST).replace(/^[a-z]+:\/\//i, '').replace(/\/.*$/, '').replace(/\s+/g, '').toLowerCase();
    let port = Number(clean(env.SMTP_PORT)) || 0;
    const m = host.match(/^(.*):(\d+)$/);
    if (m) { host = m[1]; port ||= Number(m[2]); }
    const user = clean(env.SMTP_USER).replace(/\s+/g, '');
    let pass = clean(env.SMTP_PASS);
    // Gmail affiche le mot de passe d'application avec des espaces : on les retire
    if (/gmail\.com$/.test(host)) pass = pass.replace(/\s+/g, '');
    return { host, port: port || 465, user, pass, from: clean(env.MAIL_FROM) || user };
  })(),
};

export const hasDropbox = !!(config.dropbox.refreshToken || config.dropbox.accessToken);
// Vercel Blob : connecté au projet depuis Vercel → Storage (prioritaire sur Dropbox)
export const hasBlob = !!(env.BLOB_READ_WRITE_TOKEN || env.BLOB_STORE_ID);
const auto = hasBlob ? 'blob' : hasDropbox ? 'dropbox' : 'local';
export const beatsSource = env.BEATS_SOURCE || auto;
export const storageBackend = env.STORAGE || auto;

export const hasStripe = !!config.stripe.secretKey;
