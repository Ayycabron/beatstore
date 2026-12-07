import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { Link } from '../lib/router.jsx'
import { euros } from '../lib/price.js'
import { useAccount } from '../lib/account.js'
import { cart } from '../lib/cart.js'
import { Check } from '../components/Icons.jsx'
import styles from './Merci.module.css'
import { creditFor } from '../../../shared/collabs.js'

/** Retour de Stripe après paiement : on confirme la commande (le webhook peut arriver après). */
export default function Merci({ cfg }) {
  const id = new URLSearchParams(window.location.search).get('session_id')
  const session = useAccount((s) => s.session)
  const [state, setState] = useState({ orders: null, error: '', pending: !!id })

  useEffect(() => {
    if (!id) return
    let tries = 0
    let timer
    const check = async () => {
      try {
        const r = await api(`/api/checkout/session?id=${encodeURIComponent(id)}`)
        if (r.orders) {
          cart.clear()
          return setState({ orders: r.orders, error: '', pending: false })
        }
        if (++tries < 8) timer = setTimeout(check, 2500) // paiement en cours de validation
        else setState({ orders: null, error: 'Le paiement est encore en cours de validation. Tu recevras un e-mail dès qu\'il est confirmé.', pending: false })
      } catch (e) {
        setState({ orders: null, error: e.message, pending: false })
      }
    }
    check()
    return () => clearTimeout(timer)
  }, [id])

  const list = state.orders
  const total = list?.reduce((t, o) => t + o.amount, 0)
  const many = list?.length > 1
  return (
    <main className={`container ${styles.page}`}>
      {state.pending && <p className={styles.wait}>Confirmation du paiement…</p>}
      {list && (
        <>
          <div className={styles.check}><Check size={34} /></div>
          <span className="eyebrow">{many ? `${list.length} licences` : `Commande ${list[0].id}`} · {euros(total)} payés</span>
          <h1 className={`display ${styles.h1}`}>Merci<em>.</em></h1>

          <ol className={styles.orders}>
            {list.map((o) => (
              <li key={o.id}>
                <div><b>{o.beatTitle}</b><small>Licence {o.licenseName}{o.free ? ' · offerte' : ` · ${euros(o.amount)}`}</small></div>
                <Link to={`/commande/${o.id}?k=${o.key}`} className="btn btn-sm">Contrat</Link>
              </li>
            ))}
          </ol>

          <ol className={styles.steps}>
            <li><span><b>{many ? 'Tes contrats sont prêts' : 'Ton contrat est prêt'}</b>, à ton nom. Garde{many ? '-les' : '-le'}, c'est ta preuve de licence.</span></li>
            <li><span><b>Tu reçois les fichiers</b> par WeTransfer{list[0].email ? <> sur <b>{list[0].email}</b></> : ''} sous {cfg?.site?.replyDelay || '24 h'}.</span></li>
            <li><span><b>Pense au crédit</b> : {[...new Set(list.map((o) => creditFor(cfg?.site?.creditLine, o.collabs)))].map((c) => `« ${c} »`).join(', ')} sur ta sortie.</span></li>
          </ol>
          <div className={styles.actions}>
            {cfg?.accounts?.enabled && !session && <Link to="/compte" className="btn btn-primary btn-lg">Retrouver mes achats dans mon compte</Link>}
            <Link to="/#catalogue" className="btn btn-ghost btn-lg">Retour au catalogue</Link>
          </div>
        </>
      )}
      {(state.error || !id) && (
        <>
          <span className="eyebrow">Paiement</span>
          <h1 className={`display ${styles.h1}`}>Presque<em>.</em></h1>
          <p className={styles.lead}>{state.error || 'Aucune commande à afficher.'}</p>
          <Link to="/#catalogue" className="btn">Retour au catalogue</Link>
        </>
      )}
    </main>
  )
}
