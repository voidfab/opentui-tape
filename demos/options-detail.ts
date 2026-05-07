import type { OptionExpiry, OptionQuote, OptionType } from "../src/index.ts"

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

export function formatOptionDetail(label: string, quote: OptionQuote | null): string {
  if (quote === null) return `${label} no contract`
  const parts = [
    label,
    formatExpiry(quote.expiry),
    quote.strike.toString(),
  ]
  if (finite(quote.iv)) parts.push(`IV ${quote.iv.toFixed(2)}`)
  if (finite(quote.openInterest)) parts.push(`OI ${Math.round(quote.openInterest).toString()}`)
  if (finite(quote.bid)) parts.push(`B ${quote.bid.toFixed(2)}`)
  if (finite(quote.ask)) parts.push(`A ${quote.ask.toFixed(2)}`)
  if (finite(quote.theo)) parts.push(`TH ${quote.theo.toFixed(2)}`)
  if (finite(quote.delta)) parts.push(`D ${quote.delta.toFixed(2)}`)
  if (finite(quote.gamma)) parts.push(`G ${quote.gamma.toFixed(2)}`)
  if (finite(quote.theta)) parts.push(`T ${quote.theta.toFixed(2)}`)
  if (finite(quote.vega)) parts.push(`V ${quote.vega.toFixed(2)}`)
  return parts.join(" ")
}

function finite(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function formatExpiry(expiry: OptionExpiry): string {
  if (typeof expiry === "number") return String(expiry)
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(expiry)
  return match ? `${match[2]}/${match[3]}` : expiry
}

function expiryKey(value: OptionExpiry): string {
  return `${typeof value}:${value}`
}
