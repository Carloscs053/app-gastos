import { useState } from 'react'

/**
 * Se muestra si, al volver del banco, iOS abrió Safari en lugar de la app instalada
 * (tienen almacenamientos distintos). Hay que llevar este enlace a la app.
 */
export function VueltaBanco() {
  const [copiado, setCopiado] = useState(false)
  const url = window.location.href
  return (
    <div className="bloqueo">
      <div className="candado" aria-hidden>🏦</div>
      <h1>Casi está</h1>
      <p className="ayuda centrado">
        El banco ha vuelto a Safari en lugar de a la app. Copia este enlace, abre <strong>Mis gastos</strong> desde
        el icono y pégalo en Ajustes → Conexión con el banco → Más opciones → Usar enlace.
      </p>
      <button className="primario grande-boton" onClick={() => navigator.clipboard.writeText(url).then(() => setCopiado(true))}>
        {copiado ? 'Enlace copiado ✓' : 'Copiar enlace'}
      </button>
      <p className="ayuda centrado">El enlace solo sirve una vez y caduca en pocos minutos.</p>
    </div>
  )
}
