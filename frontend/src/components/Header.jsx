import { Link, usePath } from '../lib/router.jsx'
import { instagram } from '../lib/format.js'
import { usePlayer } from '../player/store.js'
import Equalizer from './Equalizer.jsx'
import styles from './Header.module.css'

export default function Header({ site }) {
  const path = usePath()
  const playing = usePlayer((s) => s.playing)
  const insta = instagram(site?.instagram)
  const nav = [
    ['/#catalogue', 'Catalogue', path === '/'],
    ['/licences', 'Licences', path === '/licences'],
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
        </nav>
      </div>
    </header>
  )
}
