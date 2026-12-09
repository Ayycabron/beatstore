import { fmtCompact } from '../lib/format.js'
import { Check, Minus } from './Icons.jsx'
import styles from './LicenseTable.module.css'

const yes = <span className={styles.yes} aria-label="Oui"><Check size={16} /></span>
const no = <span className={styles.no} aria-label="Non"><Minus size={16} /></span>
const amount = (v, unit = '') => (v === null ? <b className={styles.unl}>Illimité{unit === 's' ? 's' : ''}</b> : <b>{fmtCompact(v)}</b>)

// Lignes du comparatif : [libellé, valeur pour une licence, ligne gardée en version courte (accueil)]
const ROWS = [
  ['Fichiers', (l) => (l.limits.stems ? 'WAV + pistes' : 'WAV'), true],
  ['Streams', (l) => amount(l.limits.streams, 's'), true],
  ['Clips vidéo', (l) => amount(l.limits.videos, 's'), true],
  ['Vues vidéo', (l) => amount(l.limits.videoViews, 's'), false],
  ['Radio & TV', (l) => (l.limits.radio ? yes : no), true],
  ['Concerts & showcases', (l) => (l.limits.live ? yes : no), false],
  ['Pistes séparées (stems)', (l) => (l.limits.stems ? yes : no), true],
  ['Ventes physiques (CD, vinyle…)', (l) => (l.limits.sales === 0 ? no : l.limits.sales === null ? yes : amount(l.limits.sales)), true],
  ['Synchro (pub, film, série)', (l) => (l.limits.sync ? yes : no), false],
  ['Content ID', (l) => (l.limits.contentId ? yes : no), false],
  ['Prod retirée du catalogue', (l) => (l.exclusive ? yes : no), true],
  ['Durée', (l) => (l.durationYears ? `${l.durationYears} ans` : 'Illimitée'), false],
]

/** Comparatif des licences en tableau. compact = moins de lignes (accueil). */
export default function LicenseTable({ licenses, showPrices = true, featured = 'premium', compact = false }) {
  const list = (licenses?.licenses || []).filter((l) => !l.sync)
  const sync = (licenses?.licenses || []).find((l) => l.sync)
  const rows = ROWS.filter((r) => !compact || r[2])
  const cls = (l) => [l.id === featured && styles.hl, l.exclusive && styles.ex].filter(Boolean).join(' ')

  return (
    <div>
      <div className={styles.wrap} role="region" aria-label="Comparatif des licences" tabIndex={0}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col" className={styles.corner}><span className="visually-hidden">Ce que tu peux faire</span></th>
              {list.map((l) => (
                <th scope="col" key={l.id} className={cls(l)}>
                  {l.id === featured && <span className={`pill ${styles.tag}`}>Le plus pris</span>}
                  {l.exclusive && <span className={`pill pill-soft ${styles.tag}`}>1 seul acheteur</span>}
                  <span className={styles.name}>{l.name}</span>
                  {showPrices && l.priceLabel && <span className={styles.price}>{l.priceLabel}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, fn]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {list.map((l) => <td key={l.id} className={cls(l)}>{fn(l)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.scrollHint} aria-hidden="true">Fais glisser le tableau →</p>
      {sync && (
        <p className={styles.sync}>
          <b>{sync.name}</b> · {sync.pitch}{showPrices && sync.priceLabel ? ` ${sync.priceLabel}.` : ''}
        </p>
      )}
    </div>
  )
}
