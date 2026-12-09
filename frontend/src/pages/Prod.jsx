import { useEffect, useMemo, useState } from 'react'
import { Link, navigate } from '../lib/router.jsx'
import { player, useIsPlaying, useProgress, usePlayer } from '../player/store.js'
import { usePeaks } from '../player/peaks.js'
import { fmtTime } from '../lib/format.js'
import { buyable, priceFor, euros } from '../lib/price.js'
import { cart, useCart } from '../lib/cart.js'
import { offerLabel } from '../../../shared/offer.js'
import { creditFor } from '../../../shared/collabs.js'
import { moodLabel, instrumentLabel } from '../../../shared/keywords.js'
import Cover from '../components/Cover.jsx'
import Waveform from '../components/Waveform.jsx'
import FavButton from '../components/FavButton.jsx'
import { licenseFeatures } from '../components/LicenseCards.jsx'
import { Play, Pause, Download, Share, Check, Arrow } from '../components/Icons.jsx'
import styles from './Prod.module.css'

export default function Prod({ slug, cfg, beats, onRequest, onBuy }) {
  const beat = beats?.find((b) => b.slug === slug)
  const playing = useIsPlaying(slug)
  const progress = useProgress(slug)
  const live = usePlayer((s) => (s.current?.slug === slug ? s.duration : 0))
  const peaks = usePeaks(slug, !!beat)
  const [copied, setCopied] = useState(false)
  const inCart = useCart((s) => s.items.find((i) => i.beat === slug)?.license)
  const payments = cfg?.payments?.enabled
  const site = cfg?.site

  useEffect(() => {
    if (beat) document.title = `${beat.title} · ${site?.producerName || 'Prods'}`
  }, [beat, site])

  const similar = useMemo(() => {
    if (!beat || !beats) return []
    const shared = (k) => (b) => (b[k] || []).filter((t) => (beat[k] || []).includes(t)).length
    const score = (b) => shared('tags')(b) * 10 + shared('moods')(b) * 6 + shared('instruments')(b) * 2 - Math.abs((b.bpm || 0) - (beat.bpm || 0)) / 10
    return beats.filter((b) => b.slug !== beat.slug).sort((a, b) => score(b) - score(a)).slice(0, 4)
  }, [beat, beats])

  if (!beats) return <main className="container" style={{ minHeight: '70vh' }} />
  if (!beat) {
    return (
      <main className={`container ${styles.missing}`}>
        <span className="eyebrow">Prod introuvable</span>
        <h1 className="display">Plus dispo<em>.</em></h1>
        <p>Cette prod a été vendue en exclu ou retirée du catalogue.</p>
        <Link to="/#catalogue" className="btn btn-primary">Voir le catalogue</Link>
      </main>
    )
  }

  const duration = live || beat.duration || peaks?.duration
  const options = (cfg?.licenses?.licenses || []).filter(buyable)
  const exclu = (cfg?.licenses?.licenses || []).find((l) => l.exclusive && l.offer)
  const listed = [...options, ...(exclu ? [exclu] : [])]
  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: beat.title, url })
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800) }
    } catch { /* partage annulé */ }
  }

  return (
    <main className="container">
      <nav className={styles.crumbs} aria-label="Fil d'Ariane">
        <Link to="/#catalogue">Catalogue</Link> <span>/</span> <span aria-current="page">{beat.title}</span>
      </nav>

      <section className={styles.hero}>
        <button className={styles.art} onClick={() => player.play(beat)} aria-label={playing ? 'Pause' : `Écouter ${beat.title}`}>
          <Cover beat={beat} className={styles.cover}>
            <span className={styles.bigPlay}>{playing ? <Pause size={30} /> : <Play size={30} />}</span>
          </Cover>
        </button>

        <div className={styles.info}>
          <span className="eyebrow">{beat.featured ? 'Nouveauté' : 'Prod originale'}</span>
          <h1 className={`display ${styles.title}`}>{beat.title}</h1>
          {beat.collabs?.length > 0 && <p className={styles.collab}>{creditFor(cfg?.site?.creditLine || 'Prod.', beat.collabs)}</p>}
          <dl className={styles.facts}>
            <div><dt>BPM</dt><dd>{beat.bpm || '–'}</dd></div>
            <div><dt>Tonalité</dt><dd>{beat.key || '–'}</dd></div>
            <div><dt>Durée</dt><dd>{duration ? fmtTime(duration) : '–'}</dd></div>
          </dl>
          {(beat.tags.length > 0 || beat.moods?.length > 0 || beat.instruments?.length > 0) && (
            <div className={styles.tags}>
              {beat.tags.map((t) => <Link key={t} to={`/?style=${encodeURIComponent(t)}#catalogue`} className="chip" title="Voir les prods dans ce style">{t}</Link>)}
              {[...new Set((beat.moods || []).map(moodLabel))].map((m) => <Link key={m} to={`/?mood=${encodeURIComponent(m)}#catalogue`} className={`chip ${styles.moodChip}`} title="Voir les prods dans cette ambiance">{m}</Link>)}
              {[...new Set((beat.instruments || []).map(instrumentLabel))].map((i) => <Link key={i} to={`/?instrument=${encodeURIComponent(i)}#catalogue`} className={`chip ${styles.instrChip}`}>{i}</Link>)}
            </div>
          )}

          <div className={styles.wave}>
            <button className={styles.play} onClick={() => player.play(beat)} aria-label={playing ? 'Pause' : 'Lecture'}>
              {playing ? <Pause size={20} /> : <Play size={20} />}
            </button>
            <Waveform slug={beat.slug} progress={progress} active={progress > 0 || playing} onSeek={(r) => player.play(beat, r)} height={56} bars={110} />
          </div>

          <div className={styles.actions}>
            {payments && <button className="btn btn-primary btn-lg" onClick={() => onBuy(beat)}>Acheter{options.length ? ` · dès ${euros(Math.min(...options.map((l) => priceFor(l, beat))))}` : ''}</button>}
            {!payments && <button className="btn btn-lg btn-primary" onClick={() => onRequest(beat)}><Download size={16} /> Recevoir la prod</button>}
            <FavButton beat={beat} label />
            <button className={`btn btn-ghost btn-lg ${styles.share}`} onClick={share}>{copied ? <><Check size={16} /> Lien copié</> : <><Share size={16} /> Partager</>}</button>
          </div>
          <p className={styles.note}>Écoute uniquement sur le site. {payments ? 'Les fichiers arrivent par e-mail après l\'achat.' : 'Les fichiers arrivent par e-mail après la demande.'}</p>
        </div>
      </section>

      {site?.showPricesOnSite && listed.length > 0 && (
        <section className={styles.block}>
          <div className={styles.blockHead}>
            <h2 className={`display ${styles.h2}`}>Licences</h2>
            <Link to="/licences" className={styles.more}>Tout comparer <Arrow size={14} /></Link>
          </div>
          {payments && site?.offer && <p className={styles.offer}><b>{offerLabel(site.offer)}</b> 3 prods dans le panier : la moins chère est offerte (hors exclu).</p>}
          <ol className={styles.licenses}>
            {listed.map((l) => (
              <li key={l.id} className={l.exclusive ? styles.exclu : ''}>
                <div className={styles.lName}><b>{l.name}</b><small>{l.exclusive ? 'WAV + pistes · retirée du catalogue' : l.limits.stems ? 'WAV + pistes' : 'WAV'}</small></div>
                <ul className={styles.lFeat}>{licenseFeatures(l).filter(([, ok]) => ok).slice(0, 3).map(([f]) => <li key={f}>{f}</li>)}</ul>
                <span className={styles.lPrice}>{l.offer && <small>dès </small>}{euros(priceFor(l, beat))}</span>
                {payments && l.offer
                  ? <button className="btn btn-sm" onClick={() => onBuy(beat, l.id)}>Faire une offre</button>
                  : payments
                  ? <button className={`btn btn-sm ${inCart === l.id ? 'btn-primary' : ''}`} onClick={() => (inCart === l.id ? cart.show() : cart.add(beat, l.id))}>{inCart === l.id ? <><Check size={14} /> Au panier</> : 'Ajouter'}</button>
                  : <button className="btn btn-sm" onClick={() => onRequest(beat)}>Demander</button>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {similar.length > 0 && (
        <section className={styles.block}>
          <h2 className={`display ${styles.h2}`}>Dans le même style</h2>
          <div className={styles.similar}>
            {similar.map((b) => (
              <a key={b.slug} href={`/prod/${b.slug}`} className={styles.card} onClick={(e) => { e.preventDefault(); navigate(`/prod/${b.slug}`) }}>
                <Cover beat={b} className={styles.cardCover} />
                <b>{b.title}</b>
                <span>{[b.bpm && `${b.bpm} BPM`, b.key].filter(Boolean).join(' · ')}</span>
              </a>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
