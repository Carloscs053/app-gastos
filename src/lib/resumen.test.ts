import { describe, expect, it } from 'vitest'
import { calcularResumen, mesDe } from './resumen'
import type { Movimiento } from './db'

const mov = (importe: number, categoria: string, concepto = 'x'): Movimiento =>
  ({ fecha: '2026-12-10', concepto, importe, categoria, huella: Math.random().toString() }) as Movimiento

describe('resumen con repartos de Bizum', () => {
  it('un Bizum recibido en una categoría de gasto resta de ese gasto, no suma como ingreso', () => {
    const r = calcularResumen([
      mov(-6000, 'Restaurantes', 'CENA'),
      mov(2000, 'Restaurantes', 'BIZUM RECIBIDO'),
      mov(2000, 'Restaurantes', 'BIZUM RECIBIDO'),
      mov(150000, 'Nómina'),
    ], [])
    expect(r.gastos).toBe(2000)
    expect(r.devuelto).toBe(4000)
    expect(r.ingresos).toBe(150000)
    expect(r.porGasto).toEqual([['Restaurantes', 2000]])
  })
  it('un Bizum enviado por tu parte cuenta como gasto en su categoría', () => {
    const r = calcularResumen([mov(-2500, 'Restaurantes', 'BIZUM ENVIADO')], [])
    expect(r.gastos).toBe(2500)
    expect(r.ingresos).toBe(0)
  })
  it('los Bizum recibidos de verdad siguen siendo ingresos', () => {
    const r = calcularResumen([mov(5000, 'Bizum recibido')], [])
    expect(r.ingresos).toBe(5000)
    expect(r.gastos).toBe(0)
  })
  it('categorías propias, sin categoría y preautorizaciones', () => {
    const r = calcularResumen([
      mov(-3000, 'Pádel'), mov(1000, 'Pádel'),
      mov(-500, 'Sin categoría'), mov(700, 'Sin categoría'),
      mov(-4000, 'Preautorización'), mov(4000, 'Preautorización'),
    ], [{ nombre: 'Pádel', tipo: 'gasto' }])
    expect(r.gastos).toBe(2000 + 500) // Pádel neto 20 € + sin categoría 5 €
    expect(r.ingresos).toBe(700) // sin categoría cuenta por su signo
    expect(r.devuelto).toBe(1000)
  })
})

describe('mes en el que cuenta cada movimiento', () => {
  const en = (fecha: string, categoria: string) => mesDe({ ...mov(100000, categoria), fecha })
  it('la nómina de final de mes cuenta para el siguiente', () => {
    expect(en('2026-11-27', 'Nómina')).toBe('2026-12')
    expect(en('2026-12-30', 'Nómina')).toBe('2027-01')
  })
  it('la nómina de principio de mes y todo lo demás cuentan en su mes', () => {
    expect(en('2026-12-01', 'Nómina')).toBe('2026-12')
    expect(en('2026-12-28', 'Otros ingresos')).toBe('2026-12')
  })
})
