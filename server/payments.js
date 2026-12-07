// Paiement en ligne (Stripe Checkout) : le client choisit sa licence, paie sur la page Stripe,
// puis la commande est enregistrée avec un contrat à son nom. Le WAV est envoyé depuis /admin.
import Stripe from 'stripe';
import { randomBytes, randomUUID } from 'node:crypto';
import { config, site, licenses, hasStripe } from './config.js';
import { findBeat, invalidateBeats } from './beats.js';
import * as store from './store.js';
import { sendMail } from './mailer.js';
import { producerSale, clientReceipt } from './emails.js';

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

/** Licences vendables en ligne : toutes sauf la synchro (sur devis). */
export const buyable = (l) => !l.sync && l.price;

/** Prix d'une licence pour une prod (l'exclu suit le prix réglé pour la prod). */
export function priceFor(license, beat) {
  if (license.exclusive) {
    const p = Number(beat.exclusivePrice) || license.price;
    return Math.min(Math.max(p, license.price), license.priceMax || p);
  }
  return license.price;
}

export async function createCheckout({ beatSlug, licenseId, name, artist, email }, origin) {
  const beat = await findBeat(beatSlug);
  if (!beat || beat.sold) throw fail(404, 'Cette prod n\'est plus disponible.');
  const license = licenses.licenses.find((l) => l.id === licenseId);
  if (!license || !buyable(license)) throw fail(400, 'Licence indisponible à l\'achat en ligne.');
  const price = priceFor(license, beat);

  const session = await stripe().checkout.sessions.create({
    mode: 'payment',
    locale: 'fr',
    billing_address_collection: 'required',
    allow_promotion_codes: true, // codes promo créés dans Stripe → Produits → Coupons
    ...(email ? { customer_email: email } : {}),
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'eur',
        unit_amount: Math.round(price * 100),
        product_data: {
          name: `« ${beat.title} » · Licence ${license.name}`,
          description: license.exclusive ? 'Exclusivité : WAV + pistes, prod retirée du catalogue.' : `Fichier${license.limits.stems ? 's WAV + pistes' : ' WAV'}, contrat à ton nom.`,
        },
      },
    }],
    metadata: { beat: beat.slug, license: license.id, name, artist },
    payment_intent_data: { description: `${beat.title} · ${license.name}`, metadata: { beat: beat.slug, license: license.id } },
    custom_text: {
      submit: { message: 'En payant, tu acceptes le contrat de licence et tu demandes la livraison immédiate du fichier : tu renonces donc au droit de rétractation (art. L221-28 13° du Code de la consommation).' },
    },
    success_url: `${origin}/merci?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/prod/${beat.slug}`,
  });
  return { url: session.url };
}

const fmtAddress = (a) => (a ? [a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.country].filter(Boolean).join(', ') : '');

/**
 * Enregistre la commande d'une session Stripe payée (appelé par le webhook ET par la page /merci).
 * Idempotent : une session ne crée qu'une commande, les e-mails ne partent qu'une fois.
 */
export async function fulfill(sessionId) {
  const existing = (await store.read()).orders.find((o) => o.sessionId === sessionId);
  if (existing) return existing;

  const s = await stripe().checkout.sessions.retrieve(sessionId);
  if (s.payment_status !== 'paid') return null;
  const m = s.metadata || {};
  const license = licenses.licenses.find((l) => l.id === m.license);
  if (!license) throw fail(400, 'Licence inconnue dans la session.');
  const beat = await findBeat(m.beat);
  const details = s.customer_details || {};
  const createdAt = new Date((s.created || Date.now() / 1000) * 1000).toISOString();
  const amount = (s.amount_total ?? 0) / 100;

  let created = false;
  const order = await store.update((d) => {
    const dup = d.orders.find((o) => o.sessionId === sessionId);
    if (dup) return dup;
    created = true;
    const o = {
      id: randomUUID().slice(0, 8).toUpperCase(),
      key: randomBytes(16).toString('hex'),
      sessionId,
      paymentIntent: typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id || null,
      createdAt,
      status: 'paid',
      beat: m.beat,
      beatTitle: beat?.title || m.beat,
      licenseId: license.id,
      licenseName: license.name,
      amount,
      buyer: {
        name: m.name || details.name || '',
        artist: m.artist || '',
        email: (details.email || s.customer_email || '').toLowerCase(),
        address: fmtAddress(details.address),
      },
      // Le contrat est figé au moment de la vente (une future modif des licences ne le change pas).
      contract: {
        license,
        fields: {
          beat: beat?.title || m.beat,
          date: new Date(createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }),
          price: amount,
          paymentMethod: 'carte bancaire, paiement en ligne sécurisé (Stripe)',
          licenseeName: m.name || details.name || '',
          licenseeArtist: m.artist || '',
          licenseeAddress: fmtAddress(details.address),
          licenseeEmail: (details.email || '').toLowerCase(),
          producerEmail: config.producerEmail || '',
          priorLicenses: '0',
          masterRoyalty: '0',
        },
      },
      history: [{ at: new Date().toISOString(), action: 'paid' }],
    };
    d.orders.unshift(o);
    if (license.exclusive) d.sold[m.beat] = { at: createdAt, order: o.id };
    // La demande liée (même e-mail, même prod) passe en « vendue »
    const req = d.requests.find((r) => r.beat === m.beat && r.email === o.buyer.email && r.status !== 'sold');
    if (req) {
      req.status = 'sold';
      req.license = license.id;
      req.history.push({ at: o.createdAt, action: 'status:sold', order: o.id });
    }
    return o;
  });

  if (created) {
    if (license.exclusive) invalidateBeats();
    const jobs = [];
    if (order.buyer.email) jobs.push(sendMail({ to: order.buyer.email, ...clientReceipt(order) }));
    if (config.producerEmail) jobs.push(sendMail({ to: config.producerEmail, ...producerSale(order) }));
    for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') console.error('[mail] échec :', r.reason?.message || r.reason);
  }
  return order;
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
    legal: { ...site.legal },
    producerName: site.producerName,
    creditLine: site.creditLine,
  };
}

export const paymentsEnabled = () => hasStripe && !!site.showPricesOnSite;
