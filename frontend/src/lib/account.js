// Compte client : favoris (gardés dans le navigateur, et synchronisés si connecté) + jeton de connexion.
// Les favoris servent à réécouter les prods sur le site : aucun téléchargement.
import { useSyncExternalStore } from 'react'
import { api } from './api.js'

const K_FAVS = 'bs_favs'
const K_TOKEN = 'bs_account'

const load = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback } catch { return fallback }
}
const save = (k, v) => {
  try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch { /* navigation privée */ }
}

let state = {
  favorites: load(K_FAVS, []),
  session: load(K_TOKEN, null), // { token, email }
  me: null, // { email, favorites, orders } une fois chargé
  loading: false,
}
const listeners = new Set()
function set(patch) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (cb) => { listeners.add(cb); return () => listeners.delete(cb) }

export function useAccount(selector = (s) => s) {
  return useSyncExternalStore(subscribe, () => selector(state))
}
export const useIsFav = (slug) => useAccount((s) => s.favorites.includes(slug))

let pushTimer = 0
function pushFavorites() {
  if (!state.session) return
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => {
    api('/api/me/favorites', { method: 'PUT', token: state.session.token, body: { favorites: state.favorites } })
      .catch((e) => e.status === 401 && account.logout())
  }, 400)
}

export const account = {
  toggleFav(slug) {
    const favorites = state.favorites.includes(slug) ? state.favorites.filter((s) => s !== slug) : [slug, ...state.favorites]
    save(K_FAVS, favorites)
    set({ favorites })
    pushFavorites()
  },
  async refresh() {
    if (!state.session) return null
    set({ loading: true })
    try {
      const me = await api('/api/me', { token: state.session.token })
      // Les favoris du compte remplacent ceux du navigateur (ils ont été fusionnés à la connexion)
      save(K_FAVS, me.favorites)
      set({ me, favorites: me.favorites, loading: false })
      return me
    } catch (e) {
      set({ loading: false })
      if (e.status === 401) account.logout()
      throw e
    }
  },
  requestLink(email, next) {
    return api('/api/auth/link', { method: 'POST', body: { email, next } })
  },
  async verify(t) {
    const { token, email } = await api('/api/auth/verify', { method: 'POST', body: { t, favorites: state.favorites } })
    save(K_TOKEN, { token, email })
    set({ session: { token, email } })
    return account.refresh()
  },
  logout() {
    save(K_TOKEN, null)
    set({ session: null, me: null })
  },
}

// Connecté : on récupère les favoris du compte au chargement (autre appareil, autre navigateur…)
if (state.session) account.refresh().catch(() => {})
