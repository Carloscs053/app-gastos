import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Movimiento } from '../lib/db'
import { euros } from '../lib/formato'
import { PREAUTORIZACION } from '../lib/categorias'

/** Suma por categoría (en positivo) y ordena de mayor a menor. */
function totalesPorCategoria(movs: Movimiento[]): [string, number][] {
  const mapa = new Map<string, number>()
  for (const m of movs) mapa.set(m.categoria, (mapa.get(m.categoria) ?? 0) + Math.abs(m.importe))
  return [...mapa].sort((a, b) => b[1] - a[1])
}

function GraficoBarras({ titulo, ranking, tipo, vacio }: {
  titulo: string
  ranking: [string, number][]
  tipo: 'gasto' | 'ingreso'
  vacio: string
}) {
  const max = ranking[0]?.[1] ?? 1
  const total = ranking.reduce((s, [, t]) => s + t, 0)
  return (
    <>
      <h3>{titulo}</h3>
      {ranking.length === 0 && <p className="vacio">{vacio}</p>}
      <ul className="barras">
        {ranking.map(([cat, t]) => (
          <li key={cat}>
            <div className="barra-texto">
              <span>{cat}</span>
              <span>{euros(t)} <span className="porcentaje">{Math.round((t / total) * 100)} %</span></span>
            </div>
            <div className={`barra ${tipo}`}><div style={{ width: `${(t / max) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </>
  )
}

export function Resumen({ mes }: { mes: string }) {
  const todos = useLiveQuery(
    () => db.movimientos.where('fecha').between(`${mes}-01`, `${mes}-31`, true, true).toArray(),
    [mes],
  )
  if (!todos) return null
  // Las preautorizaciones se anulan entre sí: no cuentan ni como gasto ni como ingreso.
  const movs = todos.filter((m) => m.categoria !== PREAUTORIZACION)
  const movsIngreso = movs.filter((m) => m.importe > 0)
  const movsGasto = movs.filter((m) => m.importe < 0)

  const ingresos = movsIngreso.reduce((s, m) => s + m.importe, 0)
  const gastos = movsGasto.reduce((s, m) => s - m.importe, 0)

  return (
    <section>
      <div className="tarjetas">
        <div className="tarjeta"><span>Ingresos</span><strong className="positivo">{euros(ingresos)}</strong></div>
        <div className="tarjeta"><span>Gastos</span><strong className="negativo">{euros(gastos)}</strong></div>
        <div className="tarjeta ancha"><span>Balance</span><strong className={ingresos - gastos >= 0 ? 'positivo' : 'negativo'}>{euros(ingresos - gastos)}</strong></div>
      </div>

      <GraficoBarras
        titulo="Gastos por categoría"
        ranking={totalesPorCategoria(movsGasto)}
        tipo="gasto"
        vacio="Aún no hay gastos este mes. Pulsa + para añadir uno."
      />
      <GraficoBarras
        titulo="Ingresos por categoría"
        ranking={totalesPorCategoria(movsIngreso)}
        tipo="ingreso"
        vacio="Aún no hay ingresos este mes."
      />
    </section>
  )
}
