import { buildOptionChainSurface } from "../src/index.ts"
import type { OptionMetric, OptionQuote } from "../src/index.ts"

export interface OptionMetricDomain {
  readonly min: number
  readonly max: number
}

export function optionMetricDomain(
  quotes: ReadonlyArray<OptionQuote>,
  metric: OptionMetric,
): OptionMetricDomain {
  const surface = buildOptionChainSurface(quotes, { metric })
  if (surface.min === null || surface.max === null) return fallbackDomain(metric)

  if (metric === "iv") {
    const min = Math.max(0, roundDown(surface.min, 0.05))
    const max = Math.max(min + 0.05, roundUp(surface.max, 0.05))
    return { min, max }
  }

  if (metric === "openInterest") {
    return { min: 0, max: Math.max(100, roundUp(surface.max, 100)) }
  }

  return { min: 0, max: Math.max(1, roundUp(surface.max, 1)) }
}

export function formatOptionMetricLegend(metric: OptionMetric, domain: OptionMetricDomain): string {
  const label = metricLabel(metric)
  if (metric === "iv") return `${label} ${formatPercent(domain.min)}-${formatPercent(domain.max)}`
  if (metric === "openInterest") return `${label} ${domain.min.toFixed(0)}-${domain.max.toFixed(0)}`
  return `${label} $${domain.min.toFixed(2)}-$${domain.max.toFixed(2)}`
}

export function optionMetricTitle(metric: OptionMetric): string {
  switch (metric) {
    case "iv": return "IV surface"
    case "openInterest": return "open interest"
    case "bid": return "bid premium"
    case "ask": return "ask premium"
    case "theo": return "theoretical premium"
  }
}

function fallbackDomain(metric: OptionMetric): OptionMetricDomain {
  if (metric === "iv") return { min: 0, max: 1 }
  if (metric === "openInterest") return { min: 0, max: 100 }
  return { min: 0, max: 1 }
}

function metricLabel(metric: OptionMetric): string {
  switch (metric) {
    case "iv": return "IV"
    case "openInterest": return "OI"
    case "bid": return "BID"
    case "ask": return "ASK"
    case "theo": return "THEO"
  }
}

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`
}

function roundDown(value: number, step: number): number {
  return Math.floor(value / step) * step
}

function roundUp(value: number, step: number): number {
  return Math.ceil(value / step) * step
}
