import type { CategoriaPropia, Movimiento } from './db'
import { calcularResumen, ladoDe, mesDe } from './resumen'
import { PREAUTORIZACION, SIN_CATEGORIA } from './categorias'
import { esConceptoGenerico } from './reglas'
import { fijosDelMes, tipoDeGasto, type Perfil } from './perfil'
import { sumarMeses } from './formato'
import { mediaEspana } from './mediaEspana'

/**
 * Consejos y estudios calculados en el móvil, sin enviar nada fuera.
 * Todo en céntimos. "mes" es YYYY-MM; "hoy" es YYYY-MM-DD.
 */

export const diasDelMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number)
  return new Date(a, m, 0).getDate()
}

const delMes = (movs: Movimiento[], mes: string) => movs.filter((m) => mesDe(m) === mes)

/**
 * ¿Es un mes anterior a la primera nómina que conoce la app? Su nómina llegó antes de tener
 * datos, así que parecería que no ingresaste nada: no sirve para calcular el ahorro.
 */
const sinNominaConocida = (movs: Movimiento[], mes: string) => {
  const conNomina = movs.filter((m) => m.categoria === 'Nómina').map(mesDe)
  return conNomina.length > 0 && conNomina.every((m) => m > mes)
}
const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0)
const mediana = (xs: number[]) => {
  if (!xs.length) return 0
  const o = [...xs].sort((a, b) => a - b)
  const i = Math.floor(o.length / 2)
  return o.length % 2 ? o[i] : (o[i - 1] + o[i]) / 2
}

/**
 * Meses anteriores a `mes` (hasta `n`) que tienen algún movimiento, del más reciente al más antiguo.
 * El primer mes con datos se descarta si empieza después del día 5: el banco solo trae los
 * últimos 90 días, y un mes a medias falsearía las medias.
 */
export function mesesConDatos(movs: Movimiento[], mes: string, n = 3): string[] {
  const hay = new Set(movs.map((m) => m.fecha.slice(0, 7)))
  const primera = movs.reduce((min, m) => (m.fecha < min ? m.fecha : min), '9999-12-31')
  if (Number(primera.slice(8, 10)) > 5) hay.delete(primera.slice(0, 7))
  const out: string[] = []
  for (let i = 1; i <= 24 && out.length < n; i++) {
    const m = sumarMeses(mes, -i)
    if (hay.has(m)) out.push(m)
  }
  return out
}

// ---------- Gastos recurrentes (suscripciones, cuotas…) ----------

export interface Recurrente { concepto: string; importe: number; meses: number; anual: number; categoria: string }

const claveConcepto = (c: string) =>
  c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
    .split(' ').slice(0, 3).join(' ')

/** Mismo concepto en 2 o más meses distintos de los últimos 4, con importes parecidos (±20 %). */
export function recurrentes(movs: Movimiento[], mes: string): Recurrente[] {
  const desde = sumarMeses(mes, -3)
  const grupos = new Map<string, Movimiento[]>()
  for (const m of movs) {
    const mm = m.fecha.slice(0, 7)
    if (m.importe >= 0 || mm < desde || mm > mes || m.categoria === PREAUTORIZACION) continue
    if (esConceptoGenerico(m.concepto)) continue
    const k = claveConcepto(m.concepto)
    if (!k) continue
    grupos.set(k, [...(grupos.get(k) ?? []), m])
  }
  const out: Recurrente[] = []
  for (const g of grupos.values()) {
    const porMes = new Map<string, number>()
    for (const m of g) porMes.set(m.fecha.slice(0, 7), (porMes.get(m.fecha.slice(0, 7)) ?? 0) - m.importe)
    if (porMes.size < 2) continue
    const importes = [...porMes.values()]
    const med = mediana(importes)
    if (importes.some((x) => Math.abs(x - med) > med * 0.2)) continue
    out.push({ concepto: g[0].concepto, importe: Math.round(med), meses: porMes.size, anual: Math.round(med * 12), categoria: g[0].categoria })
  }
  return out.sort((a, b) => b.anual - a.anual)
}

// ---------- Tendencias y gastos que se disparan ----------

export interface Tendencia { categoria: string; actual: number; mediaAnterior: number; cambio: number /* 0.3 = +30 % */ }

/** Gasto neto por categoría (solo categorías de gasto). */
function gastoPorCategoria(movs: Movimiento[], propias: CategoriaPropia[]) {
  const r = new Map<string, number>()
  for (const m of movs) {
    if (m.categoria === PREAUTORIZACION || m.categoria === SIN_CATEGORIA) continue
    if (ladoDe(m, propias) !== 'gasto') continue
    r.set(m.categoria, (r.get(m.categoria) ?? 0) - m.importe)
  }
  return r
}

/**
 * Gasto por categoría hasta hoy y previsto a final de mes: lo variable se proyecta con el
 * ritmo diario; lo recurrente (cuotas, suscripciones) no, porque se paga una vez al mes.
 */
function gastoProyectado(movs: Movimiento[], propias: CategoriaPropia[], mes: string, hoy: string) {
  const claves = new Set(recurrentes(movs, mes).map((r) => claveConcepto(r.concepto)))
  const f = factorProyeccion(mes, hoy)
  const out = new Map<string, { gastado: number; previsto: number }>()
  for (const m of delMes(movs, mes)) {
    if (m.categoria === PREAUTORIZACION || m.categoria === SIN_CATEGORIA) continue
    if (ladoDe(m, propias) !== 'gasto') continue
    const v = -m.importe
    const fijo = m.importe < 0 && claves.has(claveConcepto(m.concepto))
    const e = out.get(m.categoria) ?? { gastado: 0, previsto: 0 }
    e.gastado += v
    e.previsto += fijo ? v : v * f
    out.set(m.categoria, e)
  }
  for (const e of out.values()) e.previsto = Math.round(e.previsto)
  return out
}

/** Proyecta lo gastado hasta hoy al mes completo (solo si `mes` es el mes en curso). */
export function factorProyeccion(mes: string, hoy: string) {
  if (!hoy.startsWith(mes)) return 1
  const dia = Number(hoy.slice(8, 10))
  return diasDelMes(mes) / Math.max(dia, 1)
}

export function tendencias(movs: Movimiento[], propias: CategoriaPropia[], mes: string, hoy: string): Tendencia[] {
  const anteriores = mesesConDatos(movs, mes)
  if (!anteriores.length) return []
  const previos = anteriores.map((m) => gastoPorCategoria(delMes(movs, m), propias))
  const actual = gastoProyectado(movs, propias, mes, hoy)
  const cats = new Set([...actual.keys(), ...previos.flatMap((p) => [...p.keys()])])
  const out: Tendencia[] = []
  for (const c of cats) {
    const mediaAnt = media(previos.map((p) => Math.max(p.get(c) ?? 0, 0)))
    const proyectado = Math.max(actual.get(c)?.previsto ?? 0, 0)
    out.push({ categoria: c, actual: proyectado, mediaAnterior: Math.round(mediaAnt), cambio: mediaAnt ? proyectado / mediaAnt - 1 : 0 })
  }
  return out.sort((a, b) => b.actual - b.mediaAnterior - (a.actual - a.mediaAnterior))
}

/** Un gasto se dispara si va camino de superar su media en un 30 % y en más de 20 €. */
export const UMBRAL_DISPARADO = { porcentaje: 0.3, minimo: 2000 }

export function disparados(movs: Movimiento[], propias: CategoriaPropia[], mes: string, hoy: string): Tendencia[] {
  // A principio de mes la proyección es poco fiable: se espera a tener una semana.
  if (hoy.startsWith(mes) && Number(hoy.slice(8, 10)) < 7) return []
  return tendencias(movs, propias, mes, hoy).filter(
    (t) => t.mediaAnterior > 0 && t.cambio > UMBRAL_DISPARADO.porcentaje && t.actual - t.mediaAnterior > UMBRAL_DISPARADO.minimo,
  )
}

// ---------- Presupuesto 50/30/20 y previsión del mes ----------

export interface Presupuesto {
  ingreso: number
  ingresoEstimado: boolean // true si no lo has puesto tú y se ha calculado
  necesidades: { limite: number; gastado: number; previsto: number }
  caprichos: { limite: number; gastado: number; previsto: number }
  ahorro: { objetivo: number; previsto: number }
  gastoPrevisto: number
  fijosPendientes: number // fijos que pusiste y aún no han llegado este mes
  diasRestantes: number
}

export function ingresoDeReferencia(movs: Movimiento[], propias: CategoriaPropia[], perfil: Perfil, mes: string) {
  if (perfil.ingresoMensual) return { ingreso: perfil.ingresoMensual, estimado: false }
  const meses = [mes, ...mesesConDatos(movs, mes)]
  const ingresos = meses.map((m) => calcularResumen(delMes(movs, m), propias).ingresos).filter((x) => x > 0)
  return { ingreso: Math.round(mediana(ingresos)), estimado: true }
}

export function presupuesto(movs: Movimiento[], propias: CategoriaPropia[], perfil: Perfil, mes: string, hoy: string): Presupuesto {
  const { ingreso, estimado } = ingresoDeReferencia(movs, propias, perfil, mes)
  const delMesActual = delMes(movs, mes)
  const porCat = gastoProyectado(movs, propias, mes, hoy)
  const f = factorProyeccion(mes, hoy)
  // Lo sin categoría cuenta como capricho hasta que lo categorices.
  const sinCat = delMesActual.filter((m) => m.categoria === SIN_CATEGORIA && m.importe < 0).reduce((s, m) => s - m.importe, 0)

  let nG = 0, nP = 0, cG = sinCat, cP = Math.round(sinCat * f)
  for (const [cat, t] of porCat) {
    if (tipoDeGasto(cat, perfil) === 'necesidad') { nG += t.gastado; nP += t.previsto } else { cG += t.gastado; cP += t.previsto }
  }
  // Gastos fijos que pusiste y que aún no han aparecido este mes (se suman a necesidades).
  // Se dan por pagados si coincide el nombre o, como el banco a menudo usa otro concepto, si hay
  // un cargo que se repite cada mes con ese importe (±5 %). Una compra suelta igual no cuenta.
  const claves = new Set(recurrentes(movs, mes).map((r) => claveConcepto(r.concepto)))
  const pagado = (fx: { nombre: string; importe: number }) => delMesActual.some((m) => m.importe < 0 && (
    m.concepto.toLowerCase().includes(fx.nombre.toLowerCase()) ||
    (claves.has(claveConcepto(m.concepto)) && Math.abs(-m.importe - fx.importe) <= fx.importe * 0.05)
  ))
  const fijosPendientes = fijosDelMes(perfil, mes)
    .filter((fx) => !pagado(fx))
    .reduce((s, fx) => s + fx.importe, 0)
  const pendientes = hoy.startsWith(mes) ? fijosPendientes : 0
  nP += pendientes

  const gastoPrevisto = nP + cP
  return {
    ingreso,
    ingresoEstimado: estimado,
    necesidades: { limite: Math.round(ingreso * 0.5), gastado: nG, previsto: nP },
    caprichos: { limite: Math.round(ingreso * 0.3), gastado: cG, previsto: cP },
    ahorro: { objetivo: Math.round(ingreso * 0.2), previsto: ingreso - gastoPrevisto },
    gastoPrevisto,
    fijosPendientes: pendientes,
    diasRestantes: hoy.startsWith(mes) ? diasDelMes(mes) - Number(hoy.slice(8, 10)) : 0,
  }
}

// ---------- Dónde recortar ----------

export interface Recorte { categoria: string; mediaMensual: number; ahorroMensual: number; motivo: string }

/** Caprichos ordenados por lo que más pesan; propone recortar un 20 % (un 30 % si se han disparado). */
export function dondeRecortar(movs: Movimiento[], propias: CategoriaPropia[], perfil: Perfil, mes: string, hoy: string): Recorte[] {
  const t = tendencias(movs, propias, mes, hoy)
  const disp = new Set(disparados(movs, propias, mes, hoy).map((d) => d.categoria))
  const base = t.length
    ? t.map((x) => ({ categoria: x.categoria, media: x.mediaAnterior ? (x.mediaAnterior + x.actual) / 2 : x.actual }))
    : [...gastoProyectado(movs, propias, mes, hoy)].map(([categoria, v]) => ({ categoria, media: v.previsto }))
  return base
    .filter((x) => tipoDeGasto(x.categoria, perfil) === 'capricho' && x.media >= 1000)
    .sort((a, b) => b.media - a.media)
    .slice(0, 4)
    .map((x) => {
      const pct = disp.has(x.categoria) ? 0.3 : 0.2
      return {
        categoria: x.categoria,
        mediaMensual: Math.round(x.media),
        ahorroMensual: Math.round(x.media * pct),
        motivo: disp.has(x.categoria) ? 'Este mes se está disparando.' : 'Es de tus caprichos que más pesan.',
      }
    })
}

// ---------- Colchón y previsión anual ----------

export interface Colchon {
  objetivoMin: number
  objetivoMax: number
  ahorrado: number
  ahorroMensualMedio: number
  mesesHastaMin: number | null // null si con el ritmo actual no se llega
  mesesHastaMax: number | null
}

export function colchon(movs: Movimiento[], propias: CategoriaPropia[], perfil: Perfil, mes: string): Colchon {
  const { ingreso } = ingresoDeReferencia(movs, propias, perfil, mes)
  const meses = mesesConDatos(movs, mes).filter((m) => !sinNominaConocida(movs, m))
  const ahorros = meses.map((m) => { const r = calcularResumen(delMes(movs, m), propias); return r.ingresos - r.gastos })
  const ahorroMedio = Math.round(media(ahorros))
  const ahorrado = perfil.ahorrado ?? 0
  const faltan = (obj: number) => (ahorrado >= obj ? 0 : ahorroMedio > 0 ? Math.ceil((obj - ahorrado) / ahorroMedio) : null)
  return {
    objetivoMin: ingreso * perfil.colchonMin,
    objetivoMax: ingreso * perfil.colchonMax,
    ahorrado,
    ahorroMensualMedio: ahorroMedio,
    mesesHastaMin: faltan(ingreso * perfil.colchonMin),
    mesesHastaMax: faltan(ingreso * perfil.colchonMax),
  }
}

// ---------- Comparar meses ----------

export interface FilaMes { mes: string; ingresos: number; gastos: number; ahorro: number }

export function historico(movs: Movimiento[], propias: CategoriaPropia[], mes: string, n = 6): FilaMes[] {
  const out: FilaMes[] = []
  for (let i = n - 1; i >= 0; i--) {
    const m = sumarMeses(mes, -i)
    if (sinNominaConocida(movs, m)) continue
    const r = calcularResumen(delMes(movs, m), propias)
    if (r.ingresos || r.gastos) out.push({ mes: m, ingresos: r.ingresos, gastos: r.gastos, ahorro: r.ingresos - r.gastos })
  }
  return out
}

// ---------- Comparación con España ----------

export interface Comparacion { categoria: string; tuya: number; espana: number }

/** Tu gasto medio mensual (meses completos anteriores) frente a la media por persona del INE. */
export function comparacionEspana(movs: Movimiento[], propias: CategoriaPropia[], mes: string): Comparacion[] {
  const previos = mesesConDatos(movs, mes).map((m) => gastoPorCategoria(delMes(movs, m), propias))
  if (!previos.length) return []
  const cats = new Set(previos.flatMap((p) => [...p.keys()]))
  return [...cats]
    .map((c) => ({ categoria: c, tuya: Math.round(media(previos.map((p) => Math.max(p.get(c) ?? 0, 0)))), espana: mediaEspana(c) }))
    .filter((x): x is Comparacion => x.espana !== null && x.tuya > 0)
    .sort((a, b) => b.tuya - b.espana - (a.tuya - a.espana))
}
