import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO, PREAUTORIZACION } from './categorias'
import type { CategoriaPropia, Movimiento } from './db'
import { sumarMeses } from './formato'

export type TipoCategoria = 'gasto' | 'ingreso'

/** ¿La categoría es de gasto o de ingreso? null si no es de ninguno (p. ej. "Sin categoría"). */
export function tipoDeCategoria(nombre: string, propias: CategoriaPropia[]): TipoCategoria | null {
  if ((CATEGORIAS_GASTO as readonly string[]).includes(nombre)) return 'gasto'
  if ((CATEGORIAS_INGRESO as readonly string[]).includes(nombre)) return 'ingreso'
  return propias.find((c) => c.nombre === nombre)?.tipo ?? null
}

/**
 * Un movimiento cuenta según su CATEGORÍA, no según su signo:
 * - Un Bizum recibido en "Restaurantes" no es un ingreso: es la parte de la cena que
 *   te devuelven, y se resta del gasto en Restaurantes.
 * - Un cargo en una categoría de ingreso (p. ej. devolver parte de la nómina) resta del ingreso.
 * Lo que no tiene categoría de gasto ni de ingreso cuenta por su signo.
 */
export function ladoDe(m: Movimiento, propias: CategoriaPropia[]): TipoCategoria {
  return tipoDeCategoria(m.categoria, propias) ?? (m.importe > 0 ? 'ingreso' : 'gasto')
}

/** Desde este día, la nómina se entiende cobrada "a final de mes". */
export const DIA_NOMINA_SIGUIENTE = 20

/**
 * Mes (YYYY-MM) en el que cuenta un movimiento. Es el de su fecha, salvo la nómina cobrada
 * a final de mes: es la que se gasta el mes siguiente, así que cuenta para ese.
 */
export function mesDe(m: Movimiento): string {
  const mes = m.fecha.slice(0, 7)
  return m.categoria === 'Nómina' && Number(m.fecha.slice(8, 10)) >= DIA_NOMINA_SIGUIENTE ? sumarMeses(mes, 1) : mes
}

export interface Resumen {
  ingresos: number // céntimos, neto
  gastos: number // céntimos, neto (ya descontado lo que te han devuelto)
  devuelto: number // céntimos que te han devuelto de gastos (Bizum de cenas, etc.)
  porGasto: [string, number][] // neto por categoría, solo las que quedan en positivo
  porIngreso: [string, number][]
}

export function calcularResumen(movs: Movimiento[], propias: CategoriaPropia[]): Resumen {
  const gasto = new Map<string, number>()
  const ingreso = new Map<string, number>()
  let devuelto = 0
  for (const m of movs) {
    if (m.categoria === PREAUTORIZACION) continue
    if (ladoDe(m, propias) === 'gasto') {
      gasto.set(m.categoria, (gasto.get(m.categoria) ?? 0) - m.importe)
      if (m.importe > 0) devuelto += m.importe
    } else {
      ingreso.set(m.categoria, (ingreso.get(m.categoria) ?? 0) + m.importe)
    }
  }
  const ranking = (mapa: Map<string, number>) =>
    [...mapa].filter(([, t]) => t > 0).sort((a, b) => b[1] - a[1])
  const suma = (mapa: Map<string, number>) => [...mapa.values()].reduce((s, t) => s + t, 0)
  return {
    ingresos: suma(ingreso),
    gastos: suma(gasto),
    devuelto,
    porGasto: ranking(gasto),
    porIngreso: ranking(ingreso),
  }
}
