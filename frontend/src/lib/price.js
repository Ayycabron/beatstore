// Même règle que le serveur (server/payments.js) : la synchro est sur devis, l'exclu sur offre (pas au panier).
export const buyable = (l) => !l.sync && !l.offer && !!l.price
/** Licence vendue sur offre (exclu) : le prix est le minimum accepté. */
export const onOffer = (l) => !!l?.offer

export function priceFor(l, beat) {
  if (l.exclusive) {
    // Sur offre : minimum de la licence, relevé par le prix réglé pour la prod (ancien format : priceMax)
    const p = Number(beat?.exclusivePrice) || l.price
    return l.offer ? Math.max(p, l.price) : Math.min(Math.max(p, l.price), l.priceMax || p)
  }
  return l.price
}

export const euros = (n) => `${Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`
