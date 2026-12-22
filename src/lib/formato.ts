const opciones = { style: 'currency', currency: 'EUR', useGrouping: 'always' } as const
const fmt = new Intl.NumberFormat('es-ES', opciones)
const fmtRedondo = new Intl.NumberFormat('es-ES', { ...opciones, maximumFractionDigits: 0 })

export const euros = (centimos: number) => fmt.format(centimos / 100)

/** Sin céntimos, para medias y previsiones, donde no aportan nada. */
export const eurosRedondos = (centimos: number) => fmtRedondo.format(Math.round(centimos / 100))

/** El banco escribe TODO EN MAYÚSCULAS: se muestra como "Todo en Mayúsculas". Solo cambia lo que se ve. */
export const conceptoLegible = (c: string) =>
  c !== c.toUpperCase() ? c : c.toLowerCase().replace(/(^|[\s./*-])(\p{L})/gu, (_, sep: string, l: string) => sep + l.toUpperCase())
    .replace(/ (De|Del|La|El|Los|Las|Y|En|A)(?= )/g, (m) => m.toLowerCase())

/** Convierte "1.234,56", "-12,5", "12.50" o "−3,00 €" a céntimos. Devuelve null si no es un número. */
export function aCentimos(texto: string): number | null {
  // Quita moneda y espacios: "28,00EUR", "-3,00 €"...
  let t = texto.replace(/EUR|€|\s/gi, '').replace('\u2212', '-')
  if (!t) return null
  const coma = t.lastIndexOf(',')
  const punto = t.lastIndexOf('.')
  if (coma > punto) t = t.replace(/\./g, '').replace(',', '.') // formato español
  else t = t.replace(/,/g, '') // formato inglés
  const n = Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) : null
}

/** Convierte "15/12/2026", "15-12-26" o "2026-12-15" a "2026-12-15". */
export function aFechaISO(texto: string): string | null {
  const t = texto.trim()
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/)
  if (!m) return null
  const anio = m[3].length === 2 ? `20${m[3]}` : m[3]
  return `${anio}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
}

export const hoyISO = () => new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD en hora local

export const mesActual = () => hoyISO().slice(0, 7)

export function nombreMes(yyyyMm: string) {
  const [a, m] = yyyyMm.split('-').map(Number)
  const s = new Date(a, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function sumarMeses(yyyyMm: string, n: number) {
  const [a, m] = yyyyMm.split('-').map(Number)
  const d = new Date(a, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
