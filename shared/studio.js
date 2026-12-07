// Mix & mastering : prestations, prix et remise « fait sur une de mes prods ».
// Utilisé par le serveur (demande, e-mails) et par le site (affichage).

/** Formules proposées : chaque prestation seule + le pack des deux. */
export function studioOffers(studio) {
  const list = studio?.services || [];
  const offers = list.map((s) => ({ id: s.id, name: s.name, pitch: s.pitch, price: s.price, ids: [s.id] }));
  if (list.length > 1) {
    const sum = list.reduce((t, s) => t + s.price, 0);
    const price = Number(studio.packPrice) || sum; // prix du pack (config : studio.packPrice), sinon la somme
    offers.push({ id: 'both', name: list.map((s) => s.name).join(' + '), pitch: price < sum ? `Les deux enchaînés : ${sum - price} € de moins que séparément.` : 'Les deux, enchaînés.', price, ids: list.map((s) => s.id) });
  }
  return offers;
}

const round = (n) => Math.round(n * 100) / 100;

/** Prix d'une formule, avec la remise si le son est fait sur une de mes prods. */
export function studioPrice(studio, offerId, onMyProd) {
  const offer = studioOffers(studio).find((o) => o.id === offerId);
  if (!offer) return null;
  const pct = onMyProd ? Number(studio?.prodDiscount) || 0 : 0;
  return { offer, base: offer.price, pct, total: round(offer.price * (1 - pct / 100)) };
}
