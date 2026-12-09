import { config, site, licenses } from './config.js';
import { limitLabel } from '../shared/contract.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const USAGES = {
  ecoute: 'Juste écouter / écrire dessus pour l\'instant',
  sortie: 'Sortir un son (streaming)',
  clip: 'Sortir un son avec un clip',
  exclu: 'Intéressé par l\'exclu',
  sync: 'Pub, vidéo, film, podcast (synchro)',
};

const ACCENT = '#8B3DFF';

function layout(inner) {
  return `<!doctype html><html><body style="margin:0;background:#f4f3f8;font-family:Arial,Helvetica,sans-serif;color:#17151f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:0;overflow:hidden">
<tr><td style="background:#0a0a0a;padding:20px 28px;color:#f4f4f2;font-size:18px;font-weight:bold">${esc(site.emailHeader || 'Prods')}${site.instagram ? ` <span style="color:#b48cff;font-weight:normal;font-size:14px">${esc(instaHandle(site.instagram))}</span>` : ''}</td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6">${inner}</td></tr>
<tr><td style="padding:16px 28px;background:#faf9fc;color:#77738a;font-size:12px">${esc(site.producerName)} · <a href="${config.siteUrl}" style="color:#77738a">${esc(config.siteUrl.replace(/^https?:\/\//, ''))}</a></td></tr>
</table></td></tr></table></body></html>`;
}

const instaHandle = (v) => '@' + String(v).trim().replace(/\/+$/, '').split('/').pop().replace(/^@/, '');

const button = (href, label) =>
  `<a href="${esc(href)}" style="display:inline-block;background:${ACCENT};color:#fff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:0;text-transform:uppercase;letter-spacing:.04em;font-size:13px">${esc(label)}</a>`;

const firstName = (r) => (r.name || r.artist || '').split(' ')[0];

// ----------------------------------------------------------------------------
// Pour toi : nouvelle demande
// ----------------------------------------------------------------------------
export function producerNotification(r, { autoSent }) {
  const rows = [
    ['Prod', r.beatTitle],
    ['E-mail', r.email],
    ['Nom', r.name],
    ['Nom d\'artiste', r.artist],
    ['Projet', USAGES[r.usage] || r.usage],
    ['Message', r.message],
  ].filter(([, val]) => val);
  const html = layout(`
<p style="margin-top:0;font-size:18px"><b>Nouvelle demande pour « ${esc(r.beatTitle)} »</b></p>
<table cellpadding="6" style="border-collapse:collapse;font-size:14px">${rows
    .map(([k, val]) => `<tr><td style="color:#77738a;vertical-align:top">${esc(k)}</td><td><b>${esc(val)}</b></td></tr>`)
    .join('')}</table>
<p>${autoSent ? '✅ Le lien de téléchargement a été envoyé automatiquement (lien réutilisable encore valide).' : '👉 À toi de jouer : envoie le lien WeTransfer, puis les licences.'}</p>
<p>${button(`${config.siteUrl}/admin`, 'Ouvrir l\'admin')}</p>
<p style="font-size:13px;color:#77738a">Tu peux aussi répondre directement à cet e-mail : la réponse part chez ${esc(r.email)}.</p>`);
  const text = `Nouvelle demande pour « ${r.beatTitle} »\n\n${rows.map(([k, val]) => `${k} : ${val}`).join('\n')}\n\n${
    autoSent ? 'Lien envoyé automatiquement.' : 'À toi : envoie le lien WeTransfer puis les licences.'
  }\nAdmin : ${config.siteUrl}/admin`;
  return { subject: `🎧 Demande : ${r.beatTitle} · ${r.artist || r.email}`, html, text, replyTo: r.email };
}

// ----------------------------------------------------------------------------
// Pour le client : accusé de réception
// ----------------------------------------------------------------------------
export function clientAck(r) {
  const hi = firstName(r) ? `Salut ${esc(firstName(r))},` : 'Salut,';
  const html = layout(`
<p style="margin-top:0">${hi}</p>
<p>Bien reçu ta demande pour <b>« ${esc(r.beatTitle)} »</b>. Je t'envoie la prod par WeTransfer, sur cette adresse, sous ${esc(site.replyDelay)} maximum.</p>
<p>Pense à vérifier tes spams si tu ne vois rien arriver.</p>
<p>À très vite,<br>${esc(site.producerName)}</p>`);
  const text = `Salut,\n\nBien reçu ta demande pour « ${r.beatTitle} ». Je t'envoie la prod par WeTransfer sous ${site.replyDelay} maximum. Vérifie tes spams.\n\n${site.producerName}`;
  return { subject: `Ta demande pour « ${r.beatTitle} » est bien reçue`, html, text };
}

// ----------------------------------------------------------------------------
// Pour le client : le lien de téléchargement
// ----------------------------------------------------------------------------
export function clientLink(r, url) {
  const hi = firstName(r) ? `Salut ${esc(firstName(r))},` : 'Salut,';
  const html = layout(`
<p style="margin-top:0">${hi}</p>
<p>Voici <b>« ${esc(r.beatTitle)} »</b> :</p>
<p>${button(url, 'Télécharger la prod')}</p>
<p style="font-size:13px;color:#77738a">Le lien expire au bout de quelques jours : télécharge le fichier dès maintenant.<br>${esc(url)}</p>
<p><b>Ce fichier sert à écouter et à écrire dessus.</b> Pour sortir un son (streaming, clip, scène…), il te faut une licence. Je t'envoie les options dans la foulée.</p>
<p>${esc(site.producerName)}</p>`);
  const text = `Salut,\n\nVoici « ${r.beatTitle} » : ${url}\n(le lien expire au bout de quelques jours)\n\nCe fichier sert à écouter et à écrire dessus. Pour sortir un son, il te faut une licence : je t'envoie les options dans la foulée.\n\n${site.producerName}`;
  return { subject: `🎧 « ${r.beatTitle} » : ton lien de téléchargement`, html, text, replyTo: config.producerEmail || undefined };
}

// ----------------------------------------------------------------------------
// Pour le client : les offres de licence
// ----------------------------------------------------------------------------
function keyPoints(l) {
  const x = l.limits;
  if (l.sync) return 'Ta vidéo, pub, podcast ou jeu. Prix selon le projet.';
  if (l.exclusive) return 'Tout illimité, prod retirée du catalogue, WAV + pistes.';
  return [
    `${limitLabel(x.streams)} streams`,
    x.videos === null ? 'clips illimités' : `${x.videos} clip${x.videos > 1 ? 's' : ''}`,
    x.radio ? 'radio OK' : null,
    x.stems ? 'WAV + pistes' : 'WAV',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function clientOffers(r, beat, { message, exclusivePrice } = {}) {
  const exclu = exclusivePrice || beat?.exclusivePrice;
  const list = licenses.licenses.map((l) => ({
    name: l.name,
    price: l.exclusive && exclu ? `${exclu} €` : l.priceLabel,
    points: keyPoints(l),
  }));
  const hi = firstName(r) ? `Salut ${esc(firstName(r))},` : 'Salut,';
  const html = layout(`
<p style="margin-top:0">${hi}</p>
${message ? `<p>${esc(message).replace(/\n/g, '<br>')}</p>` : `<p>Si « ${esc(r.beatTitle)} » te plaît, voici comment l'utiliser pour de vrai. Tout est livré en <b>WAV</b> (pas de MP3), avec un contrat à ton nom.</p>`}
<table width="100%" cellpadding="10" style="border-collapse:collapse;font-size:14px">
${list
  .map(
    (o) => `<tr style="border-top:1px solid #ebe9f1"><td><b>${esc(o.name)}</b><br><span style="color:#77738a;font-size:13px">${esc(o.points)}</span></td><td align="right" style="white-space:nowrap"><b>${esc(o.price)}</b></td></tr>`,
  )
  .join('')}
</table>
<p>Le détail de chaque licence : <a href="${config.siteUrl}/licences" style="color:${ACCENT}">${esc(config.siteUrl.replace(/^https?:\/\//, ''))}/licences</a></p>
<p><b>Pour réserver :</b> réponds à ce mail avec la licence choisie et ton nom d'artiste. Je t'envoie le contrat, ${config.paymentInfo ? `tu règles (${esc(config.paymentInfo)})` : 'tu règles'}, et tu reçois le WAV dans la journée.</p>
<p>${esc(site.producerName)}</p>`);
  const text = `${message || `Si « ${r.beatTitle} » te plaît, voici les licences (tout en WAV, contrat à ton nom) :`}\n\n${list
    .map((o) => `- ${o.name} : ${o.price} (${o.points})`)
    .join('\n')}\n\nDétail : ${config.siteUrl}/licences\n\nPour réserver, réponds à ce mail avec la licence choisie.${
    config.paymentInfo ? ` Paiement : ${config.paymentInfo}.` : ''
  }\n\n${site.producerName}`;
  return { subject: `Licences pour « ${r.beatTitle} »`, html, text, replyTo: config.producerEmail || undefined };
}

// ----------------------------------------------------------------------------
// Ventes en ligne (Stripe)
// ----------------------------------------------------------------------------
const euros = (n) => `${Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`;
const orderUrl = (o) => `${config.siteUrl}/commande/${o.id}?k=${o.key}`;

const itemsTable = (orders) => `<table cellpadding="6" style="border-collapse:collapse;font-size:14px;width:100%">${orders
  .map((o) => `<tr><td style="border-bottom:1px solid #eee"><b>« ${esc(o.beatTitle)} »</b><br><span style="color:#77738a">Licence ${esc(o.licenseName)}${o.collabs?.length ? ` · collab ${esc(o.collabs.join(', '))}` : ''}</span></td><td style="border-bottom:1px solid #eee;text-align:right;white-space:nowrap">${o.free ? '<b style="color:#8B3DFF">Offerte</b>' : euros(o.amount)}</td><td style="border-bottom:1px solid #eee;text-align:right"><a href="${esc(orderUrl(o))}" style="color:#17151f">Contrat</a></td></tr>`)
  .join('')}</table>`;
const itemsText = (orders) => orders.map((o) => `- « ${o.beatTitle} »${o.collabs?.length ? ` (collab ${o.collabs.join(', ')})` : ''}, licence ${o.licenseName} : ${o.free ? 'offerte' : euros(o.amount)}\n  contrat : ${orderUrl(o)}`).join('\n');
const totalOf = (orders) => orders.reduce((t, o) => t + o.amount, 0);
const titles = (orders) => (orders.length === 1 ? `« ${orders[0].beatTitle} »` : `${orders.length} prods`);

export function producerSale(orders) {
  const b = orders[0].buyer;
  const rows = [['Nom', b.name], ['Nom d\'artiste', b.artist], ['E-mail', b.email], ['Adresse', b.address]].filter(([, v]) => v);
  const html = layout(`
<p style="margin-top:0;font-size:18px"><b>💸 Vente : ${esc(titles(orders))} · ${euros(totalOf(orders))}</b></p>
${itemsTable(orders)}
<table cellpadding="6" style="border-collapse:collapse;font-size:14px;margin-top:12px">${rows
    .map(([k, v]) => `<tr><td style="color:#77738a;vertical-align:top">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`)
    .join('')}</table>
${orders.some((o) => o.licenseId === 'exclusive') ? '<p><b>Exclu :</b> la prod est retirée du catalogue automatiquement.</p>' : ''}
${orders.some((o) => o.collabs?.length) ? `<p><b>🤝 Collab :</b> ${esc([...new Set(orders.flatMap((o) => o.collabs || []))].join(', '))} : pense à partager.</p>` : ''}
<p>👉 Envoie les fichiers (un seul WeTransfer pour toute la commande) depuis l'admin, onglet Ventes : le client reçoit le lien par e-mail.</p>
<p>${button(`${config.siteUrl}/admin`, 'Ouvrir l\'admin')}</p>`);
  const text = `Vente : ${titles(orders)} · ${euros(totalOf(orders))}\n\n${itemsText(orders)}\n\n${rows.map(([k, v]) => `${k} : ${v}`).join('\n')}\n\nEnvoie les fichiers depuis ${config.siteUrl}/admin (onglet Ventes).`;
  return { subject: `💸 Vente ${euros(totalOf(orders))} : ${orders.map((o) => o.beatTitle).join(', ')}`.slice(0, 180), html, text, replyTo: b.email || undefined };
}

export function clientReceipt(orders) {
  const b = orders[0].buyer;
  const hi = firstName(b) ? `Salut ${esc(firstName(b))},` : 'Salut,';
  const many = orders.length > 1;
  const html = layout(`
<p style="margin-top:0">${hi}</p>
<p>Merci pour ton achat (${euros(totalOf(orders))}). ${many ? 'Tes contrats sont' : 'Ton contrat est'} à ton nom, garde ${many ? 'ces liens, ils te servent' : 'ce lien, il te sert'} de preuve :</p>
${itemsTable(orders)}
${many ? '' : `<p>${button(orderUrl(orders[0]), 'Voir mon contrat')}</p>`}
<p>Je t'envoie les fichiers par WeTransfer, sur cette adresse, sous ${esc(site.replyDelay)} maximum. Pense à vérifier tes spams.</p>
<p style="font-size:13px;color:#77738a">Tu peux répondre à cet e-mail pour toute question.</p>
<p>${esc(site.producerName)}</p>`);
  const text = `Merci pour ton achat (${euros(totalOf(orders))}).\n\n${itemsText(orders)}\n\nJe t'envoie les fichiers par WeTransfer sous ${site.replyDelay} maximum.\n\n${site.producerName}`;
  return { subject: `✅ Achat confirmé : ${titles(orders)}`, html, text, replyTo: config.producerEmail || undefined };
}

export function clientDelivery(orders, url) {
  const b = orders[0].buyer;
  const hi = firstName(b) ? `Salut ${esc(firstName(b))},` : 'Salut,';
  const html = layout(`
<p style="margin-top:0">${hi}</p>
<p>Voici tes fichiers pour ${esc(titles(orders))} :</p>
<p>${button(url, 'Télécharger les fichiers')}</p>
<p style="font-size:13px;color:#77738a">Le lien expire au bout de quelques jours : télécharge tout dès maintenant.<br>${esc(url)}</p>
${itemsTable(orders)}
<p>Bonne sortie 🔥<br>${esc(site.producerName)}</p>`);
  const text = `Voici tes fichiers pour ${titles(orders)} : ${url}\n(le lien expire au bout de quelques jours)\n\n${itemsText(orders)}\n\n${site.producerName}`;
  return { subject: `🎧 Tes fichiers : ${titles(orders)}`, html, text, replyTo: config.producerEmail || undefined };
}

// ----------------------------------------------------------------------------
// Compte client : lien de connexion (sans mot de passe)
// ----------------------------------------------------------------------------
export function loginLink(url) {
  const html = layout(`
<p style="margin-top:0">Salut,</p>
<p>Clique pour te connecter et retrouver tes prods favorites et tes achats :</p>
<p>${button(url, 'Me connecter')}</p>
<p style="font-size:13px;color:#77738a">Le lien marche 30 minutes. Si tu n'as rien demandé, ignore cet e-mail.</p>`);
  const text = `Connexion à ton compte : ${url}\n(valable 30 minutes ; ignore cet e-mail si tu n'as rien demandé)`;
  return { subject: 'Ton lien de connexion', html, text };
}

// ----------------------------------------------------------------------------
// Mix & mastering
// ----------------------------------------------------------------------------
const studioRows = (r) => [
  ['Formule', r.offerName],
  ['Prix', r.pct ? `${euros(r.total)} (au lieu de ${euros(r.base)}, −${r.pct} % : fait sur « ${r.beatTitle} »)` : euros(r.total)],
  ['Nom', r.name],
  ['Nom d\'artiste', r.artist],
  ['E-mail', r.email],
  ['Pistes', r.filesLink],
  ['Message', r.message],
].filter(([, v]) => v);

export function producerStudio(r) {
  const rows = studioRows(r);
  const html = layout(`
<p style="margin-top:0;font-size:18px"><b>🎚️ Demande de ${esc(r.offerName.toLowerCase())} · ${euros(r.total)}</b></p>
<table cellpadding="6" style="border-collapse:collapse;font-size:14px">${rows
    .map(([k, v]) => `<tr><td style="color:#77738a;vertical-align:top">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`)
    .join('')}</table>
<p>Réponds directement à cet e-mail pour lui écrire.</p>`);
  const text = `Demande de ${r.offerName} · ${euros(r.total)}\n\n${rows.map(([k, v]) => `${k} : ${v}`).join('\n')}`;
  return { subject: `🎚️ ${r.offerName} · ${r.artist || r.name || r.email} · ${euros(r.total)}`, html, text, replyTo: r.email };
}

export function clientStudioAck(r) {
  const hi = firstName(r) ? `Salut ${esc(firstName(r))},` : 'Salut,';
  const rows = studioRows(r).filter(([k]) => ['Formule', 'Prix', 'Pistes'].includes(k));
  const html = layout(`
<p style="margin-top:0">${hi}</p>
<p>Bien reçu ta demande de <b>${esc(r.offerName.toLowerCase())}</b>. Je te réponds sous ${esc(site.replyDelay)} pour caler les détails et le paiement.</p>
<table cellpadding="6" style="border-collapse:collapse;font-size:14px">${rows
    .map(([k, v]) => `<tr><td style="color:#77738a;vertical-align:top">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`)
    .join('')}</table>
<p>${esc(site.producerName)}</p>`);
  const text = `Salut,\n\nBien reçu ta demande de ${r.offerName}. Je te réponds sous ${site.replyDelay}.\n\n${rows.map(([k, v]) => `${k} : ${v}`).join('\n')}\n\n${site.producerName}`;
  return { subject: `Ta demande de ${r.offerName.toLowerCase()} est bien reçue`, html, text, replyTo: config.producerEmail || undefined };
}

// ----------------------------------------------------------------------------
// Offres d'exclu : le rappeur propose un prix, tu acceptes (ou contre-proposes) ou refuses
// ----------------------------------------------------------------------------
export const offerUrl = (o) => `${config.siteUrl}/offre/${o.id}?k=${o.key}`;

export function producerOffer(o) {
  const rows = [
    ['Prod', o.beatTitle],
    ['Offre', euros(o.amount)],
    ['Nom', o.name],
    ['Nom d\'artiste', o.artist],
    ['E-mail', o.email],
    ['Message', o.message],
  ].filter(([, val]) => val);
  const html = layout(`
<p style="margin-top:0;font-size:18px"><b>💰 Offre d'exclu : ${esc(euros(o.amount))} pour « ${esc(o.beatTitle)} »</b></p>
<table cellpadding="6" style="border-collapse:collapse;font-size:14px">${rows
    .map(([k, val]) => `<tr><td style="color:#77738a;vertical-align:top">${esc(k)}</td><td><b>${esc(val)}</b></td></tr>`)
    .join('')}</table>
<p>Accepte, propose un autre prix ou refuse depuis l'admin (onglet Offres). S'il est accepté, il reçoit le lien de paiement.</p>
<p>${button(`${config.siteUrl}/admin`, 'Répondre à l\'offre')}</p>`);
  const text = `Offre d'exclu : ${euros(o.amount)} pour « ${o.beatTitle} »\n\n${rows.map(([k, val]) => `${k} : ${val}`).join('\n')}\n\nRéponds depuis l'admin (onglet Offres) : ${config.siteUrl}/admin`;
  return { subject: `💰 Offre ${euros(o.amount)} : ${o.beatTitle} · ${o.artist || o.name}`, html, text, replyTo: o.email };
}

export function clientOfferAck(o) {
  const hi = firstName(o) ? `Salut ${esc(firstName(o))},` : 'Salut,';
  const html = layout(`
<p style="margin-top:0">${hi}</p>
<p>Bien reçu ton offre de <b>${esc(euros(o.amount))}</b> pour l'exclusivité de <b>« ${esc(o.beatTitle)} »</b>.</p>
<p>Je te réponds sur cette adresse sous ${esc(site.replyDelay)} maximum. Si j'accepte, tu reçois un lien de paiement sécurisé : la prod est à toi dès que c'est réglé, et elle sort du catalogue.</p>
<p style="font-size:13px;color:#77738a">Tant que l'offre n'est pas payée, la prod reste en vente. Pense à vérifier tes spams.</p>
<p>${esc(site.producerName)}</p>`);
  const text = `Bien reçu ton offre de ${euros(o.amount)} pour l'exclusivité de « ${o.beatTitle} ». Réponse sous ${site.replyDelay} maximum ; si j'accepte, tu reçois un lien de paiement.\n\n${site.producerName}`;
  return { subject: `Ton offre pour « ${o.beatTitle} » est bien reçue`, html, text, replyTo: config.producerEmail || undefined };
}

export function clientOfferAccepted(o, message) {
  const hi = firstName(o) ? `Salut ${esc(firstName(o))},` : 'Salut,';
  const counter = o.acceptedAmount !== o.amount;
  const until = new Date(o.expiresAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const html = layout(`
<p style="margin-top:0">${hi}</p>
<p>${counter
    ? `Pour l'exclusivité de <b>« ${esc(o.beatTitle)} »</b>, je te propose <b>${esc(euros(o.acceptedAmount))}</b> (ton offre : ${esc(euros(o.amount))}).`
    : `C'est validé : l'exclusivité de <b>« ${esc(o.beatTitle)} »</b> est à toi pour <b>${esc(euros(o.acceptedAmount))}</b>.`}</p>
${message ? `<p style="border-left:3px solid ${ACCENT};padding-left:12px">${esc(message).replace(/\n/g, '<br>')}</p>` : ''}
<p>${button(offerUrl(o), counter ? 'Accepter et payer' : 'Payer et réserver la prod')}</p>
<p style="font-size:13px;color:#77738a">Lien valable jusqu'au ${esc(until)}. Premier payé, premier servi : tant que ce n'est pas réglé, quelqu'un d'autre peut acheter l'exclu.<br>${esc(offerUrl(o))}</p>
<p>${esc(site.producerName)}</p>`);
  const text = `${counter ? `Je te propose ${euros(o.acceptedAmount)} pour l'exclusivité de « ${o.beatTitle} » (ton offre : ${euros(o.amount)}).` : `C'est validé : l'exclusivité de « ${o.beatTitle} » pour ${euros(o.acceptedAmount)}.`}\n${message ? `\n${message}\n` : ''}\nPaiement : ${offerUrl(o)}\nValable jusqu'au ${until}.\n\n${site.producerName}`;
  return { subject: counter ? `Contre-offre pour « ${o.beatTitle} » : ${euros(o.acceptedAmount)}` : `✅ Offre acceptée : « ${o.beatTitle} »`, html, text, replyTo: config.producerEmail || undefined };
}

export function clientOfferRefused(o, message) {
  const hi = firstName(o) ? `Salut ${esc(firstName(o))},` : 'Salut,';
  const html = layout(`
<p style="margin-top:0">${hi}</p>
<p>Merci pour ton offre de ${esc(euros(o.amount))} sur <b>« ${esc(o.beatTitle)} »</b>. Je ne peux pas l'accepter pour l'exclusivité.</p>
${message ? `<p style="border-left:3px solid ${ACCENT};padding-left:12px">${esc(message).replace(/\n/g, '<br>')}</p>` : ''}
<p>Tu peux refaire une offre plus haute, ou prendre une licence (dès la version WAV) pour sortir ton son sur cette prod.</p>
<p>${button(`${config.siteUrl}/prod/${o.beat}`, 'Voir la prod')}</p>
<p>${esc(site.producerName)}</p>`);
  const text = `Merci pour ton offre de ${euros(o.amount)} sur « ${o.beatTitle} ». Je ne peux pas l'accepter pour l'exclusivité.${message ? `\n\n${message}` : ''}\n\nTu peux refaire une offre ou prendre une licence : ${config.siteUrl}/prod/${o.beat}\n\n${site.producerName}`;
  return { subject: `Ton offre pour « ${o.beatTitle} »`, html, text, replyTo: config.producerEmail || undefined };
}
