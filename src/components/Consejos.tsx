import { colchon, comparacionEspana, disparados, dondeRecortar, historico, mesesConDatos, presupuesto, recurrentes, tendencias } from '../lib/analisis'
import { conceptoLegible, eurosRedondos as euros, nombreMes } from '../lib/formato'
import { Desplegable } from './Desplegable'
import { useDatosAnalisis } from '../hooks/useAnalisis'

const pct = (x: number) => `${x > 0 ? '+' : ''}${Math.round(x * 100)} %`

function Barra({ titulo, gastado, previsto, limite }: { titulo: string; gastado: number; previsto: number; limite: number }) {
  const max = Math.max(limite, previsto, 1)
  const pasa = previsto > limite
  return (
    <div>
      <div className="linea"><span>{titulo}</span><span><strong>{euros(gastado)}</strong> de {euros(limite)}</span></div>
      <div className="barra">
        <div className="previsto" style={{ width: `${(previsto / max) * 100}%` }} />
        <div className={pasa ? 'pasa' : ''} style={{ width: `${(Math.max(gastado, 0) / max) * 100}%` }} />
      </div>
      {previsto !== gastado && (
        <p className="nota">Acabarás el mes en unos {euros(previsto)}{pasa && <span className="negativo">, {euros(previsto - limite)} de más</span>}</p>
      )}
    </div>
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
        <p className="vacio">Para darte consejos, la app necesita saber cuánto ingresas al mes.</p>
        <button className="solo primario" onClick={onObjetivos}>Poner mis objetivos</button>
      </section>
    )
  }

  const gastado = p.necesidades.gastado + p.caprichos.gastado
  const alDia = Math.floor((p.ingreso - p.ahorro.objetivo - p.fijosPendientes - gastado) / Math.max(p.diasRestantes, 1))
  const ahorroAnual = col.ahorroMensualMedio * 12
  return (
    <section>
      <div className="portada">
        {enCurso ? (
          <>
            <p>{alDia > 0 ? 'Puedes gastar al día' : 'Te has pasado del plan'}</p>
            <strong className="cifra">{euros(alDia > 0 ? alDia : -alDia * Math.max(p.diasRestantes, 1))}</strong>
            <p>
              {alDia > 0
                ? `Así, al acabar ${nombreMes(mes).split(' ')[0].toLowerCase()} habrás ahorrado ${euros(p.ahorro.objetivo)}.`
                : `Para ahorrar ${euros(p.ahorro.objetivo)} este mes, evita más gastos que no sean necesarios.`}
            </p>
          </>
        ) : (
          <>
            <p>{p.ahorro.previsto >= 0 ? 'Ahorraste' : 'Gastaste de más'}</p>
            <strong className="cifra">{euros(Math.abs(p.ahorro.previsto))}</strong>
            <p>El objetivo era ahorrar {euros(p.ahorro.objetivo)}.</p>
          </>
        )}
      </div>

      {mesesPrevios < 2 && <p className="aviso">Aún hay pocos meses completos de datos. Tómalo como una orientación.</p>}

      <h3>Tu presupuesto</h3>
      <p className="ayuda">Sobre {euros(p.ingreso)} de ingresos{p.ingresoEstimado ? ', calculados con tus movimientos' : ''}.</p>
      <div className="presupuesto">
        <Barra titulo="Necesidades" {...p.necesidades} />
        <Barra titulo="Caprichos" {...p.caprichos} />
      </div>

      {disp.length > 0 && (
        <>
          <h3>Se está disparando</h3>
          <ul className="filas">
            {disp.map((t) => (
              <li key={t.categoria}>
                <span>{t.categoria}<span className="nota">{enCurso ? 'Previsto a fin de mes. ' : ''}Sueles gastar {euros(t.mediaAnterior)}</span></span>
                <strong className="negativo">{euros(t.actual)}</strong>
              </li>
            ))}
          </ul>
        </>
      )}

      {recortes.length > 0 && (
        <>
          <h3>Dónde recortar</h3>
          <ul className="filas">
            {recortes.map((r) => (
              <li key={r.categoria}>
                <span>{r.categoria}<span className="nota">De {euros(r.mediaMensual)} a {euros(r.mediaMensual - r.ahorroMensual)} al mes</span></span>
                <span className="dato positivo">{euros(r.ahorroMensual * 12)} al año</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>Tu colchón</h3>
      <div className="presupuesto">
        <div>
          <div className="linea"><span>Ahorrado</span><span><strong>{euros(col.ahorrado)}</strong> de {euros(col.objetivoMin)}</span></div>
          <div className="barra"><div style={{ width: `${Math.min(100, (col.ahorrado / Math.max(col.objetivoMin, 1)) * 100)}%` }} /></div>
          <p className="nota">
            {perfil.ahorrado === undefined
              ? 'Pon en tus objetivos cuánto tienes ahorrado.'
              : col.mesesHastaMin === 0
                ? `Ya tienes el mínimo. Lo ideal son ${euros(col.objetivoMax)}.`
                : col.mesesHastaMin === null
                  ? mesesPrevios ? 'A tu ritmo actual no llegas: empieza por recortar.' : 'Con un mes completo podré decirte cuánto te falta.'
                  : `A tu ritmo, llegas en ${col.mesesHastaMin} ${col.mesesHastaMin === 1 ? 'mes' : 'meses'}. Lo ideal son ${euros(col.objetivoMax)}.`}
          </p>
        </div>
      </div>
      <button className="enlace" onClick={onObjetivos}>Cambiar mis objetivos</button>

      <h3>Para mirar con calma</h3>
      {hist.length > 1 && (
        <Desplegable titulo="Mes a mes">
          <table className="tabla">
            <thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Ahorro</th></tr></thead>
            <tbody>
              {hist.map((h) => (
                <tr key={h.mes}>
                  <td>{nombreMes(h.mes).slice(0, 3)}</td>
                  <td>{euros(h.ingresos)}</td>
                  <td>{euros(h.gastos)}</td>
                  <td className={h.ahorro >= 0 ? 'positivo' : 'negativo'}>{euros(h.ahorro)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Desplegable>
      )}
      {tend.length > 0 && (
        <Desplegable titulo="Qué ha cambiado">
          <p className="ayuda">{enCurso ? 'La previsión de este mes' : 'Este mes'} frente a tu media.</p>
          <ul className="filas">
            {tend.slice(0, 6).map((t) => (
              <li key={t.categoria}>
                <span>{t.categoria}<span className="nota">{euros(t.actual)}, antes {euros(t.mediaAnterior)}</span></span>
                <strong className={t.cambio > 0 ? 'negativo' : 'positivo'}>{pct(t.cambio)}</strong>
              </li>
            ))}
          </ul>
        </Desplegable>
      )}
      {rec.length > 0 && (
        <Desplegable titulo="Lo que se repite" estado={`${euros(rec.reduce((s, r) => s + r.anual, 0))} al año`}>
          <ul className="filas">
            {rec.map((r) => (
              <li key={r.concepto}>
                <span>{conceptoLegible(r.concepto)}<span className="nota">{euros(r.importe)} al mes</span></span>
                <strong>{euros(r.anual)} al año</strong>
              </li>
            ))}
          </ul>
        </Desplegable>
      )}
      {esp.length > 0 && (
        <Desplegable titulo="Comparado con España">
          <table className="tabla">
            <thead><tr><th>Al mes</th><th>Tú</th><th>Media</th></tr></thead>
            <tbody>
              {esp.map((e) => (
                <tr key={e.categoria}><td>{e.categoria}</td><td>{euros(e.tuya)}</td><td>{euros(e.espana)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="nota">
            Media por persona, niños incluidos (INE, Encuesta de Presupuestos Familiares 2025). Transporte incluye la compra de
            coches y Restaurantes, los hoteles.
          </p>
        </Desplegable>
      )}
      {mesesPrevios > 0 && (
        <Desplegable titulo="Dentro de un año">
          <p>
            {ahorroAnual > 0
              ? `Si sigues igual, habrás ahorrado unos ${euros(ahorroAnual)}.`
              : `Si sigues igual, habrás gastado unos ${euros(-ahorroAnual)} más de lo que ingresas.`}{' '}
            Cumpliendo el presupuesto serían {euros(p.ahorro.objetivo * 12)}.
          </p>
        </Desplegable>
      )}
    </section>
  )
}
