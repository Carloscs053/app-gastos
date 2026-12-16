/**
 * Reenvío (Supabase Edge Function) entre la app y la API de Enable Banking.
 *
 * Hace falta solo porque Enable Banking no acepta llamadas desde una web (CORS).
 * - No guarda NADA y no tiene secretos: la clave privada y el ID de la aplicación
 *   están en el iPhone; la app firma cada petición allí y esta función solo la reenvía.
 * - La firma llega en la cabecera `x-eb-authorization` (así no choca con la
 *   cabecera Authorization de Supabase) y se reenvía como `Authorization`.
 * - Solo reenvía a https://api.enablebanking.com, solo las rutas que usa la app,
 *   y solo acepta peticiones desde ORIGEN_APP.
 * - Desplegar con "Verify JWT" DESACTIVADO (ver supabase/config.toml).
 */

const API = 'https://api.enablebanking.com'
const ORIGEN_APP = 'https://carloscs053.github.io'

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
  'Access-Control-Allow-Headers': 'x-eb-authorization, content-type, authorization, apikey, x-client-info',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
}

const json = (datos: unknown, status = 200) =>
  new Response(JSON.stringify(datos), { status, headers: { 'Content-Type': 'application/json', ...cors } })

export async function reenviar(peticion: Request, enviar: typeof fetch = fetch): Promise<Response> {
  if (peticion.headers.get('Origin') !== ORIGEN_APP) return json({ error: 'No autorizado' }, 403)
  if (peticion.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (!['GET', 'POST', 'DELETE'].includes(peticion.method)) return json({ error: 'Método no permitido' }, 405)

  const url = new URL(peticion.url)
  // La URL llega como /enable-banking/<ruta> o /functions/v1/enable-banking/<ruta>.
  const ruta = url.pathname.replace(/^.*?\/enable-banking(?=\/|$)/, '') || '/'
  if (!RUTAS.some((r) => r.test(ruta))) return json({ error: 'Ruta no permitida' }, 404)

  const cabeceras: Record<string, string> = { Accept: 'application/json' }
  const firma = peticion.headers.get('x-eb-authorization')
  if (firma) cabeceras.Authorization = firma
  const tipo = peticion.headers.get('Content-Type')
  if (tipo) cabeceras['Content-Type'] = tipo

  const r = await enviar(API + ruta + url.search, {
    method: peticion.method,
    headers: cabeceras,
    body: peticion.method === 'POST' ? await peticion.text() : undefined,
  })
  return new Response(r.body, {
    status: r.status,
    headers: { 'Content-Type': r.headers.get('Content-Type') ?? 'application/json', ...cors },
  })
}

// En Supabase (Deno) se arranca el servidor; al importarlo desde las pruebas, no.
const deno = (globalThis as { Deno?: { serve: (h: (r: Request) => Promise<Response>) => void } }).Deno
if (deno) deno.serve((r) => reenviar(r))
