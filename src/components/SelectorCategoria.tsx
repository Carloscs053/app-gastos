import { useState } from 'react'
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO } from '../lib/categorias'

interface Props {
  /** Importe en céntimos: decide si se muestran primero las de gasto o las de ingreso. */
  importe: number
  valor: string
  onElegir: (categoria: string) => void
}

/** Botones con las categorías, para elegir con un toque. */
export function SelectorCategoria({ importe, valor, onElegir }: Props) {
  const [todas, setTodas] = useState(false)
  const propias = importe > 0 ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO
  const otras = importe > 0 ? CATEGORIAS_GASTO : CATEGORIAS_INGRESO
  const lista = todas ? [...propias, ...otras] : propias

  return (
    <div className="chips">
      {lista.map((c) => (
        <button type="button" key={c} className={c === valor ? 'chip activo' : 'chip'} onClick={() => onElegir(c)}>
          {c}
        </button>
      ))}
      {!todas && (
        <button type="button" className="chip mas" onClick={() => setTodas(true)}>Más…</button>
      )}
    </div>
  )
}
