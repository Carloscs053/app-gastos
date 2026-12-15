/**
 * Cifrado con la Web Crypto API del navegador (no hay librerías ni servidor).
 * - Las copias de seguridad se cifran con AES-GCM y una clave derivada de tu contraseña (PBKDF2).
 * - El PIN de bloqueo se guarda solo como hash PBKDF2 con sal, nunca en claro.
 */

const ITERACIONES = 310_000 // recomendación OWASP para PBKDF2-SHA256
const enc = new TextEncoder()
const dec = new TextDecoder()

export const aBase64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))))

export const deBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export const aleatorio = (n: number) => crypto.getRandomValues(new Uint8Array(n))

async function claveBase(secreto: string) {
  return crypto.subtle.importKey('raw', enc.encode(secreto), 'PBKDF2', false, ['deriveBits', 'deriveKey'])
}

async function claveAES(contrasena: string, sal: Uint8Array) {
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: sal as BufferSource, iterations: ITERACIONES, hash: 'SHA-256' },
    await claveBase(contrasena),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/** Formato del archivo de copia cifrada. */
export interface CopiaCifrada {
  formato: 'app-gastos-cifrado'
  version: 1
  sal: string
  iv: string
  datos: string
}

export const esCopiaCifrada = (x: unknown): x is CopiaCifrada =>
  typeof x === 'object' && x !== null && (x as CopiaCifrada).formato === 'app-gastos-cifrado'

export async function cifrar(texto: string, contrasena: string): Promise<CopiaCifrada> {
  const sal = aleatorio(16)
  const iv = aleatorio(12)
  const clave = await claveAES(contrasena, sal)
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, clave, enc.encode(texto))
  return { formato: 'app-gastos-cifrado', version: 1, sal: aBase64(sal), iv: aBase64(iv), datos: aBase64(datos) }
}

/** Lanza un error si la contraseña no es correcta (AES-GCM detecta la manipulación). */
export async function descifrar(copia: CopiaCifrada, contrasena: string): Promise<string> {
  const clave = await claveAES(contrasena, deBase64(copia.sal))
  const datos = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: deBase64(copia.iv) as BufferSource },
    clave,
    deBase64(copia.datos) as BufferSource,
  )
  return dec.decode(datos)
}

export async function hashPIN(pin: string, sal: Uint8Array): Promise<string> {
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: sal as BufferSource, iterations: ITERACIONES, hash: 'SHA-256' },
    await claveBase(pin),
    256,
  )
  return aBase64(bits)
}
