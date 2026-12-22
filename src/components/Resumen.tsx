import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { euros } from '../lib/formato'
import { calcularResumen } from '../lib/resumen'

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
  const propias = useLiveQuery(() => db.categorias.toArray(), [])
  if (!todos || !propias) return null
  // Cuenta por categoría: un Bizum que te devuelven parte de una cena resta del gasto.
  const { ingresos, gastos, devuelto, porGasto, porIngreso } = calcularResumen(todos, propias)

  return (
    <section>
      <div className="tarjetas">
        <div className="tarjeta"><span>Ingresos</span><strong className="positivo">{euros(ingresos)}</strong></div>
        <div className="tarjeta">
          <span>Gastos</span><strong className="negativo">{euros(gastos)}</strong>
          {devuelto > 0 && <small className="nota">ya descontados {euros(devuelto)} que te han devuelto</small>}
        </div>
        <div className="tarjeta ancha"><span>Balance</span><strong className={ingresos - gastos >= 0 ? 'positivo' : 'negativo'}>{euros(ingresos - gastos)}</strong></div>
      </div>

      <GraficoBarras
        titulo="Gastos por categoría"
        ranking={porGasto}
        tipo="gasto"
        vacio="Aún no hay gastos este mes. Pulsa + para añadir uno."
      />
      <GraficoBarras
        titulo="Ingresos por categoría"
        ranking={porIngreso}
        tipo="ingreso"
        vacio="Aún no hay ingresos este mes."
      />
    </section>
  )
}
