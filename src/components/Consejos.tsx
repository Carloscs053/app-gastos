import { colchon, comparacionEspana, disparados, dondeRecortar, historico, mesesConDatos, presupuesto, recurrentes, tendencias } from '../lib/analisis'
import { euros, nombreMes } from '../lib/formato'
import { useDatosAnalisis } from '../hooks/useAnalisis'

const pct = (x: number) => `${x > 0 ? '+' : ''}${Math.round(x * 100)} %`

function Barra({ titulo, gastado, previsto, limite }: { titulo: string; gastado: number; previsto: number; limite: number }) {
  const max = Math.max(limite, previsto, 1)
  const pasa = previsto > limite
  return (
    <li>
      <div className="barra-texto">
        <span>{titulo}</span>
        <span>{euros(gastado)} <span className="porcentaje">de {euros(limite)}</span></span>
      </div>
      <div className="barra presupuesto">
        <div className="previsto" style={{ width: `${(previsto / max) * 100}%` }} />
        <div className={pasa ? 'gastado pasa' : 'gastado'} style={{ width: `${(gastado / max) * 100}%` }} />
      </div>
      {previsto !== gastado && (
        <small className={pasa ? 'nota negativo' : 'nota'}>
          Previsto a final de mes: {euros(previsto)}{pasa ? ` (te pasarías ${euros(previsto - limite)})` : ''}
        </small>
      )}
    </li>
  )
}

/** Pestaña "Consejos": todo se calcula en el móvil, sin enviar tus datos a ningún sitio. */
export function Consejos({ mes, onObjetivos }: { mes: string; onObjetivos: () => void }) {
  const d = useDatosAnalisis(mes)
  if (!d) return null
  const { movs, propias, perfil, hoy } = d
  const enCurso = hoy.startsWith(mes)
  const p = presupuesto(movs, propias, perfil, mes, hoy)
  const disp = disparados(movs, propias, mes, hoy)
  const recortes = dondeRecortar(movs, propias, perfil, mes, hoy)
  const col = colchon(movs, propias, perfil, mes)
  const rec = recurrentes(movs, mes)
  const tend = tendencias(movs, propias, mes, hoy).filter((t) => t.mediaAnterior > 0 && Math.abs(t.cambio) >= 0.15)
  const hist = historico(movs, propias, mes)
  const esp = comparacionEspana(movs, propias, mes)
  const mesesPrevios = mesesConDatos(movs, mes).length

  if (!p.ingreso) {
    return (
      <section>
        <p className="vacio">Aún no hay ingresos para calcular tu presupuesto. Pon tu nómina en tus objetivos o importa tus movimientos.</p>
        <button className="primario" onClick={onObjetivos}>Poner mis objetivos</button>
      </section>
    )
  }

  const ahorroMedioAnual = col.ahorroMensualMedio * 12
  return (
    <section className="consejos">
      {mesesPrevios < 2 && (
        <p className="aviso">Con {mesesPrevios === 0 ? 'un solo mes' : 'dos meses'} de datos los consejos son orientativos. Serán más fiables a partir del tercer mes.</p>
      )}

      {disp.length > 0 && (
        <>
          <h3>Se está disparando</h3>
          {disp.map((t) => (
            <p key={t.categoria} className="aviso alerta">
              <strong>{t.categoria}</strong>: a este ritmo acabarás el mes en {euros(t.actual)}, un {Math.round(t.cambio * 100)} % más que tu media ({euros(t.mediaAnterior)}).
            </p>
          ))}
        </>
      )}

      <h3>Presupuesto 50/30/20 · {nombreMes(mes)}</h3>
      <p className="ayuda">
        Sobre {euros(p.ingreso)} de ingresos{p.ingresoEstimado ? ' (calculado con tus movimientos; puedes fijarlo en tus objetivos)' : ''}.
      </p>
      <ul className="barras">
        <Barra titulo="Necesidades (50 %)" {...p.necesidades} />
        <Barra titulo="Caprichos (30 %)" {...p.caprichos} />
      </ul>
      <div className="tarjetas">
        <div className="tarjeta">
          <span>{enCurso ? 'Ahorro previsto' : 'Ahorro del mes'}</span>
          <strong className={p.ahorro.previsto >= p.ahorro.objetivo ? 'positivo' : 'negativo'}>{euros(p.ahorro.previsto)}</strong>
          <small className="nota">objetivo: {euros(p.ahorro.objetivo)} (20 %)</small>
        </div>
        <div className="tarjeta">
          <span>{enCurso ? 'Puedes gastar al día' : 'Gasto total'}</span>
          <strong>{enCurso
            ? euros(Math.max(0, Math.floor((p.ingreso - p.ahorro.objetivo - p.fijosPendientes - (p.necesidades.gastado + p.caprichos.gastado)) / Math.max(p.diasRestantes, 1))))
            : euros(p.necesidades.gastado + p.caprichos.gastado)}</strong>
          {enCurso && <small className="nota">durante {p.diasRestantes} días para ahorrar el 20 %{p.fijosPendientes ? `, ya descontados ${euros(p.fijosPendientes)} de fijos pendientes` : ''}</small>}
        </div>
      </div>

      {recortes.length > 0 && (
        <>
          <h3>Dónde recortar</h3>
          <ul className="lista-consejos">
            {recortes.map((r) => (
              <li key={r.categoria}>
                <strong>{r.categoria}</strong>: gastas unos {euros(r.mediaMensual)} al mes. Recortando {euros(r.ahorroMensual)} al mes ahorrarías {euros(r.ahorroMensual * 12)} al año.
                <small className="nota">{r.motivo}</small>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>Tu colchón</h3>
      <div className="tarjeta ancha">
        <span>Objetivo: {perfil.colchonMin}–{perfil.colchonMax} meses de ingresos ({euros(col.objetivoMin)} – {euros(col.objetivoMax)})</span>
        <div className="barra ingreso"><div style={{ width: `${Math.min(100, (col.ahorrado / Math.max(col.objetivoMax, 1)) * 100)}%` }} /></div>
        <small className="nota">
          {perfil.ahorrado === undefined
            ? 'Pon en tus objetivos cuánto tienes ya ahorrado para ver tu progreso.'
            : `Llevas ${euros(col.ahorrado)}.`}{' '}
          {col.mesesHastaMin === 0
            ? '¡Ya tienes el mínimo! Ya puedes ahorrar para tu siguiente objetivo o plantearte invertir una parte.'
            : col.mesesHastaMin === null
              ? 'Con el ritmo actual no estás ahorrando: revisa dónde recortar.'
              : `Ahorrando ${euros(col.ahorroMensualMedio)} al mes (tu media), llegarías al mínimo en ${col.mesesHastaMin} meses y al ideal en ${col.mesesHastaMax}.`}
        </small>
      </div>

      <h3>Estudios</h3>
      {hist.length > 1 && (
        <>
          <p className="subtitulo">Comparar meses</p>
          <table className="tabla">
            <thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Ahorro</th></tr></thead>
            <tbody>
              {hist.map((h) => (
                <tr key={h.mes}>
                  <td>{nombreMes(h.mes).split(' ')[0].slice(0, 3)}</td>
                  <td>{euros(h.ingresos)}</td>
                  <td>{euros(h.gastos)}</td>
                  <td className={h.ahorro >= 0 ? 'positivo' : 'negativo'}>{euros(h.ahorro)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {tend.length > 0 && (
        <>
          <p className="subtitulo">Tendencias frente a tu media{enCurso ? ' (previsión del mes)' : ''}</p>
          <ul className="lista-consejos">
            {tend.slice(0, 6).map((t) => (
              <li key={t.categoria}>
                {t.categoria}: {euros(t.actual)} frente a {euros(t.mediaAnterior)}{' '}
                <span className={t.cambio > 0 ? 'negativo' : 'positivo'}>{pct(t.cambio)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {rec.length > 0 && (
        <>
          <p className="subtitulo">Gastos que se repiten cada mes</p>
          <ul className="lista-consejos">
            {rec.map((r) => (
              <li key={r.concepto}>{r.concepto}: {euros(r.importe)} al mes → <strong>{euros(r.anual)} al año</strong></li>
            ))}
          </ul>
          <small className="nota">Total al año: {euros(rec.reduce((s, r) => s + r.anual, 0))}. Revisa si todos te compensan.</small>
        </>
      )}

      {esp.length > 0 && (
        <>
          <p className="subtitulo">Comparado con la media en España</p>
          <table className="tabla">
            <thead><tr><th>Al mes</th><th>Tú</th><th>España</th><th>Diferencia</th></tr></thead>
            <tbody>
              {esp.map((e) => (
                <tr key={e.categoria}>
                  <td>{e.categoria}</td>
                  <td>{euros(e.tuya)}</td>
                  <td>{euros(e.espana)}</td>
                  <td className={e.tuya > e.espana ? 'negativo' : 'positivo'}>{e.tuya > e.espana ? '+' : ''}{euros(e.tuya - e.espana)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <small className="nota">
            Media por persona, niños incluidos (INE, Encuesta de Presupuestos Familiares 2025). Es orientativa: Transporte incluye
            la compra de coches y Restaurantes, los hoteles.
          </small>
        </>
      )}

      {mesesPrevios > 0 && (
        <>
          <p className="subtitulo">Previsión a un año</p>
          <p className="ayuda">
            {col.ahorroMensualMedio > 0
              ? `Si sigues como hasta ahora, en 12 meses ahorrarías unos ${euros(ahorroMedioAnual)}.`
              : 'Ahora mismo gastas más de lo que ingresas: en un año perderías ' + euros(-ahorroMedioAnual) + '.'}
            {' '}Con el 20 % del presupuesto serían {euros(p.ahorro.objetivo * 12)}.
          </p>
        </>
      )}

      <button className="enlace" onClick={onObjetivos}>Editar mis objetivos ›</button>
    </section>
  )
}
