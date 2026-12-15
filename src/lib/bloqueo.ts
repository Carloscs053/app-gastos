import { aBase64, aleatorio, deBase64, hashPIN } from './cifrado'

/**
 * Bloqueo de la app con PIN y, opcionalmente, Face ID (passkey del iPhone).
 *
 * Importante: es una barrera para quien coja tu móvil desbloqueado. Los datos siguen
 * guardados en el almacenamiento de la app en tu iPhone; el bloqueo impide verlos desde la app.
 *
 * Face ID usa WebAuthn: el iPhone solo devuelve la credencial tras reconocer tu cara.
 * No hay servidor, así que no se verifica la firma; basta con que iOS confirme que eres tú.
 */

const CLAVE = 'app-gastos-bloqueo'
const MAX_INTENTOS = 5
const ESPERA_MS = 60_000
/** Tiempo en segundo plano tras el que se vuelve a pedir desbloqueo. */
export const BLOQUEO_TRAS_MS = 60_000

interface Config {
  pinHash: string
  pinSal: string
  credId?: string
  fallos?: number
  esperaHasta?: number
}

const leer = (): Config | null => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? 'null')
  } catch {
    return null
  }
}
const guardar = (c: Config | null) =>
  c ? localStorage.setItem(CLAVE, JSON.stringify(c)) : localStorage.removeItem(CLAVE)

export const bloqueoActivo = () => leer() !== null
export const faceIDActivo = () => !!leer()?.credId
export const faceIDDisponible = async () =>
  !!window.PublicKeyCredential &&
  (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false))

export const pinValido = (pin: string) => /^\d{4,8}$/.test(pin)

export async function activarBloqueo(pin: string) {
  if (!pinValido(pin)) throw new Error('El PIN debe tener entre 4 y 8 cifras.')
  const sal = aleatorio(16)
  guardar({ pinHash: await hashPIN(pin, sal), pinSal: aBase64(sal) })
}

/** Devuelve true si el PIN es correcto. Tras 5 fallos seguidos hay que esperar 1 minuto. */
export async function comprobarPIN(pin: string): Promise<{ ok: boolean; esperaSeg?: number }> {
  const c = leer()
  if (!c) return { ok: true }
  if (c.esperaHasta && Date.now() < c.esperaHasta) {
    return { ok: false, esperaSeg: Math.ceil((c.esperaHasta - Date.now()) / 1000) }
  }
  const ok = (await hashPIN(pin, deBase64(c.pinSal))) === c.pinHash
  if (ok) {
    guardar({ ...c, fallos: 0, esperaHasta: undefined })
    return { ok }
  }
  const fallos = (c.fallos ?? 0) + 1
  const bloquear = fallos >= MAX_INTENTOS
  guardar({ ...c, fallos: bloquear ? 0 : fallos, esperaHasta: bloquear ? Date.now() + ESPERA_MS : undefined })
  return { ok, esperaSeg: bloquear ? ESPERA_MS / 1000 : undefined }
}

export async function quitarBloqueo(pin: string) {
  const r = await comprobarPIN(pin)
  if (r.ok) guardar(null)
  return r
}

export async function registrarFaceID() {
  const c = leer()
  if (!c) throw new Error('Activa primero el PIN.')
  const cred = (await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Mis gastos' },
      user: { id: aleatorio(16), name: 'Mis gastos', displayName: 'Mis gastos' },
      challenge: aleatorio(32),
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!cred) throw new Error('No se ha creado la passkey.')
  guardar({ ...c, credId: aBase64(cred.rawId) })
}

export function quitarFaceID() {
  const c = leer()
  if (c) guardar({ ...c, credId: undefined })
}

/** Pide Face ID. Devuelve true si iOS confirma que eres tú. */
export async function desbloquearConFaceID(): Promise<boolean> {
  const c = leer()
  if (!c?.credId) return false
  try {
    const r = await navigator.credentials.get({
      publicKey: {
        challenge: aleatorio(32),
        allowCredentials: [{ type: 'public-key', id: deBase64(c.credId) as BufferSource }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })
    return r !== null
  } catch {
    return false
  }
}
