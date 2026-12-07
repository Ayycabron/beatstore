import { account, useIsFav } from '../lib/account.js'
import { Heart } from './Icons.jsx'
import styles from './FavButton.module.css'

/** Cœur « favori » : la prod rejoint la liste à réécouter (page Mon compte). */
export default function FavButton({ beat, size = 16, className = '', label = false }) {
  const fav = useIsFav(beat.slug)
  return (
    <button
      type="button"
      className={`${styles.fav} ${fav ? styles.on : ''} ${label ? styles.withLabel : ''} ${className}`}
      aria-pressed={fav}
      aria-label={fav ? `Retirer ${beat.title} des favoris` : `Ajouter ${beat.title} aux favoris`}
      title={fav ? 'Dans tes favoris' : 'Ajouter aux favoris'}
      onClick={(e) => { e.stopPropagation(); account.toggleFav(beat.slug) }}
    >
      <Heart size={size} filled={fav} />
      {label && <span>{fav ? 'Favori' : 'Favoris'}</span>}
    </button>
  )
}
