const TRAZOS = {
  resumen: 'M4 20V11M12 20V4M20 20v-6',
  movimientos: 'M7 4v16M7 4 3.5 7.5M7 4l3.5 3.5M17 20V4M17 20l-3.5-3.5M17 20l3.5-3.5',
  consejos: 'M9 18h6M10 21h4M8.5 15a6.5 6.5 0 1 1 7 0c-.6.5-.8 1.200-.8 3H9.300c0-1.800-.2-2.500-.8-3Z',
  ajustes: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z',
  mas: 'M12 5v14M5 12h14',
  izquierda: 'm14.500 6-6 6 6 6',
  derecha: 'm9.500 6 6 6-6 6',
  borrar: 'M9 6h11v12H9l-5.500-6L9 6ZM12.500 10l4 4M16.500 10l-4 4',
} as const

export function Icono({ nombre, talla = 24 }: { nombre: keyof typeof TRAZOS; talla?: number }) {
  return (
    <svg width={talla} height={talla} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={TRAZOS[nombre]} />
    </svg>
  )
}
