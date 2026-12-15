import { useState } from 'react'
import { contrasenaValida, copiaEstaCifrada, crearCopiaCifrada, leerCopia, restaurar } from '../lib/copia'
import { hoyISO } from '../lib/formato'

/** Exportar y restaurar copias de seguridad, siempre cifradas con contraseña. */
export function CopiaSeguridad() {
  const [modo, setModo] = useState<'nada' | 'exportar' | 'restaurar'>('nada')
  const [contrasena, setContrasena] = useState('')
  const [repetida, setRepetida] = useState('')
  const [archivo, setArchivo] = useState<{ nombre: string; texto: string } | null>(null)
  const [aviso, setAviso] = useState('')

  const cerrar = (mensaje = '') => {
    setModo('nada'); setContrasena(''); setRepetida(''); setArchivo(null); setAviso(mensaje)
  }

  async function exportar(e: React.FormEvent) {
    e.preventDefault()
    if (!contrasenaValida(contrasena)) return setAviso('La contraseña debe tener al menos 8 caracteres.')
    if (contrasena !== repetida) return setAviso('Las contraseñas no coinciden.')
    const copia = await crearCopiaCifrada(contrasena)
    const nombre = `gastos-copia-${hoyISO()}.json`
    const file = new File([JSON.stringify(copia)], nombre, { type: 'application/json' })
    // En iPhone, compartir permite guardarlo en Archivos/iCloud.
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: nombre }).catch(() => {})
    } else {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = nombre
      a.click()
      URL.revokeObjectURL(a.href)
    }
    cerrar('Copia cifrada creada. Sin la contraseña nadie puede leerla, ni tú: no la pierdas.')
  }

  async function elegirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const texto = await f.text()
    setAviso('')
    if (copiaEstaCifrada(texto)) {
      setArchivo({ nombre: f.name, texto })
      setModo('restaurar')
    } else {
      await restaurarTexto(texto) // copia antigua sin cifrar
    }
  }

  async function restaurarTexto(texto: string, pass?: string) {
    try {
      const c = await leerCopia(texto, pass)
      if (!confirm(`Esto sustituye tus datos por los ${c.movimientos.length} movimientos de la copia. ¿Seguir?`)) return
      await restaurar(c)
      cerrar('Copia restaurada.')
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No he podido leer la copia.')
    }
  }

  return (
    <>
      <h3>Copia de seguridad</h3>
      <p className="ayuda">
        Tus datos solo están en este móvil. Guarda una copia de vez en cuando en tu iCloud personal.
        La copia va cifrada con una contraseña que eliges tú.
      </p>

      {modo === 'nada' && (
        <div className="acciones izquierda">
          <button onClick={() => { setAviso(''); setModo('exportar') }}>Exportar copia</button>
          <label className="boton secundario">Restaurar copia
            <input type="file" accept=".json,application/json" hidden onChange={elegirArchivo} />
          </label>
        </div>
      )}

      {modo === 'exportar' && (
        <form className="formulario" onSubmit={exportar}>
          <input type="password" autoComplete="new-password" placeholder="Contraseña (mín. 8 caracteres)" value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
          <input type="password" autoComplete="new-password" placeholder="Repite la contraseña" value={repetida} onChange={(e) => setRepetida(e.target.value)} />
          <div className="acciones izquierda">
            <button type="button" onClick={() => cerrar()}>Cancelar</button>
            <button type="submit" className="primario">Cifrar y exportar</button>
          </div>
        </form>
      )}

      {modo === 'restaurar' && archivo && (
        <form className="formulario" onSubmit={(e) => { e.preventDefault(); restaurarTexto(archivo.texto, contrasena) }}>
          <p className="ayuda">{archivo.nombre} está cifrada.</p>
          <input type="password" autoComplete="current-password" placeholder="Contraseña de la copia" value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
          <div className="acciones izquierda">
            <button type="button" onClick={() => cerrar()}>Cancelar</button>
            <button type="submit" className="primario">Restaurar</button>
          </div>
        </form>
      )}

      {aviso && <p className="aviso">{aviso}</p>}
    </>
  )
}
