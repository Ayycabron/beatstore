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
      {groups(orders).map((g) => <Order key={g[0].id} group={g} token={token} onChange={onChange} />)}
      {!orders.length && <div className={s.empty}>Aucune vente pour l'instant. Elles apparaissent ici dès le paiement.</div>}
    </div>
  )
}

// Les licences d'un même paiement forment une commande (un seul envoi de fichiers)
function groups(orders) {
  const map = new Map()
  for (const o of orders) {
    const k = o.sessionId || o.id
    if (!map.has(k)) map.set(k, [])
    map.get(k).unshift(o)
  }
  return [...map.values()]
}

function Order({ group, token, onChange }) {
  const o = group[0]
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (id, path, body) => {
    setBusy(true); setError('')
    try { await api(`/api/admin/orders/${id}/${path}`, { method: 'POST', token, body }); setUrl(''); onChange() }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  const total = group.reduce((t, x) => t + (x.status === 'refunded' ? 0 : x.amount), 0)
  const live = group.filter((x) => x.status !== 'refunded')
  const status = live.length === 0 ? 'refunded' : live.every((x) => x.status === 'delivered') ? 'delivered' : 'paid'
  const sentUrl = [...o.history].reverse().find((h) => h.action === 'delivered')?.url
  return (
    <div className={s.card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <div style={{ minWidth: 0 }}>
          <b>{euros(total)}</b> · {group.length} licence{group.length > 1 ? 's' : ''}
          <div className={s.meta}>{o.buyer.name}{o.buyer.artist ? ` (${o.buyer.artist})` : ''} · <a href={`mailto:${o.buyer.email}`}>{o.buyer.email}</a> · {fmtDate(o.createdAt)}</div>
          {sentUrl && <div className={s.meta}>Fichiers envoyés : {sentUrl}</div>}
        </div>
        <span className={`pill ${status === 'paid' ? '' : 'pill-soft'}`}>{LABEL[status]}</span>
      </div>
      <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0 }}>
        {group.map((x) => (
          <li key={x.id} style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap', padding: '6px 0', borderTop: '1px solid var(--line)', opacity: x.status === 'refunded' ? 0.5 : 1 }}>
            <b style={{ textTransform: 'uppercase' }}>{x.beatTitle}</b>
            <span className={s.meta}>{x.collabs?.length ? `collab ${x.collabs.join(', ')} · ` : ''}{x.licenseName} · {x.free ? 'offerte' : euros(x.amount)} · <a href={`/commande/${x.id}?k=${x.key}`} target="_blank" rel="noreferrer">contrat ↗</a></span>
            {x.status === 'refunded'
              ? <span className={s.meta}>remboursée</span>
              : <button type="button" className="btn btn-sm btn-ghost" style={{ marginLeft: 'auto' }} disabled={busy} onClick={() => confirm(`Marquer « ${x.beatTitle} » remboursée ? (le remboursement se fait dans Stripe ; une exclu revient au catalogue)`) && run(x.id, 'status', { status: 'refunded' })}>Remboursée</button>}
          </li>
        ))}
      </ul>
      {status !== 'refunded' && (
        <form style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); run(o.id, 'deliver', { url }) }}>
          <input className="input" style={{ flex: '1 1 260px' }} type="url" required placeholder={`Lien WeTransfer (${group.length > 1 ? 'toutes les prods' : 'WAV, pistes…'})`} value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn btn-sm btn-primary" disabled={busy || !url}>{status === 'delivered' ? 'Renvoyer' : 'Envoyer les fichiers'}</button>
        </form>
      )}
      {error && <div className={`${s.alert} ${s.alertError}`} style={{ marginTop: 10 }}>{error}</div>}
    </div>
  )
}
