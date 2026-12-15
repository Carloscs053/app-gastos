import { describe, expect, it } from 'vitest'
import { estadoPermiso, generarToken, huellaBanco } from './banco'
// @ts-expect-error: el worker es JavaScript plano, sin tipos
import { crearJWT, igualSeguro, normalizar } from '../../worker/worker.js'

const DIA = 86400_000
const base = { servidor: 'https://x.workers.dev', token: 't', sesion: 's' }

describe('recordatorio del permiso', () => {
  const ahora = Date.UTC(2026, 11, 15)
  const en = (dias: number) => new Date(ahora + dias * DIA + 3600_000).toISOString()
  it('sin conectar', () => expect(estadoPermiso(null).tipo).toBe('sin-conectar'))
  it('lejos de caducar', () => expect(estadoPermiso({ ...base, validoHasta: en(100) }, ahora)).toEqual({ tipo: 'ok', dias: 100 }))
  it('avisa 14 días antes', () => expect(estadoPermiso({ ...base, validoHasta: en(14) }, ahora)).toEqual({ tipo: 'pronto', dias: 14 }))
  it('caducado', () => expect(estadoPermiso({ ...base, validoHasta: en(-1) }, ahora).tipo).toBe('caducado'))
})

describe('servidor', () => {
  it('normaliza cargos y abonos', () => {
    expect(normalizar({
      booking_date: '2026-12-14', transaction_amount: { amount: '23.45', currency: 'EUR' },
      credit_debit_indicator: 'DBIT', remittance_information: ['MERCADONA', ' Compra '], entry_reference: 'R1',
    })).toEqual({ fecha: '2026-12-14', concepto: 'MERCADONA Compra', importe: -2345, referencia: 'R1' })
    expect(normalizar({
      value_date: '2026-12-13', transaction_amount: { amount: '1500' }, credit_debit_indicator: 'CRDT',
      debtor: { name: 'EMPRESA' },
    })).toEqual({ fecha: '2026-12-13', concepto: 'EMPRESA', importe: 150000, referencia: null })
    expect(normalizar({ transaction_amount: { amount: '1' } })).toBeNull()
  })

  it('compara el token sin atajos', () => {
    expect(igualSeguro('abc', 'abc')).toBe(true)
    expect(igualSeguro('abc', 'abd')).toBe(false)
    expect(igualSeguro('abc', 'abcd')).toBe(false)
    expect(igualSeguro(undefined, 'abc')).toBe(false)
  })

  it('firma un JWT RS256 válido para Enable Banking', async () => {
    const par = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true, ['sign', 'verify'],
    )
    const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', par.privateKey))
    const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der)).match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----`
    const jwt: string = await crearJWT('app-123', pem, 1_000_000)
    const [h, c, f] = jwt.split('.')
    const dec = (s: string) => JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/')))
    expect(dec(h)).toEqual({ typ: 'JWT', alg: 'RS256', kid: 'app-123' })
    expect(dec(c)).toEqual({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: 1_000_000, exp: 1_003_600 })
    const firma = Uint8Array.from(atob(f.replace(/-/g, '+').replace(/_/g, '/') + '=='.slice((f.length + 2) % 4 || 2)), (x) => x.charCodeAt(0))
    expect(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', par.publicKey, firma, new TextEncoder().encode(`${h}.${c}`))).toBe(true)
  })
})

describe('app', () => {
  it('genera tokens largos y distintos', () => {
    const a = generarToken()
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(a).not.toBe(generarToken())
  })
  it('usa la referencia del banco para no duplicar', () => {
    expect(huellaBanco({ fecha: '2026-12-01', concepto: 'X', importe: -1, referencia: 'R9' }, 1)).toBe('eb|R9')
  })
})
