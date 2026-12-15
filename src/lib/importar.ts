import { aCentimos, aFechaISO } from './formato'

export interface FilaImportada {
  fecha: string
  concepto: string
  importe: number // céntimos
}

export interface ResultadoLectura {
  filas: FilaImportada[]
  descartadas: number
}

/** Separa un CSV en filas y celdas, respetando comillas. Detecta ; , o tabulador. */
export function leerCSV(texto: string): string[][] {
  const limpio = texto.replace(/^﻿/, '')
  const primeraLinea = limpio.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const sep = [';', '\t', ','].reduce((a, b) =>
    primeraLinea.split(b).length > primeraLinea.split(a).length ? b : a,
  )

  const filas: string[][] = []
  let fila: string[] = []
  let celda = ''
  let entreComillas = false
  for (let i = 0; i < limpio.length; i++) {
    const ch = limpio[i]
    if (entreComillas) {
      if (ch === '"' && limpio[i + 1] === '"') { celda += '"'; i++ }
      else if (ch === '"') entreComillas = false
      else celda += ch
    } else if (ch === '"') entreComillas = true
    else if (ch === sep) { fila.push(celda); celda = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && limpio[i + 1] === '\n') i++
      fila.push(celda); filas.push(fila); fila = []; celda = ''
    } else celda += ch
  }
  if (celda || fila.length) { fila.push(celda); filas.push(fila) }
  return filas.filter((f) => f.some((c) => c.trim()))
}

const normalizar = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

/**
 * Busca la fila de cabecera (la que tiene "fecha" e "importe", o "cargo"/"abono")
 * y convierte el resto en movimientos. Pensado para los extractos de CaixaBank/imaginBank,
 * pero sirve para la mayoría de bancos.
 */
export function interpretarTabla(tabla: string[][]): ResultadoLectura {
  const iCab = tabla.findIndex((f) => {
    const n = f.map(normalizar)
    return n.some((c) => c.startsWith('fecha')) &&
      n.some((c) => c === 'importe' || c.startsWith('importe') || c === 'cargo' || c === 'abono')
  })
  if (iCab < 0) throw new Error('No encuentro las columnas "Fecha" e "Importe" en el archivo.')

  const cab = tabla[iCab].map(normalizar)
  const col = (...nombres: string[]) => cab.findIndex((c) => nombres.some((n) => c === n || c.startsWith(n)))
  const cFecha = col('fecha operacion', 'fecha')
  const cConcepto = col('concepto', 'movimiento', 'descripcion')
  const cMas = col('mas datos', 'observaciones')
  const cImporte = col('importe')
  const cCargo = col('cargo', 'debe')
  const cAbono = col('abono', 'haber')

  const filas: FilaImportada[] = []
  let descartadas = 0
  for (const f of tabla.slice(iCab + 1)) {
    const fecha = aFechaISO(f[cFecha] ?? '')
    let importe: number | null = null
    if (cImporte >= 0) importe = aCentimos(f[cImporte] ?? '')
    else {
      const cargo = aCentimos(f[cCargo] ?? '') ?? 0
      const abono = aCentimos(f[cAbono] ?? '') ?? 0
      importe = abono - Math.abs(cargo)
    }
    if (!fecha || importe === null) { descartadas++; continue }
    const concepto = [f[cConcepto], cMas >= 0 ? f[cMas] : '']
      .map((s) => (s ?? '').trim()).filter(Boolean).join(' · ')
    filas.push({ fecha, concepto: concepto || '(sin concepto)', importe })
  }
  return { filas, descartadas }
}

/**
 * Huella estable para cada fila. Si el mismo día hay dos movimientos idénticos,
 * el contador `n` los distingue, así reimportar el mismo extracto no duplica nada.
 */
export function huellas(filas: FilaImportada[]): string[] {
  const vistos = new Map<string, number>()
  return filas.map((f) => {
    const base = `${f.fecha}|${f.importe}|${normalizar(f.concepto)}`
    const n = (vistos.get(base) ?? 0) + 1
    vistos.set(base, n)
    return `${base}|${n}`
  })
}

/**
 * Devuelve los índices de las parejas "cargo provisional + DEVOLUCION COMPRA" del mismo día
 * y mismo importe. Así no inflan ni los gastos ni los ingresos del mes.
 */
export function preautorizaciones(filas: FilaImportada[]): Set<number> {
  const marcadas = new Set<number>()
  filas.forEach((dev, i) => {
    if (dev.importe <= 0 || !normalizar(dev.concepto).includes('devolucion compra')) return
    const j = filas.findIndex(
      (f, k) => !marcadas.has(k) && k !== i && f.fecha === dev.fecha && f.importe === -dev.importe,
    )
    if (j >= 0) { marcadas.add(i); marcadas.add(j) }
  })
  return marcadas
}
