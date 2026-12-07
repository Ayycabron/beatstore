import { Link } from '../lib/router.jsx'
import { instagram } from '../lib/format.js'
import styles from './Footer.module.css'

export default function Footer({ site }) {
  const insta = instagram(site?.instagram)
  return (
    <footer className={`${styles.footer} no-print`}>
      <div className={`container ${styles.inner}`}>
        <span className={styles.word}>Prods</span>
        <nav className={styles.links} aria-label="Liens de pied de page">
          <Link to="/#catalogue">Catalogue</Link>
          <Link to="/licences">Licences</Link>
          <Link to="/compte">Mon compte</Link>
          <Link to="/cgv">CGV</Link>
          <Link to="/mentions">Mentions & confidentialité</Link>
          {insta && <a href={insta.url} target="_blank" rel="noreferrer">Instagram ↗</a>}
          {site?.youtube && <a href={site.youtube} target="_blank" rel="noreferrer">YouTube ↗</a>}
        </nav>
        <span className={styles.copy}>© {new Date().getFullYear()}</span>
      </div>
    </footer>
  )
}
