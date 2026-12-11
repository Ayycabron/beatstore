// Paiement en ligne (Stripe Checkout) : le client choisit sa licence, paie sur la page Stripe,
// puis la commande est enregistrée avec un contrat à son nom. Le WAV est envoyé depuis /admin.
import Stripe from 'stripe';
import { randomBytes, randomUUID } from 'node:crypto';
import { config, site, licenses, hasStripe, contractLegal } from './config.js';
import { findBeat, invalidateBeats } from './beats.js';
import * as store from './store.js';
import { sendMail } from './mailer.js';
import { producerSale, clientReceipt } from './emails.js';
import { applyOffer, offerLabel } from '../shared/offer.js';
import { creditFor } from '../shared/collabs.js';

let client = null;
export function stripe() {
  if (!hasStripe) {
    const err = new Error('Le paiement en ligne n\'est pas encore activé.');
    err.status = 503;
    throw err;
  }
  if (!client) {
    const opts = { maxNetworkRetries: 2 };
    if (config.stripe.apiBase) {
      const u = new URL(config.stripe.apiBase);
      Object.assign(opts, { host: u.hostname, port: Number(u.port) || undefined, protocol: u.protocol.replace(':', '') });
    }
    client = new Stripe(config.stripe.secretKey, opts);
  }
  return client;
}

const fail = (status, message) => Object.assign(new Error(message), { status });

/** Licences vendables au panier : toutes sauf la synchro (sur devis) et l'exclu (sur offre). */
export const buyable = (l) => !l.sync && !l.offer && l.price;

/** Prix d'une licence pour une prod (l'exclu suit le prix réglé pour la prod). */
export function priceFor(license, beat) {
  if (license.exclusive) {
    const p = Number(beat.exclusivePrice) || license.price;
    // Sur offre : c'est le minimum accepté
    return license.offer ? Math.max(p, license.price) : Math.min(Math.max(p, license.price), license.priceMax || p);
  }
  return license.price;
}

export const MAX_ITEMS = 10;

/** Panier → lignes avec prix (une licence par prod), offre appliquée. Utilisé par le paiement et l'aperçu. */
export async function priceCart(rawItems) {
  const list = Array.isArray(rawItems) ? rawItems.slice(0, MAX_ITEMS + 1) : [];
  if (!list.length) throw fail(400, 'Ton panier est vide.');
  if (list.length > MAX_ITEMS) throw fail(400, `${MAX_ITEMS} prods maximum par commande.`);
  const seen = new Set();
  const lines = [];
  for (const it of list) {
    const slug = String(it?.beat || '').slice(0, 120);
    if (seen.has(slug)) continue; // une seule licence par prod
    seen.add(slug);
    const beat = await findBeat(slug);
    if (!beat || beat.sold) throw fail(409, `« ${beat?.title || slug} » n'est plus disponible : retire-la du panier.`);
    const license = licenses.licenses.find((l) => l.id === it?.license);
    if (!license || !buyable(license)) throw fail(400, 'Licence indisponible à l\'achat en ligne.');
    lines.push({ beat, license, price: priceFor(license, beat), exclusive: !!license.exclusive });
  }
  return applyOffer(lines, site.offer);
}

// Métadonnées Stripe : 500 caractères max par valeur → le panier est découpé en plusieurs clés.
const packItems = (items) => {
  const chunks = [];
  let cur = '';
  for (const it of items) {
    const part = `${it.beat.slug}|${it.license.id}|${it.pay}`;
    if (cur && cur.length + part.length + 1 > 490) { chunks.push(cur); cur = ''; }
    cur = cur ? `${cur},${part}` : part;
  }
  if (cur) chunks.push(cur);
  return Object.fromEntries(chunks.map((c, i) => [`items_${i}`, c]));
};
const unpackItems = (m) => {
  const keys = Object.keys(m).filter((k) => /^items_\d+$/.test(k)).sort((a, b) => a.slice(6) - b.slice(6));
  if (!keys.length) return m.beat ? [{ slug: m.beat, license: m.license, pay: null }] : []; // ancien format : 1 prod
  return keys.flatMap((k) => m[k].split(',')).map((p) => {
    const [slug, license, pay] = p.split('|');
    return { slug, license, pay: Number(pay) };
  });
};

export async function createCheckout({ items, name, artist, email }, origin) {
  const cart = await priceCart(items);
  if (cart.total <= 0) throw fail(400, 'Total nul : ajoute une licence payante.');
  const n = cart.items.length;
  const session = await stripe().checkout.sessions.create({
    mode: 'payment',
    locale: 'fr',
    billing_address_collection: 'required',
    allow_promotion_codes: true, // codes promo créés dans Stripe → Produits → Coupons
    ...(email ? { customer_email: email } : {}),
    line_items: cart.items.map((it) => ({
      quantity: 1,
      price_data: {
        currency: 'eur',
        unit_amount: Math.round(it.pay * 100),
        product_data: {
          name: `« ${it.beat.title} » · Licence ${it.license.name}${it.free ? ' · OFFERTE' : ''}`,
          description: it.free
            ? `Offerte avec l'offre ${offerLabel(site.offer)} (prix normal ${it.price} €).`
            : it.license.exclusive ? 'Exclusivité : WAV + pistes, prod retirée du catalogue.' : `Fichier${it.license.limits.stems ? 's WAV + pistes' : ' WAV'}, contrat à ton nom.`,
        },
      },
    })),
    metadata: { name, artist, ...packItems(cart.items) },
    payment_intent_data: { description: n === 1 ? `${cart.items[0].beat.title} · ${cart.items[0].license.name}` : `${n} licences : ${cart.items.map((it) => it.beat.title).join(', ')}`.slice(0, 900) },
    custom_text: {
      submit: { message: `En payant, tu acceptes ${n > 1 ? 'les contrats' : 'le contrat'} de licence et tu demandes la livraison immédiate : tu renonces donc au droit de rétractation (art. L221-28 13° du Code de la consommation).` },
    },
    success_url: `${origin}/merci?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/?panier=1`,
  });
  return { url: session.url };
}

/** Paiement d'une offre d'exclu acceptée : une seule ligne, au prix accepté. */
export async function createOfferCheckout(offer, origin) {
  const license = licenses.licenses.find((l) => l.exclusive);
  const beat = await findBeat(offer.beat);
  if (!license || !beat || beat.sold) throw fail(409, 'Cette prod n\'est plus disponible en exclusivité.');
  const item = { beat, license, pay: offer.acceptedAmount };
  const session = await stripe().checkout.sessions.create({
    mode: 'payment',
    locale: 'fr',
    billing_address_collection: 'required',
    customer_email: offer.email,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'eur',
        unit_amount: Math.round(offer.acceptedAmount * 100),
        product_data: { name: `« ${beat.title} » · Licence ${license.name}`, description: 'Exclusivité : WAV + pistes, prod retirée du catalogue.' },
      },
    }],
    metadata: { name: offer.name, artist: offer.artist || '', offer: offer.id, ...packItems([item]) },
    payment_intent_data: { description: `${beat.title} · ${license.name} (offre ${offer.id})` },
    custom_text: {
      submit: { message: 'En payant, tu acceptes le contrat de licence exclusive et tu demandes la livraison immédiate : tu renonces donc au droit de rétractation (art. L221-28 13° du Code de la consommation).' },
    },
    success_url: `${origin}/merci?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/offre/${offer.id}?k=${offer.key}`,
  });
  return { url: session.url };
}

const fmtAddress = (a) => (a ? [a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.country].filter(Boolean).join(', ') : '');
const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Enregistre les commandes d'une session Stripe payée (appelé par le webhook ET par la page /merci).
 * Une commande (= un contrat) par prod du panier. Idempotent : les e-mails ne partent qu'une fois.
 */
export async function fulfill(sessionId) {
  const mine = (d) => d.orders.filter((o) => o.sessionId === sessionId).reverse();
  const existing = mine(await store.read());
  if (existing.length) return existing;

  const s = await stripe().checkout.sessions.retrieve(sessionId);
  if (s.payment_status !== 'paid') return null;
  const m = s.metadata || {};
  const wanted = unpackItems(m);
  if (!wanted.length) throw fail(400, 'Panier introuvable dans la session.');
  const details = s.customer_details || {};
  const createdAt = new Date((s.created || Date.now() / 1000) * 1000).toISOString();
  const total = (s.amount_total ?? 0) / 100;
  const email = (details.email || s.customer_email || '').toLowerCase();
  const address = fmtAddress(details.address);

  const lines = [];
  for (const w of wanted) {
    const license = licenses.licenses.find((l) => l.id === w.license);
    if (!license) throw fail(400, 'Licence inconnue dans la session.');
    const beat = await findBeat(w.slug);
    lines.push({ ...w, license, title: beat?.title || w.slug, collabs: beat?.collabs || [], pay: w.pay ?? total });
  }
  // Code promo Stripe éventuel : la remise est répartie au prorata sur les contrats
  const sum = lines.reduce((t, l) => t + l.pay, 0);
  const factor = sum > 0 ? total / sum : 0;
  let left = total;
  lines.forEach((l, i) => {
    l.amount = i === lines.length - 1 ? round2(left) : round2(l.pay * factor);
    left -= l.amount;
  });
  const freeNote = site.offer ? `offre « ${offerLabel(site.offer)} »` : 'offre commerciale';

  let created = false;
  const orders = await store.update((d) => {
    const dup = mine(d);
    if (dup.length) return dup;
    created = true;
    const date = new Date(createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    const made = lines.map((l) => {
      const o = {
        id: randomUUID().slice(0, 8).toUpperCase(),
        key: randomBytes(16).toString('hex'),
        sessionId,
        paymentIntent: typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id || null,
        createdAt,
        status: 'paid',
        beat: l.slug,
        beatTitle: l.title,
        licenseId: l.license.id,
        licenseName: l.license.name,
        collabs: l.collabs,
        amount: l.amount,
        free: l.pay === 0,
        cartSize: lines.length,
        buyer: { name: m.name || details.name || '', artist: m.artist || '', email, address },
        // Le contrat est figé au moment de la vente (une future modif des licences ne le change pas).
        contract: {
          license: l.license,
          fields: {
            beat: l.title,
            collabs: l.collabs,
            creditLine: creditFor(site.creditLine, l.collabs),
            date,
            price: l.amount,
            paymentMethod: l.pay === 0 ? freeNote : 'carte bancaire, paiement en ligne sécurisé (Stripe)',
            licenseeName: m.name || details.name || '',
            licenseeArtist: m.artist || '',
            licenseeAddress: address,
            licenseeEmail: email,
            producerEmail: config.producerEmail || '',
            // Exclu : licences non exclusives déjà vendues sur cette prod (hors remboursées)
            priorLicenses: String(d.orders.filter((x) => x.beat === l.slug && !x.contract?.license?.exclusive && x.status !== 'refunded').length),
            masterRoyalty: '0',
          },
        },
        history: [{ at: new Date().toISOString(), action: 'paid' }],
      };
      if (l.license.exclusive) {
        d.sold[l.slug] = { at: createdAt, order: o.id };
        // Offres d'exclu : celle-ci est payée, les autres sur la même prod sont closes
        for (const of of d.offers || []) {
          if (of.beat !== l.slug || ['paid', 'refused', 'closed'].includes(of.status)) continue;
          const mineOffer = of.id === m.offer;
          of.status = mineOffer ? 'paid' : 'closed';
          if (mineOffer) of.order = o.id;
          (of.history ||= []).push({ at: createdAt, action: mineOffer ? 'paid' : 'closed:sold', order: o.id });
        }
      }
      // La demande liée (même e-mail, même prod) passe en « vendue »
      const req = d.requests.find((r) => r.beat === l.slug && r.email === email && r.status !== 'sold');
      if (req) {
        req.status = 'sold';
        req.license = l.license.id;
        req.history.push({ at: createdAt, action: 'status:sold', order: o.id });
      }
      return o;
    });
    d.orders.unshift(...[...made].reverse());
    return made;
  });

  if (created) {
    if (orders.some((o) => o.licenseId === 'exclusive')) invalidateBeats();
    const jobs = [];
    if (email) jobs.push(sendMail({ to: email, ...clientReceipt(orders) }));
    if (config.producerEmail) jobs.push(sendMail({ to: config.producerEmail, ...producerSale(orders) }));
    for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') console.error('[mail] échec :', r.reason?.message || r.reason);
  }
  return orders;
}

/** Webhook Stripe : signature vérifiée si STRIPE_WEBHOOK_SECRET est défini, sinon l'événement est relu chez Stripe. */
export async function handleWebhook(req) {
  let event;
  const raw = Buffer.isBuffer(req.body) ? req.body : typeof req.body === 'string' ? Buffer.from(req.body) : null;
  if (config.stripe.webhookSecret && raw) {
    event = stripe().webhooks.constructEvent(raw, req.get('stripe-signature') || '', config.stripe.webhookSecret);
  } else {
    const parsed = raw ? JSON.parse(raw.toString('utf8')) : req.body;
    if (!parsed?.id) throw fail(400, 'Événement invalide.');
    event = await stripe().events.retrieve(parsed.id); // seule source fiable sans signature
  }
  if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
    await fulfill(event.data.object.id);
  }
  return event.type;
}

/** Commande vue par le client (lien secret), sans la clé ni l'ID de session. */
export function publicOrder(o) {
  const { key, sessionId, history, ...rest } = o;
  return {
    ...rest,
    legal: { ...contractLegal },
    producerName: site.producerName,
    creditLine: o.contract?.fields?.creditLine || site.creditLine,
  };
}

export const paymentsEnabled = () => hasStripe && !!site.showPricesOnSite;
