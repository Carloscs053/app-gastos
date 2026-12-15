import { useEffect, useState } from 'react'
import {
  activarBloqueo, bloqueoActivo, faceIDActivo, faceIDDisponible, pinValido,
  quitarBloqueo, quitarFaceID, registrarFaceID,
} from '../lib/bloqueo'

export function AjustesBloqueo() {
  const [activo, setActivo] = useState(bloqueoActivo)
  const [conFaceID, setConFaceID] = useState(faceIDActivo)
  const [hayFaceID, setHayFaceID] = useState(false)
  const [pin, setPin] = useState('')
  const [repetido, setRepetido] = useState('')
  const [quitando, setQuitando] = useState(false)
  const [aviso, setAviso] = useState('')

  useEffect(() => { faceIDDisponible().then(setHayFaceID) }, [])

  async function activar(e: React.FormEvent) {
    e.preventDefault()
    if (!pinValido(pin)) return setAviso('El PIN debe tener entre 4 y 8 cifras.')
    if (pin !== repetido) return setAviso('Los PIN no coinciden.')
    await activarBloqueo(pin)
    setPin(''); setRepetido(''); setActivo(true)
    setAviso(hayFaceID ? 'Bloqueo activado. Ahora puedes añadir Face ID.' : 'Bloqueo activado.')
  }

  async function anadirFaceID() {
    try {
      await registrarFaceID()
      setConFaceID(true)
      setAviso('Face ID activado.')
    } catch {
      setAviso('No se ha podido activar Face ID.')
    }
  }

  async function quitar(e: React.FormEvent) {
    e.preventDefault()
    const r = await quitarBloqueo(pin)
    setPin('')
    if (r.ok) { setActivo(false); setConFaceID(false); setQuitando(false); setAviso('Bloqueo quitado.') }
    else setAviso(r.esperaSeg ? `Demasiados intentos. Espera ${r.esperaSeg} s.` : 'PIN incorrecto.')
  }

  return (
    <>
      <h3>Bloqueo</h3>
      <p className="ayuda">
        Pide Face ID o un PIN al abrir la app y al volver a ella tras un minuto fuera.
        El PIN sirve de respaldo si Face ID falla.
      </p>

      {!activo && (
        <form className="formulario" onSubmit={activar}>
          <input type="password" inputMode="numeric" autoComplete="new-password" placeholder="PIN (4 a 8 cifras)" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          <input type="password" inputMode="numeric" autoComplete="new-password" placeholder="Repite el PIN" value={repetido} onChange={(e) => setRepetido(e.target.value.replace(/\D/g, ''))} />
          <div className="acciones izquierda"><button type="submit" className="primario">Activar bloqueo</button></div>
        </form>
      )}

      {activo && !quitando && (
        <div className="acciones izquierda">
          {hayFaceID && !conFaceID && <button className="primario" onClick={anadirFaceID}>Añadir Face ID</button>}
          {conFaceID && <button onClick={() => { quitarFaceID(); setConFaceID(false); setAviso('Face ID quitado; queda el PIN.') }}>Quitar Face ID</button>}
          <button className="peligro" onClick={() => { setAviso(''); setQuitando(true) }}>Quitar bloqueo</button>
        </div>
      )}

      {activo && quitando && (
        <form className="formulario" onSubmit={quitar}>
          <input type="password" inputMode="numeric" placeholder="PIN actual" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          <div className="acciones izquierda">
            <button type="button" onClick={() => { setQuitando(false); setPin('') }}>Cancelar</button>
            <button type="submit" className="peligro">Quitar bloqueo</button>
          </div>
        </form>
      )}

      {activo && <p className="ayuda">{conFaceID ? 'Activo con Face ID y PIN.' : 'Activo con PIN.'}</p>}
      {aviso && <p className="aviso">{aviso}</p>}
    </>
  )
}
