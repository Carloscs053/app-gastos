import { useState } from 'react'
import {
  desconectar, empezarConexion, estadoPermiso, generarToken, guardarConfig, leerConfig, listarBancos,
  sincronizar, terminarConexionDesdeEnlace, type ConfigBanco,
} from '../lib/banco'

// Lo que escribes antes de pulsar Guardar se guarda aquí, para no perderlo si cierras la app.
const BORRADOR = 'app-gastos-banco-borrador'
const leerBorrador = (): { servidor?: string; token?: string } => {
  try { return JSON.parse(localStorage.getItem(BORRADOR) ?? '{}') } catch { return {} }
}

const fecha = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'

/** Ajustes → Conexión con el banco. */
export function ConexionBanco() {
  const [config, setConfig] = useState<ConfigBanco | null>(leerConfig)
  const [servidor, setServidorEstado] = useState(config?.servidor ?? leerBorrador().servidor ?? '')
  const [token, setTokenEstado] = useState(config?.token ?? leerBorrador().token ?? '')
  const setServidor = (v: string) => {
    setServidorEstado(v)
    localStorage.setItem(BORRADOR, JSON.stringify({ ...leerBorrador(), servidor: v }))
  }
  const setToken = (v: string) => {
    setTokenEstado(v)
    localStorage.setItem(BORRADOR, JSON.stringify({ ...leerBorrador(), token: v }))
  }
  const [bancos, setBancos] = useState<string[] | null>(null)
  const [banco, setBanco] = useState(config?.banco ?? '')
  const [enlace, setEnlace] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')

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

  function guardarServidor(e: React.FormEvent) {
    e.preventDefault()
    if (!/^https:\/\/[^/]+\.workers\.dev\/?$/.test(servidor.trim())) return setAviso('La dirección debe ser la de tu Worker: https://….workers.dev')
    if (token.trim().length < 32) return setAviso('Genera la clave del servidor o pega la que pusiste en Cloudflare.')
    guardarConfig({ ...(config ?? {}), servidor: servidor.trim(), token: token.trim() })
    localStorage.removeItem(BORRADOR)
    refrescar()
    setAviso('Guardado. Ahora elige tu banco.')
  }

  const buscarBancos = () => accion(async () => {
    const lista = (await listarBancos(leerConfig()!)).map((b) => b.nombre)
    // imagin y CaixaBank primero, que son los tuyos.
    lista.sort((a, b) => Number(/imagin|caixa/i.test(b)) - Number(/imagin|caixa/i.test(a)) || a.localeCompare(b))
    setBancos(lista)
    if (!banco) setBanco(lista[0] ?? '')
  })

  const conectar = (nombre: string) => accion(async () => { await empezarConexion(leerConfig()!, nombre) })

  // ---------- Sin servidor configurado ----------
  if (!config?.servidor) {
    return (
      <>
        <h3>Conexión con el banco</h3>
        <p className="ayuda">
          Trae tus movimientos de imaginBank automáticamente (solo lectura) a través de tu servidor en Cloudflare.
        </p>
        <form className="formulario" onSubmit={guardarServidor}>
          <input placeholder="https://app-gastos-banco.….workers.dev" value={servidor} onChange={(e) => setServidor(e.target.value)} inputMode="url" autoCapitalize="off" autoCorrect="off" />
          <p className="ayuda">
            Clave del servidor: genera una nueva o pega la que ya tienes como secreto <code>APP_TOKEN</code> en Cloudflare.
            Es secreta: no la compartas.
          </p>
          <input placeholder="Clave del servidor (APP_TOKEN)" value={token} onChange={(e) => setToken(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          <div className="acciones izquierda">
            <button type="button" onClick={() => setToken(generarToken())}>{token ? 'Generar otra' : 'Generar clave'}</button>
            {token && (
              <button type="button" onClick={() => navigator.clipboard?.writeText(token).then(() => setAviso('Clave copiada. Pégala en Cloudflare como APP_TOKEN y pulsa Guardar aquí.'))}>Copiar</button>
            )}
          </div>
          <div className="acciones izquierda"><button type="submit" className="primario">Guardar</button></div>
        </form>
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
          <button className="peligro" onClick={() => {
            if (!confirm('¿Olvidar el servidor y su clave en este móvil?')) return
            guardarConfig(null)
            setServidor(''); setToken(''); setBancos(null)
            refrescar()
          }}>Olvidar servidor</button>
        </div>
      </details>

      {aviso && <p className="aviso">{aviso}</p>}
    </>
  )
}
