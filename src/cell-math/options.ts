export type OptionType = "call" | "put"
export type OptionMetric = "iv" | "openInterest"
export type OptionExpiry = string | number
export type StrikeOrder = "ascending" | "descending"

export interface OptionQuote {
  readonly expiry: OptionExpiry
  readonly strike: number
  readonly type?: OptionType
  /** Implied volatility, usually expressed as a decimal (0.42 = 42%). */
  readonly iv?: number
  /** Open interest for the contract. */
  readonly openInterest?: number
  /** Best bid premium, when available. */
  readonly bid?: number
  /** Best ask premium, when available. */
  readonly ask?: number
  /** Theoretical premium, when available. */
  readonly theo?: number
  readonly delta?: number
  readonly gamma?: number
  readonly theta?: number
  readonly vega?: number
}

export interface OptionSurfaceOptions {
  /** Field to project into the heatmap. Default "iv". */
  readonly metric?: OptionMetric
  /** Optional contract-side filter. Pass null/omit to aggregate both sides. */
  readonly optionType?: OptionType | null
  /** Explicit column order. If omitted, expiries are sorted ascending. */
  readonly expiries?: ReadonlyArray<OptionExpiry>
  /** Explicit row order. If omitted, finite strikes are sorted by strikeOrder. */
  readonly strikes?: ReadonlyArray<number>
  /** Row order for auto-derived strikes. Default "descending". */
  readonly strikeOrder?: StrikeOrder
}

export interface OptionSurface {
  readonly values: number[]
  readonly columns: number
  readonly rows: number
  readonly expiries: OptionExpiry[]
  readonly strikes: number[]
  readonly min: number | null
  readonly max: number | null
}

/**
 * Project option quotes into a dense strike × expiry grid.
 *
 * Values are row-major: `row = strike`, `column = expiry`. Duplicate quotes
 * landing in the same cell are averaged, which lets callers aggregate calls
 * and puts into one surface when `optionType` is omitted.
 */
export function buildOptionChainSurface(
  quotes: ReadonlyArray<OptionQuote>,
  options: OptionSurfaceOptions = {},
): OptionSurface {
  const metric = options.metric ?? "iv"
  const expiries = options.expiries ? uniqueExpiries(options.expiries) : deriveExpiries(quotes)
  const strikes = options.strikes
    ? uniqueFiniteNumbers(options.strikes)
    : deriveStrikes(quotes, options.strikeOrder ?? "descending")

  const columns = expiries.length
  const rows = strikes.length
  const values = new Array<number>(columns * rows).fill(Number.NaN)
  if (columns === 0 || rows === 0) {
    return { values, columns, rows, expiries, strikes, min: null, max: null }
  }

  const expiryIndex = new Map(expiries.map((expiry, i) => [expiryKey(expiry), i]))
  const strikeIndex = new Map(strikes.map((strike, i) => [strike, i]))
  const sums = new Array<number>(columns * rows).fill(0)
  const counts = new Array<number>(columns * rows).fill(0)

  for (const quote of quotes) {
    if (options.optionType !== undefined && options.optionType !== null && quote.type !== options.optionType)
      continue
    if (!Number.isFinite(quote.strike)) continue

    const value = metricValue(quote, metric)
    if (value === null) continue

    const col = expiryIndex.get(expiryKey(quote.expiry))
    const row = strikeIndex.get(quote.strike)
    if (col === undefined || row === undefined) continue

    const idx = row * columns + col
    sums[idx]! += value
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
    strikes,
    min: min === Infinity ? null : min,
    max: max === -Infinity ? null : max,
  }
}

function metricValue(quote: OptionQuote, metric: OptionMetric): number | null {
  const value = metric === "iv" ? quote.iv : quote.openInterest
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function deriveExpiries(quotes: ReadonlyArray<OptionQuote>): OptionExpiry[] {
  return uniqueExpiries(quotes.map(quote => quote.expiry)).sort(compareExpiries)
}

function deriveStrikes(quotes: ReadonlyArray<OptionQuote>, order: StrikeOrder): number[] {
  const strikes = uniqueFiniteNumbers(quotes.map(quote => quote.strike)).sort((a, b) => a - b)
  if (order === "descending") strikes.reverse()
  return strikes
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

function uniqueFiniteNumbers(values: ReadonlyArray<number>): number[] {
  const seen = new Set<number>()
  const out: number[] = []
  for (const value of values) {
    if (!Number.isFinite(value) || seen.has(value)) continue
    seen.add(value)
    out.push(value)
  }
  return out
}

function compareExpiries(a: OptionExpiry, b: OptionExpiry): number {
  if (typeof a === "number" && typeof b === "number") return a - b
  return String(a).localeCompare(String(b))
}

function expiryKey(value: OptionExpiry): string {
  return `${typeof value}:${value}`
}
