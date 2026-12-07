import { Link, usePath } from '../lib/router.jsx'
import { instagram } from '../lib/format.js'
import { usePlayer } from '../player/store.js'
import Equalizer from './Equalizer.jsx'
import { Heart, Cart } from './Icons.jsx'
import { cart, useCart } from '../lib/cart.js'
import { useAccount } from '../lib/account.js'
import styles from './Header.module.css'

export default function Header({ site, payments }) {
  const path = usePath()
  const playing = usePlayer((s) => s.playing)
  const insta = instagram(site?.instagram)
  const favs = useAccount((s) => s.favorites.length)
  const inCart = useCart((s) => s.items.length)
  const nav = [
    ['/#catalogue', 'Catalogue', path === '/'],
    ['/licences', 'Licences', path === '/licences'],
    ...(site?.studio ? [['/mix-mastering', <><span className={styles.long}>Mix & master</span><span className={styles.short}>Mix</span></>, path === '/mix-mastering']] : []),
  ]
  return (
    <header className={`${styles.header} no-print`}>
      <div className={`container ${styles.inner}`}>
        <Link to="/" className={styles.logo} aria-label="Accueil">
          Prods{playing && <Equalizer />}
        </Link>
        <nav className={styles.nav} aria-label="Navigation principale">
          {nav.map(([to, label, active]) => (
            <Link key={to} to={to} className={styles.link} aria-current={active ? 'page' : undefined}>{label}</Link>
          ))}
          {insta && (
            <a href={insta.url} target="_blank" rel="noreferrer" className={`${styles.link} ${styles.insta}`}>Instagram ↗</a>
          )}
          <Link to="/compte" className={`${styles.link} ${styles.account}`} aria-current={path === '/compte' ? 'page' : undefined} aria-label={`Mon compte, ${favs} favori${favs > 1 ? 's' : ''}`}>
            <Heart size={15} filled={favs > 0} /><span className={styles.accountLabel}>Mes prods</span>{favs > 0 && <span className={styles.count}>{favs}</span>}
          </Link>
          {payments && (
            <button className={`${styles.link} ${styles.account} ${styles.cartBtn}`} onClick={() => cart.show()} aria-label={`Panier, ${inCart} prod${inCart > 1 ? 's' : ''}`}>
              <Cart size={16} />{inCart > 0 && <span className={styles.count}>{inCart}</span>}
            </button>
          )}
        </nav>
      </div>
    </header>
  )
}
