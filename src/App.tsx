import { useEffect, useState } from 'react'
import type { Movimiento } from './lib/db'
import { mesActual, nombreMes, sumarMeses } from './lib/formato'
import { Resumen } from './components/Resumen'
import { ListaMovimientos } from './components/ListaMovimientos'
import { Ajustes } from './components/Ajustes'
import { Consejos } from './components/Consejos'
import { FormMovimiento } from './components/FormMovimiento'
import { Categorizar } from './components/Categorizar'
import { AvisoPendientes } from './components/AvisoPendientes'
import { PantallaBloqueo } from './components/PantallaBloqueo'
import { BLOQUEO_TRAS_MS, bloqueoActivo } from './lib/bloqueo'
import { AvisoPermiso } from './components/AvisoPermiso'
import { VueltaBanco } from './components/VueltaBanco'
import { esVueltaDelBanco, leerConfig, sincronizar, terminarConexion, tocaSincronizar } from './lib/banco'

// Si iOS abrió Safari al volver del banco (almacenamiento distinto al de la app), lo detectamos aquí.
const vueltaEnOtroContexto = esVueltaDelBanco() && !leerConfig()?.estado

type Pestana = 'resumen' | 'movimientos' | 'consejos' | 'ajustes'

export default function App() {
  const [pestana, setPestana] = useState<Pestana>('resumen')
  const [mes, setMes] = useState(mesActual())
  const [formulario, setFormulario] = useState<{ movimiento?: Movimiento } | null>(null)
  const [categorizando, setCategorizando] = useState(false)
  const [bloqueada, setBloqueada] = useState(bloqueoActivo)
  const [avisoBanco, setAvisoBanco] = useState('')

  // Si la app pasa más de un minuto en segundo plano, se vuelve a bloquear.
  useEffect(() => {
    let ocultaDesde = 0
    const cambio = () => {
      if (document.hidden) ocultaDesde = Date.now()
      else if (ocultaDesde && Date.now() - ocultaDesde > BLOQUEO_TRAS_MS && bloqueoActivo()) setBloqueada(true)
    }
    document.addEventListener('visibilitychange', cambio)
    return () => document.removeEventListener('visibilitychange', cambio)
  }, [])

  // Cada pestaña empieza arriba, aunque la anterior estuviera desplazada.
  useEffect(() => { window.scrollTo(0, 0) }, [pestana])

  // Tras desbloquear: terminar la conexión si volvemos del banco y sincronizar si toca.
  useEffect(() => {
    if (bloqueada || vueltaEnOtroContexto) return
    ;(async () => {
      try {
        if ((await terminarConexion()) === 'conectado') setAvisoBanco('Banco conectado. Trayendo movimientos…')
        if (tocaSincronizar()) {
          // Si falla (sin red, o un bloqueo puntual del proveedor), no molestamos: se reintenta al volver a abrir.
          const n = await sincronizar().catch(() => 0)
          setAvisoBanco(n ? `${n} movimientos nuevos del banco.` : '')
        }
      } catch (err) {
        setAvisoBanco(err instanceof Error ? err.message : 'No se ha podido conectar con el banco.')
      }
    })()
  }, [bloqueada])

  if (vueltaEnOtroContexto) return <VueltaBanco />

  // Mientras está bloqueada no se pinta nada de la app (ni datos en pantalla ni en el DOM).
  if (bloqueada) return <PantallaBloqueo onDesbloquear={() => setBloqueada(false)} />

  return (
    <div className="app">
      <header>
        {pestana === 'ajustes' ? <h1>Ajustes</h1> : (
          <div className="selector-mes">
            <button aria-label="Mes anterior" onClick={() => setMes(sumarMeses(mes, -1))}>‹</button>
            <h1>{nombreMes(mes)}</h1>
            <button aria-label="Mes siguiente" onClick={() => setMes(sumarMeses(mes, 1))}>›</button>
          </div>
        )}
      </header>

      <main>
        {/* Siempre montado para que el globo del icono esté al día, también en Ajustes. */}
        <AvisoPendientes onAbrir={() => setCategorizando(true)} onConsejos={() => setPestana('consejos')} />
        {pestana !== 'ajustes' && <AvisoPermiso onRenovar={() => setPestana('ajustes')} />}
        {avisoBanco && <button className="banda" onClick={() => setAvisoBanco('')}><span>{avisoBanco}</span><strong>✕</strong></button>}
        {pestana === 'resumen' && <Resumen mes={mes} />}
        {pestana === 'movimientos' && <ListaMovimientos mes={mes} onEditar={(m) => setFormulario({ movimiento: m })} />}
        {pestana === 'consejos' && <Consejos mes={mes} onObjetivos={() => setPestana('ajustes')} />}
        {pestana === 'ajustes' && <Ajustes />}
      </main>

      {(pestana === 'resumen' || pestana === 'movimientos') && (
        <button className="fab" aria-label="Añadir movimiento" onClick={() => setFormulario({})}>+</button>
      )}

      <nav>
        <button className={pestana === 'resumen' ? 'activo' : ''} onClick={() => setPestana('resumen')}>Resumen</button>
        <button className={pestana === 'movimientos' ? 'activo' : ''} onClick={() => setPestana('movimientos')}>Movimientos</button>
        <button className={pestana === 'consejos' ? 'activo' : ''} onClick={() => setPestana('consejos')}>Consejos</button>
        <button className={pestana === 'ajustes' ? 'activo' : ''} onClick={() => setPestana('ajustes')}>Ajustes</button>
      </nav>

      {categorizando && <Categorizar onCerrar={() => setCategorizando(false)} />}
      {formulario && <FormMovimiento movimiento={formulario.movimiento} onCerrar={() => setFormulario(null)} />}
    </div>
  )
}
