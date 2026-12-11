import Reveal from '../components/Reveal.jsx'
import { Link } from '../lib/router.jsx'
import styles from './Mentions.module.css'

const TODO = (s) => s || <mark>[à compléter]</mark>

/** Conditions générales de vente des licences (vente en ligne de contenus numériques). */
export default function Cgv({ cfg }) {
  const site = cfg?.site || {}
  const legal = site.legal || {}
  return (
    <main className="container">
      <div className={styles.page}>
        <Reveal as="span" className="eyebrow">Vente</Reveal>
        <Reveal as="h1" delay={80} className={`display ${styles.h1}`}>Conditions de vente</Reveal>

        <section>
          <h2>Vendeur</h2>
          <p>{TODO(legal.legalName)}, producteur de musique ({site.producerName}), micro-entrepreneur{legal.siret ? `, SIRET ${legal.siret}` : ''}. Adresse et SIRET figurent sur le contrat de licence remis à l'achat. {legal.vatMention}.</p>
        </section>
        <section>
          <h2>Ce qui est vendu</h2>
          <p>Des licences d'exploitation de prods (instrumentales) originales. Chaque licence est un contrat dont le texte complet est consultable sur la page <Link to="/licences">Licences</Link> et avant chaque paiement. L'achat ne transfère pas la propriété de la prod : il donne les droits décrits dans le contrat. Le producteur reste compositeur et déclaré à la SACEM.</p>
        </section>
        <section>
          <h2>Prix et paiement</h2>
          <p>Les prix sont indiqués en euros, toutes taxes comprises ({legal.vatMention || 'TVA selon le régime du vendeur'}). Le paiement se fait en ligne par carte bancaire via Stripe ; le site ne voit ni ne garde tes données de carte. La commande est ferme à la validation du paiement.</p>
          <p>L'exclusivité se vend sur offre : tu proposes un prix (au moins le minimum affiché). Si elle est acceptée, ou si je te fais une contre-offre, tu reçois un lien de paiement valable 7 jours. Une offre n'engage à rien tant qu'elle n'est pas payée, et la prod reste en vente jusque-là : le premier paiement l'emporte.</p>
        </section>
        <section>
          <h2>Livraison</h2>
          <p>Le contrat à ton nom est disponible immédiatement après le paiement (lien envoyé par e-mail). Les fichiers (WAV, pistes selon la licence) sont envoyés par lien de téléchargement sur ton e-mail sous {site.replyDelay || '24 h'} maximum. Pour une exclusivité, la prod est retirée du catalogue dès le paiement.</p>
        </section>
        <section>
          <h2>Droit de rétractation</h2>
          <p>Les licences sont des contenus numériques fournis sans support matériel. En cochant la case prévue avant le paiement, tu demandes leur fourniture immédiate et tu renonces expressément à ton droit de rétractation (article L221-28, 13° du Code de la consommation). En cas de fichier défectueux ou non livré, écris-moi : je renvoie les fichiers ou je rembourse.</p>
        </section>
        <section>
          <h2>Réclamations et médiation</h2>
          <p>Pour toute réclamation, réponds à l'e-mail de confirmation de commande. Je m'engage à te répondre et à chercher une solution amiable.{legal.mediator ? ` Si aucune solution n'est trouvée, tu peux recourir gratuitement au médiateur de la consommation : ${legal.mediator}.` : ''}</p>
        </section>
        <section>
          <h2>Droit applicable</h2>
          <p>Ces conditions sont soumises au droit français. En cas de litige, les tribunaux français sont compétents, sous réserve des règles protectrices du consommateur.</p>
        </section>
      </div>
    </main>
  )
}
