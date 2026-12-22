import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { CATEGORIAS_GASTO } from '../lib/categorias'
import { guardarPerfil, tipoDeGasto, type Perfil } from '../lib/perfil'
import { aCentimos, euros, nombreMes, mesActual } from '../lib/formato'
import { usePerfil } from '../hooks/useAnalisis'

const aTexto = (c?: number) => (c === undefined ? '' : (c / 100).toString().replace('.', ','))

/** Ajustes → Mis objetivos. Se guarda solo en este iPhone (y en tus copias cifradas). */
export function MisObjetivos() {
  const perfil = usePerfil()
  const propias = useLiveQuery(() => db.categorias.where('nombre').notEqual('').toArray(), []) ?? []
  const [ingreso, setIngreso] = useState(aTexto(perfil.ingresoMensual))
  const [ahorrado, setAhorrado] = useState(aTexto(perfil.ahorrado))
  const [fijo, setFijo] = useState({ nombre: '', importe: '', hasta: '' })
  const [aviso, setAviso] = useState('')

  const cambiar = (p: Partial<Perfil>) => guardarPerfil({ ...perfil, ...p })
  const importeOpcional = (t: string) => (t.trim() ? aCentimos(t) ?? undefined : undefined)

  const categoriasGasto = [...propias.filter((c) => c.tipo === 'gasto').map((c) => c.nombre), ...CATEGORIAS_GASTO]

  return (
    <>
      <p className="ayuda">Para los consejos de ahorro. Se guardan solo en este iPhone.</p>
      <div className="formulario">
        <label className="campo">Ingreso neto al mes (€)
          <input inputMode="decimal" placeholder="Si lo dejas vacío, se calcula" value={ingreso}
            onChange={(e) => setIngreso(e.target.value)} onBlur={() => cambiar({ ingresoMensual: importeOpcional(ingreso) })} />
        </label>
        <label className="campo">Ya tengo ahorrado (€)
          <input inputMode="decimal" placeholder="0" value={ahorrado}
            onChange={(e) => setAhorrado(e.target.value)} onBlur={() => cambiar({ ahorrado: importeOpcional(ahorrado) })} />
        </label>
        <label className="campo">Colchón: de {perfil.colchonMin} a {perfil.colchonMax} meses de ingresos
          <div className="pareja">
            <select value={perfil.colchonMin} onChange={(e) => cambiar({ colchonMin: Number(e.target.value), colchonMax: Math.max(perfil.colchonMax, Number(e.target.value)) })}>
              {[1, 2, 3, 4, 5, 6, 9, 12].map((n) => <option key={n} value={n}>mín. {n}</option>)}
            </select>
            <select value={perfil.colchonMax} onChange={(e) => cambiar({ colchonMax: Number(e.target.value), colchonMin: Math.min(perfil.colchonMin, Number(e.target.value)) })}>
              {[1, 2, 3, 4, 5, 6, 9, 12].map((n) => <option key={n} value={n}>ideal {n}</option>)}
            </select>
          </div>
        </label>
      </div>

      <p className="subtitulo">Gastos fijos al mes</p>
      <p className="ayuda">Cuotas, préstamos, gimnasio… Si el nombre coincide con el concepto del banco, la app sabe cuándo ya lo has pagado.</p>
      <ul className="filas">
        {perfil.fijos.map((f, i) => (
          <li key={i}>
            <span>{f.nombre}<span className="nota">{euros(f.importe)} al mes{f.hasta ? `, hasta ${nombreMes(f.hasta).toLowerCase()}` : ''}</span></span>
            <button className="quitar" onClick={() => cambiar({ fijos: perfil.fijos.filter((_, j) => j !== i) })}>Quitar</button>
          </li>
        ))}
      </ul>
      <div className="formulario">
        <input placeholder="Nombre (p. ej. Préstamo)" value={fijo.nombre} onChange={(e) => setFijo({ ...fijo, nombre: e.target.value })} />
        <input inputMode="decimal" placeholder="€ al mes" value={fijo.importe} onChange={(e) => setFijo({ ...fijo, importe: e.target.value })} />
        <label className="campo">Último mes que lo pagas (opcional)
          <input type="month" min={mesActual()} value={fijo.hasta} onChange={(e) => setFijo({ ...fijo, hasta: e.target.value })} />
        </label>
        <div className="acciones">
          <button onClick={() => {
            const importe = aCentimos(fijo.importe)
            if (!fijo.nombre.trim() || !importe) { setAviso('Pon un nombre y un importe.'); return }
            cambiar({ fijos: [...perfil.fijos, { nombre: fijo.nombre.trim(), importe: Math.abs(importe), hasta: fijo.hasta || undefined }] })
            setFijo({ nombre: '', importe: '', hasta: '' })
            setAviso('')
          }}>Añadir fijo</button>
        </div>
        {aviso && <p className="error">{aviso}</p>}
      </div>

      <p className="subtitulo">Qué es necesario</p>
      <p className="ayuda">Lo marcado cuenta como necesidad (50 % del presupuesto). Lo demás, como capricho (30 %).</p>
      <div className="chips">
        {categoriasGasto.map((c) => {
          const t = tipoDeGasto(c, perfil)
          return (
            <button key={c} aria-pressed={t === 'necesidad'} className={t === 'necesidad' ? 'chip activo' : 'chip'}
              onClick={() => cambiar({ tipos: { ...perfil.tipos, [c]: t === 'necesidad' ? 'capricho' : 'necesidad' } })}>
              {c}
            </button>
          )
        })}
      </div>
    </>
  )
}
