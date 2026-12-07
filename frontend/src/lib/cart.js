// Panier : une licence par prod, gardé dans le navigateur. Le prix final est toujours recalculé par le serveur.
import { useSyncExternalStore } from 'react'

const KEY = 'bs_cart'
const MAX = 10
const load = () => {
  try { return (JSON.parse(localStorage.getItem(KEY)) || []).filter((i) => i?.beat && i?.license).slice(0, MAX) } catch { return [] }
}

let state = { items: load(), open: false, toast: null }
const listeners = new Set()
function set(patch) {
  state = { ...state, ...patch }
  if ('items' in patch) try { localStorage.setItem(KEY, JSON.stringify(state.items)) } catch { /* navigation privée */ }
  listeners.forEach((l) => l())
}
const subscribe = (cb) => { listeners.add(cb); return () => listeners.delete(cb) }
export const useCart = (sel = (s) => s) => useSyncExternalStore(subscribe, () => sel(state))

let toastTimer = 0
export const cart = {
  /** Ajoute (ou change la licence de) une prod. Renvoie false si le panier est plein. */
  add(beat, license, { open = false } = {}) {
    const exists = state.items.some((i) => i.beat === beat.slug)
    if (!exists && state.items.length >= MAX) return false
    const items = exists
      ? state.items.map((i) => (i.beat === beat.slug ? { ...i, license } : i))
      : [...state.items, { beat: beat.slug, license }]
    set({ items, open, toast: open ? null : { title: beat.title, updated: exists } })
    clearTimeout(toastTimer)
    if (!open) toastTimer = setTimeout(() => set({ toast: null }), 4500)
    return true
  },
  setLicense(slug, license) { set({ items: state.items.map((i) => (i.beat === slug ? { ...i, license } : i)) }) },
  remove(slug) { set({ items: state.items.filter((i) => i.beat !== slug) }) },
  prune(slugs) { if (slugs.length) set({ items: state.items.filter((i) => !slugs.includes(i.beat)) }) },
  clear() { set({ items: [] }) },
  show() { clearTimeout(toastTimer); set({ open: true, toast: null }) },
  hide() { set({ open: false }) },
  dismissToast() { set({ toast: null }) },
  has: (slug) => state.items.find((i) => i.beat === slug),
}

// Retour depuis Stripe (paiement annulé) : on rouvre le panier
if (new URLSearchParams(window.location.search).has('panier')) {
  state.open = true
  window.history.replaceState({}, '', window.location.pathname)
}
