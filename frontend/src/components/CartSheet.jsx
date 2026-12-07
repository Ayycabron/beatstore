import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { Link, navigate } from '../lib/router.jsx'
import { buyable, priceFor, euros } from '../lib/price.js'
import { cart, useCart } from '../lib/cart.js'
import { useAccount } from '../lib/account.js'
import { applyOffer, offerLabel } from '../../../shared/offer.js'
import Cover from './Cover.jsx'
import { Close, Mail, Cart } from './Icons.jsx'
import sheet from './RequestSheet.module.css'
import styles from './CartSheet.module.css'

/** Panier (tiroir à droite, feuille en bas sur mobile) : licences, offre, puis paiement Stripe. */
export default function CartSheet({ beats, licenses, site }) {
  const ref = useRef(null)
  const items = useCart((s) => s.items)
  const session = useAccount((s) => s.session)
  const [form, setForm] = useState({ name: '', artist: '', email: session?.email || '', acceptContract: false, waiveWithdrawal: false })
  const [status, setStatus] = useState({ sending: false, error: '' })
  const options = useMemo(() => (licenses?.licenses || []).filter(buyable), [licenses])

  useEffect(() => {
    ref.current.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = '' }
  }, [])

  // Prods vendues entre-temps : retirées du panier
  useEffect(() => {
    if (!items.length) return
    api('/api/cart', { method: 'POST', body: { items } }).then((r) => cart.prune(r.unavailable)).catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    ref.current.classList.add(styles.closing)
    setTimeout(() => cart.hide(), 220)
  }
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const lines = useMemo(() => items.map((i) => {
    const beat = beats?.find((b) => b.slug === i.beat)
    const license = options.find((l) => l.id === i.license)
    return beat && license ? { ...i, beat, license, price: priceFor(license, beat), exclusive: !!license.exclusive } : null
  }).filter(Boolean), [items, beats, options])
  const calc = applyOffer(lines, site?.offer)
  const n = lines.length
  const eligible = lines.filter((l) => !l.exclusive).length
  const size = site?.offer ? site.offer.buy + site.offer.free : 0
  const progress = size ? eligible % size : 0

  const submit = async (e) => {
    e.preventDefault()
    setStatus({ sending: true, error: '' })
    try {
      const { url } = await api('/api/checkout', { method: 'POST', body: { ...form, items: lines.map((l) => ({ beat: l.beat.slug, license: l.license.id })) } })
      window.location.assign(url)
    } catch (err) {
      setStatus({ sending: false, error: err.message })
      if (err.status === 409) api('/api/cart', { method: 'POST', body: { items } }).then((r) => cart.prune(r.unavailable)).catch(() => {})
    }
  }

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="cart-title"
      onCancel={(e) => { e.preventDefault(); close() }}
      onClick={(e) => e.target === ref.current && close()}
    >
      <div className={styles.panel}>
        <header className={styles.head}>
          <h2 id="cart-title" className={styles.title}>Panier <span>{n}</span></h2>
          <button className={sheet.close} style={{ position: 'static' }} onClick={close} aria-label="Fermer"><Close size={18} /></button>
        </header>

        {site?.offer && (
          <div className={styles.offer}>
            <div className={styles.offerTop}>
              <b>{offerLabel(site.offer)}</b>
              <span>{calc.discount > 0 ? `−${euros(calc.discount)}` : ''}</span>
            </div>
            <div className={styles.steps} aria-hidden="true">
              {Array.from({ length: size }, (_, i) => <i key={i} className={i < progress || (progress === 0 && eligible > 0) ? styles.on : ''} />)}
            </div>
            <p>
              {eligible === 0 ? `Ajoute ${size} prods : la moins chère est offerte.`
                : progress === site.offer.buy ? 'Ajoute encore 1 prod : la moins chère du lot est offerte.'
                  : progress === 0 ? `C'est appliqué 🔥 ${calc.items.filter((i) => i.free).length > 1 ? 'Les prods offertes sont' : 'La prod offerte est'} marquée${calc.items.filter((i) => i.free).length > 1 ? 's' : ''} ci-dessous.`
                    : `Encore ${size - progress} prod${size - progress > 1 ? 's' : ''} et la moins chère est offerte.`}
              {lines.some((l) => l.exclusive) && ' Les exclus ne comptent pas.'}
            </p>
          </div>
        )}

        {n === 0 ? (
          <div className={styles.empty}>
            <Cart size={28} />
            <p>Ton panier est vide.</p>
            <button className="btn" onClick={() => { close(); navigate('/#catalogue') }}>Voir le catalogue</button>
          </div>
        ) : (
          <>
            <ol className={styles.items}>
              {calc.items.map((l) => (
                <li key={l.beat.slug} className={l.free ? styles.free : ''}>
                  <a href={`/prod/${l.beat.slug}`} onClick={(e) => { e.preventDefault(); close(); navigate(`/prod/${l.beat.slug}`) }}>
                    <Cover beat={l.beat} size={56} />
                  </a>
                  <div className={styles.itemMain}>
                    <b>{l.beat.title}</b>
                    <select className={styles.select} value={l.license.id} onChange={(e) => cart.setLicense(l.beat.slug, e.target.value)} aria-label={`Licence pour ${l.beat.title}`}>
                      {options.map((o) => <option key={o.id} value={o.id}>{o.name} · {euros(priceFor(o, l.beat))}</option>)}
                    </select>
                  </div>
                  <div className={styles.price}>
                    {l.free ? <><s>{euros(l.price)}</s><em>Offerte</em></> : euros(l.price)}
                  </div>
                  <button className={styles.remove} onClick={() => cart.remove(l.beat.slug)} aria-label={`Retirer ${l.beat.title}`}><Close size={14} /></button>
                </li>
              ))}
            </ol>

            <dl className={styles.totals}>
              <div><dt>Sous-total</dt><dd>{euros(calc.subtotal)}</dd></div>
              {calc.discount > 0 && <div className={styles.discount}><dt>Offre {offerLabel(site.offer)}</dt><dd>−{euros(calc.discount)}</dd></div>}
              <div className={styles.total}><dt>Total</dt><dd>{euros(calc.total)}</dd></div>
            </dl>

            <form onSubmit={submit} className={styles.form}>
              <div className={sheet.row2}>
                <div>
                  <label className="label" htmlFor="ct-name">Nom et prénom *</label>
                  <input id="ct-name" className="input" required minLength={3} autoComplete="name" value={form.name} onChange={(e) => set('name', e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ct-artist">Nom d'artiste</label>
                  <input id="ct-artist" className="input" value={form.artist} onChange={(e) => set('artist', e.target.value)} />
                </div>
              </div>
              <div className={sheet.emailField}>
                <Mail size={18} />
                <input className="input" type="email" required autoComplete="email" inputMode="email" placeholder="ton@email.com" aria-label="E-mail" value={form.email} onChange={(e) => set('email', e.target.value)} />
              </div>
              <p className={styles.hint}>Un contrat à ce nom par prod. Les fichiers et les contrats arrivent sur cet e-mail.</p>
              <label className={sheet.consent}>
                <input type="checkbox" required checked={form.acceptContract} onChange={(e) => set('acceptContract', e.target.checked)} />
                <span>J'accepte {n > 1 ? 'les contrats' : 'le contrat'} de licence (<Link to="/licences" onClick={close}>lire</Link>) et les <Link to="/cgv" onClick={close}>conditions de vente</Link>.</span>
              </label>
              <label className={sheet.consent}>
                <input type="checkbox" required checked={form.waiveWithdrawal} onChange={(e) => set('waiveWithdrawal', e.target.checked)} />
                <span>Je veux recevoir les fichiers tout de suite et je renonce à mon droit de rétractation (contenu numérique).</span>
              </label>
              {status.error && <div className={sheet.error} role="alert">{status.error}</div>}
              <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={status.sending || calc.total <= 0}>
                {status.sending ? 'Redirection…' : `Payer ${euros(calc.total)}`}
              </button>
              <p className={styles.secure}>Paiement sécurisé Stripe · CB, Apple Pay, Google Pay · code promo possible{site?.legal?.vatMention ? ` · ${site.legal.vatMention}` : ''}</p>
            </form>
          </>
        )}
      </div>
    </dialog>
  )
}
