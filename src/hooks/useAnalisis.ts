import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { EVENTO, leerPerfil } from '../lib/perfil'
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
  const desde = `${sumarMeses(mes, -11)}-01`
  const movs = useLiveQuery(() => db.movimientos.where('fecha').between(desde, `${mes}-31`, true, true).toArray(), [desde, mes])
  const propias = useLiveQuery(() => db.categorias.toArray(), [])
  const perfil = usePerfil()
  return movs && propias ? { movs, propias, perfil, hoy: hoyISO() } : null
}
