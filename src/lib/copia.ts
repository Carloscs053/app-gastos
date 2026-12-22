import { db, type CategoriaPropia, type Movimiento, type Regla } from './db'
import { cifrar, descifrar, esCopiaCifrada, type CopiaCifrada } from './cifrado'
import { guardarPerfil, leerPerfil, type Perfil } from './perfil'

interface Contenido {
  version: 1
  fecha: string
  movimientos: Movimiento[]
  reglas: Regla[]
  categorias?: CategoriaPropia[] // desde v2; las copias antiguas no lo traen
  perfil?: Perfil // tus objetivos (desde la pestaña Consejos)
}

export const contrasenaValida = (c: string) => c.length >= 8

export async function crearCopiaCifrada(contrasena: string): Promise<CopiaCifrada> {
  const contenido: Contenido = {
    version: 1,
    fecha: new Date().toISOString(),
    movimientos: await db.movimientos.toArray(),
    reglas: await db.reglas.toArray(),
    categorias: await db.categorias.toArray(),
    perfil: leerPerfil(),
  }
  return cifrar(JSON.stringify(contenido), contrasena)
}

/**
 * Lee un archivo de copia. Si está cifrado hace falta la contraseña.
 * Acepta también las copias antiguas sin cifrar.
 */
export async function leerCopia(texto: string, contrasena?: string): Promise<Contenido> {
  const json: unknown = JSON.parse(texto)
  let contenido: unknown = json
  if (esCopiaCifrada(json)) {
    if (!contrasena) throw new Error('falta-contrasena')
    try {
      contenido = JSON.parse(await descifrar(json, contrasena))
    } catch {
      throw new Error('Contraseña incorrecta.')
    }
  }
  const c = contenido as Contenido
  if (!Array.isArray(c?.movimientos)) throw new Error('Ese archivo no parece una copia de esta app.')
  return c
}

export const copiaEstaCifrada = (texto: string) => {
  try {
    return esCopiaCifrada(JSON.parse(texto))
  } catch {
    return false
  }
}

export async function restaurar(c: Contenido) {
  await db.transaction('rw', db.movimientos, db.reglas, db.categorias, async () => {
    await db.movimientos.clear()
    await db.reglas.clear()
    await db.categorias.clear()
    await db.categorias.bulkAdd(c.categorias ?? [])
    await db.movimientos.bulkAdd(c.movimientos)
    await db.reglas.bulkAdd(c.reglas ?? [])
  })
  if (c.perfil) guardarPerfil(c.perfil)
}
