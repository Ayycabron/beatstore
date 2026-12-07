import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { Link } from '../lib/router.jsx'
import { buyable, priceFor, euros } from '../lib/price.js'
import { useAccount } from '../lib/account.js'
import Cover from './Cover.jsx'
import { Close, Check, Mail } from './Icons.jsx'
import sheet from './RequestSheet.module.css'
import styles from './BuySheet.module.css'

const DESC = (l) => (l.exclusive ? 'WAV + pistes · la prod sort du catalogue' : l.limits.stems ? 'WAV + pistes séparées' : 'Fichier WAV')

/** Fenêtre « Acheter » : choix de la licence, nom sur le contrat, puis paiement sur la page sécurisée Stripe. */
export default function BuySheet({ beat, licenses, site, initial, onClose }) {
  const ref = useRef(null)
  const session = useAccount((s) => s.session)
  const options = useMemo(() => (licenses?.licenses || []).filter(buyable), [licenses])
  const [license, setLicense] = useState(initial && options.some((l) => l.id === initial) ? initial : options.find((l) => l.id === 'premium')?.id || options[0]?.id)
  const [form, setForm] = useState({ name: '', artist: '', email: session?.email || '', acceptContract: false, waiveWithdrawal: false })
  const [doc, setDoc] = useState(null)
  const [status, setStatus] = useState({ sending: false, error: '' })

  useEffect(() => {
    ref.current.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = '' }
  }, [])

  const close = () => {
    ref.current.classList.add(sheet.closing)
    setTimeout(onClose, 220)
  }
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const l = options.find((x) => x.id === license)
  const price = l ? priceFor(l, beat) : 0

  // Le contrat exact, prérempli avec le nom saisi (chargé seulement si on l'ouvre)
  const showContract = async () => {
    if (doc) return setDoc(null)
    const [{ marked }, { renderContract }] = await Promise.all([import('marked'), import('../../../shared/contract.js')])
    setDoc(marked.parse(renderContract(l, {
      beat: beat.title, price, licenseeName: form.name, licenseeArtist: form.artist, licenseeEmail: form.email,
      paymentMethod: 'carte bancaire, paiement en ligne sécurisé (Stripe)',
    }, site)))
  }
  useEffect(() => { setDoc(null) }, [license])

  const submit = async (e) => {
    e.preventDefault()
    setStatus({ sending: true, error: '' })
    try {
      const { url } = await api('/api/checkout', { method: 'POST', body: { ...form, beat: beat.slug, license } })
      window.location.assign(url)
    } catch (err) {
      setStatus({ sending: false, error: err.message })
    }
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
        <button className={sheet.close} onClick={close} aria-label="Fermer"><Close size={18} /></button>

        <div className={sheet.beat}>
          <Cover beat={beat} size={68} />
          <div>
            <span className={sheet.kicker}>Acheter une licence</span>
            <h2 id="buy-title" className={sheet.title}>{beat.title}</h2>
            <span className={sheet.meta}>{[beat.bpm && `${beat.bpm} BPM`, beat.key, ...beat.tags].filter(Boolean).join(' · ')}</span>
          </div>
        </div>

        <form onSubmit={submit} className={sheet.form}>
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
            <Link to="/licences" className={styles.compare} onClick={close}>Comparer les licences →</Link>
          </fieldset>

          <div className={sheet.row2}>
            <div>
              <label className="label" htmlFor="by-name">Nom et prénom *</label>
              <input id="by-name" className="input" required minLength={3} autoComplete="name" value={form.name} onChange={(e) => set('name', e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="by-artist">Nom d'artiste</label>
              <input id="by-artist" className="input" value={form.artist} onChange={(e) => set('artist', e.target.value)} />
            </div>
          </div>
          <div className={sheet.emailField}>
            <Mail size={18} />
            <input className="input" type="email" required autoComplete="email" inputMode="email" placeholder="ton@email.com" aria-label="E-mail" value={form.email} onChange={(e) => set('email', e.target.value)} />
          </div>
          <p className={styles.hint}>Le contrat est établi à ce nom. Les fichiers et le contrat arrivent sur cet e-mail.</p>

          <label className={sheet.consent}>
            <input type="checkbox" required checked={form.acceptContract} onChange={(e) => set('acceptContract', e.target.checked)} />
            <span>
              J'accepte le <button type="button" className={styles.inline} onClick={showContract}>contrat de licence {l?.name}</button> et les <Link to="/cgv" onClick={close}>conditions de vente</Link>.
            </span>
          </label>
          {doc && <div className={`doc ${styles.doc}`} dangerouslySetInnerHTML={{ __html: doc }} />}
          <label className={sheet.consent}>
            <input type="checkbox" required checked={form.waiveWithdrawal} onChange={(e) => set('waiveWithdrawal', e.target.checked)} />
            <span>Je veux recevoir les fichiers tout de suite et je renonce à mon droit de rétractation (contenu numérique).</span>
          </label>

          {status.error && <div className={sheet.error} role="alert">{status.error}</div>}

          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={status.sending || !l}>
            {status.sending ? 'Redirection…' : `Payer ${euros(price)}`}
          </button>
          <p className={styles.secure}>Paiement sécurisé par Stripe · CB, Apple Pay, Google Pay{site?.legal?.vatMention ? ` · ${site.legal.vatMention}` : ''}</p>
        </form>
      </div>
    </dialog>
  )
}
