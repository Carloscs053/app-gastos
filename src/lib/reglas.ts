import { db } from './db'
import { PREAUTORIZACION, SIN_CATEGORIA } from './categorias'

/**
 * Conceptos que el banco usa para muchos movimientos distintos.
 * Recordar una categoría para ellos casi siempre sería un error, así que
 * por defecto no se recuerda (el usuario puede marcarlo igualmente).
 */
const GENERICOS = ['bizum', 'compra con tarjeta', 'transfer', 'devolucion compra', 'recibo', 'pago movil']

export const esConceptoGenerico = (concepto: string) => {
  const c = concepto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  return GENERICOS.some((g) => c.includes(g))
}

export const textoRegla = (concepto: string) => concepto.trim().toLowerCase()

/** Movimientos (sin contar preautorizaciones) cuyo concepto contiene `texto`. */
export const conMismoConcepto = (texto: string) =>
  db.movimientos.filter((m) => m.categoria !== PREAUTORIZACION && m.concepto.toLowerCase().includes(texto))

/**
 * Guarda (o actualiza) la regla "concepto → categoría" y la aplica a los movimientos
 * con ese concepto. Con `soloSinCategoria`, no toca los que ya tenían una categoría.
 * Devuelve cuántos movimientos ha cambiado.
 */
export async function recordarCategoria(
  concepto: string,
  categoria: string,
  { soloSinCategoria }: { soloSinCategoria: boolean },
): Promise<number> {
  const texto = textoRegla(concepto)
  if (!texto) return 0
  return db.transaction('rw', db.reglas, db.movimientos, async () => {
    const existente = await db.reglas.where('texto').equals(texto).first()
    if (existente) await db.reglas.update(existente.id!, { categoria })
    else await db.reglas.add({ texto, categoria })

    return conMismoConcepto(texto)
      .filter((m) => m.categoria !== categoria && (!soloSinCategoria || m.categoria === SIN_CATEGORIA))
      .modify({ categoria })
  })
}
