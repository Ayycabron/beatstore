import { lazy, Suspense, useEffect, useState } from 'react'
import { api } from './lib/api.js'
import { usePath } from './lib/router.jsx'
import Header from './components/Header.jsx'
import Footer from './components/Footer.jsx'
import PlayerDock from './components/PlayerDock.jsx'
import RequestSheet from './components/RequestSheet.jsx'
import BuySheet from './components/BuySheet.jsx'
import CartSheet from './components/CartSheet.jsx'
import CartToast from './components/CartToast.jsx'
import { useCart } from './lib/cart.js'
import Home from './pages/Home.jsx'

// Pages secondaires chargées à la demande : la page d'accueil reste légère.
const Licences = lazy(() => import('./pages/Licences.jsx'))
const Mentions = lazy(() => import('./pages/Mentions.jsx'))
const Admin = lazy(() => import('./pages/admin/Admin.jsx'))
const Prod = lazy(() => import('./pages/Prod.jsx'))
const Merci = lazy(() => import('./pages/Merci.jsx'))
const Commande = lazy(() => import('./pages/Commande.jsx'))
const Offre = lazy(() => import('./pages/Offre.jsx'))
const Compte = lazy(() => import('./pages/Compte.jsx'))
const Connexion = lazy(() => import('./pages/Connexion.jsx'))
const Cgv = lazy(() => import('./pages/Cgv.jsx'))
const Studio = lazy(() => import('./pages/Studio.jsx'))

const TITLES = { '/licences': 'Licences', '/mentions': 'Mentions légales', '/admin': 'Admin', '/merci': 'Merci', '/compte': 'Mes prods', '/connexion': 'Connexion', '/cgv': 'Conditions de vente', '/mix-mastering': 'Mix & mastering' }

export default function App() {
  const path = usePath()
  const [cfg, setCfg] = useState(null)
  const [beats, setBeats] = useState(null)
  const [error, setError] = useState('')
  const [requesting, setRequesting] = useState(null)
  const [buying, setBuying] = useState(null) // { beat, license }
  const cartOpen = useCart((s) => s.open)

  useEffect(() => {
    api('/api/config').then(setCfg).catch((e) => setError(e.message))
    api('/api/beats').then(setBeats).catch((e) => { setError(e.message); setBeats([]) })
  }, [])

  useEffect(() => {
    if (path.startsWith('/prod/') || path.startsWith('/commande/') || path.startsWith('/offre/')) return // titre posé par la page
    const page = TITLES[path] || (path.startsWith('/admin') ? 'Admin' : null)
    document.title = page ? `${page} · Prods` : 'Prods · Écoute & licences'
  }, [path, cfg])

  const payments = !!cfg?.payments?.enabled
  const buy = payments ? (beat, license) => setBuying({ beat, license }) : null
  // Paiement actif : plus de demande gratuite, on achète pour recevoir les fichiers
  const request = payments ? null : setRequesting
  const isAdmin = path.startsWith('/admin')
  let page
  if (isAdmin) page = <Admin cfg={cfg} />
  else if (path === '/licences') page = <Licences cfg={cfg} />
  else if (path === '/mentions') page = <Mentions cfg={cfg} />
  else if (path === '/cgv') page = <Cgv cfg={cfg} />
  else if (path === '/mix-mastering') page = <Studio cfg={cfg} beats={beats} />
  else if (path === '/merci') page = <Merci cfg={cfg} />
  else if (path === '/compte') page = <Compte cfg={cfg} beats={beats} />
  else if (path === '/connexion') page = <Connexion />
  else if (path.startsWith('/commande/')) page = <Commande id={decodeURIComponent(path.slice(10))} />
  else if (path.startsWith('/offre/')) page = <Offre id={decodeURIComponent(path.slice(7))} />
  else if (path.startsWith('/prod/')) page = <Prod key={path} slug={decodeURIComponent(path.slice(6))} cfg={cfg} beats={beats} onRequest={request} onBuy={buy} />
  else page = <Home cfg={cfg} beats={beats} onRequest={request} onBuy={buy} />

  return (
    <>
      <Header site={cfg?.site} payments={payments} />
      {error && <div className="container"><p role="alert" style={{ color: 'var(--danger)' }}>Le serveur ne répond pas ({error}).</p></div>}
      <Suspense fallback={<main style={{ minHeight: '70vh' }} />}>{page}</Suspense>
      <Footer site={cfg?.site} />
      {!isAdmin && <PlayerDock onRequest={request} onBuy={buy} />}
      {requesting && !payments && <RequestSheet beat={requesting} usages={cfg?.usages} site={cfg?.site} onClose={() => setRequesting(null)} />}
      {payments && !isAdmin && <CartToast />}
      {payments && cartOpen && <CartSheet beats={beats} licenses={cfg?.licenses} site={cfg?.site} />}
      {buying && <BuySheet beat={buying.beat} initial={buying.license} licenses={cfg?.licenses} site={cfg?.site} onClose={() => setBuying(null)} />}
    </>
  )
}
