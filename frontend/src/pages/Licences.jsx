import LicenseTable from '../components/LicenseTable.jsx'
import Reveal from '../components/Reveal.jsx'
import { Link } from '../lib/router.jsx'
import styles from './Licences.module.css'

export default function Licences({ cfg }) {
  const lic = cfg?.licenses
  const site = cfg?.site
  if (!lic) return <main className="container" style={{ minHeight: '60vh' }} />

  return (
    <main className="container">
      <section className={styles.intro}>
        <Reveal as="span" className="eyebrow">Licences</Reveal>
        <Reveal as="h1" delay={80} className={`display ${styles.h1}`}>Choisis ta<br /><span className="accent-word">licence.</span></Reveal>
        <Reveal as="p" delay={160} className={styles.lead}>
          Tu écoutes, tu prends la licence qui colle à ce que tu vas en faire, tu reçois les fichiers et ton contrat. {lic.note}
        </Reveal>
      </section>

      <Reveal>
        <LicenseTable licenses={lic} showPrices={site?.showPricesOnSite} />
      </Reveal>

      <ul className={styles.facts}>
        <li><b>Tu dépasses un plafond ?</b> Tu passes à la licence du dessus en payant la différence.</li>
        <li><b>Crédit obligatoire</b> : « {site?.creditLine} » dans le titre ou la description.</li>
        <li><b>SACEM</b> : le producteur reste déclaré compositeur sur toutes les licences, exclusivité comprise.</li>
        <li><b>Contrat à ton nom</b> : envoyé avec les fichiers après l'achat.</li>
      </ul>

      <div className={styles.cta}>
        <Link to="/#catalogue" className="btn btn-primary btn-lg">Choisir une prod</Link>
      </div>
    </main>
  )
}
