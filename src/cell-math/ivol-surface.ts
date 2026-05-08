import type { OptionExpiry, OptionQuote, OptionType, StrikeOrder } from "./options.ts"

export type IvolYAxis = "strike" | "moneyness" | "logMoneyness" | "delta"
export type IvolXAxis = "expiry" | "dte"
export type IvolReferencePrice =
  | number
  | Readonly<Record<string, number>>
  | ReadonlyMap<string, number>
  | ((expiry: OptionExpiry) => number | null | undefined)

export interface IvolSurfaceOptions {
  /** Optional contract-side filter. Pass null/omit to aggregate both sides. */
  readonly optionType?: OptionType | null
  /** Y-axis transform. Default "strike". */
  readonly yAxis?: IvolYAxis
  /** X-axis projection. Default "expiry"; "dte" sorts numeric days to expiry. */
  readonly xAxis?: IvolXAxis
  /** Spot/forward reference used by moneyness transforms. Defaults to 1. */
  readonly referencePrice?: IvolReferencePrice
  /** Explicit expiry columns. If omitted, expiries are sorted ascending. */
  readonly expiries?: ReadonlyArray<OptionExpiry>
  /** Explicit y-axis values. If omitted, derived from quotes. */
  readonly yValues?: ReadonlyArray<number>
  /** Row order for auto-derived y values. Default "descending". */
  readonly yOrder?: StrikeOrder
  /** Decimals used to bucket transformed y values. Default depends on yAxis. */
  readonly yPrecision?: number
}

export interface IvolSurface {
  readonly values: number[]
  readonly columns: number
  readonly rows: number
  readonly expiries: OptionExpiry[]
  readonly xValues: number[]
  readonly yValues: number[]
  readonly yAxis: IvolYAxis
  readonly xAxis: IvolXAxis
  readonly min: number | null
  readonly max: number | null
}

export function buildIvolSurface(
  quotes: ReadonlyArray<OptionQuote>,
  options: IvolSurfaceOptions = {},
): IvolSurface {
  const yAxis = options.yAxis ?? "strike"
  const xAxis = options.xAxis ?? "expiry"
  const expiries = options.expiries ? uniqueExpiries(options.expiries) : deriveExpiries(quotes, xAxis)
  const yPrecision = clampInt(options.yPrecision ?? defaultYPrecision(yAxis), 0, 8)
  const yValues = options.yValues
    ? uniqueFiniteRounded(options.yValues, yPrecision)
    : deriveYValues(quotes, { ...options, yAxis, yPrecision })

  const columns = expiries.length
  const rows = yValues.length
  const values = new Array<number>(columns * rows).fill(Number.NaN)
  const xValues = expiries.map(expiry => xValueForExpiry(expiry, xAxis))
  if (columns === 0 || rows === 0) {
    return { values, columns, rows, expiries, xValues, yValues, yAxis, xAxis, min: null, max: null }
  }

  const expiryIndex = new Map(expiries.map((expiry, i) => [expiryKey(expiry), i]))
  const yIndex = new Map(yValues.map((value, i) => [roundedKey(value, yPrecision), i]))
  const sums = new Array<number>(columns * rows).fill(0)
  const counts = new Array<number>(columns * rows).fill(0)

  for (const quote of quotes) {
    if (options.optionType !== undefined && options.optionType !== null && quote.type !== options.optionType)
      continue

    const iv = finiteValue(quote.iv)
    if (iv === null) continue

    const col = expiryIndex.get(expiryKey(quote.expiry))
    if (col === undefined) continue

    const yValue = transformedYValue(quote, yAxis, options.referencePrice)
    if (yValue === null) continue

    const row = yIndex.get(roundedKey(roundTo(yValue, yPrecision), yPrecision))
    if (row === undefined) continue

    const idx = row * columns + col
    sums[idx]! += iv
    counts[idx]!++
  }

  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < values.length; i++) {
    const count = counts[i]!
    if (count === 0) continue
    const value = sums[i]! / count
    values[i] = value
    if (value < min) min = value
    if (value > max) max = value
  }

  return {
    values,
    columns,
    rows,
    expiries,
    xValues,
    yValues,
    yAxis,
    xAxis,
    min: min === Infinity ? null : min,
    max: max === -Infinity ? null : max,
  }
}

function deriveExpiries(quotes: ReadonlyArray<OptionQuote>, xAxis: IvolXAxis): OptionExpiry[] {
  return uniqueExpiries(quotes.map(quote => quote.expiry)).sort((a, b) => {
    const ax = xValueForExpiry(a, xAxis)
    const bx = xValueForExpiry(b, xAxis)
    if (Number.isFinite(ax) && Number.isFinite(bx) && ax !== bx) return ax - bx
    return String(a).localeCompare(String(b))
  })
}

function deriveYValues(
  quotes: ReadonlyArray<OptionQuote>,
  options: IvolSurfaceOptions & { yAxis: IvolYAxis, yPrecision: number },
): number[] {
  const out: number[] = []
  for (const quote of quotes) {
    if (options.optionType !== undefined && options.optionType !== null && quote.type !== options.optionType)
      continue
    const value = transformedYValue(quote, options.yAxis, options.referencePrice)
    if (value !== null) out.push(value)
  }
  const values = uniqueFiniteRounded(out, options.yPrecision)
  values.sort((a, b) => a - b)
  if ((options.yOrder ?? "descending") === "descending") values.reverse()
  return values
}

function transformedYValue(
  quote: OptionQuote,
  yAxis: IvolYAxis,
  referencePrice: IvolReferencePrice | undefined,
): number | null {
  switch (yAxis) {
    case "strike":
      return finiteValue(quote.strike)
    case "delta":
      return finiteValue(quote.delta)
    case "moneyness": {
      const ref = referenceForExpiry(quote.expiry, referencePrice)
      if (ref === null || ref <= 0) return null
      return finiteValue(quote.strike / ref)
    }
    case "logMoneyness": {
      const ref = referenceForExpiry(quote.expiry, referencePrice)
      if (ref === null || ref <= 0 || quote.strike <= 0) return null
      return finiteValue(Math.log(quote.strike / ref))
    }
  }
}

function referenceForExpiry(expiry: OptionExpiry, referencePrice: IvolReferencePrice | undefined): number | null {
  if (referencePrice === undefined) return 1
  if (typeof referencePrice === "number") return finiteValue(referencePrice)
  if (typeof referencePrice === "function") return finiteValue(referencePrice(expiry))
  if (referencePrice instanceof Map) return finiteValue(referencePrice.get(expiryKey(expiry)))
  const record = referencePrice as Readonly<Record<string, number>>
  return finiteValue(record[expiryKey(expiry)] ?? record[String(expiry)])
}

function xValueForExpiry(expiry: OptionExpiry, xAxis: IvolXAxis): number {
  if (xAxis === "dte") {
    if (typeof expiry === "number") return expiry
    const parsed = Number(expiry)
    return Number.isFinite(parsed) ? parsed : Number.NaN
  }
  if (typeof expiry === "number") return expiry
  const ts = Date.parse(expiry)
  return Number.isFinite(ts) ? ts : Number.NaN
}

function uniqueExpiries(values: ReadonlyArray<OptionExpiry>): OptionExpiry[] {
  const seen = new Set<string>()
  const out: OptionExpiry[] = []
  for (const value of values) {
    const key = expiryKey(value)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(value)
  }
  return out
}

function uniqueFiniteRounded(values: ReadonlyArray<number>, precision: number): number[] {
  const seen = new Set<string>()
  const out: number[] = []
  for (const value of values) {
    if (!Number.isFinite(value)) continue
    const rounded = roundTo(value, precision)
    const key = roundedKey(rounded, precision)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(rounded)
  }
  return out
}

function finiteValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function defaultYPrecision(yAxis: IvolYAxis): number {
  switch (yAxis) {
    case "strike": return 8
    case "delta": return 2
    case "moneyness": return 3
    case "logMoneyness": return 3
  }
}

function roundTo(value: number, precision: number): number {
  const scale = 10 ** precision
  return Math.round(value * scale) / scale
}

function roundedKey(value: number, precision: number): string {
  return value.toFixed(precision)
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.floor(value)))
}

function expiryKey(value: OptionExpiry): string {
  return `${typeof value}:${value}`
}
