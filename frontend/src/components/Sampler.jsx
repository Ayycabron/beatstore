import { useRef } from 'react'
import { player, usePlayer, useProgress } from '../player/store.js'
import { usePeaks } from '../player/peaks.js'
import { fmtTime } from '../lib/format.js'
import Waveform from './Waveform.jsx'
import { Play, Pause, Next, Prev, Download } from './Icons.jsx'
import styles from './Sampler.module.css'

const PADS = 16

/**
 * Le hero : un sampler. 16 pads = les 16 premières prods, un écran LCD pour celle qui joue,
 * un transport et un potard de volume.
 */
export default function Sampler({ beats, onRequest, model = 'TH-01' }) {
  const current = usePlayer((s) => s.current)
  const playing = usePlayer((s) => s.playing)
  const loading = usePlayer((s) => s.loading)
  const shown = current || beats[0] || null
  const pads = Array.from({ length: PADS }, (_, i) => beats[i] || null)
  const index = shown ? beats.findIndex((b) => b.slug === shown.slug) : -1

  const playPad = (beat) => {
    // Le lecteur enchaîne dans l'ordre des pads tant que la liste n'a pas pris la main
    player.play(beat)
  }

  return (
    <div className={styles.device}>
      <div className={styles.plate}>
        <span className={styles.model}>{model}</span>
        <span className={styles.plateLabel}>Beat sampler · {beats.length} prods</span>
        <span className={styles.plateLed}>
          <i className={`led ${playing ? 'on' : ''}`} /> {playing ? 'Play' : 'Ready'}
        </span>
      </div>

      <div className={styles.body}>
        <div className={styles.left}>
          <Screen beat={shown} index={index} playing={playing} loading={loading} isCurrent={!!current} />

          <div className={styles.transport}>
            <button className={`btn ${styles.key}`} onClick={() => player.prev()} aria-label="Prod précédente"><Prev size={16} /></button>
            <button
              className={`btn btn-primary ${styles.key} ${styles.playKey}`}
              onClick={() => (current ? player.toggle() : shown && player.play(shown))}
              aria-label={playing ? 'Pause' : 'Lecture'}
              aria-pressed={playing}
            >
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <button className={`btn ${styles.key}`} onClick={() => (current ? player.next() : beats[1] && player.play(beats[1]))} aria-label="Prod suivante"><Next size={16} /></button>
            <Knob />
          </div>

          {shown && (
            <button className={`btn btn-dark btn-lg btn-block ${styles.get}`} onClick={() => onRequest(shown)}>
              <Download size={16} /> Recevoir « {shown.title} »
            </button>
          )}
        </div>

        <div className={styles.padsWrap}>
          <div className={styles.padsHead}><span>Pads</span><span>Bank A</span></div>
          <div className={styles.pads}>
            {pads.map((b, i) => {
              const active = b && current?.slug === b.slug
              return (
                <button
                  key={b?.slug || `empty-${i}`}
                  className={`${styles.pad} ${active ? styles.padActive : ''} ${active && playing ? styles.padPlaying : ''}`}
                  disabled={!b}
                  onClick={() => b && playPad(b)}
                  aria-label={b ? `${active && playing ? 'Pause' : 'Jouer'} ${b.title}` : 'Pad vide'}
                  aria-pressed={b ? !!(active && playing) : undefined}
                >
                  <span className={styles.padNum}>{String(i + 1).padStart(2, '0')}</span>
                  {b && <span className={styles.padName}>{b.title}</span>}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function Screen({ beat, index, playing, loading, isCurrent }) {
  const progress = useProgress(beat?.slug)
  const time = usePlayer((s) => (isCurrent ? s.time : 0))
  const live = usePlayer((s) => (isCurrent ? s.duration : 0))
  const peaks = usePeaks(beat?.slug, !!beat)
  const duration = live || beat?.duration || peaks?.duration || 0

  return (
    <div className={`lcd ${styles.screen}`} aria-live="polite">
      <div className={styles.screenTop}>
        <span>{beat ? `PAD ${String(index + 1).padStart(2, '0')}` : 'PAD --'}</span>
        <span className={styles.state}>{loading ? 'LOAD…' : playing ? '▶ PLAY' : isCurrent ? '❚❚ PAUSE' : 'SELECT PAD'}</span>
      </div>
      <div className={styles.screenTitle}>{beat ? beat.title : 'NO DISK'}</div>
      <div className={styles.screenMeta}>
        <span>BPM <b>{beat?.bpm || '---'}</b></span>
        <span>KEY <b>{beat?.key || '--'}</b></span>
        <span className={styles.screenTime}>{fmtTime(time)}<i>/</i>{fmtTime(duration)}</span>
      </div>
      {beat && (
        <Waveform
          key={beat.slug}
          slug={beat.slug}
          progress={progress}
          onSeek={(r) => player.play(beat, r)}
          height={46}
          bars={64}
          gap={0.3}
          active
          className={styles.screenWave}
        />
      )}
    </div>
  )
}

/** Potard de volume : glisser verticalement, molette, ou flèches au clavier. */
function Knob() {
  const volume = usePlayer((s) => s.volume)
  const drag = useRef(null)
  const angle = -135 + volume * 270

  const onDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, v: volume }
  }
  const onMove = (e) => {
    if (!drag.current) return
    player.setVolume(drag.current.v + (drag.current.y - e.clientY) / 160)
  }
  const onUp = () => { drag.current = null }

  return (
    <div className={styles.knobWrap}>
      <div
        className={styles.knob}
        role="slider"
        tabIndex={0}
        aria-label="Volume"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(volume * 100)}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={(e) => player.setVolume(volume - Math.sign(e.deltaY) * 0.05)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); player.setVolume(volume + 0.05) }
          if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); player.setVolume(volume - 0.05) }
        }}
        style={{ '--a': `${angle}deg`, '--v': volume }}
      >
        <span className={styles.knobCap} />
      </div>
      <span className={styles.knobLabel}>Vol</span>
    </div>
  )
}
