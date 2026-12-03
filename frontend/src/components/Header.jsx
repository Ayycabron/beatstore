import { Link, usePath } from '../lib/router.jsx'
import { useScrolled } from '../lib/hooks.js'
import { usePlayer } from '../player/store.js'
import styles from './Header.module.css'

export default function Header({ site }) {
  const path = usePath()
  const scrolled = useScrolled()
  const playing = usePlayer((s) => s.playing)
  const nav = [
    ['/#catalogue', 'Prods', path === '/'],
    ['/licences', 'Licences', path === '/licences'],
  ]
  return (
    <header className={`${styles.header} ${scrolled ? styles.scrolled : ''} no-print`}>
      <div className={`container ${styles.inner}`}>
        <Link to="/" className={styles.logo} aria-label="Accueil">
          <span className={styles.mark} aria-hidden="true"><i /><i /><i /><i /></span>
          <span className={styles.brand}>{site?.brand || 'BEATSTORE'}</span>
        </Link>
        <span className={styles.status} aria-hidden="true">
          <i className={`led ${playing ? 'on blink' : ''}`} />{playing ? 'On air' : 'Standby'}
        </span>
        <nav className={styles.nav} aria-label="Navigation principale">
          {nav.map(([to, label, active]) => (
            <Link key={to} to={to} className={styles.link} aria-current={active ? 'page' : undefined}>{label}</Link>
          ))}
          <Link to="/#catalogue" className={`btn btn-sm btn-dark ${styles.cta}`}>Écouter</Link>
        </nav>
      </div>
    </header>
  )
}
