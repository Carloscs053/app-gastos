import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { euros, nombreMes, sumarMeses } from '../lib/formato'
import { calcularResumen, DIA_NOMINA_SIGUIENTE, mesDe } from '../lib/resumen'

export function Resumen({ mes, onCategoria }: { mes: string; onCategoria: (c: string, mes?: string) => void }) {
  const cercanos = useLiveQuery(
    () => db.movimientos.where('fecha').between(`${sumarMeses(mes, -1)}-${DIA_NOMINA_SIGUIENTE}`, `${mes}-31`, true, true).toArray(),
    [mes],
  )
  const propias = useLiveQuery(() => db.categorias.toArray(), [])
  if (!cercanos || !propias) return null
  const todos = cercanos.filter((m) => mesDe(m) === mes)
  // Nómina cobrada a final del mes pasado (cuenta aquí) y la de este mes, que contará en el siguiente.
  const nominaAnterior = todos.find((m) => m.categoria === 'Nómina' && !m.fecha.startsWith(mes))
  const nominaSiguiente = cercanos.find((m) => mesDe(m) > mes)
  const dia = (fecha: string) => `${Number(fecha.slice(8, 10))} de ${nombreMes(fecha.slice(0, 7)).split(' ')[0].toLowerCase()}`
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
                <button onClick={() => onCategoria(cat, cat === 'Nómina' ? nominaAnterior?.fecha.slice(0, 7) : undefined)}>
                  <span>{cat}{cat === 'Nómina' && nominaAnterior && <span className="nota">Cobrada el {dia(nominaAnterior.fecha)}</span>}</span>
                  <strong className="positivo">{euros(t)}</strong>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {nominaSiguiente && (
        <p className="nota">La nómina del {dia(nominaSiguiente.fecha)} cuenta para {nombreMes(sumarMeses(mes, 1)).split(' ')[0].toLowerCase()}.</p>
      )}
    </section>
  )
}
