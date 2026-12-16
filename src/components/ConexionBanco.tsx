import { useEffect, useState } from 'react'
import {
  appIdValido, desconectar, generarToken, empezarConexion, estadoPermiso, guardarConfig, leerConfig, listarBancos,
  probarConexion, sincronizar, terminarConexionDesdeEnlace, type ConfigBanco,
} from '../lib/banco'
import { borrarClave, guardarClave, leerClave } from '../lib/enablebanking'

// Lo que escribes antes de pulsar Guardar se guarda aquí, para no perderlo si cierras la app.
const BORRADOR = 'app-gastos-banco-borrador-v2'
type Borrador = { servidor?: string; token?: string; appId?: string }
const leerBorrador = (): Borrador => {
  try { return JSON.parse(localStorage.getItem(BORRADOR) ?? '{}') } catch { return {} }
}
const guardarBorrador = (b: Borrador) => localStorage.setItem(BORRADOR, JSON.stringify({ ...leerBorrador(), ...b }))

const fecha = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'

/** Ajustes → Conexión con el banco. */
export function ConexionBanco() {
  const [config, setConfig] = useState<ConfigBanco | null>(leerConfig)
  const [appId, setAppIdEstado] = useState(config?.appId ?? leerBorrador().appId ?? '')
  const setAppId = (v: string) => { setAppIdEstado(v); guardarBorrador({ appId: v }) }
  const [servidor, setServidorEstado] = useState(config?.servidor ?? leerBorrador().servidor ?? '')
  const setServidor = (v: string) => { setServidorEstado(v); guardarBorrador({ servidor: v }) }
  const [token, setTokenEstado] = useState(config?.token ?? leerBorrador().token ?? '')
  const setToken = (v: string) => { setTokenEstado(v); guardarBorrador({ token: v }) }
  const [hayClave, setHayClave] = useState(false)
  const [bancos, setBancos] = useState<string[] | null>(null)
  const [banco, setBanco] = useState(config?.banco ?? '')
  const [enlace, setEnlace] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')

  useEffect(() => { leerClave().then((c) => setHayClave(!!c)) }, [])

  const estado = estadoPermiso(config)
  const refrescar = () => setConfig(leerConfig())

  async function accion(fn: () => Promise<string | void>) {
    setOcupado(true)
    setAviso('')
    try {
      const msg = await fn()
      if (msg) setAviso(msg)
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'Algo ha fallado.')
    } finally {
      setOcupado(false)
      refrescar()
    }
  }

  async function elegirPEM(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    await accion(async () => {
      await guardarClave(await f.text())
      setHayClave(true)
      // Enable Banking suele nombrar el archivo con el ID de la aplicación.
      const id = f.name.replace(/\.pem$/i, '')
      if (!appId && appIdValido(id)) setAppId(id)
      return 'Clave guardada en este iPhone (no se puede volver a leer). Ya puedes borrar el archivo .pem.'
    })
  }

  const probarYGuardar = () => accion(async () => {
    if (!appIdValido(appId)) throw new Error('El ID de la aplicación tiene este formato: a1b2c3d4-e5f6-…')
    if (!hayClave) throw new Error('Importa primero el archivo .pem.')
    const c: ConfigBanco = { ...(config ?? {}), appId: appId.trim(), servidor: undefined, token: undefined }
    const n = await probarConexion(c)
    guardarConfig(c)
    localStorage.removeItem(BORRADOR)
    return `Conexión con Enable Banking correcta (${n} bancos disponibles). Ahora elige tu banco.`
  })

  const guardarServidor = () => accion(async () => {
    if (!/^https:\/\/[^/]+\.workers\.dev\/?$/.test(servidor.trim())) throw new Error('La dirección debe ser la de tu Worker: https://….workers.dev')
    if (token.trim().length < 32) throw new Error('Genera la clave del servidor o pega la que pusiste en Cloudflare como APP_TOKEN.')
    const c: ConfigBanco = { ...(config ?? {}), servidor: servidor.trim(), token: token.trim(), appId: undefined }
    const n = await probarConexion(c)
    guardarConfig(c)
    localStorage.removeItem(BORRADOR)
    return `Servidor correcto (${n} bancos disponibles). Ahora elige tu banco.`
  })

  const buscarBancos = () => accion(async () => {
    const lista = (await listarBancos(leerConfig()!)).map((b) => b.nombre)
    // imagin y CaixaBank primero, que son los tuyos.
    lista.sort((a, b) => Number(/imagin|caixa/i.test(b)) - Number(/imagin|caixa/i.test(a)) || a.localeCompare(b))
    setBancos(lista)
    if (!banco) setBanco(lista[0] ?? '')
  })

  const conectar = (nombre: string) => accion(async () => { await empezarConexion(leerConfig()!, nombre) })

  // ---------- Sin configurar ----------
  if (!config?.servidor && !config?.appId) {
    return (
      <>
        <h3>Conexión con el banco</h3>
        <p className="ayuda">
          Trae tus movimientos de imaginBank automáticamente (solo lectura) con Enable Banking, a través de tu servidor en Cloudflare.
        </p>
        <div className="formulario">
          <span className="ayuda">1. Dirección de tu Worker</span>
          <input placeholder="https://app-gastos-banco.….workers.dev" value={servidor} onChange={(e) => setServidor(e.target.value)} inputMode="url" autoCapitalize="off" autoCorrect="off" />
          <span className="ayuda">2. Clave del servidor: genera una nueva o pega la que tienes como secreto <code>APP_TOKEN</code> en Cloudflare. Es secreta.</span>
          <input placeholder="Clave del servidor (APP_TOKEN)" value={token} onChange={(e) => setToken(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          <div className="acciones izquierda">
            <button type="button" onClick={() => setToken(generarToken())}>{token ? 'Generar otra' : 'Generar clave'}</button>
            {token && (
              <button type="button" onClick={() => navigator.clipboard?.writeText(token).then(() => setAviso('Clave copiada. Pégala en Cloudflare como APP_TOKEN, despliega y pulsa Probar y guardar.'))}>Copiar</button>
            )}
          </div>
          <div className="acciones izquierda">
            <button className="primario" disabled={ocupado} onClick={guardarServidor}>Probar y guardar</button>
          </div>
        </div>

        <details className="mas-opciones">
          <summary>Conexión directa, sin servidor (experimental)</summary>
          <p className="ayuda">
            Solo funciona si Enable Banking acepta llamadas desde esta web. Con la configuración normal no las acepta.
          </p>
          <div className="formulario">
            {hayClave ? (
              <p className="aviso">Clave guardada en este iPhone ✓</p>
            ) : (
              <label className="boton secundario">Importar archivo .pem
                <input type="file" accept=".pem,application/x-pem-file,application/x-x509-ca-cert,text/plain" hidden onChange={elegirPEM} />
              </label>
            )}
            <input placeholder="Application ID: a1b2c3d4-e5f6-…" value={appId} onChange={(e) => setAppId(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            <div className="acciones izquierda">
              <button disabled={ocupado} onClick={probarYGuardar}>Probar conexión directa</button>
            </div>
          </div>
        </details>
        {aviso && <p className="aviso">{aviso}</p>}
      </>
    )
  }

  return (
    <>
      <h3>Conexión con el banco</h3>

      {estado.tipo === 'sin-conectar' && (
        <>
          <p className="ayuda">Elige tu banco. Te llevará a su página para dar permiso de solo lectura.</p>
          {!bancos ? (
            <button disabled={ocupado} onClick={buscarBancos}>Buscar mi banco</button>
          ) : (
            <div className="formulario">
              <select value={banco} onChange={(e) => setBanco(e.target.value)}>
                {bancos.map((b) => <option key={b}>{b}</option>)}
              </select>
              <div className="acciones izquierda">
                <button className="primario" disabled={ocupado || !banco} onClick={() => conectar(banco)}>Conectar</button>
              </div>
            </div>
          )}
        </>
      )}

      {estado.tipo !== 'sin-conectar' && (
        <>
          <p className={estado.tipo === 'ok' ? 'aviso' : 'aviso alerta'}>
            {config.banco ?? 'Banco'}:{' '}
            {estado.tipo === 'caducado'
              ? 'el permiso ha caducado. Renuévalo para seguir trayendo movimientos.'
              : `permiso válido hasta el ${fecha(config.validoHasta)} (${estado.dias} días).`}
            <br />Última sincronización: {config.ultimaSync ? new Date(config.ultimaSync).toLocaleString('es-ES') : 'nunca'}.
          </p>
          <div className="acciones izquierda">
            {estado.tipo !== 'caducado' && (
              <button className="primario" disabled={ocupado} onClick={() => accion(async () => {
                const n = await sincronizar()
                return n ? `${n} movimientos nuevos.` : 'No hay movimientos nuevos.'
              })}>Sincronizar ahora</button>
            )}
            <button className={estado.tipo === 'ok' ? '' : 'primario'} disabled={ocupado} onClick={() => conectar(config.banco!)}>Renovar permiso</button>
          </div>
        </>
      )}

      <details className="mas-opciones">
        <summary>Más opciones</summary>
        <p className="ayuda">
          Si al volver del banco se abrió Safari en vez de la app, copia aquí la dirección completa de esa página.
        </p>
        <div className="formulario">
          <input placeholder="https://carloscs053.github.io/app-gastos/?code=…" value={enlace} onChange={(e) => setEnlace(e.target.value)} autoCapitalize="off" autoCorrect="off" />
          <div className="acciones izquierda">
            <button disabled={!enlace || ocupado} onClick={() => accion(async () => {
              await terminarConexionDesdeEnlace(enlace)
              setEnlace('')
              return 'Banco conectado.'
            })}>Usar enlace</button>
          </div>
        </div>
        <div className="acciones izquierda">
          {estado.tipo !== 'sin-conectar' && (
            <button disabled={ocupado} onClick={() => accion(async () => {
              if (!confirm('¿Desconectar el banco? Se revoca el permiso; tus movimientos se quedan en la app.')) return
              await desconectar()
              return 'Banco desconectado.'
            })}>Desconectar</button>
          )}
          <button className="peligro" onClick={() => accion(async () => {
            if (!confirm('¿Borrar la configuración del banco (y la clave, si la importaste) de este iPhone?')) return
            await desconectar()
            await borrarClave()
            guardarConfig(null)
            setHayClave(false); setAppId(''); setServidor(''); setToken(''); setBancos(null)
            localStorage.removeItem(BORRADOR)
            return 'Configuración borrada.'
          })}>Borrar configuración</button>
        </div>
      </details>

      {aviso && <p className="aviso">{aviso}</p>}
    </>
  )
}
