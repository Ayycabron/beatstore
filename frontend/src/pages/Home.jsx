import { Link } from '../lib/router.jsx'
import Tracklist from '../components/Tracklist.jsx'
import LicenseCards from '../components/LicenseCards.jsx'
import Profile from '../components/Profile.jsx'
import NowPlaying from '../components/NowPlaying.jsx'
import Reveal from '../components/Reveal.jsx'
import { Arrow, ArrowDown } from '../components/Icons.jsx'
import styles from './Home.module.css'

export default function Home({ cfg, beats, onRequest }) {
  const site = cfg?.site || {}
  const lic = cfg?.licenses
  const prices = lic?.licenses.filter((l) => l.price && !l.sync) || []
  const minPrice = prices.length ? Math.min(...prices.map((l) => l.price)) : 50
  const exclu = lic?.licenses.find((l) => l.exclusive)
  const excluLabel = exclu?.priceLabel?.replace(' à ', '–')

  const steps = [
    ['Écoute', 'Tout le catalogue en entier, sans compte ni inscription.'],
    ['Laisse ton e-mail', 'Tu reçois la prod par WeTransfer pour écrire dessus.'],
    ['Choisis ta licence', `Je t'envoie les options : WAV dès ${minPrice} €, contrat à ton nom.`],
  ]
  const facts = [
    ['WAV', `dès ${minPrice} €`],
    ...(excluLabel ? [['Exclu', excluLabel]] : []),
    ['Réponse', `sous ${site.replyDelay || '24 h'}`],
  ]

  return (
    <main>
      {/* ------------------------------------------------------------ Hero */}
      <section className={`container ${styles.hero}`}>
        <div className={styles.heroText}>
          <Reveal as="span" className="eyebrow">{beats ? `${beats.length} prod${beats.length > 1 ? 's' : ''} disponible${beats.length > 1 ? 's' : ''}` : 'Catalogue'}</Reveal>
          <Reveal as="h1" delay={80} className={`display ${styles.title}`}>
            Des prods prêtes pour <span className="accent-word">ta voix.</span>
          </Reveal>
          <Reveal as="p" delay={160} className={styles.lead}>{site.tagline}</Reveal>
          <Reveal delay={240} className={styles.ctas}>
            <Link to="/#catalogue" className="btn btn-primary btn-lg">Écouter les prods <ArrowDown size={16} /></Link>
            <Link to="/licences" className="btn btn-lg">Les licences</Link>
          </Reveal>
          <Reveal as="dl" delay={320} className={styles.facts}>
            {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </Reveal>
        </div>

        <Reveal delay={120} className={styles.heroSide}>
          <Profile site={site}>
            {beats?.length > 0 && <NowPlaying beats={beats} onRequest={onRequest} className={styles.now} />}
          </Profile>
        </Reveal>
      </section>

      {/* ----------------------------------------------------------- Étapes */}
      <section className={`container ${styles.section}`}>
        <ol className={styles.steps}>
          {steps.map(([t, d], i) => (
            <Reveal as="li" key={t} delay={i * 90} className={styles.step}>
              <span className={styles.stepNum}>0{i + 1}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* -------------------------------------------------------- Catalogue */}
      <section id="catalogue" className={`container ${styles.section}`}>
        <Reveal className={styles.sectionHead}>
          <h2 className={`display ${styles.h2}`}>Le <span className="accent-word">catalogue</span></h2>
          <p className={styles.headNote}>Clique sur une waveform pour sauter dans la prod.</p>
        </Reveal>
        {beats ? <Tracklist beats={beats} onRequest={onRequest} /> : <div className={styles.listSkeleton} />}
      </section>

      {/* --------------------------------------------------------- Licences */}
      {lic && (
        <section id="licences" className={`container ${styles.section}`}>
          <Reveal className={styles.sectionHead}>
            <h2 className={`display ${styles.h2}`}>Les <span className="accent-word">licences</span></h2>
            <Link to="/licences" className="btn">Comparer en détail <Arrow size={16} /></Link>
          </Reveal>
          <LicenseCards licenses={lic} showPrices={site.showPricesOnSite} />
          <p className={styles.note}>{lic.note} Tu dépasses un plafond ? Tu passes à la licence du dessus en payant la différence.</p>
        </section>
      )}

      {/* -------------------------------------------------------------- CTA */}
      <section className={`container ${styles.section}`}>
        <Reveal className={styles.cta}>
          <h2 className="display">Une exclu <span className="accent-word">en tête ?</span></h2>
          <div>
            <p>Choisis la prod qui te parle et coche « Intéressé par l'exclu » dans le formulaire. On en parle directement par e-mail.</p>
            <Link to="/#catalogue" className="btn btn-light btn-lg">Choisir une prod <Arrow size={16} /></Link>
          </div>
        </Reveal>
      </section>
    </main>
  )
}
