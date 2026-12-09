import { useState } from 'react'
import { api } from '../../lib/api.js'
import Cover from '../../components/Cover.jsx'
import { moodLabel } from '../../../../shared/keywords.js'
import s from './admin.module.css'

// Ambiances proposées (mêmes valeurs que BeatPilot), affichées en français
const MOOD_CHOICES = ['dark', 'sad', 'emotional', 'melodic', 'dreamy', 'chill', 'mellow', 'warm', 'bright', 'groovy', 'energetic', 'hard', 'aggressive', 'epic', 'romantic', 'happy']

const splitList = (v) => v.split(',').map((x) => x.trim()).filter(Boolean)
const same = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || [])

/** Onglet Prods : chaque prod se corrige à la main (titre, collabs, styles, ambiances). */
export default function BeatEditor({ beats, token, onChange }) {
  const [open, setOpen] = useState(null)
  const known = {
    collabs: [...new Set(beats.flatMap((b) => [...(b.collabs || []), ...(b.auto?.collabs || [])]))],
    tags: [...new Set(beats.flatMap((b) => [...(b.tags || []), ...(b.auto?.tags || [])]))],
  }
  return (
    <div className={s.list}>
      <p className="muted" style={{ margin: '0 0 8px' }}>
        Le titre est nettoyé tout seul (<code>@pseudo</code>, « prod by… », « (1) » retirés) et les collabs détectées depuis le nom du fichier.
        Si ça ne va pas, clique <b>Modifier</b> : ta correction passe avant le nom du fichier et BeatPilot. L'adresse de la prod ne change pas.
      </p>
      <datalist id="known-collabs">{known.collabs.map((c) => <option key={c} value={c} />)}</datalist>
      {beats.map((b) => (
        <div key={b.slug} className={s.card} style={{ opacity: b.sold ? 0.55 : 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <Cover beat={b} size={44} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <b style={{ textTransform: 'uppercase' }}>{b.title}</b>{' '}
              {b.edited && <span className="pill" style={{ marginLeft: 6 }}>Modifiée</span>}
              <div className={s.meta}>
                {[b.bpm && `${b.bpm} BPM`, b.key, ...b.tags, ...(b.moods || []).map(moodLabel)].filter(Boolean).join(' · ')}
                {b.collabs?.length ? ` · collab ${b.collabs.join(' × ')}` : ''}{b.sold ? ' · vendue en exclu' : ''}
              </div>
              <div className={s.meta} style={{ wordBreak: 'break-all' }}>Fichier : {b.file}</div>
            </div>
            <button className={`btn btn-sm ${open === b.slug ? 'btn-primary' : ''}`} onClick={() => setOpen(open === b.slug ? null : b.slug)}>
              {open === b.slug ? 'Fermer' : 'Modifier'}
            </button>
          </div>
          {open === b.slug && <EditForm beat={b} token={token} onSaved={() => { setOpen(null); onChange() }} />}
        </div>
      ))}
      {!beats.length && <div className={s.empty}>Aucune prod.</div>}
    </div>
  )
}

function EditForm({ beat: b, token, onSaved }) {
  const auto = b.auto || { title: b.title, tags: b.tags, moods: b.moods, collabs: b.collabs }
  const [title, setTitle] = useState(b.title === auto.title ? '' : b.title)
  const [collabs, setCollabs] = useState((b.collabs || []).join(', '))
  const [tags, setTags] = useState((b.tags || []).join(', '))
  const [moods, setMoods] = useState(b.moods || [])
  const [state, setState] = useState({ busy: false, err: '' })
  const choices = [...new Set([...MOOD_CHOICES, ...moods])]

  const save = async (reset = false) => {
    setState({ busy: true, err: '' })
    const c = splitList(collabs)
    const t = splitList(tags).map((x) => x.toUpperCase())
    // On n'enregistre que ce qui diffère de l'automatique : le reste suit le fichier et BeatPilot
    const body = reset ? {} : {
      title: title.trim() || null,
      collabs: same(c, auto.collabs) ? null : c,
      tags: same(t, auto.tags) ? null : t,
      moods: same(moods, auto.moods) ? null : moods,
    }
    try {
      await api(`/api/admin/beats/${encodeURIComponent(b.slug)}/edit`, { method: 'PUT', token, body })
      onSaved()
    } catch (e) {
      setState({ busy: false, err: e.message })
    }
  }

  return (
    <div style={{ display: 'grid', gap: 14, marginTop: 14, paddingTop: 14, borderTop: 'var(--rule-thin)' }}>
      <label>
        <span className="label">Titre affiché</span>
        <input className="input" value={title} maxLength={80} placeholder={auto.title} onChange={(e) => setTitle(e.target.value)} />
        <small className="muted">Vide = titre automatique « {auto.title} ».</small>
      </label>
      <label>
        <span className="label">Collabs</span>
        <input className="input" list="known-collabs" value={collabs} placeholder="Aucune (solo)" onChange={(e) => setCollabs(e.target.value)} />
        <small className="muted">Séparées par des virgules, ex. « Staruski, Achille ». Vide = solo. Apparaît dans le crédit et le contrat.</small>
      </label>
      <label>
        <span className="label">Styles</span>
        <input className="input" value={tags} placeholder="TRAP, DRILL" onChange={(e) => setTags(e.target.value)} />
        <small className="muted">Séparés par des virgules. Ce sont les filtres « Style » du catalogue.</small>
      </label>
      <div>
        <span className="label">Ambiances</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {choices.map((m) => (
            <button
              key={m} type="button" className="chip" style={{ textTransform: 'none', fontFamily: 'var(--font-body)', fontWeight: 600, letterSpacing: 0 }}
              aria-pressed={moods.includes(m)} onClick={() => setMoods(moods.includes(m) ? moods.filter((x) => x !== m) : [...moods, m])}
            >
              {moodLabel(m)}
            </button>
          ))}
        </div>
      </div>
      {state.err && <div className={s.alert}>{state.err}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <button className="btn btn-sm btn-ghost" disabled={state.busy || !b.edited} onClick={() => save(true)} title="Efface tes corrections : tout redevient automatique">
          Rétablir l'automatique
        </button>
        <button className="btn btn-sm btn-primary" disabled={state.busy} onClick={() => save(false)}>{state.busy ? 'Enregistrement…' : 'Enregistrer'}</button>
      </div>
    </div>
  )
}
