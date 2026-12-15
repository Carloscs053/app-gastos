import { describe, expect, it } from 'vitest'
import { huellas, interpretarTabla, leerCSV, preautorizaciones } from './importar'
import { aCentimos, aFechaISO } from './formato'

describe('formato', () => {
  it('lee importes en formato español e inglés', () => {
    expect(aCentimos('1.234,56')).toBe(123456)
    expect(aCentimos('-12,5 €')).toBe(-1250)
    expect(aCentimos('12.50')).toBe(1250)
    expect(aCentimos('')).toBeNull()
  })
  it('lee fechas', () => {
    expect(aFechaISO('5/3/2026')).toBe('2026-03-05')
    expect(aFechaISO('15-12-26')).toBe('2026-12-15')
    expect(aFechaISO('2026-12-15')).toBe('2026-12-15')
  })
})

describe('importar', () => {
  it('interpreta un extracto con cabecera tras líneas de título', () => {
    const csv = [
      'Movimientos de la cuenta;;;;',
      'Fecha;Fecha valor;Movimiento;Más datos;Importe;Saldo',
      '14/12/2026;14/12/2026;MERCADONA;Compra tarjeta;-23,45;1.000,00',
      '13/12/2026;13/12/2026;"NOMINA; EMPRESA";;1.500,00;1.023,45',
      'Total;;;;;',
    ].join('\n')
    const r = interpretarTabla(leerCSV(csv))
    expect(r.filas).toEqual([
      { fecha: '2026-12-14', concepto: 'MERCADONA · Compra tarjeta', importe: -2345 },
      { fecha: '2026-12-13', concepto: 'NOMINA; EMPRESA', importe: 150000 },
    ])
    expect(r.descartadas).toBe(1)
  })
  it('admite columnas de cargo y abono', () => {
    const r = interpretarTabla(leerCSV('Fecha,Concepto,Cargo,Abono\n01/12/2026,Luz,40.00,\n02/12/2026,Bizum,,10.00'))
    expect(r.filas.map((f) => f.importe)).toEqual([-4000, 1000])
  })
  it('distingue dos movimientos idénticos el mismo día', () => {
    const f = { fecha: '2026-12-01', concepto: 'Café', importe: -150 }
    const [a, b] = huellas([f, f])
    expect(a).not.toBe(b)
  })
})

describe('formato de imaginBank', () => {
  // Datos inventados con el mismo formato que exporta imaginBank.
  const csv = [
    'Concepto;Fecha;Importe;Saldo',
    'BIZUM RECIBIDO;03/01/2026;15,00EUR;1.015,00EUR',
    'COMPRA CON TARJETA;02/01/2026;-40,10EUR;1.000,00EUR',
    'DEVOLUCION COMPRA;02/01/2026;100,00EUR;1.040,10EUR',
    'GASOLINERA EJEMPLO;02/01/2026;-100,00EUR;940,10EUR',
    '',
  ].join('\n')

  it('lee importes con "EUR" pegado', () => {
    const r = interpretarTabla(leerCSV(csv))
    expect(r.filas.map((f) => f.importe)).toEqual([1500, -4010, 10000, -10000])
    expect(r.descartadas).toBe(0)
  })

  it('empareja la preautorización con su devolución', () => {
    const r = interpretarTabla(leerCSV(csv))
    expect([...preautorizaciones(r.filas)].sort()).toEqual([2, 3])
  })
})

describe('conceptos genéricos', () => {
  it('no recuerda por defecto conceptos que el banco repite', async () => {
    const { esConceptoGenerico } = await import('./reglas')
    expect(esConceptoGenerico('BIZUM ENVIADO')).toBe(true)
    expect(esConceptoGenerico('COMPRA CON TARJETA')).toBe(true)
    expect(esConceptoGenerico('TRANSFER. EN DIV.')).toBe(true)
    expect(esConceptoGenerico('MISTERCAN')).toBe(false)
  })
})

describe('categorías propias', () => {
  it('limpia el nombre y evita duplicados', async () => {
    const { validarNombreCategoria } = await import('./categorias')
    expect(validarNombreCategoria('  mascotas   y  perro ', [])).toBe('Mascotas y perro')
    expect(() => validarNombreCategoria('supermercado', [])).toThrow('Ya existe “Supermercado”.')
    expect(() => validarNombreCategoria('Gimnasio', ['gimnasio'])).toThrow()
    expect(() => validarNombreCategoria('   ', [])).toThrow()
  })
})
