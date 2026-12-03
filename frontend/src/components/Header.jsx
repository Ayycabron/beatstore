import { Link, usePath } from '../lib/router.jsx'
import { useScrolled } from '../lib/hooks.js'
import { instagram } from '../lib/format.js'
import { usePlayer } from '../player/store.js'
import Equalizer from './Equalizer.jsx'
import { Instagram } from './Icons.jsx'
import styles from './Header.module.css'

export default function Header({ site }) {
  const path = usePath()
  const scrolled = useScrolled()
  const playing = usePlayer((s) => s.playing)
  const insta = instagram(site?.instagram)
  const nav = [
    ['/#catalogue', 'Prods', path === '/'],
    ['/licences', 'Licences', path === '/licences'],
  ]
  return (
    <header className={`${styles.header} ${scrolled ? styles.scrolled : ''} no-print`}>
      <div className={`container ${styles.inner}`}>
        <Link to="/" className={styles.logo} aria-label="Accueil">
          <span className={styles.mark} aria-hidden="true">
            {playing ? <Equalizer /> : <svg viewBox="0 0 24 24" width="18" height="18"><path d="M5 15v-6M9.5 18V6M14 15V9M18.5 17V7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>}
          </span>
          <span className={styles.word}>Prods</span>
        </Link>
        <nav className={styles.nav} aria-label="Navigation principale">
          {nav.map(([to, label, active]) => (
            <Link key={to} to={to} className={styles.link} aria-current={active ? 'page' : undefined}>{label}</Link>
          ))}
          {insta && (
            <a href={insta.url} target="_blank" rel="noreferrer" className={styles.insta} aria-label={`Instagram ${insta.handle}`}>
              <Instagram size={17} /><span>{insta.handle}</span>
            </a>
          )}
        </nav>
      </div>
    </header>
  )
}
