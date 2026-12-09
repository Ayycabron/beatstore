import { useState } from 'react'
import { api } from '../../lib/api.js'
import { euros } from '../../lib/price.js'
import { fmtDate } from './shared.js'
import s from './admin.module.css'

const LABEL = { new: 'À répondre', accepted: 'Acceptée · attend le paiement', expired: 'Lien expiré', refused: 'Refusée', paid: 'Payée', closed: 'Prod vendue à un autre' }

/** Offres d'exclu : accepter (le rappeur reçoit le lien de paiement), contre-proposer ou refuser. */
export default function Offers({ offers, token, onChange }) {
  const [show, setShow] = useState('open')
  const open = (o) => ['new', 'accepted', 'expired'].includes(o.status)
  const list = offers.filter((o) => (show === 'open' ? open(o) : true))
  // Plusieurs offres sur la même prod : la plus haute en premier
  const best = offers.reduce((m, o) => (open(o) && (!m[o.beat] || o.amount > m[o.beat]) ? { ...m, [o.beat]: o.amount } : m), {})
  return (
    <div className={s.list}>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="chip" aria-pressed={show === 'open'} onClick={() => setShow('open')}>En cours</button>
        <button className="chip" aria-pressed={show === 'all'} onClick={() => setShow('all')}>Toutes</button>
      </div>
      {list.map((o) => <Offer key={o.id} o={o} top={best[o.beat] === o.amount && offers.filter((x) => x.beat === o.beat && open(x)).length > 1} token={token} onChange={onChange} />)}
      {!list.length && <div className={s.empty}>{show === 'open' ? 'Aucune offre en cours.' : 'Aucune offre pour l\'instant.'} Les rappeurs font une offre depuis « Acheter » → Exclusivité.</div>}
    </div>
  )
}

function Offer({ o, top, token, onChange }) {
  const [amount, setAmount] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (path, body, ask) => {
    if (ask && !confirm(ask)) return
    setBusy(true); setError('')
    try { await api(`/api/admin/offers/${o.id}/${path}`, { method: 'POST', token, body }); setAmount(''); setMessage(''); onChange() }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  const counter = Number(amount) > 0 && Number(amount) !== o.amount
  const canAnswer = ['new', 'accepted', 'expired'].includes(o.status)
  return (
    <div className={s.card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <div style={{ minWidth: 0 }}>
          <b style={{ textTransform: 'uppercase' }}>{o.beatTitle}</b> · <b>{euros(o.amount)}</b>
          {o.acceptedAmount && o.acceptedAmount !== o.amount && <> → contre-offre <b>{euros(o.acceptedAmount)}</b></>}
          {top && <span className="pill" style={{ marginLeft: 8 }}>Meilleure offre</span>}
          <div className={s.meta}>{o.name}{o.artist ? ` (${o.artist})` : ''} · <a href={`mailto:${o.email}`}>{o.email}</a> · {fmtDate(o.createdAt)}</div>
          {o.status === 'accepted' && <div className={s.meta}>Lien de paiement valable jusqu'au {fmtDate(o.expiresAt)} · <a href={`/offre/${o.id}?k=${o.key}`} target="_blank" rel="noreferrer">voir ↗</a></div>}
          {o.message && <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>« {o.message} »</p>}
        </div>
        <span className={`pill ${o.status === 'new' ? '' : 'pill-soft'}`}>{LABEL[o.status] || o.status}</span>
      </div>
      {canAnswer && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
          <textarea className="input" rows={2} placeholder="Message pour lui (optionnel)" value={message} onChange={(e) => setMessage(e.target.value)} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input className="input" style={{ flex: '0 1 170px' }} type="number" min="1" step="1" placeholder={`Autre prix (${o.amount})`} aria-label="Contre-offre en euros" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => run('accept', { amount: counter ? Number(amount) : null, message }, counter ? `Proposer ${euros(Number(amount))} à ${o.name} ?` : `Accepter ${euros(o.amount)} ? Il reçoit le lien de paiement.`)}>
              {counter ? `Contre-proposer ${euros(Number(amount))}` : o.status === 'new' ? `Accepter ${euros(o.amount)}` : 'Renvoyer le lien (7 jours)'}
            </button>
            <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => run('refuse', { message }, `Refuser l'offre de ${o.name} ? Il reçoit un e-mail poli.`)}>Refuser</button>
          </div>
        </div>
      )}
      {error && <div className={`${s.alert} ${s.alertError}`} style={{ marginTop: 10 }}>{error}</div>}
    </div>
  )
}
