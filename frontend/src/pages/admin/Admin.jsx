import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import RequestCard from './RequestCard.jsx'
import ContractGen from './ContractGen.jsx'
import Sales from './Sales.jsx'
import Cover from '../../components/Cover.jsx'
import { STATUS, fmtDate, storage } from './shared.js'
import { euros } from '../../lib/price.js'
import s from './admin.module.css'

const FILTERS = [['open', 'À traiter'], ['new', STATUS.new], ['link_sent', STATUS.link_sent], ['offers_sent', STATUS.offers_sent], ['sold', 'Vendues'], ['all', 'Tout']]

function MailTest({ token }) {
  const [state, setState] = useState({ busy: false, msg: '' })
  const run = async () => {
    setState({ busy: true, msg: '' })
    try {
      const r = await api('/api/admin/mail-test', { method: 'POST', token })
      setState({ busy: false, msg: `E-mail de test envoyé à ${r.to}. Vérifie ta boîte (et les spams).` })
    } catch (e) {
      setState({ busy: false, msg: e.message })
    }
  }
  return (
    <div className={s.alert} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
      <span>{state.msg || 'E-mails configurés.'}</span>
      <button className="btn btn-sm" disabled={state.busy} onClick={run}>{state.busy ? 'Envoi…' : 'Envoyer un e-mail de test'}</button>
    </div>
  )
}

export default function Admin({ cfg }) {
  const [token, setToken] = useState(storage.get('bs_admin'))
  const [status, setStatus] = useState(null)
  const [data, setData] = useState({ requests: [], links: {} })
  const [beats, setBeats] = useState([])
  const [orders, setOrders] = useState([])
  const [studio, setStudio] = useState([])
  const [error, setError] = useState('')
  const [tab, setTab] = useState('requests')
  const [filter, setFilter] = useState('open')
  const [prefill, setPrefill] = useState(null)

  const logout = () => { storage.session('bs_admin', null); setToken('') }

  const load = useCallback(async () => {
    if (!token) return
    try {
      const [st, d, b, o, sr] = await Promise.all([
        api('/api/admin/status', { token }),
        api('/api/admin/requests', { token }),
        api('/api/admin/beats', { token }),
        api('/api/admin/orders', { token }),
        api('/api/admin/studio', { token }).catch(() => []),
      ])
      setStatus(st); setData(d); setBeats(b); setOrders(o.orders); setStudio(sr); setError('')
    } catch (e) {
      if (e.status === 401) logout()
      setError(e.message)
    }
  }, [token])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!token) return
    const id = setInterval(load, 60_000) // nouvelles demandes sans recharger
    return () => clearInterval(id)
  }, [token, load])

  if (!token) return <Login error={error} onLogin={(pwd) => { storage.session('bs_admin', pwd); setToken(pwd) }} />

  const counts = data.requests.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] || 0) + 1 }), {})
  const visible = data.requests.filter((r) => (filter === 'open' ? !['sold', 'closed'].includes(r.status) : filter === 'all' || r.status === filter))

  return (
    <main className={`container ${s.admin}`}>
      <header className={`${s.head} no-print`}>
        <div>
          <span className="eyebrow">Espace producteur</span>
          <h1 className="display">Admin</h1>
        </div>
        <div className={s.headActions}>
          <button className="btn btn-ghost btn-sm" onClick={load}>Rafraîchir</button>
          <button className="btn btn-ghost btn-sm" onClick={logout}>Déconnexion</button>
        </div>
      </header>

      <div className={`${s.kpis} no-print`}>
        <div><span>Nouvelles</span><b>{counts.new || 0}</b></div>
        <div><span>En cours</span><b>{(counts.link_sent || 0) + (counts.offers_sent || 0)}</b></div>
        <div><span>Ventes en ligne</span><b>{euros(orders.filter((o) => o.status !== 'refunded').reduce((t, o) => t + o.amount, 0))}</b></div>
        <div><span>Prods en ligne</span><b>{beats.filter((b) => !b.sold).length}</b></div>
      </div>

      {status && (
        <div className="no-print">
          {!status.mailReady && <div className={s.alert}>SMTP non configuré : les e-mails ne partent pas (ils s'affichent dans les logs du serveur).</div>}
          {status.mailReady && <MailTest token={token} />}
          {!status.producerEmail && <div className={s.alert}>PRODUCER_EMAIL non défini : tu ne reçois pas les notifications de demande.</div>}
          {status.storageBackend === 'local' && <div className={s.alert}>Demandes stockées sur le disque du serveur : sur un hébergeur gratuit elles peuvent disparaître au redéploiement. Configure Dropbox pour les garder.</div>}
        </div>
      )}
      {error && <div className={`${s.alert} ${s.alertError}`}>{error}</div>}

      <div className={`${s.tabs} no-print`} role="tablist">
        {[['requests', `Demandes`, counts.new], ['sales', 'Ventes', new Set(orders.filter((o) => o.status === 'paid').map((o) => o.sessionId)).size], ['studio', 'Mix', studio.filter((x) => x.status === 'new').length], ['beats', 'Prods', null], ['contract', 'Contrat', null], ['links', 'Liens auto', Object.keys(data.links).length]].map(([k, label, n]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={s.tab} onClick={() => setTab(k)}>
            {label}{n ? <span className={s.badge}>{n}</span> : null}
          </button>
        ))}
      </div>

      {tab === 'requests' && (
        <>
          <div className={`${s.filters} no-print`}>
            {FILTERS.map(([k, label]) => <button key={k} className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>)}
          </div>
          <div className={s.list}>
            {visible.map((r) => (
              <RequestCard
                key={r.id}
                r={r}
                token={token}
                usages={cfg?.usages}
                beat={beats.find((b) => b.slug === r.beat)}
                autoLink={data.links[r.beat]}
                onChange={load}
                onContract={() => { setPrefill(r); setTab('contract') }}
              />
            ))}
            {!visible.length && <div className={s.empty}>Rien à traiter. Les nouvelles demandes apparaissent ici.</div>}
          </div>
        </>
      )}

      {tab === 'sales' && <Sales orders={orders} token={token} status={status} onChange={load} />}

      {tab === 'studio' && (
        <div className={s.list}>
          {studio.map((x) => (
            <div key={x.id} className={s.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
                <b style={{ textTransform: 'uppercase' }}>{x.offerName} · {euros(x.total)}{x.pct ? ` (−${x.pct} %, sur « ${x.beatTitle} »)` : ''}</b>
                <select className="input" style={{ width: 'auto', height: 36 }} value={x.status} onChange={async (e) => { await api(`/api/admin/studio/${x.id}`, { method: 'PUT', token, body: { status: e.target.value } }); load() }}>
                  {[['new', 'Nouvelle'], ['in_progress', 'En cours'], ['done', 'Livrée'], ['cancelled', 'Annulée']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              <div className={s.meta}>{[x.name, x.artist && `« ${x.artist} »`].filter(Boolean).join(' ')} · <a href={`mailto:${x.email}?subject=${encodeURIComponent(x.offerName)}`}>{x.email}</a> · {fmtDate(x.createdAt)}</div>
              {x.filesLink && <div className={s.meta}>Pistes : <a href={x.filesLink} target="_blank" rel="noreferrer">{x.filesLink}</a></div>}
              {x.message && <p className={s.msg}>{x.message}</p>}
            </div>
          ))}
          {!studio.length && <div className={s.empty}>Aucune demande de mix ou mastering.</div>}
        </div>
      )}

      {tab === 'beats' && (
        <div className={s.list}>
          <p className="muted" style={{ margin: '0 0 8px' }}>
            Collabs détectées dans le nom des fichiers (liste dans <code>config/collabs.json</code>, ex. « TITRE x KANDY_140bpm_Am_TRAP.mp3 »). Pour corriger une prod : <code>"collabs": ["Achille"]</code> dans <code>config/beats.json</code>.
          </p>
          {beats.map((b) => (
            <div key={b.slug} className={s.card} style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', opacity: b.sold ? 0.5 : 1 }}>
              <Cover beat={b} size={44} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <b style={{ textTransform: 'uppercase' }}>{b.title}</b>
                <div className={s.meta}>{[b.bpm && `${b.bpm} BPM`, b.key, ...b.tags].filter(Boolean).join(' · ')}{b.sold ? ' · vendue en exclu' : ''}</div>
                <div className={s.meta}>{b.file}</div>
              </div>
              {b.collabs?.length ? <span className="pill">Collab {b.collabs.join(' × ')}</span> : <span className={s.meta}>Solo</span>}
            </div>
          ))}
          {!beats.length && <div className={s.empty}>Aucune prod.</div>}
        </div>
      )}

      {tab === 'contract' && <ContractGen cfg={cfg} status={status} beats={beats} prefill={prefill} />}

      {tab === 'links' && (
        <div className={s.list}>
          <p className="muted" style={{ margin: '0 0 8px' }}>
            En envoyant un lien avec « réutiliser », les demandes suivantes pour la même prod le reçoivent automatiquement jusqu'à la date indiquée.
          </p>
          {Object.entries(data.links).map(([slug, l]) => {
            const expired = new Date(l.expiresAt) < new Date()
            return (
              <div key={slug} className={s.card} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <b>{beats.find((b) => b.slug === slug)?.title || slug}</b>
                  <div className={s.meta}>{l.url}</div>
                  <div className={s.meta}>{expired ? 'Expiré le' : 'Jusqu\'au'} {fmtDate(l.expiresAt)}</div>
                </div>
                <button className="btn btn-danger btn-sm" onClick={async () => { await api(`/api/admin/links/${slug}`, { method: 'DELETE', token }); load() }}>Supprimer</button>
              </div>
            )
          })}
          {!Object.keys(data.links).length && <div className={s.empty}>Aucun lien réutilisable.</div>}
        </div>
      )}
    </main>
  )
}

function Login({ onLogin, error }) {
  const [pwd, setPwd] = useState('')
  return (
    <main className={`container ${s.login}`}>
      <form className={s.loginCard} onSubmit={(e) => { e.preventDefault(); onLogin(pwd) }}>
        <span className="eyebrow">Espace producteur</span>
        <h1 className="display">Admin</h1>
        <label className="label" htmlFor="pwd">Mot de passe</label>
        <input id="pwd" className="input" type="password" autoComplete="current-password" value={pwd} onChange={(e) => setPwd(e.target.value)} autoFocus />
        {error && <div className={`${s.alert} ${s.alertError}`}>{error}</div>}
        <button className="btn btn-block" disabled={!pwd}>Entrer</button>
      </form>
    </main>
  )
}
