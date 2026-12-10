import express from 'express';
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { randomUUID, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { config, site, licenses, ROOT, beatsSource, storageBackend, contractLegal } from './config.js';
import { getBeats, findBeat, publicBeat, pipeFile, invalidateBeats, parseBeatFilename } from './beats.js';
import { cleanList } from '../shared/keywords.js';
import * as store from './store.js';
import { getPeaks, cachedPeaks } from './peaks.js';
import { presignedUpload, deleteBlob, BEATS_PREFIX } from './blob.js';
import { sendMail, mailReady, testMail } from './mailer.js';
import { producerNotification, clientAck, clientLink, clientOffers, clientDelivery, loginLink, producerStudio, clientStudioAck, esc, USAGES, producerOffer, clientOfferAck, clientOfferAccepted, clientOfferRefused } from './emails.js';
import { studioPrice } from '../shared/studio.js';
import { createCheckout, createOfferCheckout, fulfill, handleWebhook, publicOrder, paymentsEnabled, buyable, priceFor, priceCart, MAX_ITEMS } from './payments.js';
import { authReady, loginToken, sessionToken, emailFromLogin, requireUser } from './accounts.js';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Webhook Stripe : corps brut obligatoire pour vérifier la signature, donc avant express.json.
app.post('/api/stripe/webhook', express.raw({ type: '*/*', limit: '1mb' }), wrap(async (req, res) => {
  try {
    const type = await handleWebhook(req);
    res.json({ received: true, type });
  } catch (err) {
    console.error('[stripe webhook]', err.message);
    res.status(err.type === 'StripeSignatureVerificationError' ? 400 : err.status || 500).json({ error: err.message });
  }
}));

app.use(express.json({ limit: '20kb' }));

// ----------------------------------------------------------------------------
// Public
// ----------------------------------------------------------------------------
app.get('/api/config', (req, res) => {
  res.json({
    site,
    licenses: site.showPricesOnSite ? licenses : { ...licenses, licenses: licenses.licenses.map((l) => ({ ...l, priceLabel: null, price: null })) },
    usages: USAGES,
    payments: { enabled: paymentsEnabled() },
    accounts: { enabled: authReady() },
  });
});

app.get('/api/beats', wrap(async (req, res) => {
  const beats = await getBeats();
  res.json(beats.map((b) => ({ ...publicBeat(b), duration: cachedPeaks(b)?.duration ?? null })));
}));

// Lecture audio : streaming uniquement, pas de lien de téléchargement.
app.get('/api/stream/:slug', wrap(async (req, res) => {
  // Ouvrir l'URL directement dans un onglet (= télécharger) est refusé ; le lecteur du site passe.
  if (req.get('sec-fetch-dest') === 'document') return res.redirect(302, '/');
  const beat = await findBeat(req.params.slug);
  if (!beat || beat.sold) return res.status(404).end();
  await pipeFile(beat.audioRef, req, res, { cacheControl: 'private, no-store' });
}));

app.get('/api/peaks/:slug', wrap(async (req, res) => {
  const beat = await findBeat(req.params.slug);
  if (!beat || beat.sold) return res.status(404).json({ error: 'Prod introuvable.' });
  try {
    const { peaks, duration } = await getPeaks(beat);
    res.set('Cache-Control', 'public, max-age=3600').json({ peaks, duration });
  } catch (err) {
    console.error('[peaks]', beat.slug, err.message);
    res.status(422).json({ error: 'Waveform indisponible.' });
  }
}));

app.get('/api/cover/:slug', wrap(async (req, res) => {
  const beat = await findBeat(req.params.slug);
  if (!beat || !beat.coverRef) return res.status(404).end();
  await pipeFile(beat.coverRef, req, res, { cacheControl: 'public, max-age=86400' });
}));

// Anti-spam simple : 6 demandes / heure / IP
const hits = new Map();
function rateLimited(ip, bucket = 'req', max = 6) {
  const now = Date.now();
  const k = `${bucket}:${ip}`;
  const list = (hits.get(k) || []).filter((t) => now - t < 3600_000);
  list.push(now);
  hits.set(k, list);
  return list.length > max;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (s, max = 200) => String(s ?? '').trim().slice(0, max);

app.post('/api/requests', wrap(async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true }); // honeypot : les robots remplissent ce champ caché
  // Paiement en ligne actif : les fichiers ne s'obtiennent qu'en achetant
  if (paymentsEnabled()) return res.status(410).json({ error: 'Les prods s\'obtiennent maintenant à l\'achat : choisis une licence avec le bouton Acheter.' });
  const email = clean(b.email, 160).toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
  if (!b.consent) return res.status(400).json({ error: 'Merci de cocher la case de consentement.' });
  if (rateLimited(req.ip)) return res.status(429).json({ error: 'Trop de demandes, réessaie dans une heure.' });

  const beat = await findBeat(clean(b.beat, 120));
  if (!beat || beat.sold) return res.status(404).json({ error: 'Cette prod n\'est plus disponible.' });

  const record = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    beat: beat.slug,
    beatTitle: beat.title,
    email,
    name: clean(b.name, 80),
    artist: clean(b.artist, 80),
    usage: USAGES[b.usage] ? b.usage : '',
    message: clean(b.message, 1000),
    status: 'new',
    history: [],
  };

  // Lien réutilisable encore valide ? (défini depuis l'admin ou dans config/beats.json)
  const db = await store.read();
  const now = Date.now();
  const saved = db.links[beat.slug];
  let autoLink = null;
  if (saved && new Date(saved.expiresAt).getTime() > now) autoLink = saved.url;
  else if (beat.deliveryLink && (!beat.deliveryLinkExpires || new Date(beat.deliveryLinkExpires).getTime() > now)) autoLink = beat.deliveryLink;

  if (autoLink) {
    record.status = 'link_sent';
    record.history.push({ at: record.createdAt, action: 'link_sent', url: autoLink, auto: true });
  }
  await store.update((d) => {
    d.requests.unshift(record);
  });

  // Les e-mails partent après la réponse pour que le formulaire reste rapide.
  res.json({ ok: true, autoSent: !!autoLink });

  const jobs = [];
  if (config.producerEmail) jobs.push(sendMail({ to: config.producerEmail, ...producerNotification(record, { autoSent: !!autoLink }) }));
  jobs.push(sendMail({ to: email, ...(autoLink ? clientLink(record, autoLink) : clientAck(record)) }));
  for (const r of await Promise.allSettled(jobs)) {
    if (r.status === 'rejected') console.error('[mail] échec :', r.reason?.message || r.reason);
  }
}));

// ----------------------------------------------------------------------------
// Mix & mastering : demande (devis + pistes), le paiement se cale ensuite par e-mail
// ----------------------------------------------------------------------------
app.post('/api/studio', wrap(async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true });
  const email = clean(b.email, 160).toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
  if (!b.consent) return res.status(400).json({ error: 'Merci de cocher la case de consentement.' });
  const filesLink = clean(b.filesLink, 500);
  if (filesLink && !/^https?:\/\/\S+$/i.test(filesLink)) return res.status(400).json({ error: 'Le lien vers tes pistes doit commencer par https://' });
  const beat = b.beat ? await findBeat(clean(b.beat, 120)) : null; // les prods vendues en exclu comptent aussi
  const price = studioPrice(site.studio, b.offer, !!beat);
  if (!price) return res.status(400).json({ error: 'Choisis une formule.' });
  if (rateLimited(req.ip, 'studio', 6)) return res.status(429).json({ error: 'Trop de demandes, réessaie dans une heure.' });

  const record = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    offer: price.offer.id,
    offerName: price.offer.name,
    base: price.base,
    pct: price.pct,
    total: price.total,
    beat: beat?.slug || null,
    beatTitle: beat?.title || '',
    email,
    name: clean(b.name, 80),
    artist: clean(b.artist, 80),
    filesLink,
    message: clean(b.message, 1500),
    status: 'new',
  };
  await store.update((d) => {
    d.studio.unshift(record);
  });
  res.json({ ok: true, total: record.total });

  const jobs = [sendMail({ to: email, ...clientStudioAck(record) })];
  if (config.producerEmail) jobs.push(sendMail({ to: config.producerEmail, ...producerStudio(record) }));
  for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') console.error('[mail] échec :', r.reason?.message || r.reason);
}));

// ----------------------------------------------------------------------------
// Paiement en ligne (Stripe Checkout)
// ----------------------------------------------------------------------------
const originOf = (req) => (process.env.VERCEL ? config.siteUrl : `${req.protocol}://${req.get('host')}`);

app.post('/api/checkout', wrap(async (req, res) => {
  if (!paymentsEnabled()) return res.status(503).json({ error: 'Le paiement en ligne n\'est pas encore activé.' });
  const b = req.body || {};
  const name = clean(b.name, 80);
  const artist = clean(b.artist, 80);
  const email = clean(b.email, 160).toLowerCase();
  if (name.length < 3) return res.status(400).json({ error: 'Indique ton nom complet (il figure sur le contrat).' });
  if (email && !EMAIL_RE.test(email)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
  if (!b.acceptContract || !b.waiveWithdrawal) return res.status(400).json({ error: 'Coche les deux cases pour continuer.' });
  if (rateLimited(req.ip, 'checkout', 20)) return res.status(429).json({ error: 'Trop de tentatives, réessaie dans une heure.' });
  const items = Array.isArray(b.items) ? b.items : [{ beat: b.beat, license: b.license }];
  res.json(await createCheckout({ items, name, artist, email }, originOf(req)));
}));

// Aperçu du panier : prix à jour, offre appliquée, prods plus disponibles signalées.
app.post('/api/cart', wrap(async (req, res) => {
  const out = [];
  for (const it of (Array.isArray(req.body?.items) ? req.body.items : []).slice(0, MAX_ITEMS)) {
    const beat = await findBeat(clean(it?.beat, 120));
    out.push({ beat: clean(it?.beat, 120), available: !!beat && !beat.sold });
  }
  const ok = (req.body?.items || []).filter((it, i) => out[i]?.available);
  const cart = ok.length ? await priceCart(ok) : { items: [], subtotal: 0, discount: 0, total: 0 };
  res.json({
    unavailable: out.filter((o) => !o.available).map((o) => o.beat),
    items: cart.items.map((it) => ({ beat: it.beat.slug, license: it.license.id, price: it.price, pay: it.pay, free: it.free })),
    subtotal: cart.subtotal, discount: cart.discount, total: cart.total,
  });
}));

// Page /merci : confirme la commande même si le webhook n'est pas encore arrivé.
app.get('/api/checkout/session', wrap(async (req, res) => {
  const id = clean(req.query.id, 200);
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return res.status(400).json({ error: 'Session invalide.' });
  const orders = await fulfill(id);
  if (!orders) return res.json({ pending: true });
  res.json({ orders: orders.map((o) => ({ id: o.id, key: o.key, beat: o.beat, beatTitle: o.beatTitle, licenseName: o.licenseName, amount: o.amount, free: o.free, email: o.buyer.email })) });
}));

async function orderByKey(id, key) {
  const o = (await store.read()).orders.find((x) => x.id === String(id));
  const ok = o && typeof key === 'string' && key.length === o.key.length && timingSafeEqual(Buffer.from(key), Buffer.from(o.key));
  return ok ? o : null;
}

app.get('/api/orders/:id', wrap(async (req, res) => {
  const o = await orderByKey(req.params.id, req.query.k);
  if (!o) return res.status(404).json({ error: 'Commande introuvable.' });
  res.set('Cache-Control', 'private, no-store').json(publicOrder(o));
}));

// ----------------------------------------------------------------------------
// Offres d'exclu : le rappeur propose un prix (minimum = prix de l'exclu), tu réponds depuis l'admin
// ----------------------------------------------------------------------------
const OFFER_DAYS = 7; // validité du lien de paiement après acceptation
const excluLicense = () => licenses.licenses.find((l) => l.exclusive && l.offer);
const publicOffer = (o) => ({
  id: o.id, beat: o.beat, beatTitle: o.beatTitle, amount: o.amount, acceptedAmount: o.acceptedAmount || null,
  status: o.status === 'accepted' && new Date(o.expiresAt).getTime() < Date.now() ? 'expired' : o.status,
  expiresAt: o.expiresAt || null, name: o.name, artist: o.artist, createdAt: o.createdAt,
});
async function offerByKey(id, key) {
  const o = (await store.read()).offers.find((x) => x.id === String(id));
  const ok = o && typeof key === 'string' && key.length === o.key.length && timingSafeEqual(Buffer.from(key), Buffer.from(o.key));
  return ok ? o : null;
}

app.post('/api/offers', wrap(async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true }); // honeypot
  const lic = excluLicense();
  if (!lic || !paymentsEnabled()) return res.status(503).json({ error: 'Les offres d\'exclu ne sont pas ouvertes pour le moment.' });
  const email = clean(b.email, 160).toLowerCase();
  const name = clean(b.name, 80);
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
  if (name.length < 3) return res.status(400).json({ error: 'Indique ton nom complet (il figurera sur le contrat).' });
  if (!b.consent) return res.status(400).json({ error: 'Merci de cocher la case de consentement.' });
  const beat = await findBeat(clean(b.beat, 120));
  if (!beat || beat.sold) return res.status(404).json({ error: 'Cette prod n\'est plus disponible.' });
  const min = priceFor(lic, beat);
  const amount = Math.round(Number(String(b.amount).replace(',', '.')));
  if (!Number.isFinite(amount) || amount < min) return res.status(400).json({ error: `L'offre minimum pour cette exclu est de ${min} €.` });
  if (amount > 100000) return res.status(400).json({ error: 'Montant trop élevé : contacte-moi directement.' });
  if (rateLimited(req.ip, 'offer', 6)) return res.status(429).json({ error: 'Trop d\'offres envoyées, réessaie dans une heure.' });

  const offer = {
    id: randomUUID().slice(0, 8).toUpperCase(),
    key: randomBytes(16).toString('hex'),
    createdAt: new Date().toISOString(),
    beat: beat.slug,
    beatTitle: beat.title,
    amount,
    email,
    name,
    artist: clean(b.artist, 80),
    message: clean(b.message, 1000),
    status: 'new',
    history: [],
  };
  await store.update((d) => { d.offers.unshift(offer); });
  res.json({ ok: true, amount });

  const jobs = [sendMail({ to: email, ...clientOfferAck(offer) })];
  if (config.producerEmail) jobs.push(sendMail({ to: config.producerEmail, ...producerOffer(offer) }));
  for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') console.error('[mail] échec :', r.reason?.message || r.reason);
}));

app.get('/api/offers/:id', wrap(async (req, res) => {
  const o = await offerByKey(req.params.id, req.query.k);
  if (!o) return res.status(404).json({ error: 'Offre introuvable.' });
  const beat = await findBeat(o.beat);
  res.set('Cache-Control', 'private, no-store').json({ ...publicOffer(o), available: !!beat && !beat.sold, license: excluLicense() || null });
}));

app.post('/api/offers/:id/pay', wrap(async (req, res) => {
  if (!paymentsEnabled()) return res.status(503).json({ error: 'Le paiement en ligne n\'est pas encore activé.' });
  const o = await offerByKey(req.params.id, req.body?.k);
  if (!o) return res.status(404).json({ error: 'Offre introuvable.' });
  const st = publicOffer(o).status;
  if (st === 'paid') return res.status(409).json({ error: 'Cette offre est déjà payée.' });
  if (st === 'expired') return res.status(410).json({ error: 'Le lien de paiement a expiré : refais une offre ou réponds à l\'e-mail.' });
  if (st !== 'accepted') return res.status(409).json({ error: 'Cette offre n\'a pas (encore) été acceptée.' });
  if (!req.body?.acceptContract || !req.body?.waiveWithdrawal) return res.status(400).json({ error: 'Coche les deux cases pour continuer.' });
  res.json(await createOfferCheckout(o, originOf(req)));
}));

// ----------------------------------------------------------------------------
// Compte client : favoris + achats (connexion par lien e-mail)
// ----------------------------------------------------------------------------
app.post('/api/auth/link', wrap(async (req, res) => {
  if (!authReady()) return res.status(503).json({ error: 'Les comptes ne sont pas encore activés.' });
  if (process.env.VERCEL && !mailReady) return res.status(503).json({ error: 'Connexion indisponible pour le moment (e-mails non configurés).' });
  const email = clean(req.body?.email, 160).toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
  if (rateLimited(req.ip, 'login', 8)) return res.status(429).json({ error: 'Trop de demandes, réessaie dans une heure.' });
  const next = /^\/[a-z0-9/_-]*$/i.test(req.body?.next || '') ? req.body.next : '/compte';
  const url = `${originOf(req)}/connexion?t=${encodeURIComponent(loginToken(email))}&next=${encodeURIComponent(next)}`;
  await sendMail({ to: email, ...loginLink(url) });
  res.json({ ok: true });
}));

app.post('/api/auth/verify', wrap(async (req, res) => {
  const email = emailFromLogin(req.body?.t);
  if (!email) return res.status(400).json({ error: 'Lien expiré ou invalide. Redemande un lien.' });
  const favorites = (Array.isArray(req.body?.favorites) ? req.body.favorites : []).map((f) => clean(f, 120)).filter(Boolean);
  await store.update((d) => {
    const u = (d.users[email] ||= { email, favorites: [], createdAt: new Date().toISOString() });
    u.favorites = [...new Set([...u.favorites, ...favorites])].slice(0, 500); // fusionne les favoris faits sans compte
    u.lastLoginAt = new Date().toISOString();
  });
  res.json({ token: sessionToken(email), email });
}));

app.get('/api/me', requireUser, wrap(async (req, res) => {
  const db = await store.read();
  const u = db.users[req.userEmail] || { favorites: [] };
  const orders = db.orders
    .filter((o) => o.buyer.email === req.userEmail)
    .map((o) => ({ id: o.id, key: o.key, createdAt: o.createdAt, beat: o.beat, beatTitle: o.beatTitle, licenseName: o.licenseName, amount: o.amount, status: o.status }));
  res.set('Cache-Control', 'private, no-store').json({ email: req.userEmail, favorites: u.favorites, orders });
}));

app.put('/api/me/favorites', requireUser, wrap(async (req, res) => {
  const list = (Array.isArray(req.body?.favorites) ? req.body.favorites : []).map((f) => clean(f, 120)).filter(Boolean);
  const favorites = [...new Set(list)].slice(0, 500);
  await store.update((d) => {
    const u = (d.users[req.userEmail] ||= { email: req.userEmail, favorites: [], createdAt: new Date().toISOString() });
    u.favorites = favorites;
  });
  res.json({ favorites });
}));

// ----------------------------------------------------------------------------
// Admin (mot de passe : ADMIN_PASSWORD)
// ----------------------------------------------------------------------------
const digest = (s) => createHash('sha256').update(String(s)).digest();
function requireAdmin(req, res, next) {
  if (!config.adminPassword) return res.status(503).json({ error: 'ADMIN_PASSWORD n\'est pas défini sur le serveur.' });
  const token = (req.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token || !timingSafeEqual(digest(token), digest(config.adminPassword))) return res.status(401).json({ error: 'Mot de passe incorrect.' });
  next();
}
const admin = express.Router();
admin.use(requireAdmin);

admin.get('/status', (req, res) => {
  res.json({ mailReady, beatsSource, storageBackend, producerEmail: !!config.producerEmail, paymentInfo: config.paymentInfo, site, contractLegal, payments: paymentsEnabled(), stripeWebhook: !!config.stripe.webhookSecret, accounts: authReady() });
});

admin.get('/requests', wrap(async (req, res) => {
  const db = await store.read();
  res.json({ requests: db.requests, links: db.links });
}));

admin.get('/beats', wrap(async (req, res) => {
  const beats = await getBeats({ includeSold: true });
  res.json(beats.map((b) => ({ ...publicBeat(b), sold: b.sold, auto: b.auto, edited: b.edited, file: decodeURIComponent(String(b.audioRef || '').split(/[\\/]/).pop().split('?')[0]) })));
}));

// Corrections d'une prod depuis l'admin : titre, collabs, styles, ambiances.
// Champ absent ou null = valeur automatique (nom du fichier / BeatPilot). L'adresse /prod/… ne change pas.
admin.put('/beats/:slug/edit', wrap(async (req, res) => {
  const slug = String(req.params.slug);
  if (!(await findBeat(slug))) return res.status(404).json({ error: 'Prod introuvable.' });
  const b = req.body || {};
  const edit = {};
  const title = typeof b.title === 'string' ? b.title.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  if (title) edit.title = title.toUpperCase();
  const list = (v, fn = (x) => x) => (Array.isArray(v) ? cleanList(v.map(fn), 12) : null);
  const collabs = list(b.collabs);
  if (collabs) edit.collabs = collabs;
  const tags = list(b.tags, (t) => String(t).toUpperCase());
  if (tags) edit.tags = tags;
  const moods = list(b.moods, (m) => String(m).toLowerCase());
  if (moods) edit.moods = moods;
  await store.update((d) => {
    if (Object.keys(edit).length) d.beatEdits[slug] = edit;
    else delete d.beatEdits[slug];
  });
  invalidateBeats();
  res.json({ ok: true, edit });
}));

// ---- Publication depuis BeatPilot (stockage Vercel Blob) ----
// Nom de fichier simple : pas de dossier, MP3 ou image de cover.
const FILE_TYPES = { mp3: 'audio/mpeg', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
function beatFile(name) {
  const raw = String(name || '').trim();
  const dot = raw.lastIndexOf('.');
  const ext = dot > 0 ? raw.slice(dot + 1).toLowerCase() : '';
  const type = FILE_TYPES[ext];
  // On nettoie plutôt que refuser : caractères interdits, points en tête, longueur.
  const stem = raw.slice(0, dot > 0 ? dot : raw.length)
    // Le stockage n'accepte que l'ASCII : tonalité F#m → « Fsm » (relu F#m), accents retirés (É → E)
    .replace(/(^|_)\s*([A-G])\s*[#♯]\s*(m|min|maj)?\s*(?=_|$)/gi, '$1$2s$3')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[œŒæÆ]/g, (c) => ({ 'œ': 'oe', 'Œ': 'OE', 'æ': 'ae', 'Æ': 'AE' })[c])
    .replace(/[^\x20-\x7e]+/g, ' ')
    .replace(/[\\/#?%]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '')
    .trim()
    .slice(0, 180)
    .trim();
  const fileName = `${stem}.${ext}`;
  if (!type || !stem) {
    const err = new Error(`Nom de fichier refusé : « ${raw.slice(0, 120)} » (il faut un .mp3 ou une image).`);
    err.status = 400;
    throw err;
  }
  return { pathname: BEATS_PREFIX + fileName, type };
}
function requireBlob(res) {
  if (beatsSource === 'blob') return true;
  res.status(409).json({ error: 'Le stockage Vercel Blob n\'est pas connecté au site (Vercel → Storage).' });
  return false;
}

// 1. BeatPilot demande une URL d'envoi direct, 2. envoie le fichier, 3. appelle /beats/refresh.
admin.post('/beats/upload-url', wrap(async (req, res) => {
  if (!requireBlob(res)) return;
  const { pathname, type } = beatFile(req.body.fileName);
  res.json({ pathname, ...(await presignedUpload(pathname, type)) });
}));

admin.post('/beats/refresh', (req, res) => {
  invalidateBeats();
  res.json({ ok: true });
});

// Mots-clés d'une ou plusieurs prods (BeatPilot) : styles, ambiances, instruments, mots libres.
// { fileName, genres, moods, instruments, keywords } ou { items: [...] }
admin.put('/beats/meta', wrap(async (req, res) => {
  const items = (Array.isArray(req.body?.items) ? req.body.items : [req.body]).slice(0, 500);
  const clean = items
    .filter((it) => typeof it?.fileName === 'string' && it.fileName.trim())
    .map((it) => ({
      slug: parseBeatFilename(it.fileName.slice(0, 200)).slug,
      genres: cleanList(it.genres),
      moods: cleanList(it.moods),
      instruments: cleanList(it.instruments),
      keywords: cleanList(it.keywords, 30),
    }))
    .filter((it) => it.slug);
  if (!clean.length) return res.status(400).json({ error: 'Aucune prod reconnue (fileName manquant).' });
  await store.update((d) => {
    for (const { slug, ...meta } of clean) d.beatMeta[slug] = { ...meta, updatedAt: new Date().toISOString() };
  });
  invalidateBeats();
  res.json({ ok: true, updated: clean.length });
}));

admin.delete('/beats/file', wrap(async (req, res) => {
  if (!requireBlob(res)) return;
  const { pathname } = beatFile(req.query.name);
  await deleteBlob(pathname);
  const { slug, legacySlug } = parseBeatFilename(String(req.query.name));
  await store.update((d) => { for (const k of [slug, legacySlug]) { delete d.beatMeta[k]; delete d.beatEdits[k]; } }).catch(() => undefined);
  invalidateBeats();
  res.json({ ok: true });
}));

async function withRequest(id) {
  const db = await store.read();
  const r = db.requests.find((x) => x.id === id);
  if (!r) {
    const err = new Error('Demande introuvable.');
    err.status = 404;
    throw err;
  }
  return r;
}

admin.post('/requests/:id/send-link', wrap(async (req, res) => {
  const r = await withRequest(req.params.id);
  const url = clean(req.body.url, 500);
  if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: 'Colle un lien qui commence par https://' });
  await sendMail({ to: r.email, ...clientLink(r, url) });
  const reuseDays = Number(req.body.reuseDays) || 0;
  await store.update((d) => {
    const x = d.requests.find((y) => y.id === r.id);
    x.status = x.status === 'offers_sent' ? x.status : 'link_sent';
    x.history.push({ at: new Date().toISOString(), action: 'link_sent', url });
    if (reuseDays > 0) d.links[r.beat] = { url, expiresAt: new Date(Date.now() + reuseDays * 86400_000).toISOString() };
  });
  res.json({ ok: true });
}));

admin.post('/requests/:id/send-offers', wrap(async (req, res) => {
  const r = await withRequest(req.params.id);
  const beat = await findBeat(r.beat);
  await sendMail({ to: r.email, ...clientOffers(r, beat, { message: clean(req.body.message, 2000), exclusivePrice: Number(req.body.exclusivePrice) || null }) });
  await store.update((d) => {
    const x = d.requests.find((y) => y.id === r.id);
    x.status = 'offers_sent';
    x.history.push({ at: new Date().toISOString(), action: 'offers_sent' });
  });
  res.json({ ok: true });
}));

const STATUSES = ['new', 'link_sent', 'offers_sent', 'sold', 'closed'];
admin.post('/requests/:id/status', wrap(async (req, res) => {
  const r = await withRequest(req.params.id);
  if (!STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Statut inconnu.' });
  await store.update((d) => {
    const x = d.requests.find((y) => y.id === r.id);
    x.status = req.body.status;
    if (req.body.license) x.license = clean(req.body.license, 40);
    x.history.push({ at: new Date().toISOString(), action: `status:${req.body.status}` });
  });
  res.json({ ok: true });
}));

// ---- Ventes en ligne ----
admin.post('/mail-test', wrap(async (req, res) => {
  const to = config.producerEmail || config.smtp.user;
  await testMail(to);
  res.json({ ok: true, to: to.replace(/^(.).*(@.*)$/, '$1…$2') });
}));

admin.get('/studio', wrap(async (req, res) => {
  res.json((await store.read()).studio);
}));

admin.put('/studio/:id', wrap(async (req, res) => {
  const status = ['new', 'in_progress', 'done', 'cancelled'].includes(req.body?.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: 'Statut inconnu.' });
  const r = await store.update((d) => {
    const x = d.studio.find((s) => s.id === req.params.id);
    if (x) x.status = status;
    return x;
  });
  if (!r) return res.status(404).json({ error: 'Demande introuvable.' });
  res.json(r);
}));

admin.get('/orders', wrap(async (req, res) => {
  const db = await store.read();
  res.json({ orders: db.orders, sold: db.sold });
}));

async function withOrder(id) {
  const o = (await store.read()).orders.find((x) => x.id === id);
  if (!o) throw Object.assign(new Error('Commande introuvable.'), { status: 404 });
  return o;
}

// Une commande = toutes les licences d'un même paiement : un seul lien pour tout le panier.
const groupOf = (db, o) => db.orders.filter((x) => x.sessionId === o.sessionId).reverse();

admin.post('/orders/:id/deliver', wrap(async (req, res) => {
  const o = await withOrder(req.params.id);
  const url = clean(req.body.url, 500);
  if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: 'Colle un lien qui commence par https://' });
  if (!o.buyer.email) return res.status(400).json({ error: 'Pas d\'e-mail client sur cette commande.' });
  const group = groupOf(await store.read(), o).filter((x) => x.status !== 'refunded');
  await sendMail({ to: o.buyer.email, ...clientDelivery(group, url) });
  const ids = new Set(group.map((x) => x.id));
  await store.update((d) => {
    for (const x of d.orders.filter((y) => ids.has(y.id))) {
      x.status = 'delivered';
      x.history.push({ at: new Date().toISOString(), action: 'delivered', url });
    }
  });
  res.json({ ok: true });
}));

admin.get('/offers', wrap(async (req, res) => {
  const db = await store.read();
  res.json({ offers: db.offers.map((o) => ({ ...publicOffer(o), email: o.email, message: o.message, history: o.history, order: o.order || null, key: o.key })) });
}));

async function updateOffer(id, fn) {
  let out = null;
  await store.update((d) => {
    const o = d.offers.find((x) => x.id === id);
    if (o) out = fn(o) || o;
  });
  return out;
}

// Accepter (au prix proposé) ou contre-proposer (autre montant) : le rappeur reçoit le lien de paiement.
admin.post('/offers/:id/accept', wrap(async (req, res) => {
  const amount = req.body?.amount == null || req.body.amount === '' ? null : Math.round(Number(req.body.amount));
  if (amount !== null && (!Number.isFinite(amount) || amount < 1 || amount > 100000)) return res.status(400).json({ error: 'Montant invalide.' });
  const message = clean(req.body?.message, 2000);
  const now = new Date();
  let err = null;
  const o = await updateOffer(req.params.id, (x) => {
    if (['paid', 'closed'].includes(x.status)) { err = 'Offre déjà payée ou prod vendue.'; return; }
    x.acceptedAmount = amount ?? x.amount;
    x.status = 'accepted';
    x.expiresAt = new Date(now.getTime() + OFFER_DAYS * 864e5).toISOString();
    x.history.push({ at: now.toISOString(), action: x.acceptedAmount === x.amount ? 'accepted' : 'counter', amount: x.acceptedAmount });
  });
  if (!o) return res.status(404).json({ error: 'Offre introuvable.' });
  if (err) return res.status(409).json({ error: err });
  await sendMail({ to: o.email, ...clientOfferAccepted(o, message) });
  res.json({ ok: true });
}));

admin.post('/offers/:id/refuse', wrap(async (req, res) => {
  const message = clean(req.body?.message, 2000);
  let err = null;
  const o = await updateOffer(req.params.id, (x) => {
    if (x.status === 'paid') { err = 'Offre déjà payée.'; return; }
    x.status = 'refused';
    x.history.push({ at: new Date().toISOString(), action: 'refused' });
  });
  if (!o) return res.status(404).json({ error: 'Offre introuvable.' });
  if (err) return res.status(409).json({ error: err });
  if (req.body?.notify !== false) await sendMail({ to: o.email, ...clientOfferRefused(o, message) });
  res.json({ ok: true });
}));

const ORDER_STATUSES = ['paid', 'delivered', 'refunded'];
admin.post('/orders/:id/status', wrap(async (req, res) => {
  const o = await withOrder(req.params.id);
  if (!ORDER_STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Statut inconnu.' });
  await store.update((d) => {
    const x = d.orders.find((y) => y.id === o.id);
    x.status = req.body.status;
    x.history.push({ at: new Date().toISOString(), action: `status:${req.body.status}` });
    // Exclu remboursée : la prod revient au catalogue
    if (req.body.status === 'refunded' && d.sold[x.beat]?.order === x.id) delete d.sold[x.beat];
  });
  invalidateBeats();
  res.json({ ok: true });
}));

admin.delete('/links/:slug', wrap(async (req, res) => {
  await store.update((d) => {
    delete d.links[req.params.slug];
  });
  res.json({ ok: true });
}));

admin.post('/refresh', (req, res) => {
  invalidateBeats();
  res.json({ ok: true });
});

app.use('/api/admin', admin);
app.use('/api', (req, res) => res.status(404).json({ error: 'Route inconnue.' }));

// ----------------------------------------------------------------------------
// Page d'une prod : le HTML reçoit titre, description et image pour les aperçus (Insta, WhatsApp, Google…)
// ----------------------------------------------------------------------------
let shell = null;
async function htmlShell(req) {
  const local = path.join(ROOT, 'frontend', 'dist', 'index.html');
  if (existsSync(local)) return readFileSync(local, 'utf8');
  // Sur Vercel, index.html est servi par le CDN, pas inclus dans la fonction : on le relit par HTTP (cache 5 min).
  if (shell && Date.now() - shell.at < 300_000) return shell.html;
  const r = await fetch(`${originOf(req)}/index.html`);
  if (!r.ok) throw new Error(`index.html : ${r.status}`);
  shell = { html: await r.text(), at: Date.now() };
  return shell.html;
}

app.get('/prod/:slug', wrap(async (req, res, next) => {
  let html;
  try {
    html = await htmlShell(req);
  } catch (err) {
    console.error('[prod page]', err.message);
    return next();
  }
  const beat = await findBeat(req.params.slug);
  if (beat && !beat.sold) {
    const origin = originOf(req);
    const url = `${origin}/prod/${beat.slug}`;
    const lic = licenses.licenses.filter(buyable);
    const from = lic.length ? Math.min(...lic.map((l) => priceFor(l, beat))) : null;
    const title = `${beat.title} · ${site.producerName || 'Prods'}`;
    const facts = [beat.bpm && `${beat.bpm} BPM`, beat.key, ...(beat.tags || []).slice(0, 3)].filter(Boolean).join(' · ');
    const desc = `Écoute « ${beat.title} »${facts ? ` (${facts})` : ''}. Licences WAV${from && site.showPricesOnSite ? ` dès ${from} €` : ''}, exclu possible.`;
    const image = beat.coverRef ? `${origin}/api/cover/${beat.slug}` : null;
    const ld = {
      '@context': 'https://schema.org',
      '@type': 'MusicRecording',
      name: beat.title,
      url,
      byArtist: { '@type': 'MusicGroup', name: site.producerName },
      ...(image ? { image } : {}),
      ...(from && site.showPricesOnSite ? { offers: { '@type': 'Offer', price: from, priceCurrency: 'EUR', availability: 'https://schema.org/InStock', url } } : {}),
    };
    const meta = [
      `<title>${esc(title)}</title>`,
      `<meta name="description" content="${esc(desc)}" />`,
      `<link rel="canonical" href="${esc(url)}" />`,
      `<meta property="og:type" content="music.song" />`,
      `<meta property="og:title" content="${esc(title)}" />`,
      `<meta property="og:description" content="${esc(desc)}" />`,
      `<meta property="og:url" content="${esc(url)}" />`,
      image && `<meta property="og:image" content="${esc(image)}" />`,
      `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
      `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
    ].filter(Boolean).join('\n    ');
    html = html.replace(/<title>[^<]*<\/title>/, '').replace(/<meta name="description"[^>]*>/, '').replace('</head>', () => `    ${meta}\n  </head>`);
  }
  res.set('Cache-Control', 'public, max-age=0, s-maxage=300').type('html').send(html);
}));

// ----------------------------------------------------------------------------
// Front (React compilé dans frontend/dist)
// ----------------------------------------------------------------------------
const dist = path.join(ROOT, 'frontend', 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
} else {
  app.get('/', (req, res) => res.send('API OK. Lance « npm run build » pour compiler le site.'));
}

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return res.end();
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Erreur serveur.' });
});

export default app;

// Sur Vercel, l'app est appelée par la fonction api/index.js : pas de serveur à lancer.
if (!process.env.VERCEL) {
  app.listen(config.port, () => {
    console.log(`Beatstore sur ${config.siteUrl}  (prods : ${beatsSource}, données : ${storageBackend}, mail : ${mailReady ? 'SMTP' : 'console'})`);
  });
}
