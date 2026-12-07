import { useEffect, useState } from 'react'
import { Link, navigate } from '../lib/router.jsx'
import { account, useAccount } from '../lib/account.js'
import { player, useIsPlaying } from '../player/store.js'
import { euros } from '../lib/price.js'
import Cover from '../components/Cover.jsx'
import FavButton from '../components/FavButton.jsx'
import Equalizer from '../components/Equalizer.jsx'
import { Play, Pause, Mail, Check } from '../components/Icons.jsx'
import styles from './Compte.module.css'

const STATUS = { paid: 'Fichiers en préparation', delivered: 'Fichiers envoyés', refunded: 'Remboursée' }

export default function Compte({ cfg, beats }) {
  const { favorites, session, me } = useAccount()
  const enabled = cfg?.accounts?.enabled
  useEffect(() => { if (session) account.refresh().catch(() => {}) }, [session])

  const favBeats = favorites.map((slug) => beats?.find((b) => b.slug === slug)).filter(Boolean)
  const gone = beats ? favorites.length - favBeats.length : 0
  useEffect(() => { if (favBeats.length) player.setQueue(favBeats) }, [favBeats.map((b) => b.slug).join()])

  return (
    <main className={`container ${styles.page}`}>
      <header className={styles.head}>
        <span className="eyebrow">{session ? session.email : 'Mon compte'}</span>
        <h1 className={`display ${styles.h1}`}>Mes prods<em>.</em></h1>
        {session && <button className="btn btn-ghost btn-sm" onClick={() => account.logout()}>Déconnexion</button>}
      </header>

      <section className={styles.block}>
        <div className={styles.blockHead}>
          <h2 className={styles.h2}>Favoris <span>{favBeats.length}</span></h2>
          {favBeats.length > 0 && <button className="btn btn-sm" onClick={() => player.play(favBeats[0])}><Play size={14} /> Tout écouter</button>}
        </div>
        {beats && !favBeats.length && (
          <p className={styles.empty}>Aucun favori pour l'instant. Clique sur le cœur d'une prod pour la retrouver ici et la réécouter quand tu veux.{' '}<Link to="/#catalogue">Voir le catalogue →</Link></p>
        )}
        <ol className={styles.list}>{favBeats.map((b) => <FavRow key={b.slug} beat={b} />)}</ol>
        {gone > 0 && <p className={styles.small}>{gone} favori{gone > 1 ? 's' : ''} n'{gone > 1 ? 'sont' : 'est'} plus disponible{gone > 1 ? 's' : ''} (vendu en exclu ou retiré).</p>}
        <p className={styles.small}>Écoute uniquement sur le site : les fichiers s'obtiennent avec une demande ou un achat.</p>
      </section>

      {session ? (
        <section className={styles.block}>
          <h2 className={styles.h2}>Achats <span>{me?.orders?.length ?? '…'}</span></h2>
          {me?.orders?.length ? (
            <ol className={styles.orders}>
              {me.orders.map((o) => (
                <li key={o.id}>
                  <div><b>{o.beatTitle}</b><small>Licence {o.licenseName} · {new Date(o.createdAt).toLocaleDateString('fr-FR')} · {STATUS[o.status] || o.status}</small></div>
                  <span className="mono">{euros(o.amount)}</span>
                  <Link to={`/commande/${o.id}?k=${o.key}`} className="btn btn-sm btn-ghost">Contrat</Link>
                </li>
              ))}
            </ol>
          ) : me && <p className={styles.empty}>Aucun achat avec cette adresse.</p>}
        </section>
      ) : enabled ? (
        <LoginBox />
      ) : null}
    </main>
  )
}

function FavRow({ beat }) {
  const playing = useIsPlaying(beat.slug)
  return (
    <li className={styles.row}>
      <button className={styles.play} onClick={() => player.play(beat)} aria-label={playing ? 'Pause' : `Écouter ${beat.title}`}>
        <Cover beat={beat} size={52} />
        <span className={styles.overlay}>{playing ? <Pause size={16} /> : <Play size={16} />}</span>
      </button>
      <a href={`/prod/${beat.slug}`} className={styles.title} onClick={(e) => { e.preventDefault(); navigate(`/prod/${beat.slug}`) }}>
        <b>{beat.title}{playing && <Equalizer />}</b>
        <small>{[beat.bpm && `${beat.bpm} BPM`, beat.key, ...beat.tags.slice(0, 2)].filter(Boolean).join(' · ')}</small>
      </a>
      <FavButton beat={beat} size={18} />
    </li>
  )
}

function LoginBox() {
  const [email, setEmail] = useState('')
  const [state, setState] = useState({ sending: false, sent: false, error: '' })
  const submit = async (e) => {
    e.preventDefault()
    setState({ sending: true, sent: false, error: '' })
    try {
      await account.requestLink(email, '/compte')
      setState({ sending: false, sent: true, error: '' })
    } catch (err) {
      setState({ sending: false, sent: false, error: err.message })
    }
  }
  return (
    <section className={`${styles.block} ${styles.login}`}>
      <div>
        <h2 className={styles.h2}>Garde tes favoris partout</h2>
        <p className={styles.lead}>Connecte-toi avec ton e-mail : tes favoris te suivent sur ton téléphone et ton ordi, et tu retrouves tes achats et tes contrats. Pas de mot de passe, juste un lien.</p>
      </div>
      {state.sent ? (
        <p className={styles.sent}><Check size={18} /> Lien envoyé à <b>{email}</b>. Ouvre-le sur cet appareil (vérifie tes spams).</p>
      ) : (
        <form onSubmit={submit} className={styles.form}>
          <div className={styles.emailField}>
            <Mail size={18} />
            <input className="input" type="email" required autoComplete="email" inputMode="email" placeholder="ton@email.com" aria-label="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <button className="btn btn-primary" disabled={state.sending}>{state.sending ? 'Envoi…' : 'Recevoir le lien'}</button>
          {state.error && <p className={styles.error} role="alert">{state.error}</p>}
        </form>
      )}
    </section>
  )
}
