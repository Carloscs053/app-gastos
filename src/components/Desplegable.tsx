import type { ReactNode } from 'react'
import { Icono } from './Icono'

/** Fila que se abre al tocarla. `estado` resume lo que hay dentro sin tener que abrirla. */
export function Desplegable({ titulo, estado, abierto = false, children }: {
  titulo: string
  estado?: string
  abierto?: boolean
  children: ReactNode
}) {
  return (
    <details className="desplegable" open={abierto || undefined}>
      <summary><span>{titulo}</span>{estado && <span className="estado">{estado}</span>}<Icono nombre="derecha" talla={18} /></summary>
      <div className="contenido">{children}</div>
    </details>
  )
}
