// Même règle que le serveur (server/payments.js) : la synchro est sur devis, l'exclu suit le prix réglé pour la prod.
export const buyable = (l) => !l.sync && !!l.price

export function priceFor(l, beat) {
  if (l.exclusive) {
    const p = Number(beat?.exclusivePrice) || l.price
    return Math.min(Math.max(p, l.price), l.priceMax || p)
  }
  return l.price
}

export const euros = (n) => `${Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`
