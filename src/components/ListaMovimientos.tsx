import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Movimiento } from '../lib/db'
import { euros } from '../lib/formato'

export function ListaMovimientos({ mes, onEditar }: { mes: string; onEditar: (m: Movimiento) => void }) {
  const [busca, setBusca] = useState('')
  const movs = useLiveQuery(
    () => db.movimientos.where('fecha').between(`${mes}-01`, `${mes}-31`, true, true).reverse().sortBy('fecha'),
    [mes],
  )
  if (!movs) return null

  const q = busca.toLowerCase()
  const filtrados = q
    ? movs.filter((m) => m.concepto.toLowerCase().includes(q) || m.categoria.toLowerCase().includes(q))
    : movs

  const porDia = new Map<string, Movimiento[]>()
  for (const m of filtrados) porDia.set(m.fecha, [...(porDia.get(m.fecha) ?? []), m])

  return (
    <section>
      <input className="buscador" type="search" placeholder="Buscar concepto o categoría" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {filtrados.length === 0 && <p className="vacio">No hay movimientos.</p>}
      {[...porDia].map(([dia, lista]) => (
        <div key={dia}>
          <h4 className="dia">{new Date(dia + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</h4>
          <ul className="movimientos">
            {lista.map((m) => (
              <li key={m.id} onClick={() => onEditar(m)}>
                <div>
                  <div className="concepto">{m.concepto}</div>
                  <div className="categoria">{m.categoria}{m.origen === 'importado' ? ' · banco' : ''}</div>
                </div>
                <strong className={m.importe >= 0 ? 'positivo' : 'negativo'}>{euros(m.importe)}</strong>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
