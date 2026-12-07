import { cart, useCart } from '../lib/cart.js'
import { Check, Close } from './Icons.jsx'
import styles from './CartToast.module.css'

/** « Ajouté au panier » : petit bandeau au-dessus du lecteur. */
export default function CartToast() {
  const toast = useCart((s) => s.toast)
  const n = useCart((s) => s.items.length)
  if (!toast) return null
  return (
    <div className={`${styles.toast} no-print`} role="status">
      <Check size={16} />
      <span><b>{toast.title}</b> {toast.updated ? 'mise à jour' : 'ajoutée'} · {n} dans le panier</span>
      <button className="btn btn-sm btn-primary" onClick={() => cart.show()}>Voir le panier</button>
      <button className={styles.x} onClick={() => cart.dismissToast()} aria-label="Fermer"><Close size={14} /></button>
    </div>
  )
}
