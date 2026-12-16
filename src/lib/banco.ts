import { db, type Movimiento } from './db'
import { PREAUTORIZACION, categorizar } from './categorias'
import { preautorizaciones, type FilaImportada } from './importar'
import { aBase64, aleatorio } from './cifrado'
import { hoyISO } from './formato'
import * as eb from './enablebanking'

/**
 * Conexión con el banco a través de Enable Banking, de dos formas:
 * - **servidor** (por defecto): el Worker de Cloudflare (worker/worker.js) guarda la clave y firma.
 *   Hace falta porque la API de Enable Banking no acepta llamadas desde una web (CORS).
 * - **directo**: la app firma con una clave no extraíble guardada en el iPhone (enablebanking.ts).
 *   Solo funciona si Enable Banking permite el origen de la app.
 * La configuración se guarda solo en este móvil.
 */

const CLAVE = 'app-gastos-banco'
/** Días antes de caducar el permiso en los que la app empieza a avisar. */
export const AVISAR_DIAS_ANTES = 14
/** Días hacia atrás que se vuelven a pedir en cada sincronización, por si el banco tarda en contabilizar. */
const SOLAPE_DIAS = 7
/** Al conectar por primera vez se traen los movimientos de estos días. */
const PRIMERA_VEZ_DIAS = 90

export interface ConfigBanco {
  servidor?: string // modo servidor: https://app-gastos-banco.<tu-subdominio>.workers.dev
  token?: string // modo servidor: APP_TOKEN, el mismo que el secreto de Cloudflare
  appId?: string // modo directo: Application ID de Enable Banking
  banco?: string
  estado?: string // para comprobar que la vuelta del banco es la nuestra
  sesion?: string
  cuentas?: string[]
  validoHasta?: string // ISO; cuándo caduca el permiso del banco
  ultimaSync?: string // ISO
}

export const leerConfig = (): ConfigBanco | null => {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE) ?? 'null')
    return c?.servidor || c?.appId ? c : null
  } catch {
    return null
  }
}
export const guardarConfig = (c: ConfigBanco | null) =>
  c ? localStorage.setItem(CLAVE, JSON.stringify(c)) : localStorage.removeItem(CLAVE)

/** Valor aleatorio sin + / = para que viaje bien en la URL. */
export const generarToken = () => aBase64(aleatorio(32)).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]!)

export const appIdValido = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim())

// ---------- Transporte: servidor o directo ----------

type Sesion = { sesion: string; cuentas: string[]; validoHasta: string | null }

async function alServidor<T>(c: ConfigBanco, ruta: string, cuerpo: unknown = {}): Promise<T> {
  let r: Response
  try {
    r = await fetch(c.servidor!.replace(/\/$/, '') + ruta, {
      method: 'POST',
      headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    })
  } catch {
    throw new Error(navigator.onLine ? 'No se puede contactar con tu servidor. Si hay fútbol, puede ser un bloqueo temporal.' : 'Sin conexión a internet.')
  }
  const datos = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(datos.error || `Error ${r.status} del servidor`)
  return datos as T
}

const api = {
  bancos: (c: ConfigBanco) =>
    c.servidor ? alServidor<{ nombre: string }[]>(c, '/bancos') : eb.bancos(c.appId!),
  conectar: (c: ConfigBanco, banco: string, estado: string) =>
    c.servidor ? alServidor<{ url: string }>(c, '/conectar', { banco, estado }) : eb.conectar(c.appId!, banco, estado),
  sesion: (c: ConfigBanco, code: string) =>
    c.servidor ? alServidor<Sesion>(c, '/sesion', { code }) : eb.crearSesion(c.appId!, code),
  movimientos: (c: ConfigBanco, cuentas: string[], desde: string) =>
    c.servidor
      ? alServidor<{ movimientos: eb.MovimientoEB[] }>(c, '/movimientos', { cuentas, desde })
      : eb.movimientos(c.appId!, cuentas, desde),
  desconectar: (c: ConfigBanco, sesion: string) =>
    c.servidor ? alServidor(c, '/desconectar', { sesion }) : eb.borrarSesion(c.appId!, sesion),
}

/** Hace una llamada sencilla (lista de bancos) para comprobar que todo está bien configurado. */
export const probarConexion = async (c: ConfigBanco) => (await api.bancos(c)).length

// ---------- Estado del permiso (para el recordatorio) ----------

export type EstadoPermiso =
  | { tipo: 'sin-conectar' }
  | { tipo: 'ok'; dias: number }
  | { tipo: 'pronto'; dias: number }
  | { tipo: 'caducado' }

export function estadoPermiso(c: ConfigBanco | null, ahora = Date.now()): EstadoPermiso {
  if (!c?.sesion || !c.validoHasta) return { tipo: 'sin-conectar' }
  const dias = Math.floor((new Date(c.validoHasta).getTime() - ahora) / 86400_000)
  if (dias < 0) return { tipo: 'caducado' }
  return dias <= AVISAR_DIAS_ANTES ? { tipo: 'pronto', dias } : { tipo: 'ok', dias }
}

// ---------- Conectar y renovar ----------

export const listarBancos = (c: ConfigBanco) => api.bancos(c)

/** Pide a Enable Banking la URL del banco y navega a ella. Al volver, la app llama a `terminarConexion`. */
export async function empezarConexion(c: ConfigBanco, banco: string) {
  const estado = generarToken() // sin + / = para que viaje bien en la URL
  guardarConfig({ ...c, banco, estado })
  const { url } = await api.conectar(c, banco, estado)
  window.location.href = url
}

/** ¿La URL actual es la vuelta del banco? */
export const esVueltaDelBanco = (url = window.location.href) => {
  const p = new URL(url).searchParams
  return p.has('code') || p.has('error')
}

/**
 * Crea la sesión con el `code` que devuelve el banco. Comprueba que `state` es el que
 * mandamos nosotros (evita que alguien nos cuele su propio enlace).
 */
export async function terminarConexionDesdeEnlace(url: string) {
  const p = new URL(url.trim()).searchParams
  const code = p.get('code')
  const state = p.get('state')
  if (p.get('error')) throw new Error('El banco no ha dado el permiso.')
  if (!code) throw new Error('Ese enlace no trae el código del banco.')
  const c = leerConfig()
  if (!c?.servidor && !c?.appId) throw new Error('Configura primero la conexión.')
  if (!state || state !== c.estado) throw new Error('La respuesta del banco no coincide con la petición. Vuelve a pulsar Conectar.')
  const s = await api.sesion(c, code)
  guardarConfig({
    ...c,
    estado: undefined,
    sesion: s.sesion,
    cuentas: s.cuentas,
    validoHasta: s.validoHasta ?? new Date(Date.now() + 180 * 86400_000).toISOString(),
    ultimaSync: c.sesion ? c.ultimaSync : undefined, // al renovar se mantiene; al conectar por primera vez, trae 90 días
  })
}

/** Al abrir la app volviendo del banco: crea la sesión y limpia la URL. */
export async function terminarConexion(): Promise<'nada' | 'conectado' | 'otro-contexto'> {
  if (!esVueltaDelBanco()) return 'nada'
  const url = window.location.href
  // Si este almacenamiento no inició la conexión (iOS abrió Safari en vez de la app),
  // no limpiamos la URL: la pantalla de vuelta enseña cómo copiarla a la app.
  if (!leerConfig()?.estado) return 'otro-contexto'
  history.replaceState(null, '', window.location.pathname)
  await terminarConexionDesdeEnlace(url)
  return 'conectado'
}

export async function desconectar() {
  const c = leerConfig()
  if (!c) return
  if (c.sesion) await api.desconectar(c, c.sesion).catch(() => {})
  guardarConfig({ servidor: c.servidor, token: c.token, appId: c.appId })
}

// ---------- Sincronizar ----------

type MovimientoBanco = FilaImportada & { referencia: string | null }

/** Huella para no duplicar: la referencia del banco si existe; si no, fecha+importe+concepto. */
export function huellaBanco(m: MovimientoBanco, n: number) {
  return m.referencia ? `eb|${m.referencia}` : `eb|${m.fecha}|${m.importe}|${m.concepto.toLowerCase()}|${n}`
}

function restarDias(iso: string, dias: number) {
  const d = new Date(iso)
  d.setDate(d.getDate() - dias)
  return d.toISOString().slice(0, 10)
}

/** Trae los movimientos nuevos y los guarda categorizados. Devuelve cuántos ha añadido. */
export async function sincronizar(): Promise<number> {
  const c = leerConfig()
  const estado = estadoPermiso(c)
  if (!c || estado.tipo === 'sin-conectar') throw new Error('El banco no está conectado.')
  if (estado.tipo === 'caducado') throw new Error('El permiso del banco ha caducado. Renuévalo en Ajustes.')

  const desde = c.ultimaSync ? restarDias(c.ultimaSync, SOLAPE_DIAS) : restarDias(hoyISO(), PRIMERA_VEZ_DIAS)
  const { movimientos } = await api.movimientos(c, c.cuentas ?? [], desde)

  const vistos = new Map<string, number>()
  const huellas = movimientos.map((m) => {
    const base = `${m.fecha}|${m.importe}|${m.concepto}`
    const n = (vistos.get(base) ?? 0) + 1
    vistos.set(base, n)
    return huellaBanco(m, n)
  })
  const existentes = new Set((await db.movimientos.where('huella').anyOf(huellas).toArray()).map((m) => m.huella))
  const reglas = await db.reglas.toArray()
  const preauts = preautorizaciones(movimientos)
  const nuevos: Movimiento[] = movimientos
    .map((m, i) => ({
      fecha: m.fecha,
      concepto: m.concepto,
      importe: m.importe,
      huella: huellas[i],
      categoria: preauts.has(i) ? PREAUTORIZACION : categorizar(m.concepto, m.importe, reglas),
      origen: 'importado' as const,
    }))
    .filter((m) => !existentes.has(m.huella))
  await db.movimientos.bulkAdd(nuevos)
  guardarConfig({ ...c, ultimaSync: new Date().toISOString() })
  return nuevos.length
}

/** Sincroniza sola al abrir la app si hace más de 6 horas de la última vez. */
export const tocaSincronizar = (c = leerConfig()) =>
  estadoPermiso(c).tipo !== 'sin-conectar' &&
  estadoPermiso(c).tipo !== 'caducado' &&
  (!c?.ultimaSync || Date.now() - new Date(c.ultimaSync).getTime() > 6 * 3600_000)
