import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Movimiento } from '../lib/db'
import { SIN_CATEGORIA, categorizar } from '../lib/categorias'
import { aCentimos, hoyISO } from '../lib/formato'
import { conMismoConcepto, recordarCategoria, textoRegla } from '../lib/reglas'
import { SelectorCategoria } from './SelectorCategoria'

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

  // Cuántos movimientos más comparten concepto (para ofrecer cambiarlos todos a la vez).
  const texto = textoRegla(concepto)
  const otrosIguales = useLiveQuery(
    async () => (texto ? (await conMismoConcepto(texto).count()) - (editando ? 1 : 0) : 0),
    [texto, editando],
  ) ?? 0

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    const cents = aCentimos(importe)
    if (cents === null || cents === 0) return setError('Escribe un importe válido.')
    const valor = tipo === 'gasto' ? -Math.abs(cents) : Math.abs(cents)
    const cat = categoria || categorizar(concepto, valor, reglas)
    const datos = { fecha, concepto: concepto.trim() || '(sin concepto)', importe: valor, categoria: cat }

    if (editando) await db.movimientos.update(movimiento!.id!, datos)
    else await db.movimientos.add({ ...datos, origen: 'manual' })

    if (recordar && texto && cat !== SIN_CATEGORIA) {
      await recordarCategoria(concepto, cat, { soloSinCategoria: false })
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
        <div className="cabecera-hoja">
          <button type="button" onClick={onCerrar}>Cancelar</button>
          <h2>{editando ? 'Editar' : 'Nuevo movimiento'}</h2>
          <button type="submit" className="guardar">Guardar</button>
        </div>

        <div className="segmentos">
          <button type="button" className={tipo === 'gasto' ? 'activo' : ''} onClick={() => { setTipo('gasto'); setCategoria('') }}>Gasto</button>
          <button type="button" className={tipo === 'ingreso' ? 'activo' : ''} onClick={() => { setTipo('ingreso'); setCategoria('') }}>Ingreso</button>
        </div>

        <label>
          <input className="importe" aria-label="Importe en euros" inputMode="decimal" autoFocus={!editando} placeholder="0,00 €" value={importe} onChange={(e) => setImporte(e.target.value)} />
        </label>
        <label className="campo">Concepto
          <input placeholder="Por ejemplo, cena con amigos" value={concepto} onChange={(e) => setConcepto(e.target.value)} />
        </label>
        <div className="campo">
          <span>Categoría{!categoria && !editando ? ' (automática si no eliges)' : ''}</span>
          <SelectorCategoria
            importe={tipo === 'gasto' ? -1 : 1}
            valor={categoria}
            onElegir={(c) => setCategoria(c === categoria && !editando ? '' : c)}
          />
        </div>
        {categoria && categoria !== SIN_CATEGORIA && texto && (
          <label className="check">
            <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
            {otrosIguales > 0
              ? `Usar siempre esta categoría para “${concepto.trim()}” y cambiar ${otrosIguales === 1 ? 'el otro movimiento' : `los otros ${otrosIguales}`}`
              : `Usar siempre esta categoría para “${concepto.trim()}”`}
          </label>
        )}
        <label className="campo">Fecha
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </label>

        {error && <p className="error">{error}</p>}

        {editando && <div className="acciones">
          <button type="button" className="peligro" onClick={borrar}>Borrar movimiento</button>
        </div>}
      </form>
    </div>
  )
}
