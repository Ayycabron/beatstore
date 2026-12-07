import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import { Link } from '../lib/router.jsx'
import { euros } from '../lib/price.js'
import { studioPrice } from '../../../shared/studio.js'
import StudioOffers from '../components/StudioOffers.jsx'
import { Check } from '../components/Icons.jsx'
import styles from './Studio.module.css'

const EMPTY = { offer: 'both', beat: '', name: '', artist: '', email: '', filesLink: '', message: '', consent: false, website: '' }

/** Matériel du studio (config/site.json → studio.gear). Masqué tant que la liste est vide. */
export function StudioGear({ studio }) {
  const gear = (studio?.gear || []).filter((g) => g.items?.length)
  if (!gear.length && !studio?.photo) return null
  return (
    <div className={styles.gear}>
      {studio.photo && <img className={styles.photo} src={studio.photo} alt="Le studio" loading="lazy" />}
      {gear.length > 0 && (
        <dl className={styles.gearList}>
          {gear.map((g) => (
            <div key={g.category}>
              <dt>{g.category}</dt>
              {g.items.map((it) => {
                const { name, desc } = typeof it === 'string' ? { name: it } : it
                return <dd key={name}>{name}{desc && <small>{desc}</small>}</dd>
              })}
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

export default function Studio({ cfg, beats }) {
  const studio = cfg?.site?.studio
  const [form, setForm] = useState(EMPTY)
  const [status, setStatus] = useState({ busy: false, error: '', done: false })
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const price = studio ? studioPrice(studio, form.offer, !!form.beat) : null
  const pct = Number(studio?.prodDiscount) || 0

  useEffect(() => { document.title = `${studio?.title || 'Mix & mastering'} · Prods` }, [studio])

  if (!studio) return <main className={`container ${styles.page}`} />

  const submit = async (e) => {
    e.preventDefault()
    setStatus({ busy: true, error: '', done: false })
    try {
      await api('/api/studio', { method: 'POST', body: form })
      setStatus({ busy: false, error: '', done: true })
    } catch (err) {
      setStatus({ busy: false, error: err.message, done: false })
    }
  }

  return (
    <main className={`container ${styles.page}`}>
      <span className="eyebrow">Studio</span>
      <h1 className={`display ${styles.h1}`}>{studio.title || 'Mix & mastering'}<em>.</em></h1>
      <p className={styles.lead}>{studio.pitch}</p>

      <StudioOffers studio={studio} selected={form.offer} onSelect={(id) => set('offer', id)} />
      {pct > 0 && <p className={styles.deal}><b>−{pct} %</b> si ton son est fait sur une de mes prods (achetée ici ou en exclu).</p>}

      {((studio.gear || []).some((g) => g.items?.length) || studio.photo) && (
        <section className={styles.block}>
          <h2 className={`display ${styles.h2}`}>Le studio</h2>
          <StudioGear studio={studio} />
        </section>
      )}

      <section className={styles.block} id="envoyer">
        <h2 className={`display ${styles.h2}`}>Envoie ton son</h2>
        {status.done ? (
          <div className={styles.done}>
            <span className={styles.check}><Check size={30} /></span>
            <div>
              <b>Demande envoyée.</b> Je te réponds sous {cfg?.site?.replyDelay || '24 h'} sur <b>{form.email}</b> pour caler les détails et le paiement.
            </div>
          </div>
        ) : (
          <form className={styles.form} onSubmit={submit}>
            <div className={styles.row2}>
              <div>
                <label className="label" htmlFor="st-offer">Formule</label>
                <select id="st-offer" className="input" value={form.offer} onChange={(e) => set('offer', e.target.value)}>
                  {[...(studio.services || []).map((s) => [s.id, s.name]), ...((studio.services || []).length > 1 ? [['both', studio.services.map((s) => s.name).join(' + ')]] : [])].map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="st-beat">Fait sur une de mes prods ?</label>
                <select id="st-beat" className="input" value={form.beat} onChange={(e) => set('beat', e.target.value)}>
                  <option value="">Non</option>
                  {(beats || []).map((b) => <option key={b.slug} value={b.slug}>Oui : {b.title}</option>)}
                </select>
              </div>
            </div>
            <div className={styles.row2}>
              <div>
                <label className="label" htmlFor="st-name">Nom et prénom</label>
                <input id="st-name" className="input" value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />
              </div>
              <div>
                <label className="label" htmlFor="st-artist">Nom d'artiste</label>
                <input id="st-artist" className="input" value={form.artist} onChange={(e) => set('artist', e.target.value)} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="st-email">E-mail *</label>
              <input id="st-email" type="email" required className="input" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" />
            </div>
            <div>
              <label className="label" htmlFor="st-files">Lien vers tes pistes (WeTransfer, Drive…)</label>
              <input id="st-files" type="url" className="input" placeholder="https://" value={form.filesLink} onChange={(e) => set('filesLink', e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="st-msg">Ce que tu veux (références, ambiance, délai)</label>
              <textarea id="st-msg" className="input" rows={4} value={form.message} onChange={(e) => set('message', e.target.value)} />
            </div>
            <input className={styles.hp} tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set('website', e.target.value)} aria-hidden="true" />
            <label className={styles.consent}>
              <input type="checkbox" required checked={form.consent} onChange={(e) => set('consent', e.target.checked)} />
              <span>J'accepte que mon e-mail serve à me répondre pour cette demande. <Link to="/mentions">Confidentialité</Link></span>
            </label>
            {status.error && <div className={styles.error} role="alert">{status.error}</div>}
            <div className={styles.submit}>
              {price && (
                <div className={styles.total}>
                  {price.pct > 0 && <s>{euros(price.base)}</s>}
                  <b>{euros(price.total)}</b>
                  {price.pct > 0 && <span>−{price.pct} % prod maison</span>}
                </div>
              )}
              <button className="btn btn-primary btn-lg" disabled={status.busy}>{status.busy ? 'Envoi…' : 'Envoyer la demande'}</button>
            </div>
            <p className={styles.hint}>Rien à payer maintenant : je te réponds avec les détails et le paiement.</p>
          </form>
        )}
      </section>
    </main>
  )
}
