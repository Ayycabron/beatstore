import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { Link } from '../lib/router.jsx'
import { euros } from '../lib/price.js'
import { useAccount } from '../lib/account.js'
import { Check } from '../components/Icons.jsx'
import styles from './Merci.module.css'

/** Retour de Stripe après paiement : on confirme la commande (le webhook peut arriver après). */
export default function Merci({ cfg }) {
  const id = new URLSearchParams(window.location.search).get('session_id')
  const session = useAccount((s) => s.session)
  const [state, setState] = useState({ order: null, error: '', pending: !!id })

  useEffect(() => {
    if (!id) return
    let tries = 0
    let timer
    const check = async () => {
      try {
        const r = await api(`/api/checkout/session?id=${encodeURIComponent(id)}`)
        if (r.order) return setState({ order: r.order, error: '', pending: false })
        if (++tries < 8) timer = setTimeout(check, 2500) // paiement en cours de validation
        else setState({ order: null, error: 'Le paiement est encore en cours de validation. Tu recevras un e-mail dès qu\'il est confirmé.', pending: false })
      } catch (e) {
        setState({ order: null, error: e.message, pending: false })
      }
    }
    check()
    return () => clearTimeout(timer)
  }, [id])

  const o = state.order
  return (
    <main className={`container ${styles.page}`}>
      {state.pending && <p className={styles.wait}>Confirmation du paiement…</p>}
      {o && (
        <>
          <div className={styles.check}><Check size={34} /></div>
          <span className="eyebrow">Commande {o.id}</span>
          <h1 className={`display ${styles.h1}`}>Merci<em>.</em></h1>
          <p className={styles.lead}>
            <b>« {o.beatTitle} »</b>, licence {o.licenseName} : {euros(o.amount)} payés.
          </p>
          <ol className={styles.steps}>
            <li><span><b>Ton contrat est prêt</b>, à ton nom. Garde-le, c'est ta preuve de licence.</span></li>
            <li><span><b>Tu reçois les fichiers</b> par WeTransfer{o.email ? <> sur <b>{o.email}</b></> : ''} sous {cfg?.site?.replyDelay || '24 h'}.</span></li>
            <li><span><b>Pense au crédit</b> : « {cfg?.site?.creditLine} » sur ta sortie.</span></li>
          </ol>
          <div className={styles.actions}>
            <Link to={`/commande/${o.id}?k=${o.key}`} className="btn btn-primary btn-lg">Voir mon contrat</Link>
            {cfg?.accounts?.enabled && !session && <Link to="/compte" className="btn btn-ghost btn-lg">Créer mon compte</Link>}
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
