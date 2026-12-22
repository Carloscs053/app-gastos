import { describe, expect, it } from 'vitest'
import type { Movimiento } from './db'
import { colchon, comparacionEspana, mesesConDatos, disparados, dondeRecortar, historico, presupuesto, recurrentes } from './analisis'
import { PERFIL_VACIO, type Perfil } from './perfil'

let n = 0
const mov = (fecha: string, importe: number, categoria: string, concepto = 'COMPRA ' + n): Movimiento =>
  ({ fecha, concepto, importe, categoria, huella: String(n++) }) as Movimiento

// Datos inventados: 3 meses "normales" y diciembre con los restaurantes disparados.
const base: Movimiento[] = []
for (const m of ['2026-09', '2026-10', '2026-11']) {
  base.push(
    mov(`${m}-01`, 200000, 'Nómina', 'NOMINA EMPRESA'),
    mov(`${m}-03`, -23000, 'Transporte', 'PRESTAMO BANCO'),
    mov(`${m}-05`, -1299, 'Suscripciones', 'SPOTIFY'),
    mov(`${m}-10`, -20000, 'Supermercado', 'MERCADO A'),
    mov(`${m}-15`, -10000, 'Restaurantes', 'BAR B'),
  )
}
const dic = [
  mov('2026-12-01', 200000, 'Nómina', 'NOMINA EMPRESA'),
  mov('2026-12-03', -23000, 'Transporte', 'PRESTAMO BANCO'),
  mov('2026-12-05', -1299, 'Suscripciones', 'SPOTIFY'),
  mov('2026-12-08', -8000, 'Supermercado', 'MERCADO A'),
  mov('2026-12-09', -9000, 'Restaurantes', 'CENA'),
]
const todos = [...base, ...dic]
const perfil: Perfil = { ...PERFIL_VACIO }

describe('análisis de gastos', () => {
  it('detecta los gastos recurrentes y su coste anual', () => {
    const r = recurrentes(todos, '2026-12')
    const spotify = r.find((x) => x.concepto === 'SPOTIFY')!
    expect(spotify.anual).toBe(1299 * 12)
    expect(r.find((x) => x.concepto === 'PRESTAMO BANCO')).toBeTruthy()
    expect(r.find((x) => x.concepto === 'CENA')).toBeFalsy()
  })

  it('avisa cuando un gasto va camino de dispararse', () => {
    // Día 10: 90 € en restaurantes proyectan ~279 € frente a una media de 100 €.
    const d = disparados(todos, [], '2026-12', '2026-12-10')
    expect(d.map((x) => x.categoria)).toEqual(['Restaurantes'])
    // Los primeros días no avisa (poco fiable).
    expect(disparados(todos, [], '2026-12', '2026-12-03')).toEqual([])
    // Las cuotas fijas no se proyectan: el préstamo no se dispara.
    expect(d.find((x) => x.categoria === 'Transporte')).toBeFalsy()
  })

  it('reparte el presupuesto 50/30/20 y prevé el mes', () => {
    const p = presupuesto(todos, [], perfil, '2026-12', '2026-12-10')
    expect(p.ingreso).toBe(200000)
    expect(p.ingresoEstimado).toBe(true)
    expect(p.necesidades.limite).toBe(100000)
    expect(p.caprichos.limite).toBe(60000)
    expect(p.ahorro.objetivo).toBe(40000)
    expect(p.necesidades.gastado).toBe(31000)
    expect(p.caprichos.gastado).toBe(10299)
    expect(p.gastoPrevisto).toBeGreaterThan(p.necesidades.gastado + p.caprichos.gastado)
    expect(p.diasRestantes).toBe(21)
  })

  it('usa la nómina que pongas y suma los fijos que aún no han llegado', () => {
    const conFijos: Perfil = { ...perfil, ingresoMensual: 170000, fijos: [{ nombre: 'Academia', importe: 3500 }] }
    const p = presupuesto(todos, [], conFijos, '2026-12', '2026-12-10')
    const sin = presupuesto(todos, [], { ...conFijos, fijos: [] }, '2026-12', '2026-12-10')
    expect(p.ingreso).toBe(170000)
    expect(p.necesidades.previsto - sin.necesidades.previsto).toBe(3500)
    // Ya pagado con otro concepto pero el mismo importe: no se cuenta dos veces.
    const letra = presupuesto(todos, [], { ...conFijos, fijos: [{ nombre: 'Letra', importe: 23000 }] }, '2026-12', '2026-12-10')
    expect(letra.fijosPendientes).toBe(0)
    // Un fijo que ya terminó no cuenta.
    const acabado = presupuesto(todos, [], { ...conFijos, fijos: [{ nombre: 'Portátil', importe: 12000, hasta: '2026-11' }] }, '2026-12', '2026-12-10')
    expect(acabado.necesidades.previsto).toBe(sin.necesidades.previsto)
  })

  it('propone dónde recortar entre los caprichos', () => {
    const r = dondeRecortar(todos, [], perfil, '2026-12', '2026-12-10')
    expect(r[0].categoria).toBe('Restaurantes')
    expect(r[0].ahorroMensual).toBe(Math.round(r[0].mediaMensual * 0.3)) // disparado: 30 %
    expect(r.some((x) => x.categoria === 'Supermercado')).toBe(false) // es necesidad
  })

  it('calcula cuánto falta para el colchón', () => {
    const c = colchon(todos, [], { ...perfil, ahorrado: 100000 }, '2026-12')
    expect(c.objetivoMin).toBe(600000)
    expect(c.ahorroMensualMedio).toBe(200000 - 23000 - 1299 - 20000 - 10000)
    expect(c.mesesHastaMin).toBe(Math.ceil(500000 / c.ahorroMensualMedio))
  })

  it('no usa el primer mes para las medias si está a medias', () => {
    const conMedioMes = [...todos, mov('2026-08-23', -5000, 'Ocio')]
    expect(mesesConDatos(conMedioMes, '2026-12', 6)).toEqual(['2026-11', '2026-10', '2026-09'])
    expect(mesesConDatos([mov('2026-11-20', -5000, 'Ocio')], '2026-12')).toEqual([])
  })

  it('compara con la media por persona en España', () => {
    const r = comparacionEspana(todos, [], '2026-12')
    // 3.282 € por hogar al año -> 1.315 € por persona -> 109,60 € al mes.
    expect(r.find((x) => x.categoria === 'Restaurantes')).toEqual({ categoria: 'Restaurantes', tuya: 10000, espana: 10960 })
    expect(r.find((x) => x.categoria === 'Suscripciones')).toBeUndefined() // sin equivalente claro
  })

  it('compara los últimos meses', () => {
    const h = historico(todos, [], '2026-12')
    expect(h.map((x) => x.mes)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12'])
    expect(h[0].ahorro).toBe(200000 - 54299)
  })
})

describe('nómina cobrada a final de mes', () => {
  const movs = ['2026-09', '2026-10', '2026-11'].flatMap((m) => [
    mov(`${m}-03`, -50000, 'Casa', 'ALQUILER'),
    mov(`${m}-28`, 200000, 'Nómina', 'NOMINA EMPRESA'),
  ])
  it('cada nómina se compara con los gastos del mes siguiente', () => {
    expect(historico(movs, [], '2026-12')).toEqual([
      { mes: '2026-10', ingresos: 200000, gastos: 50000, ahorro: 150000 },
      { mes: '2026-11', ingresos: 200000, gastos: 50000, ahorro: 150000 },
      { mes: '2026-12', ingresos: 200000, gastos: 0, ahorro: 200000 },
    ])
  })
  it('el primer mes, sin nómina conocida, no hunde el ahorro medio', () => {
    expect(colchon(movs, [], perfil, '2026-12').ahorroMensualMedio).toBe(150000)
  })
})
