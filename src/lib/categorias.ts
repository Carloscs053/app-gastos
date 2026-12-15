export const CATEGORIAS_GASTO = [
  'Supermercado',
  'Restaurantes',
  'Transporte',
  'Casa',
  'Suscripciones',
  'Ocio',
  'Ropa',
  'Salud',
  'Otros gastos',
] as const

export const CATEGORIAS_INGRESO = ['Nómina', 'Bizum recibido', 'Otros ingresos'] as const

export const SIN_CATEGORIA = 'Sin categoría'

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
  if (importe > 0 && c.includes('bizum')) return 'Bizum recibido'
  return SIN_CATEGORIA
}
