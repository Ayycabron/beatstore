import { studioOffers } from '../../../shared/studio.js'
import { euros } from '../lib/price.js'
import styles from './StudioOffers.module.css'

/** Cartes Mix / Mastering / pack, avec le prix réduit « fait sur une de mes prods ». */
export default function StudioOffers({ studio, selected, onSelect }) {
  const pct = Number(studio?.prodDiscount) || 0
  const Tag = onSelect ? 'button' : 'div'
  return (
    <div className={styles.grid}>
      {studioOffers(studio).map((o) => (
        <Tag
          key={o.id}
          {...(onSelect ? { type: 'button', onClick: () => onSelect(o.id), 'aria-pressed': selected === o.id } : {})}
          className={`${styles.card} ${o.id === 'both' ? styles.pack : ''} ${selected === o.id ? styles.on : ''}`}
        >
          <h3>{o.name}</h3>
          <div className={styles.price}><span>{euros(o.price)}</span></div>
          {pct > 0 && <div className={styles.withProd}><b>{euros(Math.round(o.price * (1 - pct / 100) * 100) / 100)}</b> si le son est sur une de mes prods</div>}
          <p>{o.pitch}</p>
        </Tag>
      ))}
    </div>
  )
}
