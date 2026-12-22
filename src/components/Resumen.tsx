import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { euros, nombreMes } from '../lib/formato'
import { calcularResumen } from '../lib/resumen'

export function Resumen({ mes, onCategoria }: { mes: string; onCategoria: (c: string) => void }) {
  const todos = useLiveQuery(
    () => db.movimientos.where('fecha').between(`${mes}-01`, `${mes}-31`, true, true).toArray(),
    [mes],
  )
  const propias = useLiveQuery(() => db.categorias.toArray(), [])
  if (!todos || !propias) return null
  // Cuenta por categoría: un Bizum que te devuelven parte de una cena resta del gasto.
  const { ingresos, gastos, devuelto, porGasto, porIngreso } = calcularResumen(todos, propias)
  const quedan = ingresos - gastos
  const max = porGasto[0]?.[1] ?? 1

  return (
    <section className="resumen">
      <div className="portada">
        <p>Gastado en {nombreMes(mes).split(' ')[0].toLowerCase()}</p>
        <strong className="cifra">{euros(gastos)}</strong>
        {ingresos > 0 && (
          <>
            <div className="barra"><div style={{ width: `${Math.min(100, Math.max(0, (gastos / ingresos) * 100))}%` }} /></div>
            <div className="pie">
              <span>Ingresado {euros(ingresos)}</span>
              <strong>{quedan >= 0 ? `Quedan ${euros(quedan)}` : `${euros(-quedan)} de más`}</strong>
            </div>
          </>
        )}
      </div>

      <h3>En qué se ha ido</h3>
      {porGasto.length === 0 && <p className="vacio">Todavía no hay gastos este mes. Añade uno con el botón + de arriba.</p>}
      <ul className="filas categorias">
        {porGasto.map(([cat, t]) => (
          <li key={cat} className="toca">
            <button onClick={() => onCategoria(cat)}>
              <div className="linea"><span>{cat}</span><strong>{euros(t)}</strong></div>
              <div className="barra"><div style={{ width: `${(t / max) * 100}%` }} /></div>
            </button>
          </li>
        ))}
      </ul>
      {devuelto > 0 && <p className="nota">Ya están descontados {euros(devuelto)} que te han devuelto.</p>}

      {porIngreso.length > 0 && (
        <>
          <h3>De dónde ha venido</h3>
          <ul className="filas">
            {porIngreso.map(([cat, t]) => (
              <li key={cat} className="toca">
                <button onClick={() => onCategoria(cat)}><span>{cat}</span><strong className="positivo">{euros(t)}</strong></button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
