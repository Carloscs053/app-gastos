import { useState } from 'react'
import { Icono } from './Icono'
import { comprobarPIN, desbloquearConFaceID, faceIDActivo } from '../lib/bloqueo'

/** Tapa toda la app hasta que se desbloquea con Face ID o con el PIN. */
export function PantallaBloqueo({ onDesbloquear }: { onDesbloquear: () => void }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const conFaceID = faceIDActivo()

  async function probarFaceID() {
    setError('')
    if (await desbloquearConFaceID()) onDesbloquear()
    else setError('No se ha podido verificar con Face ID. Usa el PIN.')
  }

  async function probarPIN(valor: string) {
    const r = await comprobarPIN(valor)
    if (r.ok) return onDesbloquear()
    setPin('')
    setError(r.esperaSeg ? `Demasiados intentos. Espera ${r.esperaSeg} s.` : 'PIN incorrecto.')
  }

  function tecla(d: string) {
    if (pin.length >= 8) return
    setError('')
    setPin(pin + d)
  }

  return (
    <div className="bloqueo">
      <h1>Mis gastos</h1>

      {conFaceID && (
        <button className="solo" onClick={probarFaceID}>Desbloquear con Face ID</button>
      )}

      <div className="puntos" aria-label={`${pin.length} cifras`}>
        {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
          <span key={i} className={i < pin.length ? 'lleno' : ''} />
        ))}
      </div>
      {error && <p role="alert">{error}</p>}

      <div className="teclado">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} onClick={() => tecla(d)}>{d}</button>
        ))}
        <button className="texto" onClick={() => setPin(pin.slice(0, -1))} aria-label="Borrar"><Icono nombre="borrar" /></button>
        <button onClick={() => tecla('0')}>0</button>
        <button className="texto" disabled={pin.length < 4} onClick={() => probarPIN(pin)} >Entrar</button>
      </div>
    </div>
  )
}
