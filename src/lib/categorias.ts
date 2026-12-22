export const CATEGORIAS_GASTO = [
  'Supermercado',
  'Restaurantes',
  'Transporte',
  'Casa',
  'Suscripciones',
  'Ocio',
  'Ropa',
  'Salud',
  'Seguros',
  'Efectivo',
  'Bizum enviado',
  'Otros gastos',
] as const

export const CATEGORIAS_INGRESO = ['Nómina', 'Bizum recibido', 'Otros ingresos'] as const

export const SIN_CATEGORIA = 'Sin categoría'

/**
 * Cobro provisional que el banco devuelve el mismo día (típico en gasolineras:
 * cargan 120 €, lo devuelven y luego cobran lo real). No cuenta en los totales.
 */
export const PREAUTORIZACION = 'Preautorización'

/** Reglas que vienen de serie. Las del usuario (tabla `reglas`) tienen prioridad. */
export const REGLAS_POR_DEFECTO: { texto: string; categoria: string }[] = [
  { texto: 'mercadona', categoria: 'Supermercado' },
  { texto: 'carrefour', categoria: 'Supermercado' },
  { texto: 'lidl', categoria: 'Supermercado' },
  { texto: 'dia ', categoria: 'Supermercado' },
  { texto: 'alcampo', categoria: 'Supermercado' },
  { texto: 'eroski', categoria: 'Supermercado' },
  { texto: 'netflix', categoria: 'Suscripciones' },
  { texto: 'spotify', categoria: 'Suscripciones' },
  { texto: 'amazon prime', categoria: 'Suscripciones' },
  { texto: 'repsol', categoria: 'Transporte' },
  { texto: 'cepsa', categoria: 'Transporte' },
  { texto: 'renfe', categoria: 'Transporte' },
  { texto: 'uber', categoria: 'Transporte' },
  { texto: 'cabify', categoria: 'Transporte' },
  { texto: 'petroprix', categoria: 'Transporte' },
  { texto: 'e.s. ', categoria: 'Transporte' },
  { texto: 'gasolinera', categoria: 'Transporte' },
  { texto: 'parking', categoria: 'Transporte' },
  { texto: 'restaurante', categoria: 'Restaurantes' },
  { texto: 'cafe', categoria: 'Restaurantes' },
  { texto: 'bar ', categoria: 'Restaurantes' },
  { texto: 'yelmo', categoria: 'Ocio' },
  { texto: 'gym', categoria: 'Ocio' },
  { texto: 'libreria', categoria: 'Ocio' },
  { texto: 'loteria', categoria: 'Ocio' },
  { texto: 'anthropic', categoria: 'Suscripciones' },
  { texto: 'mutua', categoria: 'Seguros' },
  { texto: 'seguro', categoria: 'Seguros' },
  { texto: 'reint.cajero', categoria: 'Efectivo' },
  { texto: 'cajero', categoria: 'Efectivo' },
  { texto: 'farmacia', categoria: 'Salud' },
  { texto: 'nomina', categoria: 'Nómina' },
  { texto: 'nómina', categoria: 'Nómina' },
]

export function categorizar(
  concepto: string,
  importe: number,
  reglasUsuario: { texto: string; categoria: string }[],
): string {
  const c = concepto.toLowerCase()
  for (const r of [...reglasUsuario, ...REGLAS_POR_DEFECTO]) {
    if (r.texto && c.includes(r.texto.toLowerCase())) return r.categoria
  }
  // Los Bizum no se categorizan solos: muchos son repartos de cenas, y la app te pregunta
  // si es un ingreso de verdad o la devolución de parte de un gasto.
  void importe
  return SIN_CATEGORIA
}

const normalizarNombre = (s: string) => s.trim().replace(/\s+/g, ' ')

/** Todas las categorías de serie, para evitar duplicados al crear una propia. */
export const CATEGORIAS_DE_SERIE: readonly string[] = [
  ...CATEGORIAS_GASTO, ...CATEGORIAS_INGRESO, SIN_CATEGORIA, PREAUTORIZACION,
]

/**
 * Valida el nombre de una categoría nueva. Devuelve el nombre limpio (con la primera
 * letra en mayúscula) o lanza un error explicando el problema.
 */
export function validarNombreCategoria(nombre: string, existentes: readonly string[]): string {
  const limpio = normalizarNombre(nombre)
  if (!limpio) throw new Error('Escribe un nombre.')
  if (limpio.length > 30) throw new Error('Máximo 30 caracteres.')
  const final = limpio.charAt(0).toUpperCase() + limpio.slice(1)
  const igual = [...CATEGORIAS_DE_SERIE, ...existentes].find((c) => c.toLowerCase() === final.toLowerCase())
  if (igual) throw new Error(`Ya existe “${igual}”.`)
  return final
}
