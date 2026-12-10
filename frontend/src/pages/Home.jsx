import { offerLabel } from '../../../shared/offer.js'
import { Link } from '../lib/router.jsx'
import Tracklist from '../components/Tracklist.jsx'
import LicenseTable from '../components/LicenseTable.jsx'
import Profile from '../components/Profile.jsx'
import Reveal from '../components/Reveal.jsx'
import StudioOffers from '../components/StudioOffers.jsx'
import styles from './Home.module.css'

// Lien Spotify (titre, album, playlist) → lecteur intégré officiel. Aucune clé API nécessaire.
function spotifyEmbed(url) {
  const m = String(url).match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist|artist)\/([A-Za-z0-9]+)/)
  return m ? { type: m[1], src: `https://open.spotify.com/embed/${m[1]}/${m[2]}?theme=0` } : null
}

export default function Home({ cfg, beats, onRequest, onBuy }) {
  const site = cfg?.site || {}
  const lic = cfg?.licenses
  const prices = lic?.licenses.filter((l) => l.price && !l.sync) || []
  const minPrice = prices.length ? Math.min(...prices.map((l) => l.price)) : 50
  const exclu = lic?.licenses.find((l) => l.exclusive)
  const excluLabel = exclu?.offer ? `sur offre, dès ${exclu.price} €` : exclu?.priceLabel?.replace(' à ', '–')
  const payments = !!cfg?.payments?.enabled
  const promo = payments && site.offer
  const placements = (site.spotify?.tracks || []).map(spotifyEmbed).filter(Boolean)

  const steps = payments
    ? [
        ['Écoute', 'Tout le catalogue, en entier, sans compte.'],
        ['Choisis ta licence', `WAV dès ${minPrice} €, contrat à ton nom.`],
        ['Reçois les fichiers', `WAV (et pistes selon la licence) par e-mail sous ${site.replyDelay || '24 h'}.`],
      ]
    : [
        ['Écoute', 'Tout le catalogue, en entier, sans compte.'],
        ['Laisse ton e-mail', 'Tu reçois la prod par WeTransfer pour écrire dessus.'],
        ['Choisis ta licence', `WAV dès ${minPrice} €, contrat à ton nom.`],
      ]
  const facts = [
    ['WAV', `dès ${minPrice} €`],
    ...(excluLabel ? [['Exclu', excluLabel]] : []),
    ...(promo ? [] : [['MP3', 'jamais vendu']]),
    ['Réponse', `sous ${site.replyDelay || '24 h'}`],
  ]

  return (
    <main>
      {/* ------------------------------------------------------------ Hero */}
      <section className={`container ${styles.hero}`}>
        <Reveal as="h1" className={`display ${styles.title}`}>
          Choppe<br />ta prod<em>.</em>
        </Reveal>

        <div className={styles.heroGrid}>
          <Reveal delay={100} className={styles.heroPhoto}>
            <Profile site={site} />
          </Reveal>
          <Reveal delay={180} className={styles.heroText}>
            {promo && (
              <Link to="/#catalogue" className={styles.promo}>
                <span className={styles.promoKicker}>Offre permanente</span>
                <b>{offerLabel(site.offer).split(' = ').map((part, i) => <span key={i} className={styles.nowrap}>{i ? `= ${part}` : part}</span>)}</b>
                <span>Mets 3 prods dans ton panier : la moins chère est offerte. Hors exclu.</span>
              </Link>
            )}
            <div className={styles.ctas}>
              <Link to="/#catalogue" className="btn btn-primary btn-lg">Écouter ↓</Link>
              <Link to="/licences" className="btn btn-lg">Licences</Link>
            </div>
            <dl className={styles.facts}>
              {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </Reveal>
        </div>
      </section>

      {/* -------------------------------------------------------- Catalogue */}
      <section id="catalogue" className={`container ${styles.section}`}>
        <div className={styles.sectionHead}>
          <h2 className={`display ${styles.h2}`}>Catalogue</h2>
          {promo && <p className={styles.promoStrip}><b>{offerLabel(site.offer)}</b><span>3 prods au panier, la moins chère offerte</span></p>}
        </div>
        {beats ? <Tracklist beats={beats} onRequest={onRequest} onBuy={onBuy} /> : <div className={styles.listSkeleton} />}
      </section>

      {/* ------------------------------------------------ Sons sur Spotify */}
      {placements.length > 0 && (
        <section id="spotify" className={`container ${styles.section}`}>
          <div className={styles.sectionHead}>
            <h2 className={`display ${styles.h2}`}>{site.spotify.title || 'Sortis sur Spotify'}</h2>
          </div>
          <div className={styles.spotify}>
            {placements.map((e) => (
              <iframe
                key={e.src}
                src={e.src}
                className={e.type === 'track' ? styles.embedTrack : styles.embedList}
                title="Lecteur Spotify"
                loading="lazy"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              />
            ))}
          </div>
        </section>
      )}

      {/* ------------------------------------------------- Comment ça marche */}
      <section className={`container ${styles.section}`}>
        <div className={styles.sectionHead}>
          <h2 className={`display ${styles.h2}`}>Comment ça marche</h2>
        </div>
        <ol className={styles.steps}>
          {steps.map(([t, d], i) => (
            <li key={t} className={styles.step}>
              <span className={styles.stepNum}>({String(i + 1).padStart(2, '0')})</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* --------------------------------------------------------- Licences */}
      {lic && (
        <section id="licences" className={`container ${styles.section}`}>
          <div className={styles.sectionHead}>
            <h2 className={`display ${styles.h2}`}>Licences</h2>
            <Link to="/licences" className={styles.headLink}>Tous les droits →</Link>
          </div>
          <LicenseTable licenses={lic} showPrices={site.showPricesOnSite} compact />
          <p className={styles.note}>{lic.note} Tu dépasses un plafond ? Tu passes à la licence du dessus en payant la différence.</p>
        </section>
      )}

      {/* --------------------------------------------------- Mix & mastering */}
      {site.studio && (
        <section id="mix-mastering" className={`container ${styles.section}`}>
          <div className={styles.sectionHead}>
            <h2 className={`display ${styles.h2}`}>{site.studio.title || 'Mix & mastering'}</h2>
            <Link to="/mix-mastering" className={styles.headLink}>Le studio →</Link>
          </div>
          <StudioOffers studio={site.studio} />
          {site.studio.gear?.length > 0 && (
            <dl className={styles.gearLine}>
              {site.studio.gear.filter((g) => g.items?.length).map((g) => <div key={g.category}><dt>{g.category}</dt>{g.items.map((it) => { const { name, desc } = typeof it === 'string' ? { name: it } : it; return <dd key={name}>{name}{desc && <small>{desc}</small>}</dd> })}</div>)}
            </dl>
          )}
          <div className={styles.studioFoot}>
            {site.studio.prodDiscount > 0 && <p><b>−{site.studio.prodDiscount} %</b> si ton son est fait sur une de mes prods.</p>}
            <Link to="/mix-mastering#envoyer" className="btn btn-primary btn-lg">Envoyer mon son →</Link>
          </div>
        </section>
      )}

      {/* -------------------------------------------------------------- CTA */}
      <section className={`container ${styles.section}`}>
        <div className={styles.cta}>
          <h2 className={`display ${styles.ctaTitle}`}>Une exclu <em>?</em></h2>
          <div className={styles.ctaSide}>
            {payments && exclu?.offer
              ? <p>Sur la prod, clique « Acheter » puis « Faire une offre » sur l'Exclusivité : tu proposes ton prix, dès {exclu.price} €. Si j'accepte, tu reçois le lien de paiement et la prod sort du catalogue.</p>
              : <p>Choisis la prod, coche « Intéressé par l'exclu » dans le formulaire. On en parle par e-mail. {excluLabel && <>Exclusivité : {excluLabel}, la prod est retirée du catalogue.</>}</p>}
            <Link to="/#catalogue" className="btn btn-primary btn-lg">Choisir une prod →</Link>
          </div>
        </div>
      </section>
    </main>
  )
}
