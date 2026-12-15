import { describe, expect, it } from 'vitest'
import { aleatorio, cifrar, descifrar, hashPIN } from './cifrado'
import { copiaEstaCifrada, leerCopia } from './copia'

describe('cifrado de copias', () => {
  it('cifra y descifra con la misma contraseña', async () => {
    const c = await cifrar('hola', 'contraseña-larga')
    expect(c.datos).not.toContain('hola')
    expect(await descifrar(c, 'contraseña-larga')).toBe('hola')
  })

  it('falla con una contraseña incorrecta', async () => {
    const c = await cifrar('hola', 'contraseña-larga')
    await expect(descifrar(c, 'otra-contraseña')).rejects.toThrow()
  })

  it('lee copias cifradas y antiguas sin cifrar', async () => {
    const contenido = { version: 1, fecha: '2026-01-01', movimientos: [{ fecha: '2026-01-01', concepto: 'X', importe: -100, categoria: 'Ocio', origen: 'manual' }], reglas: [] }
    const cifrada = JSON.stringify(await cifrar(JSON.stringify(contenido), 'contraseña-larga'))
    expect(copiaEstaCifrada(cifrada)).toBe(true)
    await expect(leerCopia(cifrada)).rejects.toThrow('falta-contrasena')
    await expect(leerCopia(cifrada, 'mala-contraseña')).rejects.toThrow('Contraseña incorrecta.')
    expect((await leerCopia(cifrada, 'contraseña-larga')).movimientos).toHaveLength(1)
    expect((await leerCopia(JSON.stringify(contenido))).movimientos).toHaveLength(1)
  })
})

describe('PIN', () => {
  it('el hash depende de la sal y no contiene el PIN', async () => {
    const sal = aleatorio(16)
    const h = await hashPIN('1234', sal)
    expect(h).toBe(await hashPIN('1234', sal))
    expect(h).not.toBe(await hashPIN('1234', aleatorio(16)))
    expect(h).not.toBe(await hashPIN('1235', sal))
  })
})
