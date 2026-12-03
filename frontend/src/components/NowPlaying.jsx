import { player, usePlayer, useProgress } from '../player/store.js'
import { fmtTime } from '../lib/format.js'
import Cover from './Cover.jsx'
import Waveform from './Waveform.jsx'
import Equalizer from './Equalizer.jsx'
import { Play, Pause, Next, Download } from './Icons.jsx'
import styles from './NowPlaying.module.css'

/** Carte d'écoute rapide du hero : la prod en cours (ou la plus récente). */
export default function NowPlaying({ beats, onRequest, className = '' }) {
  const current = usePlayer((s) => s.current)
  const playing = usePlayer((s) => s.playing)
  const loading = usePlayer((s) => s.loading)
  const time = usePlayer((s) => s.time)
  const beat = current || beats[0]
  const progress = useProgress(beat?.slug)
  if (!beat) return null
  const isCurrent = current?.slug === beat.slug
  const toggle = () => (isCurrent ? player.toggle() : player.play(beat))
  const next = () => {
    if (current) return player.next()
    if (beats[1]) player.play(beats[1])
  }

  return (
    <div className={`${styles.card} ${className}`}>
      <div className={styles.top}>
        <Cover beat={beat} size={52} radius={12} />
        <div className={styles.info}>
          <span className={styles.label}>{isCurrent && playing ? <><Equalizer /> En écoute</> : 'À écouter'}</span>
          <b className={styles.title}>{beat.title}</b>
          <span className={styles.meta}>{[beat.bpm && `${beat.bpm} BPM`, beat.key, beat.tags[0]].filter(Boolean).join(' · ')}</span>
        </div>
        <button className={`${styles.play} ${loading && isCurrent ? styles.loading : ''}`} onClick={toggle} aria-label={isCurrent && playing ? 'Pause' : `Écouter ${beat.title}`}>
          {isCurrent && playing ? <Pause size={20} /> : <Play size={20} />}
        </button>
      </div>
      <div className={styles.wave}>
        <Waveform key={beat.slug} slug={beat.slug} progress={progress} active={isCurrent} onSeek={(r) => player.play(beat, r)} height={38} bars={72} />
      </div>
      <div className={styles.bottom}>
        <span className="mono">{isCurrent ? fmtTime(time) : '0:00'}</span>
        <button className="btn btn-ghost btn-sm" onClick={next}><Next size={14} /> Suivante</button>
        <button className="btn btn-primary btn-sm" onClick={() => onRequest(beat)}><Download size={14} /> Recevoir</button>
      </div>
    </div>
  )
}
