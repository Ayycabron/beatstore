import { useEffect, useRef, useState } from 'react'
import { Search, Close, Check } from './Icons.jsx'
import {
  FACETS, NOTES, BPM_PRESETS, EMPTY, facetOptions, noteCounts, hasBpm, bpmLabel, keyLabel, activeCount,
} from '../lib/filters.js'
import styles from './CatalogFilters.module.css'

/** Barre de filtres du catalogue (façon Splice) : recherche, menus par facette, pastilles actives. */
export default function CatalogFilters({ beats, filters: f, setFilters, sort, setSort, sorts, total }) {
  const [open, setOpen] = useState(null)
  const root = useRef(null)
  const set = (patch) => setFilters((cur) => ({ ...cur, ...patch }))
  const toggle = (id, v) => setFilters((cur) => ({ ...cur, [id]: cur[id].includes(v) ? cur[id].filter((x) => x !== v) : [...cur[id], v] }))

  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (!root.current?.contains(e.target)) setOpen(null) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(null) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const menu = (id, label, count, body) => (
    <div className={styles.menu} key={id}>
      <button
        type="button"
        className={`${styles.trigger} ${count ? styles.on : ''}`}
        aria-expanded={open === id}
        onClick={() => setOpen(open === id ? null : id)}
      >
        {label}{count > 0 && <span className={styles.badge}>{count}</span>}
        <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 4 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      </button>
      {open === id && <div className={styles.scrim} onClick={() => setOpen(null)} aria-hidden="true" />}
      {open === id && (
        <div className={styles.panel} role="dialog" aria-label={label}>
          <div className={styles.panelHead}>
            <b>{label}</b>
            <button type="button" className={styles.close} onClick={() => setOpen(null)} aria-label="Fermer"><Close size={18} /></button>
          </div>
          {body}
        </div>
      )}
    </div>
  )

  const facetMenu = (id) => {
    const opts = facetOptions(beats, f, id).filter((o) => o.count > 0 || f[id].includes(o.value))
    if (!opts.length && !f[id].length) return null
    return menu(id, FACETS[id].label, f[id].length, (
      <>
        <div className={styles.options}>
          {opts.map((o) => (
            <button
              key={o.value} type="button" className={`chip ${styles.opt} ${id === 'style' ? '' : styles.soft}`}
              aria-pressed={f[id].includes(o.value)} onClick={() => toggle(id, o.value)}
            >
              {f[id].includes(o.value) && <Check size={13} />}{o.value} <span className="count">{o.count}</span>
            </button>
          ))}
        </div>
        <PanelFoot onClear={f[id].length ? () => set({ [id]: [] }) : null} onDone={() => setOpen(null)} />
      </>
    ))
  }

  const notes = noteCounts(beats, f)
  const keyMenu = menu('key', 'Tonalité', f.notes.length + (f.mode ? 1 : 0), (
    <>
      <div className={styles.segment} role="group" aria-label="Mode">
        {[['', 'Tous'], ['minor', 'Mineur'], ['major', 'Majeur']].map(([v, l]) => (
          <button key={v} type="button" aria-pressed={f.mode === v} onClick={() => set({ mode: v })}>{l}</button>
        ))}
      </div>
      <div className={styles.notes}>
        {NOTES.map((n) => {
          const on = f.notes.includes(n)
          return (
            <button
              key={n} type="button" className={`${styles.note} ${n.includes('#') ? styles.sharp : ''}`}
              aria-pressed={on} disabled={!on && !notes[n]} onClick={() => toggle('notes', n)}
              title={`${notes[n]} prod(s)`}
            >
              {n}<small>{notes[n] || ''}</small>
            </button>
          )
        })}
      </div>
      <PanelFoot onClear={f.notes.length || f.mode ? () => set({ notes: [], mode: '' }) : null} onDone={() => setOpen(null)} />
    </>
  ))

  const bpmMenu = menu('bpm', 'BPM', hasBpm(f) ? 1 : 0, <BpmPanel f={f} set={set} onDone={() => setOpen(null)} />)

  const pills = [
    ...['style', 'mood', 'instrument'].flatMap((id) => f[id].map((v) => ({ k: `${id}:${v}`, label: v, off: () => toggle(id, v) }))),
    ...(f.notes.length || f.mode ? [{ k: 'key', label: keyLabel(f), off: () => set({ notes: [], mode: '' }) }] : []),
    ...(hasBpm(f) ? [{ k: 'bpm', label: bpmLabel(f) + (f.halfDouble ? ' (½ · ×2)' : ''), off: () => set({ bpmMin: null, bpmMax: null }) }] : []),
  ]

  return (
    <div className={styles.wrap} ref={root}>
      <div className={styles.bar}>
        <label className={styles.search}>
          <Search size={16} />
          <span className="visually-hidden">Rechercher</span>
          <input type="search" placeholder="Titre, style, ambiance, instrument…" value={f.q} onChange={(e) => set({ q: e.target.value })} />
        </label>
        <div className={styles.menus}>
          {facetMenu('style')}
          {facetMenu('mood')}
          {facetMenu('instrument')}
          {keyMenu}
          {bpmMenu}
        </div>
        <select className={`input ${styles.sort}`} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Trier">
          {Object.entries(sorts).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </div>
      <div className={styles.active} aria-live="polite">
        <span className={styles.total}>{total} prod{total > 1 ? 's' : ''}</span>
        {pills.map((p) => (
          <button key={p.k} type="button" className={styles.pill} onClick={p.off} aria-label={`Retirer le filtre ${p.label}`}>
            {p.label} <Close size={12} />
          </button>
        ))}
        {(activeCount(f) > 0 || f.q) && (
          <button type="button" className={styles.clear} onClick={() => setFilters({ ...EMPTY })}>Tout effacer</button>
        )}
      </div>
    </div>
  )
}

function PanelFoot({ onClear, onDone }) {
  return (
    <div className={styles.foot}>
      <button type="button" className={styles.clearSmall} onClick={onClear || undefined} disabled={!onClear}>Effacer</button>
      <button type="button" className="btn btn-sm btn-primary" onClick={onDone}>Voir les prods</button>
    </div>
  )
}

function BpmPanel({ f, set, onDone }) {
  const [lo, setLo] = useState(f.bpmMin ?? '')
  const [hi, setHi] = useState(f.bpmMax != null && f.bpmMax < 300 ? f.bpmMax : '')
  useEffect(() => { setLo(f.bpmMin ?? ''); setHi(f.bpmMax != null && f.bpmMax < 300 ? f.bpmMax : '') }, [f.bpmMin, f.bpmMax])
  const num = (v) => (v === '' || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.min(300, Math.round(Number(v)))))
  const apply = (a, b) => {
    set({ bpmMin: num(a), bpmMax: num(b) })
  }
  const preset = BPM_PRESETS.find((p) => p.min === (f.bpmMin ?? -1) && p.max === (f.bpmMax ?? -1))
  return (
    <>
      <div className={styles.options}>
        {BPM_PRESETS.map((p) => (
          <button
            key={p.label} type="button" className={`chip ${styles.opt}`} aria-pressed={preset === p}
            onClick={() => (preset === p ? set({ bpmMin: null, bpmMax: null }) : set({ bpmMin: p.min, bpmMax: p.max }))}
          >
            {p.label} <span className="count">{p.hint}</span>
          </button>
        ))}
      </div>
      <div className={styles.range}>
        <label><span>Min</span><input className="input" inputMode="numeric" type="number" min="40" max="300" placeholder="60" value={lo} onChange={(e) => { setLo(e.target.value); apply(e.target.value, hi) }} /></label>
        <span className={styles.dash}>–</span>
        <label><span>Max</span><input className="input" inputMode="numeric" type="number" min="40" max="300" placeholder="180" value={hi} onChange={(e) => { setHi(e.target.value); apply(lo, e.target.value) }} /></label>
      </div>
      <label className={styles.check}>
        <input type="checkbox" checked={f.halfDouble} onChange={(e) => set({ halfDouble: e.target.checked })} />
        <span>Inclure demi et double tempo <small>(une prod à 70 sort aussi pour 140)</small></span>
      </label>
      <PanelFoot onClear={hasBpm(f) ? () => set({ bpmMin: null, bpmMax: null, halfDouble: false }) : null} onDone={onDone} />
    </>
  )
}
