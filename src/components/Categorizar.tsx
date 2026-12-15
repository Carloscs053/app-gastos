import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { SIN_CATEGORIA } from '../lib/categorias'
import { esConceptoGenerico, recordarCategoria } from '../lib/reglas'
import { euros } from '../lib/formato'
import { SelectorCategoria } from './SelectorCategoria'

/**
 * Va preguntando, uno a uno, la categoría de los movimientos que no tienen.
 * Si se marca "recordar", la elección se guarda como regla y se aplica sola
 * a los demás movimientos con el mismo concepto (los de ahora y los futuros).
 */
export function Categorizar({ onCerrar }: { onCerrar: () => void }) {
  const [saltados, setSaltados] = useState<number[]>([])
  const [recordarManual, setRecordarManual] = useState<boolean | null>(null)
  const [aviso, setAviso] = useState('')

  const pendientes = useLiveQuery(
    () => db.movimientos.where('categoria').equals(SIN_CATEGORIA).reverse().sortBy('fecha'),
    [],
  )
  if (!pendientes) return null

  const cola = pendientes.filter((m) => !saltados.includes(m.id!))
  const actual = cola[0]
  const recordar = recordarManual ?? (actual ? !esConceptoGenerico(actual.concepto) : false)
  const mismos = actual ? pendientes.filter((m) => m.concepto.toLowerCase() === actual.concepto.toLowerCase()).length : 0

  async function elegir(categoria: string) {
    if (!actual) return
    await db.movimientos.update(actual.id!, { categoria })
    if (recordar) {
      const otros = await recordarCategoria(actual.concepto, categoria, { soloSinCategoria: true })
      setAviso(otros > 0 ? `“${actual.concepto}” → ${categoria}. También en ${otros} más.` : `“${actual.concepto}” → ${categoria}.`)
    } else {
      setAviso('')
    }
    setRecordarManual(null)
  }

  function saltar() {
    if (!actual) return
    setSaltados([...saltados, actual.id!])
    setRecordarManual(null)
    setAviso('')
  }

  return (
    <div className="hoja-fondo" onClick={onCerrar}>
      <div className="hoja" onClick={(e) => e.stopPropagation()}>
        <div className="cabecera-hoja">
          <h2>Por categorizar</h2>
          <span className="contador">{cola.length} pendientes</span>
        </div>

        {!actual ? (
          <>
            {aviso && <p className="aviso">{aviso}</p>}
            <p className="vacio">¡Todo categorizado! 🎉</p>
            {saltados.length > 0 && <p className="ayuda">Has saltado {saltados.length}. Volverán a aparecer la próxima vez.</p>}
            <div className="acciones"><button className="primario" onClick={onCerrar}>Cerrar</button></div>
          </>
        ) : (
          <>
            <div className="pregunta">
              <div className="concepto grande">{actual.concepto}</div>
              <div className="categoria">
                {new Date(actual.fecha + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}
                {mismos > 1 ? ` · ${mismos} movimientos con este concepto` : ''}
              </div>
              <strong className={actual.importe >= 0 ? 'positivo grande' : 'negativo grande'}>{euros(actual.importe)}</strong>
            </div>

            <SelectorCategoria importe={actual.importe} valor="" onElegir={elegir} />

            <label className="check">
              <input type="checkbox" checked={recordar} onChange={(e) => setRecordarManual(e.target.checked)} />
              Recordar para “{actual.concepto}”
            </label>
            {esConceptoGenerico(actual.concepto) && (
              <p className="ayuda">Este concepto lo usa el banco para movimientos muy distintos; mejor no recordarlo.</p>
            )}

            {aviso && <p className="aviso">{aviso}</p>}

            <div className="acciones">
              <button type="button" onClick={onCerrar}>Más tarde</button>
              <button type="button" onClick={saltar}>Saltar</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
