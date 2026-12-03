import { Link } from '../lib/router.jsx'
import { instagram } from '../lib/format.js'
import { Instagram } from './Icons.jsx'
import styles from './Footer.module.css'

export default function Footer({ site }) {
  const insta = instagram(site?.instagram)
  return (
    <footer className={`${styles.footer} no-print`}>
      <div className={`container ${styles.inner}`}>
        <nav className={styles.links} aria-label="Liens de pied de page">
          <Link to="/#catalogue">Prods</Link>
          <Link to="/licences">Licences</Link>
          <Link to="/mentions">Mentions & confidentialité</Link>
          {site?.youtube && <a href={site.youtube} target="_blank" rel="noreferrer">YouTube</a>}
        </nav>
        {insta && (
          <a className={styles.insta} href={insta.url} target="_blank" rel="noreferrer">
            <Instagram size={16} /> {insta.handle}
          </a>
        )}
        <span className={styles.copy}>© {new Date().getFullYear()}</span>
      </div>
    </footer>
  )
}
