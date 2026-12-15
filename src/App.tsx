import { useEffect, useState } from 'react'
import type { Movimiento } from './lib/db'
import { mesActual, nombreMes, sumarMeses } from './lib/formato'
import { Resumen } from './components/Resumen'
import { ListaMovimientos } from './components/ListaMovimientos'
import { Ajustes } from './components/Ajustes'
import { FormMovimiento } from './components/FormMovimiento'
import { Categorizar } from './components/Categorizar'
import { AvisoPendientes } from './components/AvisoPendientes'
import { PantallaBloqueo } from './components/PantallaBloqueo'
import { BLOQUEO_TRAS_MS, bloqueoActivo } from './lib/bloqueo'

type Pestana = 'resumen' | 'movimientos' | 'ajustes'

export default function App() {
  const [pestana, setPestana] = useState<Pestana>('resumen')
  const [mes, setMes] = useState(mesActual())
  const [formulario, setFormulario] = useState<{ movimiento?: Movimiento } | null>(null)
  const [categorizando, setCategorizando] = useState(false)
  const [bloqueada, setBloqueada] = useState(bloqueoActivo)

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
        <AvisoPendientes onAbrir={() => setCategorizando(true)} />
        {pestana === 'resumen' && <Resumen mes={mes} />}
        {pestana === 'movimientos' && <ListaMovimientos mes={mes} onEditar={(m) => setFormulario({ movimiento: m })} />}
        {pestana === 'ajustes' && <Ajustes />}
      </main>

      {pestana !== 'ajustes' && (
        <button className="fab" aria-label="Añadir movimiento" onClick={() => setFormulario({})}>+</button>
      )}

      <nav>
        <button className={pestana === 'resumen' ? 'activo' : ''} onClick={() => setPestana('resumen')}>Resumen</button>
        <button className={pestana === 'movimientos' ? 'activo' : ''} onClick={() => setPestana('movimientos')}>Movimientos</button>
        <button className={pestana === 'ajustes' ? 'activo' : ''} onClick={() => setPestana('ajustes')}>Ajustes</button>
      </nav>

      {categorizando && <Categorizar onCerrar={() => setCategorizando(false)} />}
      {formulario && <FormMovimiento movimiento={formulario.movimiento} onCerrar={() => setFormulario(null)} />}
    </div>
  )
}
