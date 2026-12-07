import { useEffect, useState } from 'react'
import { Link, navigate } from '../lib/router.jsx'
import { account } from '../lib/account.js'

/** Arrivée depuis le lien de connexion reçu par e-mail. */
export default function Connexion() {
  const [error, setError] = useState('')
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const next = /^\/[a-z0-9/_-]*$/i.test(q.get('next') || '') ? q.get('next') : '/compte'
    account.verify(q.get('t') || '')
      .then(() => { window.history.replaceState({}, '', '/connexion'); navigate(next) })
      .catch((e) => setError(e.message))
  }, [])
  return (
    <main className="container" style={{ minHeight: '60vh', paddingTop: 96 }}>
      <span className="eyebrow">Connexion</span>
      {error ? (
        <>
          <h1 className="display" style={{ fontSize: 'clamp(40px, 7vw, 88px)', margin: '14px 0' }}>Lien expiré</h1>
          <p className="muted" style={{ marginBottom: 24 }}>{error}</p>
          <Link to="/compte" className="btn btn-primary">Recevoir un nouveau lien</Link>
        </>
      ) : <p className="muted">Connexion…</p>}
    </main>
  )
}
