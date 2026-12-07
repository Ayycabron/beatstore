import { useState } from 'react'
import { api } from '../../lib/api.js'
import { euros } from '../../lib/price.js'
import { fmtDate } from './shared.js'
import s from './admin.module.css'

const LABEL = { paid: 'À livrer', delivered: 'Livrée', refunded: 'Remboursée' }

/** Ventes en ligne (Stripe) : envoyer les fichiers, marquer remboursée. */
export default function Sales({ orders, token, status, onChange }) {
  if (!status?.payments) {
    return (
      <div className={s.list}>
        <div className={s.alert}>
          Paiement en ligne désactivé : ajoute STRIPE_SECRET_KEY (et STRIPE_WEBHOOK_SECRET) dans Vercel → Settings → Environment Variables, puis redéploie.
        </div>
        {!orders.length && <div className={s.empty}>Aucune vente pour l'instant.</div>}
      </div>
    )
  }
  return (
    <div className={s.list}>
      {status && !status.stripeWebhook && <div className={s.alert}>STRIPE_WEBHOOK_SECRET non défini : les ventes sont quand même enregistrées, mais ajoute-le pour sécuriser le webhook.</div>}
      {orders.map((o) => <Order key={o.id} o={o} token={token} onChange={onChange} />)}
      {!orders.length && <div className={s.empty}>Aucune vente pour l'instant. Elles apparaissent ici dès le paiement.</div>}
    </div>
  )
}

function Order({ o, token, onChange }) {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (path, body) => {
    setBusy(true); setError('')
    try { await api(`/api/admin/orders/${o.id}/${path}`, { method: 'POST', token, body }); setUrl(''); onChange() }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  const sentUrl = [...o.history].reverse().find((h) => h.action === 'delivered')?.url
  return (
    <div className={s.card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <div style={{ minWidth: 0 }}>
          <b style={{ textTransform: 'uppercase' }}>{o.beatTitle}</b> · {o.licenseName} · <b>{euros(o.amount)}</b>
          <div className={s.meta}>{o.buyer.name}{o.buyer.artist ? ` (${o.buyer.artist})` : ''} · <a href={`mailto:${o.buyer.email}`}>{o.buyer.email}</a></div>
          <div className={s.meta}>{fmtDate(o.createdAt)} · commande {o.id} · <a href={`/commande/${o.id}?k=${o.key}`} target="_blank" rel="noreferrer">contrat ↗</a></div>
          {sentUrl && <div className={s.meta}>Fichiers envoyés : {sentUrl}</div>}
        </div>
        <span className={`pill ${o.status === 'paid' ? '' : 'pill-soft'}`}>{LABEL[o.status] || o.status}</span>
      </div>
      {o.status !== 'refunded' && (
        <form style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); run('deliver', { url }) }}>
          <input className="input" style={{ flex: '1 1 260px' }} type="url" required placeholder="Lien WeTransfer des fichiers (WAV, pistes…)" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn btn-sm btn-primary" disabled={busy || !url}>{o.status === 'delivered' ? 'Renvoyer' : 'Envoyer les fichiers'}</button>
          <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => confirm('Marquer remboursée ? (le remboursement se fait dans Stripe ; une exclu revient au catalogue)') && run('status', { status: 'refunded' })}>Remboursée</button>
        </form>
      )}
      {error && <div className={`${s.alert} ${s.alertError}`} style={{ marginTop: 10 }}>{error}</div>}
    </div>
  )
}
