import { Icono } from './Icono'
import { estadoPermiso, leerConfig } from '../lib/banco'

/**
 * Recordatorio de renovar el permiso del banco. Aparece 14 días antes de que caduque
 * (y en rojo cuando ya ha caducado). PSD2 obliga a renovarlo como mucho cada 180 días.
 */
export function AvisoPermiso({ onRenovar }: { onRenovar: () => void }) {
  const estado = estadoPermiso(leerConfig())
  if (estado.tipo !== 'pronto' && estado.tipo !== 'caducado') return null
  const texto = estado.tipo === 'caducado'
    ? 'Renueva el permiso del banco: ha caducado'
    : estado.dias === 0 ? 'El permiso del banco caduca hoy' : `El permiso del banco caduca en ${estado.dias} ${estado.dias === 1 ? 'día' : 'días'}`
  return (
    <button className={estado.tipo === 'caducado' ? 'alerta' : ''} onClick={onRenovar}>
      <span>{texto}</span>
      <Icono nombre="derecha" talla={18} />
    </button>
  )
}
