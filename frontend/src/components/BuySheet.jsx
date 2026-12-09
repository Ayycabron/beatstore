import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '../lib/router.jsx'
import { api } from '../lib/api.js'
import { buyable, priceFor, euros } from '../lib/price.js'
import { cart } from '../lib/cart.js'
import { offerLabel } from '../../../shared/offer.js'
import Cover from './Cover.jsx'
import { Close, Check, Cart } from './Icons.jsx'
import sheet from './RequestSheet.module.css'
import styles from './BuySheet.module.css'

const DESC = (l) => (l.offer ? 'Fais ton offre · WAV + pistes · la prod sort du catalogue' : DESC_(l))
const DESC_ = (l) => (l.exclusive ? 'WAV + pistes · la prod sort du catalogue' : l.limits.stems ? 'WAV + pistes séparées' : 'Fichier WAV')

/** Fenêtre « Acheter » : choix de la licence, puis panier (ou paiement direct). */
export default function BuySheet({ beat, licenses, site, initial, onClose }) {
  const ref = useRef(null)
  const exclu = useMemo(() => (licenses?.licenses || []).find((l) => l.exclusive && l.offer), [licenses])
  const options = useMemo(() => [...(licenses?.licenses || []).filter(buyable), ...(exclu ? [exclu] : [])], [licenses, exclu])
  const inCart = cart.has(beat.slug)
  const pick = [initial, inCart?.license, 'pro'].find((id) => id && options.some((l) => l.id === id)) || options[0]?.id
  const [license, setLicense] = useState(pick)
  const [full, setFull] = useState(false)

  useEffect(() => {
    ref.current.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = '' }
  }, [])

  const close = (after) => {
    ref.current.classList.add(sheet.closing)
    setTimeout(() => { onClose(); after?.() }, 220)
  }
  const add = (open) => {
    if (!cart.add(beat, license, { open: false })) return setFull(true)
    close(open ? () => cart.show() : undefined)
  }

  return (
    <dialog
      ref={ref}
      className={`${sheet.dialog} ${styles.dialog}`}
      aria-labelledby="buy-title"
      onCancel={(e) => { e.preventDefault(); close() }}
      onClick={(e) => e.target === ref.current && close()}
    >
      <div className={sheet.sheet}>
        <span className={sheet.grabber} aria-hidden="true" />
        <button className={sheet.close} onClick={() => close()} aria-label="Fermer"><Close size={18} /></button>

        <div className={sheet.beat}>
          <Cover beat={beat} size={68} />
          <div>
            <span className={sheet.kicker}>Choisir une licence</span>
            <h2 id="buy-title" className={sheet.title}>{beat.title}</h2>
            <span className={sheet.meta}>{[beat.bpm && `${beat.bpm} BPM`, beat.key, ...beat.tags].filter(Boolean).join(' · ')}</span>
          </div>
        </div>

        <div className={sheet.form}>
          {site?.offer && (
            <p className={styles.offer}><b>{offerLabel(site.offer)}</b> Sur 3 prods dans le panier, la moins chère est offerte (hors exclu).</p>
          )}
          <fieldset className={styles.options}>
            <legend className="label">Licence</legend>
            {options.map((o) => (
              <label key={o.id} className={`${styles.option} ${license === o.id ? styles.selected : ''}`}>
                <input type="radio" name="license" value={o.id} checked={license === o.id} onChange={() => setLicense(o.id)} />
                <span className={styles.radio} aria-hidden="true">{license === o.id && <Check size={12} />}</span>
                <span className={styles.optText}>
                  <b>{o.name}</b>
                  <small>{DESC(o)}</small>
                </span>
                <span className={styles.optPrice}>{o.offer && <small className={styles.from}>dès </small>}{euros(priceFor(o, beat))}</span>
              </label>
            ))}
            <Link to="/licences" className={styles.compare} onClick={() => close()}>Comparer les licences →</Link>
          </fieldset>

          {exclu && license === exclu.id ? (
            <OfferForm beat={beat} min={priceFor(exclu, beat)} site={site} onClose={() => close()} />
          ) : (
            <>
              {full && <div className={sheet.error} role="alert">Panier plein (10 prods maximum). Paie ce panier d'abord.</div>}
              <div className={styles.buttons}>
                <button className="btn btn-lg" onClick={() => add(false)}><Cart size={16} /> {inCart ? 'Mettre à jour' : 'Ajouter au panier'}</button>
                <button className="btn btn-primary btn-lg" onClick={() => add(true)}>Acheter maintenant</button>
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}

/** Exclusivité sur offre : le rappeur propose son prix (minimum affiché), réponse par e-mail. */
function OfferForm({ beat, min, site, onClose }) {
  const [f, setF] = useState({ amount: String(min), name: '', artist: '', email: '', message: '', consent: false, website: '' })
  const [st, setSt] = useState({ sending: false, error: '', done: null })
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const low = Number(f.amount) < min

  const submit = async (e) => {
    e.preventDefault()
    if (low) return setSt({ sending: false, error: `L'offre minimum est de ${euros(min)}.`, done: null })
    setSt({ sending: true, error: '', done: null })
    try {
      const res = await api('/api/offers', { method: 'POST', body: { ...f, beat: beat.slug } })
      setSt({ sending: false, error: '', done: res })
    } catch (err) {
      setSt({ sending: false, error: err.message, done: null })
    }
  }

  if (st.done) {
    return (
      <div className={sheet.done}>
        <div className={sheet.checkmark}><Check size={30} /></div>
        <h3>Offre <span className="accent-word">envoyée.</span></h3>
        <p className="muted">Ton offre de <b>{euros(st.done.amount)}</b> est partie. Réponse sur <b>{f.email}</b> sous {site?.replyDelay || '24 h'} : si elle est acceptée, tu reçois le lien de paiement.</p>
        <p className={sheet.small}>Tant que ce n'est pas payé, la prod reste en vente. Rien reçu ? Regarde dans tes spams.</p>
        <button className="btn" onClick={onClose}>Continuer à écouter</button>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className={styles.offerForm}>
      <p className={styles.hint}>Propose ton prix pour avoir la prod à toi seul. Si j'accepte, tu reçois un lien de paiement et elle sort du catalogue.</p>
      <div>
        <label className="label" htmlFor="of-amount">Ton offre (minimum {euros(min)})</label>
        <div className={styles.amount}>
          <input id="of-amount" className="input" type="number" inputMode="numeric" min={min} step="1" required value={f.amount} onChange={(e) => set('amount', e.target.value)} aria-invalid={low || undefined} />
          <span aria-hidden="true">€</span>
        </div>
      </div>
      <div className={sheet.row2}>
        <div>
          <label className="label" htmlFor="of-name">Nom et prénom</label>
          <input id="of-name" className="input" required minLength={3} autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="of-artist">Nom d'artiste</label>
          <input id="of-artist" className="input" value={f.artist} onChange={(e) => set('artist', e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="of-email">E-mail</label>
        <input id="of-email" className="input" type="email" required autoComplete="email" inputMode="email" placeholder="ton@email.com" value={f.email} onChange={(e) => set('email', e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="of-msg">Message (optionnel)</label>
        <textarea id="of-msg" className="input" rows={2} maxLength={1000} placeholder="Ton projet, la date de sortie…" value={f.message} onChange={(e) => set('message', e.target.value)} />
      </div>
      <div className={sheet.hp} aria-hidden="true">
        <label>Ne pas remplir <input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} /></label>
      </div>
      <label className={sheet.consent}>
        <input type="checkbox" required checked={f.consent} onChange={(e) => set('consent', e.target.checked)} />
        <span>J'accepte que mon e-mail serve à répondre à cette offre. <Link to="/mentions" onClick={onClose}>Confidentialité</Link></span>
      </label>
      {st.error && <div className={sheet.error} role="alert">{st.error}</div>}
      <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={st.sending}>
        {st.sending ? 'Envoi…' : `Envoyer mon offre${Number(f.amount) >= min ? ` · ${euros(Number(f.amount))}` : ''}`}
      </button>
    </form>
  )
}
