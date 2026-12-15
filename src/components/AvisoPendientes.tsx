import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { SIN_CATEGORIA } from '../lib/categorias'

/** Banda que aparece cuando hay movimientos sin categoría. */
export function AvisoPendientes({ onAbrir }: { onAbrir: () => void }) {
  const n = useLiveQuery(() => db.movimientos.where('categoria').equals(SIN_CATEGORIA).count(), [])
  if (!n) return null
  return (
    <button className="banda" onClick={onAbrir}>
      <span>{n === 1 ? '1 movimiento sin categoría' : `${n} movimientos sin categoría`}</span>
      <strong>Categorizar ›</strong>
    </button>
  )
}
