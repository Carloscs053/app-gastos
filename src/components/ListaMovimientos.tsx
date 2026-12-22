import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Movimiento } from '../lib/db'
import { conceptoLegible, euros } from '../lib/formato'

export function ListaMovimientos({ mes, buscaInicial, onEditar }: { mes: string; buscaInicial: string; onEditar: (m: Movimiento) => void }) {
  const [busca, setBusca] = useState(buscaInicial)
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
      <input className="buscador" type="search" placeholder="Buscar por concepto o categoría" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {filtrados.length === 0 && <p className="vacio">{q ? 'No hay movimientos que coincidan.' : 'No hay movimientos este mes.'}</p>}
      {[...porDia].map(([dia, lista]) => (
        <div key={dia}>
          <h2 className="dia">{new Date(dia + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          <ul className="filas">
            {lista.map((m) => (
              <li key={m.id} className="toca">
                <button onClick={() => onEditar(m)}>
                  <span>
                    <span className="concepto">{conceptoLegible(m.concepto)}</span>
                    <span className="nota">{m.categoria}</span>
                  </span>
                  <strong className={m.importe >= 0 ? 'positivo' : ''}>{euros(m.importe)}</strong>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
