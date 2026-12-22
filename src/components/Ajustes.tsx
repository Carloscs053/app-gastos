import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Movimiento } from '../lib/db'
import { PREAUTORIZACION, SIN_CATEGORIA, categorizar } from '../lib/categorias'
import { AjustesBloqueo } from './AjustesBloqueo'
import { ConexionBanco } from './ConexionBanco'
import { Desplegable } from './Desplegable'
import { MisObjetivos } from './MisObjetivos'
import { CopiaSeguridad } from './CopiaSeguridad'
import { bloqueoActivo } from '../lib/bloqueo'
import { estadoPermiso, leerConfig } from '../lib/banco'
import { badgeDisponible, pedirPermisoAvisos, permisoAvisos } from '../lib/avisos'
import { huellas, interpretarTabla, leerCSV, preautorizaciones, type FilaImportada } from '../lib/importar'
import { conceptoLegible, euros } from '../lib/formato'

export function Ajustes({ seccion }: { seccion: string }) {
  const reglas = useLiveQuery(() => db.reglas.toArray(), []) ?? []
  const categorias = useLiveQuery(() => db.categorias.toArray(), []) ?? []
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

  /** Quita la categoría de las opciones. Sus movimientos y reglas pasan a "Sin categoría". */
  async function quitarCategoria(id: number, nombre: string) {
    const usados = await db.movimientos.where('categoria').equals(nombre).count()
    const texto = usados
      ? `¿Quitar “${nombre}”? Sus ${usados} movimientos pasarán a “${SIN_CATEGORIA}” y se borrarán sus reglas.`
      : `¿Quitar “${nombre}”?`
    if (!confirm(texto)) return
    await db.transaction('rw', db.categorias, db.movimientos, db.reglas, async () => {
      await db.categorias.delete(id)
      await db.movimientos.where('categoria').equals(nombre).modify({ categoria: SIN_CATEGORIA })
      await db.reglas.filter((r) => r.categoria === nombre).delete()
    })
  }

  async function borrarTodo() {
    if (!confirm('¿Borrar TODOS los movimientos, reglas y categorías propias? Haz antes una copia de seguridad.')) return
    await db.movimientos.clear()
    await db.reglas.clear()
    await db.categorias.clear()
    setAviso('Datos borrados.')
  }

  const conectado = estadoPermiso(leerConfig()).tipo
  return (
    <section>
      <Desplegable titulo="Mis objetivos" abierto={seccion === 'objetivos'}><MisObjetivos /></Desplegable>

      <h2 className="grupo">Movimientos</h2>
      <Desplegable titulo="Conexión con el banco" abierto={seccion === 'banco'}
        estado={conectado === 'sin-conectar' ? 'Sin conectar' : conectado === 'caducado' ? 'Caducada' : 'Activa'}>
        <ConexionBanco />
      </Desplegable>
      <Desplegable titulo="Importar un extracto">
        <p className="ayuda">En imaginBank, exporta los movimientos en CSV y elige aquí el archivo. Si lo importas dos veces, no se duplica nada.</p>
        <div className="acciones">
          <label className="boton">Elegir archivo
            <input type="file" accept=".csv,text/csv,text/plain" hidden onChange={elegirExtracto} />
          </label>
        </div>
        {previa && (
          <>
            <p className="subtitulo">{previa.filas.length} movimientos{previa.descartadas ? ` (${previa.descartadas} filas ignoradas)` : ''}</p>
            <ul className="filas">
              {previa.filas.slice(0, 5).map((f, i) => (
                <li key={i}><span><span className="concepto">{conceptoLegible(f.concepto)}</span><span className="nota">{f.fecha}</span></span>
                  <strong className={f.importe >= 0 ? 'positivo' : ''}>{euros(f.importe)}</strong></li>
              ))}
            </ul>
            <div className="acciones">
              <button className="primario" onClick={confirmarImportacion}>Importar</button>
              <button onClick={() => setPrevia(null)}>Cancelar</button>
            </div>
          </>
        )}
        {aviso && <p className="aviso">{aviso}</p>}
      </Desplegable>
      <Desplegable titulo="Mis categorías" estado={categorias.length ? String(categorias.length) : undefined}>
        {categorias.length === 0 && <p className="ayuda">Crea las tuyas con “+ Nueva” al elegir la categoría de un movimiento.</p>}
        <ul className="filas">
          {categorias.map((c) => (
            <li key={c.id}><span>{c.nombre}<span className="nota">{c.tipo === 'gasto' ? 'Gasto' : 'Ingreso'}</span></span>
              <button className="quitar" onClick={() => quitarCategoria(c.id!, c.nombre)}>Quitar</button></li>
          ))}
        </ul>
      </Desplegable>
      <Desplegable titulo="Categorías automáticas" estado={reglas.length ? String(reglas.length) : undefined}>
        {reglas.length === 0 && <p className="ayuda">Al editar un movimiento puedes marcar “Usar siempre esta categoría” y aparecerá aquí.</p>}
        <ul className="filas">
          {reglas.map((r) => (
            <li key={r.id}><span>{r.categoria}<span className="nota">si pone “{r.texto}”</span></span>
              <button className="quitar" onClick={() => db.reglas.delete(r.id!)}>Quitar</button></li>
          ))}
        </ul>
      </Desplegable>

      <h2 className="grupo">Este iPhone</h2>
      <Desplegable titulo="Bloqueo con Face ID o PIN" estado={bloqueoActivo() ? 'Activado' : 'Desactivado'}><AjustesBloqueo /></Desplegable>
      <Desplegable titulo="Avisos en el icono" estado={permiso === 'granted' ? 'Activados' : 'Desactivados'}>
        <p className="ayuda">El número del icono cuenta lo que te queda por categorizar y los gastos que se disparan.</p>
        {permiso === 'granted' ? (
          !badgeDisponible() && <p className="aviso">Este navegador no muestra el número en el icono.</p>
        ) : permiso === 'denied' ? (
          <p className="aviso">Están bloqueados. Actívalos en Ajustes del iPhone → Notificaciones → Gastos.</p>
        ) : permiso === 'no-disponible' ? (
          <p className="aviso">Añade la app a la pantalla de inicio para poder activarlos.</p>
        ) : (
          <div className="acciones"><button className="primario" onClick={async () => setPermiso(await pedirPermisoAvisos())}>Activar avisos</button></div>
        )}
      </Desplegable>
      <Desplegable titulo="Copia de seguridad"><CopiaSeguridad /></Desplegable>
      <Desplegable titulo="Borrar todos los datos">
        <p className="ayuda">Borra los movimientos, las categorías propias y las automáticas de este iPhone. No se puede deshacer.</p>
        <div className="acciones"><button className="peligro" onClick={borrarTodo}>Borrar todo</button></div>
      </Desplegable>
    </section>
  )
}
