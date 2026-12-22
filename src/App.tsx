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
import { Icono } from './components/Icono'
import { VueltaBanco } from './components/VueltaBanco'
import { esVueltaDelBanco, leerConfig, sincronizar, terminarConexion, tocaSincronizar } from './lib/banco'

// Si iOS abrió Safari al volver del banco (almacenamiento distinto al de la app), lo detectamos aquí.
const vueltaEnOtroContexto = esVueltaDelBanco() && !leerConfig()?.estado

type Pestana = 'resumen' | 'movimientos' | 'consejos' | 'ajustes'
const PESTANAS: [Pestana, string][] = [['resumen', 'Resumen'], ['movimientos', 'Movimientos'], ['consejos', 'Consejos'], ['ajustes', 'Ajustes']]

/** "Diciembre", o "Diciembre 2025" si no es de este año. */
const tituloMes = (mes: string) => {
  const [nombre, , anio] = nombreMes(mes).split(' ')
  return mes.slice(0, 4) === mesActual().slice(0, 4) ? nombre : `${nombre} ${anio}`
}

export default function App() {
  const [pestana, setPestana] = useState<Pestana>('resumen')
  const [mes, setMes] = useState(mesActual())
  const [formulario, setFormulario] = useState<{ movimiento?: Movimiento } | null>(null)
  const [busca, setBusca] = useState('')
  const [seccion, setSeccion] = useState('')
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

  function ir(p: Pestana, opciones: { busca?: string; seccion?: string } = {}) {
    setBusca(opciones.busca ?? '')
    setSeccion(opciones.seccion ?? '')
    setPestana(p)
  }

  return (
    <div className="app">
      <header>
        {pestana === 'ajustes' ? <h1>Ajustes</h1> : (
          <div className="selector-mes">
            <button className="icono-boton" aria-label="Mes anterior" onClick={() => setMes(sumarMeses(mes, -1))}><Icono nombre="izquierda" /></button>
            <h1>{tituloMes(mes)}</h1>
            <button className="icono-boton" aria-label="Mes siguiente" disabled={mes >= mesActual()} onClick={() => setMes(sumarMeses(mes, 1))}><Icono nombre="derecha" /></button>
          </div>
        )}
        {(pestana === 'resumen' || pestana === 'movimientos') && (
          <button className="icono-boton lleno" aria-label="Añadir movimiento" onClick={() => setFormulario({})}><Icono nombre="mas" /></button>
        )}
      </header>

      <main>
        {pestana === 'resumen' && <Resumen mes={mes} onCategoria={(c, m) => { if (m) setMes(m); ir('movimientos', { busca: c }) }} />}
        {/* Siempre montado para que el globo del icono esté al día, pero solo se ve en Resumen. */}
        <div className="avisos" hidden={pestana !== 'resumen'}>
          <AvisoPendientes onAbrir={() => setCategorizando(true)} onConsejos={() => ir('consejos')} />
          <AvisoPermiso onRenovar={() => ir('ajustes', { seccion: 'banco' })} />
          {avisoBanco && <button onClick={() => setAvisoBanco('')}><span>{avisoBanco}</span><span className="nota">Cerrar</span></button>}
        </div>
        {pestana === 'movimientos' && <ListaMovimientos mes={mes} buscaInicial={busca} onEditar={(m) => setFormulario({ movimiento: m })} />}
        {pestana === 'consejos' && <Consejos mes={mes} onObjetivos={() => ir('ajustes', { seccion: 'objetivos' })} />}
        {pestana === 'ajustes' && <Ajustes seccion={seccion} />}
      </main>

      <nav>
        {PESTANAS.map(([p, nombre]) => (
          <button key={p} aria-current={pestana === p ? 'page' : undefined} onClick={() => ir(p)}><Icono nombre={p} />{nombre}</button>
        ))}
      </nav>

      {categorizando && <Categorizar onCerrar={() => setCategorizando(false)} />}
      {formulario && <FormMovimiento movimiento={formulario.movimiento} onCerrar={() => setFormulario(null)} />}
    </div>
  )
}
