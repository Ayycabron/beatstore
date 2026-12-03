import { useState } from 'react'
import { instagram } from '../lib/format.js'
import { Instagram, Arrow } from './Icons.jsx'
import styles from './Profile.module.css'

/**
 * Emplacement photo + Instagram (config/site.json : "photo" et "instagram").
 * Sans photo : un fond abstrait aux couleurs du site.
 */
export default function Profile({ site, children }) {
  const [broken, setBroken] = useState(false)
  const insta = instagram(site?.instagram)
  const photo = site?.photo && !broken ? site.photo : null
  return (
    <figure className={styles.card}>
      <div className={styles.frame}>
        {photo ? (
          <img src={photo} alt="" className={styles.photo} onError={() => setBroken(true)} />
        ) : (
          <div className={styles.placeholder} aria-hidden="true">
            <svg viewBox="0 0 100 60" preserveAspectRatio="none">
              {Array.from({ length: 34 }, (_, i) => {
                const h = 8 + Math.abs(Math.sin(i * 0.55) * 30 + Math.sin(i * 1.7) * 12)
                return <rect key={i} x={i * 3 + 0.6} y={30 - h / 2} width="1.6" height={h} rx="0.8" />
              })}
            </svg>
          </div>
        )}
        {insta && (
          <figcaption className={styles.insta}>
            <span className={styles.icon}><Instagram size={18} /></span>
            <span className={styles.handle}>
              <b>{insta.handle}</b>
              <small>Coulisses, nouvelles prods, sorties</small>
            </span>
            <a className="btn btn-light btn-sm" href={insta.url} target="_blank" rel="noreferrer">Suivre <Arrow size={14} /></a>
          </figcaption>
        )}
      </div>
      {children}
    </figure>
  )
}
