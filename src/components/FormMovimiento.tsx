import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Movimiento } from '../lib/db'
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO, SIN_CATEGORIA, categorizar } from '../lib/categorias'
import { aCentimos, hoyISO } from '../lib/formato'

interface Props {
  /** Si viene, se edita ese movimiento; si no, se crea uno nuevo. */
  movimiento?: Movimiento
  onCerrar: () => void
}

export function FormMovimiento({ movimiento, onCerrar }: Props) {
  const editando = movimiento?.id !== undefined
  const reglas = useLiveQuery(() => db.reglas.toArray(), []) ?? []

  const [tipo, setTipo] = useState<'gasto' | 'ingreso'>(
    movimiento && movimiento.importe > 0 ? 'ingreso' : 'gasto',
  )
  const [importe, setImporte] = useState(
    movimiento ? (Math.abs(movimiento.importe) / 100).toFixed(2).replace('.', ',') : '',
  )
  const [concepto, setConcepto] = useState(movimiento?.concepto ?? '')
  const [categoria, setCategoria] = useState(movimiento?.categoria ?? '')
  const [fecha, setFecha] = useState(movimiento?.fecha ?? hoyISO())
  const [recordar, setRecordar] = useState(false)
  const [error, setError] = useState('')

  const categorias = tipo === 'gasto' ? CATEGORIAS_GASTO : CATEGORIAS_INGRESO

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    const cents = aCentimos(importe)
    if (cents === null || cents === 0) return setError('Escribe un importe válido.')
    const valor = tipo === 'gasto' ? -Math.abs(cents) : Math.abs(cents)
    const cat = categoria || categorizar(concepto, valor, reglas)
    const datos = { fecha, concepto: concepto.trim() || '(sin concepto)', importe: valor, categoria: cat }

    if (editando) await db.movimientos.update(movimiento!.id!, datos)
    else await db.movimientos.add({ ...datos, origen: 'manual' })

    if (recordar && concepto.trim() && cat !== SIN_CATEGORIA) {
      await db.reglas.add({ texto: concepto.trim().toLowerCase(), categoria: cat })
      // Aplica la regla nueva a los movimientos que aún no tienen categoría.
      const texto = concepto.trim().toLowerCase()
      await db.movimientos
        .where('categoria').equals(SIN_CATEGORIA)
        .filter((m) => m.concepto.toLowerCase().includes(texto))
        .modify({ categoria: cat })
    }
    onCerrar()
  }

  async function borrar() {
    if (!editando) return
    if (!confirm('¿Borrar este movimiento?')) return
    await db.movimientos.delete(movimiento!.id!)
    onCerrar()
  }

  return (
    <div className="hoja-fondo" onClick={onCerrar}>
      <form className="hoja" onClick={(e) => e.stopPropagation()} onSubmit={guardar}>
        <h2>{editando ? 'Editar movimiento' : 'Nuevo movimiento'}</h2>

        <div className="segmentos">
          <button type="button" className={tipo === 'gasto' ? 'activo' : ''} onClick={() => { setTipo('gasto'); setCategoria('') }}>Gasto</button>
          <button type="button" className={tipo === 'ingreso' ? 'activo' : ''} onClick={() => { setTipo('ingreso'); setCategoria('') }}>Ingreso</button>
        </div>

        <label>Importe (€)
          <input inputMode="decimal" autoFocus={!editando} placeholder="0,00" value={importe} onChange={(e) => setImporte(e.target.value)} />
        </label>
        <label>Concepto
          <input placeholder="Ej. Mercadona" value={concepto} onChange={(e) => setConcepto(e.target.value)} />
        </label>
        <label>Categoría
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Automática</option>
            {categorias.map((c) => <option key={c}>{c}</option>)}
            <option>{SIN_CATEGORIA}</option>
          </select>
        </label>
        {categoria && categoria !== SIN_CATEGORIA && (
          <label className="check">
            <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
            Usar siempre esta categoría para este concepto
          </label>
        )}
        <label>Fecha
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </label>

        {error && <p className="error">{error}</p>}

        <div className="acciones">
          {editando && <button type="button" className="peligro" onClick={borrar}>Borrar</button>}
          <button type="button" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="primario">Guardar</button>
        </div>
      </form>
    </div>
  )
}
