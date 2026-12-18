import { useEffect, useState } from 'react'
import {
  appIdValido, desconectar, esURLFuncion, empezarConexion, estadoPermiso, guardarConfig, leerConfig, listarBancos,
  probarConexion, sincronizar, terminarConexionDesdeEnlace, type ConfigBanco,
} from '../lib/banco'
import { borrarClave, guardarClave, leerClave } from '../lib/enablebanking'

// Lo que escribes antes de pulsar Guardar se guarda aquí, para no perderlo si cierras la app.
const BORRADOR = 'app-gastos-banco-borrador-v3'
type Borrador = { relay?: string; appId?: string }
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
  const [relay, setRelayEstado] = useState(config?.relay ?? leerBorrador().relay ?? '')
  const setRelay = (v: string) => { setRelayEstado(v); guardarBorrador({ relay: v }) }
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
    if (!esURLFuncion(relay)) throw new Error('Pega la URL de tu función de Supabase: termina en /enable-banking (por ejemplo https://<proyecto>.supabase.co/functions/v1/enable-banking).')
    if (!hayClave) throw new Error('Importa primero el archivo .pem.')
    if (!appIdValido(appId)) throw new Error('El ID de la aplicación tiene este formato: a1b2c3d4-e5f6-…')
    const c: ConfigBanco = { ...(config ?? {}), appId: appId.trim(), relay: relay.trim() }
    const n = await probarConexion(c)
    guardarConfig(c)
    localStorage.removeItem(BORRADOR)
    return `Conexión con Enable Banking correcta (${n} bancos disponibles). Ahora elige tu banco.`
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
  if (!config?.appId) {
    return (
      <>
        <h3>Conexión con el banco</h3>
        <p className="ayuda">
          Trae tus movimientos de imaginBank automáticamente (solo lectura) con Enable Banking. La clave y el ID se quedan en este iPhone;
          tu función de Supabase solo reenvía las peticiones.
        </p>
        <div className="formulario">
          <span className="ayuda">1. URL de tu función de Supabase</span>
          <input placeholder="https://….supabase.co/functions/v1/enable-banking" value={relay} onChange={(e) => setRelay(e.target.value)} inputMode="url" autoCapitalize="off" autoCorrect="off" />
          <span className="ayuda">2. Clave privada de Enable Banking</span>
          {hayClave ? (
            <p className="aviso">Clave guardada en este iPhone ✓</p>
          ) : (
            <label className="boton secundario">Importar archivo .pem
              <input type="file" accept=".pem,application/x-pem-file,application/x-x509-ca-cert,text/plain" hidden onChange={elegirPEM} />
            </label>
          )}
          <span className="ayuda">3. ID de la aplicación en Enable Banking</span>
          <input placeholder="Application ID: a1b2c3d4-e5f6-…" value={appId} onChange={(e) => setAppId(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          <div className="acciones izquierda">
            <button className="primario" disabled={ocupado} onClick={probarYGuardar}>Probar y guardar</button>
          </div>
        </div>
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
            if (!confirm('¿Borrar la configuración del banco y la clave de este iPhone?')) return
            await desconectar()
            await borrarClave()
            guardarConfig(null)
            setHayClave(false); setAppId(''); setRelay(''); setBancos(null)
            localStorage.removeItem(BORRADOR)
            return 'Configuración borrada.'
          })}>Borrar configuración</button>
        </div>
      </details>

      {aviso && <p className="aviso">{aviso}</p>}
    </>
  )
}
