import { useEffect, useMemo, useState } from 'react'
import { marked } from 'marked'
import { api } from '../lib/api.js'
import { Link } from '../lib/router.jsx'
import { euros } from '../lib/price.js'
import { renderContract } from '../../../shared/contract.js'
import styles from './Commande.module.css'

const STATUS = { paid: 'Payée · fichiers en préparation', delivered: 'Fichiers envoyés', refunded: 'Remboursée' }
const fmt = (d) => new Date(d).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

/** Contrat d'une commande (lien secret reçu par e-mail). */
export default function Commande({ id }) {
  const key = new URLSearchParams(window.location.search).get('k') || ''
  const [o, setO] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/api/orders/${encodeURIComponent(id)}?k=${encodeURIComponent(key)}`).then(setO).catch((e) => setError(e.message))
  }, [id, key])

  const html = useMemo(() => {
    if (!o) return ''
    const site = { producerName: o.producerName, creditLine: o.creditLine, legal: o.legal }
    return marked.parse(renderContract(o.contract.license, o.contract.fields, site))
  }, [o])

  useEffect(() => { document.title = o ? `Contrat ${o.id} · ${o.beatTitle}` : 'Contrat' }, [o])

  if (error) {
    return (
      <main className={`container ${styles.page}`}>
        <span className="eyebrow">Contrat</span>
        <h1 className={`display ${styles.h1}`}>Introuvable</h1>
        <p className="muted">Le lien est incomplet ou la commande n'existe pas. Utilise le lien reçu par e-mail.</p>
        <Link to="/" className="btn">Accueil</Link>
      </main>
    )
  }
  if (!o) return <main className="container" style={{ minHeight: '70vh' }} />

  return (
    <main className={`container ${styles.page}`}>
      <header className={`${styles.head} no-print`}>
        <div>
          <span className="eyebrow">Commande {o.id}</span>
          <h1 className={`display ${styles.h1}`}>{o.beatTitle}</h1>
          <dl className={styles.facts}>
            <div><dt>Licence</dt><dd>{o.licenseName}</dd></div>
            <div><dt>Montant</dt><dd>{euros(o.amount)}</dd></div>
            <div><dt>Date</dt><dd>{new Date(o.createdAt).toLocaleDateString('fr-FR')}</dd></div>
            <div><dt>Statut</dt><dd>{STATUS[o.status] || o.status}</dd></div>
          </dl>
        </div>
        <button className="btn btn-primary" onClick={() => window.print()}>Imprimer / PDF</button>
      </header>

      <article className={`doc ${styles.paper}`}>
        <div dangerouslySetInnerHTML={{ __html: html }} />
        <section className={styles.accept}>
          <h2>Acceptation électronique</h2>
          <p>
            Le présent contrat a été accepté en ligne par <b>{o.buyer.name}</b>{o.buyer.artist ? <> (« {o.buyer.artist} »)</> : ''}, le {fmt(o.createdAt)},
            en cochant la case d'acceptation avant paiement. Le paiement de {euros(o.amount)} par carte bancaire (Stripe) vaut signature et conclut la vente
            (art. 1366 et 1367 du Code civil).
          </p>
          <p>Le Licencié a demandé la fourniture immédiate du contenu numérique et renoncé expressément à son droit de rétractation (art. L221-28 13° du Code de la consommation).</p>
          <p className={styles.ref}>Référence : commande {o.id}{o.paymentIntent ? ` · paiement ${o.paymentIntent}` : ''}</p>
        </section>
      </article>
    </main>
  )
}
