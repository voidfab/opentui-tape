import type { OptionExpiry, OptionMetric, OptionQuote, OptionType } from "../src/index.ts"

export interface OptionSelection {
  readonly expiry: OptionExpiry
  readonly strike: number
}

export function selectedOptionQuote(
  quotes: ReadonlyArray<OptionQuote>,
  selection: OptionSelection,
  type: OptionType,
): OptionQuote | null {
  return quotes.find(quote =>
    quote.type === type &&
    quote.strike === selection.strike &&
    expiryKey(quote.expiry) === expiryKey(selection.expiry),
  ) ?? null
}

export function formatOptionDetail(label: string, quote: OptionQuote | null, focusMetric?: OptionMetric): string {
  if (quote === null) return `${label} no contract`
  const parts = [
    label,
    formatExpiry(quote.expiry),
    quote.strike.toString(),
  ]
  const metricParts = optionMetricParts(quote)
  if (focusMetric !== undefined) {
    const focused = metricParts.find(part => part.metric === focusMetric)
    if (focused !== undefined) parts.push(focused.focused)
  }
  for (const part of metricParts) {
    if (part.metric === focusMetric) continue
    parts.push(part.compact)
  }
  if (finite(quote.delta)) parts.push(`D ${quote.delta.toFixed(2)}`)
  if (finite(quote.gamma)) parts.push(`G ${quote.gamma.toFixed(2)}`)
  if (finite(quote.theta)) parts.push(`T ${quote.theta.toFixed(2)}`)
  if (finite(quote.vega)) parts.push(`V ${quote.vega.toFixed(2)}`)
  return parts.join(" ")
}

function finite(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function optionMetricParts(quote: OptionQuote): Array<{ metric: OptionMetric, compact: string, focused: string }> {
  const parts: Array<{ metric: OptionMetric, compact: string, focused: string }> = []
  if (finite(quote.iv)) parts.push({ metric: "iv", compact: `IV ${quote.iv.toFixed(2)}`, focused: `IV ${quote.iv.toFixed(2)}` })
  if (finite(quote.openInterest)) {
    const value = Math.round(quote.openInterest).toString()
    parts.push({ metric: "openInterest", compact: `OI ${value}`, focused: `OI ${value}` })
  }
  if (finite(quote.bid)) parts.push({ metric: "bid", compact: `B ${quote.bid.toFixed(2)}`, focused: `BID ${quote.bid.toFixed(2)}` })
  if (finite(quote.ask)) parts.push({ metric: "ask", compact: `A ${quote.ask.toFixed(2)}`, focused: `ASK ${quote.ask.toFixed(2)}` })
  if (finite(quote.theo)) parts.push({ metric: "theo", compact: `TH ${quote.theo.toFixed(2)}`, focused: `THEO ${quote.theo.toFixed(2)}` })
  return parts
}

function formatExpiry(expiry: OptionExpiry): string {
  if (typeof expiry === "number") return String(expiry)
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(expiry)
  return match ? `${match[2]}/${match[3]}` : expiry
}

function expiryKey(value: OptionExpiry): string {
  return `${typeof value}:${value}`
}
