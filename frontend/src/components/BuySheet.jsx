import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '../lib/router.jsx'
import { buyable, priceFor, euros } from '../lib/price.js'
import { cart } from '../lib/cart.js'
import { offerLabel } from '../../../shared/offer.js'
import Cover from './Cover.jsx'
import { Close, Check, Cart } from './Icons.jsx'
import sheet from './RequestSheet.module.css'
import styles from './BuySheet.module.css'

const DESC = (l) => (l.exclusive ? 'WAV + pistes · la prod sort du catalogue' : l.limits.stems ? 'WAV + pistes séparées' : 'Fichier WAV')

/** Fenêtre « Acheter » : choix de la licence, puis panier (ou paiement direct). */
export default function BuySheet({ beat, licenses, site, initial, onClose }) {
  const ref = useRef(null)
  const options = useMemo(() => (licenses?.licenses || []).filter(buyable), [licenses])
  const inCart = cart.has(beat.slug)
  const pick = [initial, inCart?.license, 'premium'].find((id) => id && options.some((l) => l.id === id)) || options[0]?.id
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
                <span className={styles.optPrice}>{euros(priceFor(o, beat))}</span>
              </label>
            ))}
            <Link to="/licences" className={styles.compare} onClick={() => close()}>Comparer les licences →</Link>
          </fieldset>

          {full && <div className={sheet.error} role="alert">Panier plein (10 prods maximum). Paie ce panier d'abord.</div>}

          <div className={styles.buttons}>
            <button className="btn btn-lg" onClick={() => add(false)}><Cart size={16} /> {inCart ? 'Mettre à jour' : 'Ajouter au panier'}</button>
            <button className="btn btn-primary btn-lg" onClick={() => add(true)}>Acheter maintenant</button>
          </div>
        </div>
      </div>
    </dialog>
  )
}
