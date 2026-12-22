import { useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Icono } from './Icono'
import { ponerGlobo } from '../lib/avisos'
import { db } from '../lib/db'
import { SIN_CATEGORIA } from '../lib/categorias'
import { disparados } from '../lib/analisis'
import { mesActual } from '../lib/formato'
import { useDatosAnalisis } from '../hooks/useAnalisis'

/**
 * Bandas de aviso: movimientos sin categoría y gastos que se están disparando este mes.
 * El total aparece también en el globo del icono, para que no pase desapercibido
 * sin que la app se abra sola.
 */
export function AvisoPendientes({ onAbrir, onConsejos }: { onAbrir: () => void; onConsejos: () => void }) {
  const n = useLiveQuery(() => db.movimientos.where('categoria').equals(SIN_CATEGORIA).count(), [])
  const mes = mesActual()
  const d = useDatosAnalisis(mes)
  const disp = d ? disparados(d.movs, d.propias, mes, d.hoy) : []
  const total = (n ?? 0) + disp.length
  useEffect(() => { if (n !== undefined) ponerGlobo(total) }, [n, total])
  return (
    <>
      {!!n && (
        <button onClick={onAbrir}>
          <span>{n === 1 ? 'Categoriza 1 movimiento' : `Categoriza ${n} movimientos`}</span>
          <Icono nombre="derecha" talla={18} />
        </button>
      )}
      {disp.length > 0 && (
        <button className="alerta" onClick={onConsejos}>
          <span>{disp.length === 1 ? `${disp[0].categoria} se está disparando este mes` : `${disp.length} gastos se están disparando este mes`}</span>
          <Icono nombre="derecha" talla={18} />
        </button>
      )}
    </>
  )
}
