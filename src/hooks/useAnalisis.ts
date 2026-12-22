import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { EVENTO, leerPerfil } from '../lib/perfil'
import { DIA_NOMINA_SIGUIENTE } from '../lib/resumen'
import { hoyISO, sumarMeses } from '../lib/formato'

export function usePerfil() {
  const [perfil, setPerfil] = useState(leerPerfil)
  useEffect(() => {
    const f = () => setPerfil(leerPerfil())
    window.addEventListener(EVENTO, f)
    return () => window.removeEventListener(EVENTO, f)
  }, [])
  return perfil
}

/** Movimientos de los 12 meses que acaban en `mes`, categorías propias y perfil: lo que necesita el análisis. */
export function useDatosAnalisis(mes: string) {
  // Desde final del mes anterior, para incluir la nómina que cuenta en el primero.
  const desde = `${sumarMeses(mes, -12)}-${DIA_NOMINA_SIGUIENTE}`
  const movs = useLiveQuery(() => db.movimientos.where('fecha').between(desde, `${mes}-31`, true, true).toArray(), [desde, mes])
  const propias = useLiveQuery(() => db.categorias.toArray(), [])
  const perfil = usePerfil()
  return movs && propias ? { movs, propias, perfil, hoy: hoyISO() } : null
}
