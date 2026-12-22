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
      <h1>Casi está</h1>
      <p >
        El banco ha vuelto a Safari en lugar de a la app. Copia este enlace, abre <strong>Mis gastos</strong> desde
        el icono y pégalo en Ajustes → Conexión con el banco → ¿Se abrió Safari?.
      </p>
      <button className="solo" onClick={() => navigator.clipboard.writeText(url).then(() => setCopiado(true))}>
        {copiado ? 'Enlace copiado' : 'Copiar enlace'}
      </button>
      <p >El enlace solo sirve una vez y caduca en pocos minutos.</p>
    </div>
  )
}
