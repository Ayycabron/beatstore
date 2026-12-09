// Filtres du catalogue, façon Splice : facettes cumulables (OU dans une facette, ET entre facettes),
// compteurs calculés avec les autres filtres actifs, BPM en plage avec demi/double tempo, tonalité note + mode.
import { moodLabel, instrumentLabel } from '../../../shared/keywords.js'

export const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const ENHARMONIC = { DB: 'C#', EB: 'D#', GB: 'F#', AB: 'G#', BB: 'A#', CB: 'B', FB: 'E', 'E#': 'F', 'B#': 'C' }

/** « Bbm » → { note: 'A#', minor: true } ; « F# » → { note: 'F#', minor: false } */
export function parseKey(k) {
  const m = String(k || '').trim().match(/^([A-G])(#|b|♯|♭)?\s*(m|min|minor|maj|major)?$/i)
  if (!m) return null
  let note = m[1].toUpperCase() + (m[2] ? (/[b♭]/.test(m[2]) ? 'B' : '#') : '')
  note = ENHARMONIC[note] || note // Bb → A#, Db → C#… pour comparer sur une seule écriture
  return { note, minor: !!m[3] && /^m(in(or)?)?$/i.test(m[3]) }
}

export const BPM_PRESETS = [
  { label: 'Lent', min: 0, max: 89, hint: '< 90' },
  { label: 'Posé', min: 90, max: 119, hint: '90–119' },
  { label: 'Moyen', min: 120, max: 139, hint: '120–139' },
  { label: 'Rapide', min: 140, max: 159, hint: '140–159' },
  { label: 'Très rapide', min: 160, max: 300, hint: '160 +' },
]

export const FACETS = {
  style: { label: 'Style', values: (b) => b.tags || [], show: (v) => v },
  mood: { label: 'Ambiance', values: (b) => uniq((b.moods || []).map(moodLabel)), show: (v) => v },
  instrument: { label: 'Instruments', values: (b) => uniq((b.instruments || []).map(instrumentLabel)), show: (v) => v },
}

export const EMPTY = { q: '', style: [], mood: [], instrument: [], notes: [], mode: '', bpmMin: null, bpmMax: null, halfDouble: false }

const uniq = (a) => [...new Set(a)]
export const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export const hasBpm = (f) => f.bpmMin != null || f.bpmMax != null
export const activeCount = (f) =>
  f.style.length + f.mood.length + f.instrument.length + f.notes.length + (f.mode ? 1 : 0) + (hasBpm(f) ? 1 : 0)

function bpmOk(bpm, f) {
  if (!hasBpm(f)) return true
  if (!bpm) return false
  const lo = f.bpmMin ?? 0
  const hi = f.bpmMax ?? 999
  const tempos = f.halfDouble ? [bpm, bpm / 2, bpm * 2] : [bpm]
  return tempos.some((t) => t >= lo && t <= hi)
}

function keyOk(key, f) {
  if (!f.notes.length && !f.mode) return true
  const k = parseKey(key)
  if (!k) return false
  if (f.mode && (f.mode === 'minor') !== k.minor) return false
  return !f.notes.length || f.notes.includes(k.note)
}

function textOk(b, words) {
  if (!words.length) return true
  const hay = fold([
    b.title, b.key, b.bpm && `${b.bpm} bpm`, ...(b.tags || []), ...(b.collabs || []), ...(b.keywords || []),
    ...(b.moods || []).flatMap((m) => [m, moodLabel(m)]), ...(b.instruments || []).flatMap((i) => [i, instrumentLabel(i)]),
  ].filter(Boolean).join(' '))
  return words.every((w) => hay.includes(w))
}

/** skip : facette ignorée (pour compter ses options avec les autres filtres actifs). */
export function matches(b, f, skip = null) {
  for (const id of Object.keys(FACETS)) {
    if (id === skip || !f[id].length) continue
    const vals = FACETS[id].values(b)
    if (!f[id].some((v) => vals.includes(v))) return false
  }
  if (skip !== 'bpm' && !bpmOk(b.bpm, f)) return false
  if (skip !== 'key' && !keyOk(b.key, f)) return false
  return textOk(b, fold(f.q).split(/\s+/).filter(Boolean))
}

/** Options d'une facette avec leur compteur, les plus fréquentes d'abord. */
export function facetOptions(beats, f, id) {
  const all = new Map()
  const hits = new Map()
  for (const b of beats) {
    const vals = FACETS[id].values(b)
    const ok = matches(b, f, id)
    for (const v of vals) {
      all.set(v, (all.get(v) || 0) + 1)
      if (ok) hits.set(v, (hits.get(v) || 0) + 1)
    }
  }
  return [...all.keys()]
    .map((v) => ({ value: v, count: hits.get(v) || 0, total: all.get(v) }))
    .sort((a, b) => b.count - a.count || b.total - a.total || a.value.localeCompare(b.value))
}

export function noteCounts(beats, f) {
  const counts = Object.fromEntries(NOTES.map((n) => [n, 0]))
  const g = { ...f, notes: [] }
  for (const b of beats) {
    const k = parseKey(b.key)
    if (k && counts[k.note] != null && matches(b, g, null)) counts[k.note]++
  }
  return counts
}

export const bpmLabel = (f) =>
  f.bpmMin != null && f.bpmMax != null && f.bpmMax < 300 ? `${f.bpmMin}–${f.bpmMax} BPM`
    : f.bpmMin != null && f.bpmMin > 0 ? `${f.bpmMin}+ BPM`
      : f.bpmMax != null ? `≤ ${f.bpmMax} BPM` : ''

export const keyLabel = (f) =>
  [f.notes.join(' / '), f.mode === 'minor' ? 'mineur' : f.mode === 'major' ? 'majeur' : ''].filter(Boolean).join(' ')

// ---- Lien partageable : ?style=TRAP,DRILL&mood=Sombre&bpm=120-140&key=A,C&mode=minor&q=piano
export function fromQuery(search) {
  const p = new URLSearchParams(search)
  const list = (k) => (p.get(k) || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20)
  const [lo, hi] = (p.get('bpm') || '').split('-').map((n) => (n === '' || n == null ? null : Number(n)))
  const num = (n) => (Number.isFinite(n) && n >= 0 && n <= 300 ? Math.round(n) : null)
  const notes = list('key').map((n) => parseKey(n)?.note).filter(Boolean)
  return {
    ...EMPTY,
    q: (p.get('q') || '').slice(0, 80),
    style: list('style'), mood: list('mood'), instrument: list('instrument'),
    notes: uniq(notes), mode: ['major', 'minor'].includes(p.get('mode')) ? p.get('mode') : '',
    bpmMin: num(lo), bpmMax: num(hi), halfDouble: p.get('x2') === '1',
  }
}

export function toQuery(f) {
  const p = new URLSearchParams()
  if (f.q) p.set('q', f.q)
  for (const k of ['style', 'mood', 'instrument']) if (f[k].length) p.set(k, f[k].join(','))
  if (f.notes.length) p.set('key', f.notes.join(','))
  if (f.mode) p.set('mode', f.mode)
  if (hasBpm(f)) p.set('bpm', `${f.bpmMin ?? ''}-${f.bpmMax ?? ''}`)
  if (f.halfDouble && hasBpm(f)) p.set('x2', '1')
  const s = p.toString().replace(/%2C/g, ',')
  return s ? `?${s}` : ''
}
