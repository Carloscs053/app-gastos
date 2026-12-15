import Dexie, { type EntityTable } from 'dexie'

/** Un movimiento de la cuenta. El importe va en céntimos: negativo = gasto, positivo = ingreso. */
export interface Movimiento {
  id?: number
  fecha: string // YYYY-MM-DD
  concepto: string
  importe: number // céntimos
  categoria: string
  origen: 'manual' | 'importado'
  /** Huella para no duplicar al importar el mismo archivo dos veces. */
  huella?: string
}

/** Si el concepto contiene `texto`, el movimiento va a `categoria`. */
export interface Regla {
  id?: number
  texto: string
  categoria: string
}

/** Categoría creada por el usuario, además de las que vienen de serie. */
export interface CategoriaPropia {
  id?: number
  nombre: string
  tipo: 'gasto' | 'ingreso'
}

export const db = new Dexie('app-gastos') as Dexie & {
  movimientos: EntityTable<Movimiento, 'id'>
  reglas: EntityTable<Regla, 'id'>
  categorias: EntityTable<CategoriaPropia, 'id'>
}

db.version(1).stores({
  movimientos: '++id, fecha, categoria, &huella',
  reglas: '++id, texto',
})

// v2: categorías propias.
db.version(2).stores({
  categorias: '++id, &nombre',
})

// Pedimos al navegador que no borre los datos si le falta espacio.
navigator.storage?.persist?.()
