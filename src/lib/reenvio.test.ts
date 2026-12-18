import { describe, expect, it } from 'vitest'
import { reenviar } from '../../supabase/functions/enable-banking/index'
import { esURLFuncion } from './banco'

const O = 'https://carloscs053.github.io'
const BASE = 'https://abc123.supabase.co/functions/v1/enable-banking'
const eco: typeof fetch = async (u, o) =>
  new Response(JSON.stringify({ u, m: o?.method, h: o?.headers }), { headers: { 'Content-Type': 'application/json' } })

describe('función de reenvío', () => {
  it('rechaza otros orígenes y rutas no usadas', async () => {
    expect((await reenviar(new Request(BASE + '/aspsps'), eco)).status).toBe(403)
    expect((await reenviar(new Request(BASE + '/application', { headers: { Origin: O } }), eco)).status).toBe(404)
  })
  it('responde al preflight', async () => {
    const r = await reenviar(new Request(BASE + '/sessions', { method: 'OPTIONS', headers: { Origin: O } }), eco)
    expect(r.status).toBe(204)
    expect(r.headers.get('Access-Control-Allow-Headers')).toContain('x-eb-authorization')
  })
  it('reenvía a Enable Banking con la firma como Authorization', async () => {
    for (const base of [BASE, 'http://localhost/enable-banking']) {
      const r = await reenviar(new Request(base + '/accounts/a-1/transactions?date_from=2026-01-01', {
        headers: { Origin: O, 'x-eb-authorization': 'Bearer firma', Authorization: 'Bearer supabase' },
      }), eco)
      const d = await r.json()
      expect(d.u).toBe('https://api.enablebanking.com/accounts/a-1/transactions?date_from=2026-01-01')
      expect(d.h.Authorization).toBe('Bearer firma')
      expect(r.headers.get('Access-Control-Allow-Origin')).toBe(O)
    }
  })
  it('valida la URL de la función', () => {
    expect(esURLFuncion(BASE)).toBe(true)
    expect(esURLFuncion('https://abc123.functions.supabase.co/enable-banking')).toBe(true)
    expect(esURLFuncion('https://app.workers.dev')).toBe(false)
  })
})
