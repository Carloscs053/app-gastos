/**
 * Reenvío (Cloudflare Worker) entre la app y la API de Enable Banking.
 *
 * Hace falta solo porque Enable Banking no acepta llamadas desde una web (CORS).
 * - No guarda NADA y no tiene secretos: la clave privada y el ID de la aplicación
 *   están en el iPhone; la app firma cada petición allí y este Worker solo la reenvía.
 * - Solo reenvía a https://api.enablebanking.com, solo las rutas que usa la app,
 *   y solo acepta peticiones desde ORIGEN_APP.
 */

const API = 'https://api.enablebanking.com'
export const ORIGEN_APP = 'https://carloscs053.github.io'

/** Rutas de Enable Banking que usa la app; el resto se rechaza. */
const RUTAS = [
  /^\/aspsps$/,
  /^\/auth$/,
  /^\/sessions$/,
  /^\/sessions\/[\w-]+$/,
  /^\/accounts\/[\w-]+\/transactions$/,
]

const cors = {
  'Access-Control-Allow-Origin': ORIGEN_APP,
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
}

const json = (datos, status = 200) =>
  new Response(JSON.stringify(datos), { status, headers: { 'Content-Type': 'application/json', ...cors } })

export default {
  async fetch(peticion) {
    if (peticion.headers.get('Origin') !== ORIGEN_APP) return json({ error: 'No autorizado' }, 403)
    if (peticion.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (!['GET', 'POST', 'DELETE'].includes(peticion.method)) return json({ error: 'Método no permitido' }, 405)

    const url = new URL(peticion.url)
    if (!RUTAS.some((r) => r.test(url.pathname))) return json({ error: 'Ruta no permitida' }, 404)

    const cabeceras = { Accept: 'application/json' }
    const auth = peticion.headers.get('Authorization')
    if (auth) cabeceras.Authorization = auth
    const tipo = peticion.headers.get('Content-Type')
    if (tipo) cabeceras['Content-Type'] = tipo

    const r = await fetch(API + url.pathname + url.search, {
      method: peticion.method,
      headers: cabeceras,
      body: peticion.method === 'POST' ? await peticion.text() : undefined,
    })
    return new Response(r.body, {
      status: r.status,
      headers: { 'Content-Type': r.headers.get('Content-Type') ?? 'application/json', ...cors },
    })
  },
}
