import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO, validarNombreCategoria } from '../lib/categorias'

interface Props {
  /** Importe en céntimos: decide si se muestran primero las de gasto o las de ingreso. */
  importe: number
  valor: string
  onElegir: (categoria: string) => void
}

/**
 * Botones con las categorías, para elegir con un toque.
 * "+ Nueva" permite escribir una categoría propia, que se guarda y queda como opción.
 */
export function SelectorCategoria({ importe, valor, onElegir }: Props) {
  const [todas, setTodas] = useState(false)
  const [creando, setCreando] = useState(false)
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')
  const propiasDB = useLiveQuery(() => db.categorias.toArray(), []) ?? []

  const tipo = importe > 0 ? 'ingreso' : 'gasto'
  const deSerie = tipo === 'ingreso' ? CATEGORIAS_INGRESO : CATEGORIAS_GASTO
  const deSerieOtras = tipo === 'ingreso' ? CATEGORIAS_GASTO : CATEGORIAS_INGRESO
  const mias = propiasDB.filter((c) => c.tipo === tipo).map((c) => c.nombre)
  const miasOtras = propiasDB.filter((c) => c.tipo !== tipo).map((c) => c.nombre)
  const lista = todas ? [...mias, ...deSerie, ...miasOtras, ...deSerieOtras] : [...mias, ...deSerie]
  // Si entra dinero, a menudo es alguien que te devuelve su parte de un gasto (cena, regalo…):
  // se ofrece directamente elegir la categoría de ese gasto, que lo descuenta.
  const devolucion = tipo === 'ingreso' && !todas ? [...miasOtras, ...deSerieOtras] : []

  async function crear() {
    try {
      const final = validarNombreCategoria(nombre, propiasDB.map((c) => c.nombre))
      await db.categorias.add({ nombre: final, tipo })
      setCreando(false)
      setNombre('')
      setError('')
      onElegir(final)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se ha podido crear.')
    }
  }

  return (
    <>
      <div className="chips">
        {lista.map((c) => (
          <button type="button" key={c} className={c === valor ? 'chip activo' : 'chip'} onClick={() => onElegir(c)}>
            {c}
          </button>
        ))}
        {!todas && (
          <button type="button" className="chip mas" onClick={() => setTodas(true)}>Más…</button>
        )}
        {!creando && (
          <button type="button" className="chip mas" onClick={() => setCreando(true)}>+ Nueva</button>
        )}
      </div>
      {devolucion.length > 0 && (
        <>
          <p className="chips-titulo">¿Te devuelven tu parte de un gasto (una cena…)? Elige la categoría del gasto y se descontará de él:</p>
          <div className="chips">
            {devolucion.map((c) => (
              <button type="button" key={c} className={c === valor ? 'chip activo' : 'chip'} onClick={() => onElegir(c)}>
                {c}
              </button>
            ))}
          </div>
        </>
      )}
      {creando && (
        <div className="nueva-categoria">
          <input
            autoFocus
            maxLength={30}
            placeholder={tipo === 'ingreso' ? 'Nueva categoría de ingreso' : 'Nueva categoría de gasto'}
            value={nombre}
            onChange={(e) => { setNombre(e.target.value); setError('') }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); crear() } }}
          />
          <button type="button" onClick={() => { setCreando(false); setNombre(''); setError('') }}>Cancelar</button>
          <button type="button" className="primario" onClick={crear}>Crear</button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </>
  )
}
