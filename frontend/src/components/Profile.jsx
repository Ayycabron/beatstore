import { useState } from 'react'
import { instagram } from '../lib/format.js'
import styles from './Profile.module.css'

/**
 * Photo (noir et blanc) + Instagram juste en dessous.
 * config/site.json : "photo" (ex. "/photo.jpg" dans frontend/public) et "instagram".
 */
export default function Profile({ site, className = '' }) {
  const [broken, setBroken] = useState(false)
  const insta = instagram(site?.instagram)
  const photo = site?.photo && !broken ? site.photo : null
  return (
    <figure className={`${styles.figure} ${className}`}>
      <div className={styles.frame}>
        {photo ? (
          <img src={photo} alt="" className={styles.photo} onError={() => setBroken(true)} />
        ) : (
          <div className={styles.placeholder} aria-hidden="true">
            <svg viewBox="0 0 120 60" preserveAspectRatio="none">
              {Array.from({ length: 60 }, (_, i) => {
                const h = 4 + Math.abs(Math.sin(i * 0.41) * 26 + Math.sin(i * 1.3) * 10)
                return <rect key={i} x={i * 2} y={30 - h / 2} width="0.9" height={h} />
              })}
            </svg>
          </div>
        )}
      </div>
      {insta && (
        <figcaption>
          <a className={styles.insta} href={insta.url} target="_blank" rel="noreferrer">
            <span className={styles.label}>Instagram</span>
            <span className={styles.handle}>{insta.handle}</span>
            <span aria-hidden="true">↗</span>
          </a>
        </figcaption>
      )}
    </figure>
  )
}
