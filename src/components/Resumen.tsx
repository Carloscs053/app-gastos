import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { euros } from '../lib/formato'
import { PREAUTORIZACION } from '../lib/categorias'

export function Resumen({ mes }: { mes: string }) {
  const todos = useLiveQuery(
    () => db.movimientos.where('fecha').between(`${mes}-01`, `${mes}-31`, true, true).toArray(),
    [mes],
  )
  if (!todos) return null
  // Las preautorizaciones se anulan entre sí: no cuentan ni como gasto ni como ingreso.
  const movs = todos.filter((m) => m.categoria !== PREAUTORIZACION)

  const ingresos = movs.filter((m) => m.importe > 0).reduce((s, m) => s + m.importe, 0)
  const gastos = movs.filter((m) => m.importe < 0).reduce((s, m) => s - m.importe, 0)

  const porCategoria = new Map<string, number>()
  for (const m of movs) if (m.importe < 0) porCategoria.set(m.categoria, (porCategoria.get(m.categoria) ?? 0) - m.importe)
  const ranking = [...porCategoria].sort((a, b) => b[1] - a[1])
  const max = ranking[0]?.[1] ?? 1

  return (
    <section>
      <div className="tarjetas">
        <div className="tarjeta"><span>Ingresos</span><strong className="positivo">{euros(ingresos)}</strong></div>
        <div className="tarjeta"><span>Gastos</span><strong className="negativo">{euros(gastos)}</strong></div>
        <div className="tarjeta ancha"><span>Balance</span><strong className={ingresos - gastos >= 0 ? 'positivo' : 'negativo'}>{euros(ingresos - gastos)}</strong></div>
      </div>

      <h3>Gastos por categoría</h3>
      {ranking.length === 0 && <p className="vacio">Aún no hay gastos este mes. Pulsa + para añadir uno.</p>}
      <ul className="barras">
        {ranking.map(([cat, total]) => (
          <li key={cat}>
            <div className="barra-texto"><span>{cat}</span><span>{euros(total)}</span></div>
            <div className="barra"><div style={{ width: `${(total / max) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </section>
  )
}
