// Offre « X achetées = Y offertes » : partagée par le site (affichage du panier) et le serveur (prix payé).
// Les exclus ne comptent pas. Sur chaque groupe de (buy + free) licences, les moins chères sont offertes.

/**
 * @param {{ price: number, exclusive?: boolean }[]} items
 * @param {{ buy: number, free: number } | null} offer
 * @returns {{ items: (item & { free: boolean, pay: number })[], subtotal: number, discount: number, total: number, toNext: number }}
 */
export function applyOffer(items, offer) {
  const out = items.map((it) => ({ ...it, free: false, pay: it.price }));
  const subtotal = out.reduce((t, it) => t + it.price, 0);
  const valid = offer && offer.buy > 0 && offer.free > 0;
  const eligible = valid ? out.filter((it) => !it.exclusive) : [];
  let toNext = 0;
  if (valid) {
    const size = offer.buy + offer.free;
    const freeCount = Math.floor(eligible.length / size) * offer.free;
    [...eligible].sort((a, b) => a.price - b.price).slice(0, freeCount).forEach((it) => { it.free = true; it.pay = 0; });
    const rest = eligible.length % size;
    toNext = rest >= offer.buy ? 0 : offer.buy - rest; // prods à ajouter avant que la suivante soit offerte
  }
  const total = out.reduce((t, it) => t + it.pay, 0);
  return { items: out, subtotal, discount: subtotal - total, total, toNext };
}

export const offerLabel = (offer) => (offer ? `${offer.buy} achetée${offer.buy > 1 ? 's' : ''} = ${offer.free} offerte${offer.free > 1 ? 's' : ''}` : '');
