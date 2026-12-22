/**
 * Gasto medio en España: INE, Encuesta de Presupuestos Familiares 2025 (publicada el 25-6-2026).
 * https://ine.es/dyngs/Prensa/EPF2025.pdf
 *
 * El INE da el gasto por grupo y HOGAR; se pasa a persona con el cociente de los totales
 * (14.066 € por persona / 35.101 € por hogar), que es el mismo para todos los grupos.
 */
const PERSONA_POR_HOGAR = 14066 / 35101

/** Euros al año por hogar. Solo las categorías con un grupo equivalente claro. */
const POR_HOGAR: Record<string, number> = {
  Supermercado: 5626 + 432, // alimentos y bebidas + alcohol y tabaco
  Restaurantes: 3282, // incluye alojamiento
  Transporte: 4020, // incluye la compra de vehículos
  Ocio: 1772, // recreo, deporte y cultura
  Ropa: 1416,
  Salud: 1413,
  Seguros: 1286, // seguros y servicios financieros
}
// "Casa" no se compara: el INE suma el alquiler que pagaría quien vive en casa propia.

/** Céntimos al mes por persona. */
export const mediaEspana = (categoria: string): number | null =>
  Object.hasOwn(POR_HOGAR, categoria) ? Math.round((POR_HOGAR[categoria] * PERSONA_POR_HOGAR * 100) / 12) : null
