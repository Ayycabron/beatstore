import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { Link } from '../lib/router.jsx'
import { euros } from '../lib/price.js'
import sheet from '../components/RequestSheet.module.css'
import styles from './Merci.module.css'

const until = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })

/** Offre d'exclu (lien secret reçu par e-mail) : suivi, puis paiement une fois acceptée. */
export default function Offre({ id }) {
  const k = new URLSearchParams(window.location.search).get('k') || ''
  const [o, setO] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ acceptContract: false, waiveWithdrawal: false })
  const [paying, setPaying] = useState({ sending: false, error: '' })

  useEffect(() => {
    api(`/api/offers/${encodeURIComponent(id)}?k=${encodeURIComponent(k)}`).then(setO, (e) => setError(e.message))
  }, [id, k])
  useEffect(() => { if (o) document.title = `Offre · ${o.beatTitle}` }, [o])

  const pay = async (e) => {
    e.preventDefault()
    setPaying({ sending: true, error: '' })
    try {
      const { url } = await api(`/api/offers/${encodeURIComponent(id)}/pay`, { method: 'POST', body: { k, ...form } })
      window.location.href = url
    } catch (err) {
      setPaying({ sending: false, error: err.message })
    }
  }

  if (error) {
    return (
      <main className={`container ${styles.page}`}>
        <span className="eyebrow">Offre</span>
        <h1 className={`display ${styles.h1}`}>Introuvable<em>.</em></h1>
        <p className={styles.lead}>Le lien est incomplet ou l'offre n'existe pas. Utilise le lien reçu par e-mail.</p>
        <Link to="/#catalogue" className="btn">Retour au catalogue</Link>
      </main>
    )
  }
  if (!o) return <main className={`container ${styles.page}`}><p className={styles.wait}>Chargement…</p></main>

  const amount = o.acceptedAmount || o.amount
  const counter = o.acceptedAmount && o.acceptedAmount !== o.amount
  const head = {
    new: ['En attente', <>Ton offre de <b>{euros(o.amount)}</b> est bien reçue. Tu as la réponse par e-mail très vite.</>],
    accepted: [counter ? 'Contre-offre' : 'Acceptée', counter
      ? <>Ton offre : {euros(o.amount)}. Je te propose <b>{euros(o.acceptedAmount)}</b> pour l'exclu, valable jusqu'au {until(o.expiresAt)}.</>
      : <>L'exclusivité est à toi pour <b>{euros(o.acceptedAmount)}</b>. Règle avant le {until(o.expiresAt)} : premier payé, premier servi.</>],
    expired: ['Expirée', <>Le délai de paiement est passé. Refais une offre depuis la prod ou réponds à l'e-mail.</>],
    refused: ['Pas retenue', <>Ton offre de {euros(o.amount)} n'a pas été retenue. Tu peux en refaire une plus haute, ou prendre une licence.</>],
    paid: ['Payée', <>C'est réglé : la prod est à toi. Ton contrat et les fichiers arrivent par e-mail.</>],
    closed: ['Close', <>Cette prod a été vendue en exclusivité.</>],
  }[o.status] || ['Offre', null]
  const canPay = o.status === 'accepted' && o.available

  return (
    <main className={`container ${styles.page}`}>
      <span className="eyebrow">Exclusivité · « {o.beatTitle} »</span>
      <h1 className={`display ${styles.h1}`}>{head[0]}<em>.</em></h1>
      <p className={styles.lead}>{head[1]}</p>

      {canPay && (
        <form onSubmit={pay} style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560 }}>
          <ol className={styles.steps}>
            <li><span><b>Licence exclusive</b> au nom de {o.name}{o.artist ? ` (${o.artist})` : ''} : tous droits d'exploitation, WAV + pistes.</span></li>
            <li><span><b>La prod sort du catalogue</b> dès le paiement, personne d'autre ne peut l'acheter.</span></li>
            <li><span><b>Ton contrat</b> arrive tout de suite par e-mail, <b>les fichiers</b> (WAV + pistes) juste après.</span></li>
          </ol>
          <label className={sheet.consent}>
            <input type="checkbox" required checked={form.acceptContract} onChange={(e) => setForm((f) => ({ ...f, acceptContract: e.target.checked }))} />
            <span>J'accepte le contrat de licence exclusive (<Link to="/licences">lire</Link>) et les <Link to="/cgv">conditions de vente</Link>.</span>
          </label>
          <label className={sheet.consent}>
            <input type="checkbox" required checked={form.waiveWithdrawal} onChange={(e) => setForm((f) => ({ ...f, waiveWithdrawal: e.target.checked }))} />
            <span>Je veux recevoir les fichiers tout de suite et je renonce à mon droit de rétractation (contenu numérique).</span>
          </label>
          {paying.error && <div className={sheet.error} role="alert">{paying.error}</div>}
          <button className="btn btn-primary btn-lg" type="submit" disabled={paying.sending}>{paying.sending ? 'Redirection…' : `Payer ${euros(amount)}`}</button>
        </form>
      )}
      {o.status === 'accepted' && !o.available && <p className={styles.lead}>Trop tard : cette prod vient d'être vendue.</p>}

      <div className={styles.actions} style={{ marginTop: 28 }}>
        <Link to={`/prod/${o.beat}`} className="btn btn-ghost btn-lg">Voir la prod</Link>
      </div>
    </main>
  )
}
