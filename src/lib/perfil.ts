/**
 * Tus objetivos y datos económicos, para los consejos. Se guardan SOLO en este iPhone
 * (y en tus copias de seguridad cifradas). Nunca en el repositorio.
 */

export type TipoGasto = 'necesidad' | 'capricho'

export interface GastoFijo {
  nombre: string
  importe: number // céntimos al mes, en positivo
  hasta?: string // YYYY-MM: último mes en que se paga (p. ej. un préstamo que acaba)
}

export interface Perfil {
  ingresoMensual?: number // céntimos; si no está, se calcula con tus ingresos
  colchonMin: number // meses de ingresos que quieres como colchón (mínimo)
  colchonMax: number // ... y lo ideal
  ahorrado?: number // céntimos que ya tienes ahorrados para el colchón
  fijos: GastoFijo[]
  tipos: Record<string, TipoGasto> // categoría -> necesidad o capricho (lo que cambies tú)
}

const CLAVE = 'app-gastos-perfil'

export const PERFIL_VACIO: Perfil = { colchonMin: 3, colchonMax: 6, fijos: [], tipos: {} }

export function leerPerfil(): Perfil {
  try {
    return { ...PERFIL_VACIO, ...JSON.parse(localStorage.getItem(CLAVE) ?? '{}') }
  } catch {
    return { ...PERFIL_VACIO }
  }
}

export function guardarPerfil(p: Perfil) {
  localStorage.setItem(CLAVE, JSON.stringify(p))
  window.dispatchEvent(new Event(EVENTO))
}

/** Aviso interno para que las pantallas abiertas se actualicen al cambiar el perfil. */
export const EVENTO = 'app-gastos-perfil'

/** Qué categorías son necesidades por defecto (el 50 % del 50/30/20). El resto, caprichos (30 %). */
const NECESIDADES = new Set(['Supermercado', 'Transporte', 'Casa', 'Salud', 'Seguros'])

export const tipoDeGasto = (categoria: string, p: Perfil): TipoGasto =>
  p.tipos[categoria] ?? (NECESIDADES.has(categoria) ? 'necesidad' : 'capricho')

/** Fijos que se siguen pagando en el mes dado. */
export const fijosDelMes = (p: Perfil, mes: string) => p.fijos.filter((f) => !f.hasta || f.hasta >= mes)
