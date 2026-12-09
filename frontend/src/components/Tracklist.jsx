import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { player, useIsCurrent, useIsPlaying, usePlayer, useProgress } from '../player/store.js'
import { fmtTime } from '../lib/format.js'
import { usePeaks } from '../player/peaks.js'
import Cover from './Cover.jsx'
import Waveform from './Waveform.jsx'
import Equalizer from './Equalizer.jsx'
import { Play, Pause, Download, Cart } from './Icons.jsx'
import FavButton from './FavButton.jsx'
import { navigate } from '../lib/router.jsx'
import { moodLabel } from '../../../shared/keywords.js'
import CatalogFilters from './CatalogFilters.jsx'
import { matches, fromQuery, toQuery } from '../lib/filters.js'
import styles from './Tracklist.module.css'

const PAGE = 10

const SORTS = {
  recent: ['Récentes', (a, b) => Number(b.featured) - Number(a.featured)],
  bpmAsc: ['BPM ↑', (a, b) => (a.bpm || 0) - (b.bpm || 0)],
  bpmDesc: ['BPM ↓', (a, b) => (b.bpm || 0) - (a.bpm || 0)],
  title: ['A → Z', (a, b) => a.title.localeCompare(b.title)],
}

export default function Tracklist({ beats, onRequest, onBuy }) {
  // Filtres repris de l'adresse (?style=TRAP&mood=Sombre&bpm=120-140…) : un lien filtré se partage
  const [filters, setFilters] = useState(() => fromQuery(window.location.search))
  const [sort, setSort] = useState('recent')
  const [shown, setShown] = useState(PAGE)

  useEffect(() => {
    const url = window.location.pathname + toQuery(filters) + window.location.hash
    if (url !== window.location.pathname + window.location.search + window.location.hash) window.history.replaceState(window.history.state, '', url)
  }, [filters])

  const list = useMemo(() => beats.filter((b) => matches(b, filters)).sort(SORTS[sort][1]), [beats, filters, sort])
  // 10 par 10 : on repart des 10 premières dès que les filtres ou le tri changent
  useEffect(() => setShown(PAGE), [filters, sort])
  const visible = list.slice(0, shown)

  // Un tag cliqué dans une ligne devient un filtre
  const addFilter = useCallback((id, v) => {
    setFilters((f) => (f[id].includes(v) ? f : { ...f, [id]: [...f[id], v] }))
    document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  // Numéro fixe, quel que soit le tri
  const catalog = useMemo(() => new Map(beats.map((b, i) => [b.slug, i + 1])), [beats])

  // « Suivant » dans le lecteur suit l'ordre affiché
  useEffect(() => player.setQueue(list), [list])

  return (
    <div>
      <CatalogFilters beats={beats} filters={filters} setFilters={setFilters} sort={sort} setSort={setSort} sorts={SORTS} total={list.length} />

      <div className={styles.head} aria-hidden="true">
        <span>N°</span><span /><span>Titre</span><span /><span>BPM</span><span>Ton.</span><span>Durée</span><span />
      </div>
      <ol className={styles.list}>
        {visible.map((b) => <Row key={b.slug} beat={b} index={catalog.get(b.slug) - 1} onRequest={onRequest} onBuy={onBuy} onTag={addFilter} />)}
      </ol>
      {list.length > shown && (
        <div className={styles.more}>
          <button className="btn btn-lg" onClick={() => setShown((n) => n + PAGE)}>
            Voir {Math.min(PAGE, list.length - shown)} de plus
          </button>
          <span className={styles.moreCount}>{shown} sur {list.length}</span>
        </div>
      )}
      {!list.length && (
        <div className={styles.empty}>
          {beats.length
            ? <>Aucune prod ne correspond à ces filtres. <button className="btn btn-ghost btn-sm" onClick={() => setFilters(fromQuery(''))}>Tout afficher</button></>
            : 'Les prods arrivent très bientôt.'}
        </div>
      )}
    </div>
  )
}

const Row = memo(function Row({ beat, index, onRequest, onBuy, onTag }) {
  const current = useIsCurrent(beat.slug)
  const playing = useIsPlaying(beat.slug)
  const progress = useProgress(beat.slug)
  const peaks = usePeaks(beat.slug, !beat.duration)
  const live = usePlayer((s) => (current ? s.duration : 0))
  const duration = live || beat.duration || peaks?.duration

  return (
    <li className={`${styles.row} ${current ? styles.current : ''}`} onClick={() => player.play(beat)}>
      <span className={styles.index}>
        {current && playing ? <Equalizer /> : <span className={styles.num}>{String(index + 1).padStart(2, '0')}</span>}
        <span className={styles.hoverIcon}>{current && playing ? <Pause size={14} /> : <Play size={14} />}</span>
      </span>
      <button className={styles.coverBtn} aria-label={current && playing ? `Mettre ${beat.title} en pause` : `Écouter ${beat.title}`} onClick={(e) => { e.stopPropagation(); player.play(beat) }}>
        <Cover beat={beat} size={52}>
          <span className={styles.coverOverlay}>{current && playing ? <Pause size={18} /> : <Play size={18} />}</span>
        </Cover>
      </button>
      <div className={styles.titleCell}>
        <div className={styles.title}>
          <a href={`/prod/${beat.slug}`} className={styles.titleLink} onClick={(e) => { e.stopPropagation(); if (e.metaKey || e.ctrlKey) return; e.preventDefault(); navigate(`/prod/${beat.slug}`) }}>{beat.title}</a>
          {beat.featured && <span className="pill">New</span>}
        </div>
        <div className={styles.tags}>
          {beat.collabs?.length > 0 && <span className={styles.collab}>× {beat.collabs.join(' × ')}</span>}
          {beat.tags.map((t) => <button type="button" key={t} className={styles.tagBtn} title={`Filtrer : ${t}`} onClick={(e) => { e.stopPropagation(); onTag('style', t) }}>{t}</button>)}
          {[...new Set((beat.moods || []).map(moodLabel))].slice(0, 2).map((m) => <button type="button" key={m} className={`${styles.tagBtn} ${styles.mood}`} title={`Filtrer : ${m}`} onClick={(e) => { e.stopPropagation(); onTag('mood', m) }}>{m}</button>)}
          <span className={styles.mobileMeta}>{[beat.bpm && `${beat.bpm} BPM`, beat.key].filter(Boolean).join(' · ')}</span>
        </div>
      </div>
      <div className={styles.waveCell}>
        <Waveform slug={beat.slug} progress={progress} active={current} onSeek={(r) => player.play(beat, r)} height={34} bars={90} />
      </div>
      <span className={`mono ${styles.meta}`}>{beat.bpm || '–'}</span>
      <span className={`mono ${styles.meta}`}>{beat.key || '–'}</span>
      <span className={`mono ${styles.meta}`}>{duration ? fmtTime(duration) : '–'}</span>
      <span className={styles.action}>
        <FavButton beat={beat} className={styles.fav} />
        <button className={`btn btn-sm ${onBuy ? 'btn-ghost' : ''} ${styles.get}`} aria-label={`Recevoir ${beat.title}`} onClick={(e) => { e.stopPropagation(); onRequest(beat) }}>
          <span className={styles.getIcon}><Download size={15} /></span><span className={styles.getLabel}>Recevoir</span>
        </button>
        {onBuy && (
          <button className={`btn btn-sm ${styles.get} ${styles.buy}`} aria-label={`Acheter ${beat.title}`} onClick={(e) => { e.stopPropagation(); onBuy(beat) }}>
            <span className={styles.getIcon}><Cart size={15} /></span><span className={styles.getLabel}>Acheter</span>
          </button>
        )}
      </span>
    </li>
  )
})
