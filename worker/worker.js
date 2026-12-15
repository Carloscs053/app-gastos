/**
 * Mini servidor (Cloudflare Worker) entre la app y Enable Banking.
 *
 * - No guarda nada: no tiene base de datos. La sesión del banco la guarda el móvil.
 * - Solo responde a la app: exige la cabecera `Authorization: Bearer <APP_TOKEN>`
 *   y solo acepta peticiones desde ORIGEN_APP (CORS).
 * - Solo lectura: Enable Banking da acceso de información de cuentas (PSD2 AIS), sin pagos.
 *
 * Secretos que hay que configurar en Cloudflare (Settings → Variables and Secrets).
 * NUNCA en este repositorio, que es público:
 *   EB_APP_ID       ID de la aplicación en Enable Banking
 *   EB_PRIVATE_KEY  contenido del archivo .pem (clave privada)
 *   APP_TOKEN       clave que genera la app en Ajustes → Conexión con el banco
 */

const API = 'https://api.enablebanking.com'
export const ORIGEN_APP = 'https://carloscs053.github.io'
export const REDIRECCION = 'https://carloscs053.github.io/app-gastos/'
const DIAS_PERMISO = 180

// ---------- Utilidades ----------

const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const b64urlTexto = (s) => b64url(new TextEncoder().encode(s))

/** Comparación en tiempo constante, para no filtrar el token por tiempos de respuesta. */
export function igualSeguro(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

async function importarClave(pem) {
  if (pem.includes('BEGIN RSA PRIVATE KEY')) {
    throw new Error('La clave está en formato PKCS#1; hace falta PKCS#8 ("BEGIN PRIVATE KEY").')
  }
  const base64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  const der = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
}

/** JWT RS256 que pide Enable Banking. Vale 1 hora (el máximo permitido son 24 h). */
export async function crearJWT(appId, pem, ahora = Math.floor(Date.now() / 1000)) {
  const cabecera = b64urlTexto(JSON.stringify({ typ: 'JWT', alg: 'RS256', kid: appId }))
  const cuerpo = b64urlTexto(JSON.stringify({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: ahora, exp: ahora + 3600 }))
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await importarClave(pem), new TextEncoder().encode(`${cabecera}.${cuerpo}`))
  return `${cabecera}.${cuerpo}.${b64url(firma)}`
}

/** Convierte un movimiento de Enable Banking al formato de la app (importe en céntimos). */
export function normalizar(t) {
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

// ---------- Llamadas a Enable Banking ----------

async function eb(env, ruta, opciones = {}) {
  const r = await fetch(API + ruta, {
    ...opciones,
    headers: {
      Authorization: `Bearer ${await crearJWT(env.EB_APP_ID, env.EB_PRIVATE_KEY)}`,
      'Content-Type': 'application/json',
      ...(opciones.headers ?? {}),
    },
  })
  const datos = await r.json().catch(() => ({}))
  if (!r.ok) throw new ErrorBanco(r.status, datos?.message || datos?.error || `Error ${r.status} de Enable Banking`)
  return datos
}

class ErrorBanco extends Error {
  constructor(estado, mensaje) {
    super(mensaje)
    this.estado = estado
  }
}

async function bancos(env) {
  const d = await eb(env, '/aspsps?country=ES&psu_type=personal')
  return d.aspsps.map((a) => ({ nombre: a.name, logo: a.logo, maxDias: a.maximum_consent_validity }))
}

async function conectar(env, { banco, estado }) {
  const validoHasta = new Date(Date.now() + DIAS_PERMISO * 86400_000).toISOString()
  const d = await eb(env, '/auth', {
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

async function sesion(env, { code }) {
  const d = await eb(env, '/sessions', { method: 'POST', body: JSON.stringify({ code }) })
  return {
    sesion: d.session_id,
    cuentas: d.accounts.map((a) => a.uid),
    validoHasta: d.access?.valid_until ?? null,
  }
}

async function movimientos(env, { cuentas, desde }) {
  const salida = []
  for (const cuenta of cuentas) {
    let continuacion = null
    let paginas = 0
    do {
      const q = new URLSearchParams({ date_from: desde })
      if (continuacion) q.set('continuation_key', continuacion)
      const d = await eb(env, `/accounts/${encodeURIComponent(cuenta)}/transactions?${q}`)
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

async function desconectar(env, { sesion: id }) {
  await eb(env, `/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
  return { ok: true }
}

// ---------- Servidor ----------

const RUTAS = { '/bancos': bancos, '/conectar': conectar, '/sesion': sesion, '/movimientos': movimientos, '/desconectar': desconectar }

function cors(origen) {
  return {
    'Access-Control-Allow-Origin': origen === ORIGEN_APP ? ORIGEN_APP : 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

const json = (datos, estado, origen) =>
  new Response(JSON.stringify(datos), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(origen) },
  })

export default {
  async fetch(peticion, env) {
    const origen = peticion.headers.get('Origin')
    if (peticion.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origen) })

    if (!env.APP_TOKEN || !env.EB_APP_ID || !env.EB_PRIVATE_KEY) {
      return json({ error: 'Faltan secretos en el servidor (APP_TOKEN, EB_APP_ID o EB_PRIVATE_KEY).' }, 500, origen)
    }
    const token = (peticion.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    if (!igualSeguro(token, env.APP_TOKEN)) return json({ error: 'No autorizado.' }, 401, origen)
    if (origen !== ORIGEN_APP) return json({ error: 'Origen no permitido.' }, 403, origen)

    const ruta = RUTAS[new URL(peticion.url).pathname]
    if (!ruta || peticion.method !== 'POST') return json({ error: 'No encontrado.' }, 404, origen)

    try {
      const cuerpo = await peticion.json().catch(() => ({}))
      return json(await ruta(env, cuerpo), 200, origen)
    } catch (err) {
      const estado = err instanceof ErrorBanco ? (err.estado === 401 || err.estado === 403 ? 502 : err.estado) : 500
      return json({ error: err.message || 'Error inesperado.' }, estado, origen)
    }
  },
}
