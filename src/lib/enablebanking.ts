import { db } from './db'

/**
 * Llamadas desde la app a la API de Enable Banking. La firma se hace en el iPhone.
 *
 * - La clave privada (.pem) se importa una vez y se guarda en este iPhone como CryptoKey
 *   NO extraíble: la app puede firmar con ella, pero nadie (ni la propia app) puede leerla de vuelta.
 * - Cada petición lleva un JWT RS256 firmado en el móvil.
 * - Enable Banking no acepta peticiones desde un navegador (CORS), así que se pasa por
 *   una Edge Function de Supabase (supabase/functions/enable-banking) que solo reenvía: no guarda nada ni tiene secretos.
 */

const API = 'https://api.enablebanking.com'

/** A quién se llama: el ID de la aplicación (para firmar) y, si hay, la función que reenvía (por CORS). */
export interface Destino { appId: string; relay?: string }
export const REDIRECCION = 'https://carloscs053.github.io/app-gastos/'
const DIAS_PERMISO = 180
const ID_CLAVE = 'enable-banking'

// ---------- Clave privada ----------

const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const b64urlTexto = (s: string) => b64url(new TextEncoder().encode(s))

/** Convierte el texto del .pem en una CryptoKey que solo sirve para firmar y no se puede exportar. */
export async function importarPEM(pem: string): Promise<CryptoKey> {
  if (pem.includes('BEGIN RSA PRIVATE KEY')) {
    throw new Error('La clave está en formato PKCS#1. Hace falta el .pem que empieza por "BEGIN PRIVATE KEY".')
  }
  if (!pem.includes('BEGIN PRIVATE KEY')) throw new Error('Ese archivo no parece una clave privada (.pem).')
  const base64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  const der = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
}

export async function guardarClave(pem: string) {
  const clave = await importarPEM(pem)
  await db.claves.put({ id: ID_CLAVE, clave })
}

export const leerClave = async () => (await db.claves.get(ID_CLAVE))?.clave ?? null
export const borrarClave = () => db.claves.delete(ID_CLAVE)

/** JWT RS256 que pide Enable Banking. Vale 1 hora (el máximo son 24 h). */
export async function crearJWT(appId: string, clave: CryptoKey, ahora = Math.floor(Date.now() / 1000)) {
  const cabecera = b64urlTexto(JSON.stringify({ typ: 'JWT', alg: 'RS256', kid: appId }))
  const cuerpo = b64urlTexto(JSON.stringify({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: ahora, exp: ahora + 3600 }))
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', clave, new TextEncoder().encode(`${cabecera}.${cuerpo}`))
  return `${cabecera}.${cuerpo}.${b64url(firma)}`
}

// ---------- Movimientos ----------

interface TransaccionEB {
  booking_date?: string
  value_date?: string
  transaction_date?: string
  transaction_amount?: { amount?: string; currency?: string }
  credit_debit_indicator?: 'CRDT' | 'DBIT'
  remittance_information?: string[]
  creditor?: { name?: string }
  debtor?: { name?: string }
  entry_reference?: string
  transaction_id?: string
  status?: string
}

export interface MovimientoEB {
  fecha: string
  concepto: string
  importe: number // céntimos
  referencia: string | null
}

/** Convierte un movimiento de Enable Banking al formato de la app. */
export function normalizar(t: TransaccionEB): MovimientoEB | null {
  const fecha = t.booking_date || t.value_date || t.transaction_date
  const cantidad = Math.round(Number(t.transaction_amount?.amount) * 100)
  if (!fecha || !Number.isFinite(cantidad)) return null
  const importe = t.credit_debit_indicator === 'DBIT' ? -Math.abs(cantidad) : Math.abs(cantidad)
  const texto = (t.remittance_information ?? []).join(' ').trim()
  const contraparte = importe < 0 ? t.creditor?.name : t.debtor?.name
  return {
    fecha,
    concepto: (texto || contraparte || 'Movimiento').replace(/\s+/g, ' ').slice(0, 140),
    importe,
    referencia: t.entry_reference || t.transaction_id || null,
  }
}

// ---------- Llamadas ----------

export class ErrorConexion extends Error {}

async function eb<T>(dest: Destino, ruta: string, opciones: RequestInit = {}): Promise<T> {
  const clave = await leerClave()
  if (!clave) throw new Error('Falta la clave privada de Enable Banking. Impórtala en Ajustes.')
  let r: Response
  try {
    r = await fetch((dest.relay ? dest.relay.replace(/\/$/, '') : API) + ruta, {
      ...opciones,
      headers: {
        // Con reenvío, la firma va en x-eb-authorization para no chocar con la cabecera de Supabase.
        [dest.relay ? 'x-eb-authorization' : 'Authorization']: `Bearer ${await crearJWT(dest.appId, clave)}`,
        'Content-Type': 'application/json',
        ...(opciones.headers ?? {}),
      },
    })
  } catch {
    // fetch solo lanza aquí si no hay red o si el navegador bloquea la llamada (CORS).
    throw new ErrorConexion(
      !navigator.onLine
        ? 'Sin conexión a internet.'
        : dest.relay
          ? 'No se puede contactar con tu función de Supabase. Revisa la dirección y que "Verify JWT" esté desactivado.'
          : 'No se puede hablar con Enable Banking desde la app: su API no acepta llamadas directas desde una web (CORS).',
    )
  }
  const datos = await r.json().catch(() => ({}))
  if (!r.ok) {
    const msg = (datos as { message?: string; error?: string }).message || (datos as { error?: string }).error
    if (r.status === 401) throw new Error(`Enable Banking rechaza la firma: revisa el ID de la aplicación y la clave. ${msg ?? ''}`.trim())
    throw new Error(msg || `Error ${r.status} de Enable Banking`)
  }
  return datos as T
}

export async function bancos(dest: Destino) {
  const d = await eb<{ aspsps: { name: string; maximum_consent_validity?: number }[] }>(dest, '/aspsps?country=ES&psu_type=personal')
  return d.aspsps.map((a) => ({ nombre: a.name, maxDias: a.maximum_consent_validity }))
}

export async function conectar(dest: Destino, banco: string, estado: string) {
  const validoHasta = new Date(Date.now() + DIAS_PERMISO * 86400_000).toISOString()
  const d = await eb<{ url: string }>(dest, '/auth', {
    method: 'POST',
    body: JSON.stringify({
      access: { valid_until: validoHasta },
      aspsp: { name: banco, country: 'ES' },
      state: estado,
      redirect_url: REDIRECCION,
      psu_type: 'personal',
      language: 'es',
    }),
  })
  return { url: d.url }
}

export async function crearSesion(dest: Destino, code: string) {
  const d = await eb<{ session_id: string; accounts: { uid: string }[]; access?: { valid_until?: string } }>(
    dest, '/sessions', { method: 'POST', body: JSON.stringify({ code }) },
  )
  return { sesion: d.session_id, cuentas: d.accounts.map((a) => a.uid), validoHasta: d.access?.valid_until ?? null }
}

export async function movimientos(dest: Destino, cuentas: string[], desde: string) {
  const salida: MovimientoEB[] = []
  for (const cuenta of cuentas) {
    let continuacion: string | null = null
    let paginas = 0
    do {
      const q = new URLSearchParams({ date_from: desde })
      if (continuacion) q.set('continuation_key', continuacion)
      const d: { transactions?: TransaccionEB[]; continuation_key?: string } =
        await eb(dest, `/accounts/${encodeURIComponent(cuenta)}/transactions?${q}`)
      for (const t of d.transactions ?? []) {
        if (t.status && t.status !== 'BOOK') continue // solo movimientos ya contabilizados
        const m = normalizar(t)
        if (m) salida.push(m)
      }
      continuacion = d.continuation_key || null
    } while (continuacion && ++paginas < 50)
  }
  return { movimientos: salida }
}

export const borrarSesion = (dest: Destino, sesion: string) =>
  eb(dest, `/sessions/${encodeURIComponent(sesion)}`, { method: 'DELETE' })
