import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Movimiento } from '../lib/db'
import { PREAUTORIZACION, SIN_CATEGORIA, categorizar } from '../lib/categorias'
import { AjustesBloqueo } from './AjustesBloqueo'
import { CopiaSeguridad } from './CopiaSeguridad'
import { badgeDisponible, pedirPermisoAvisos, permisoAvisos } from '../lib/avisos'
import { huellas, interpretarTabla, leerCSV, preautorizaciones, type FilaImportada } from '../lib/importar'
import { euros } from '../lib/formato'

export function Ajustes() {
  const reglas = useLiveQuery(() => db.reglas.toArray(), []) ?? []
  const [previa, setPrevia] = useState<{ filas: FilaImportada[]; descartadas: number; nombre: string } | null>(null)
  const [aviso, setAviso] = useState('')
  const [permiso, setPermiso] = useState(permisoAvisos())

  async function elegirExtracto(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    setAviso('')
    try {
      // Los CSV de bancos españoles a veces vienen en Latin-1: si UTF-8 da caracteres raros, probamos Latin-1.
      const buf = await archivo.arrayBuffer()
      let texto = new TextDecoder('utf-8').decode(buf)
      if (texto.includes('�')) texto = new TextDecoder('windows-1252').decode(buf)
      const r = interpretarTabla(leerCSV(texto))
      setPrevia({ ...r, nombre: archivo.name })
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No he podido leer el archivo.')
    }
  }

  async function confirmarImportacion() {
    if (!previa) return
    const hs = huellas(previa.filas)
    const existentes = new Set(
      (await db.movimientos.where('huella').anyOf(hs).toArray()).map((m) => m.huella),
    )
    const preauts = preautorizaciones(previa.filas)
    const nuevos: Movimiento[] = previa.filas
      .map((f, i) => ({
        ...f,
        huella: hs[i],
        categoria: preauts.has(i) ? PREAUTORIZACION : categorizar(f.concepto, f.importe, reglas),
        origen: 'importado' as const,
      }))
      .filter((f) => !existentes.has(f.huella))
    await db.movimientos.bulkAdd(nuevos)
    const sinCat = nuevos.filter((m) => m.categoria === SIN_CATEGORIA).length
    setAviso(
      `Importados ${nuevos.length} movimientos. ${previa.filas.length - nuevos.length} ya estaban.` +
        (sinCat ? ` ${sinCat} sin categoría: los tienes en Resumen para categorizarlos cuando quieras.` : ''),
    )
    setPrevia(null)
  }

  async function borrarTodo() {
    if (!confirm('¿Borrar TODOS los movimientos y reglas? Haz antes una copia de seguridad.')) return
    await db.movimientos.clear()
    await db.reglas.clear()
    setAviso('Datos borrados.')
  }

  return (
    <section className="ajustes">
      <h3>Importar del banco</h3>
      <p className="ayuda">
        En imaginBank descarga los movimientos (Exportar → CSV) y elígelo aquí.
        Si importas el mismo archivo dos veces no se duplica nada.
      </p>
      <label className="boton">Elegir extracto (CSV)
        <input type="file" accept=".csv,text/csv,text/plain" hidden onChange={elegirExtracto} />
      </label>

      {previa && (
        <div className="previa">
          <p><strong>{previa.nombre}</strong>: {previa.filas.length} movimientos{previa.descartadas ? `, ${previa.descartadas} filas ignoradas` : ''}.</p>
          <ul className="movimientos">
            {previa.filas.slice(0, 5).map((f, i) => (
              <li key={i}><div><div className="concepto">{f.concepto}</div><div className="categoria">{f.fecha}</div></div>
                <strong className={f.importe >= 0 ? 'positivo' : 'negativo'}>{euros(f.importe)}</strong></li>
            ))}
          </ul>
          <div className="acciones">
            <button onClick={() => setPrevia(null)}>Cancelar</button>
            <button className="primario" onClick={confirmarImportacion}>Importar</button>
          </div>
        </div>
      )}

      {aviso && <p className="aviso">{aviso}</p>}

      <h3>Avisos</h3>
      <p className="ayuda">
        Muestra en el icono de la app cuántos movimientos te quedan por categorizar, sin interrumpirte.
        En iPhone necesita la app añadida a la pantalla de inicio.
      </p>
      {permiso === 'granted' ? (
        <p className="aviso">Avisos activados{badgeDisponible() ? '' : ' (este navegador no muestra el número en el icono)'}.</p>
      ) : permiso === 'denied' ? (
        <p className="aviso">Los avisos están bloqueados. Actívalos en Ajustes del iPhone → Notificaciones → Gastos.</p>
      ) : permiso === 'no-disponible' ? (
        <p className="aviso">Añade la app a la pantalla de inicio para poder activar los avisos.</p>
      ) : (
        <button onClick={async () => setPermiso(await pedirPermisoAvisos())}>Activar avisos</button>
      )}

      <AjustesBloqueo />

      <CopiaSeguridad />

      <h3>Reglas de categorías</h3>
      {reglas.length === 0 && <p className="ayuda">Al editar un movimiento puedes marcar “Usar siempre esta categoría” y la regla aparecerá aquí.</p>}
      <ul className="reglas">
        {reglas.map((r) => (
          <li key={r.id}><span>“{r.texto}” → {r.categoria}</span>
            <button onClick={() => db.reglas.delete(r.id!)}>Quitar</button></li>
        ))}
      </ul>

      <h3>Zona peligrosa</h3>
      <button className="peligro" onClick={borrarTodo}>Borrar todos los datos</button>
    </section>
  )
}
