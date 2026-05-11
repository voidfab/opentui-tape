import { RGBA } from "@opentui/core"
import { buildOptionChainSurface, ivSurfaceGradient } from "../src/index.ts"
import type { OptionChainTheme, OptionMetric, OptionQuote } from "../src/index.ts"

export interface OptionMetricDomain {
  readonly min: number
  readonly max: number
}

export const OPTION_HEATMAP_SENSITIVITIES = [0.5, 1, 2] as const
export const OPTION_HEATMAP_THEMES = ["surface", "side"] as const
export type OptionHeatmapTheme = typeof OPTION_HEATMAP_THEMES[number]

export interface OptionsDemoArgs {
  readonly quotesPath: string | null
  readonly metric: OptionMetric | null
  readonly heatmapTheme: OptionHeatmapTheme | null
  readonly sensitivity: number | null
  readonly expiry: string | null
  readonly strike: number | null
}

export interface OptionsScreenshotManifest {
  readonly kind: "options-screenshot"
  readonly version: 1
  readonly createdAt: string
  readonly pngPath: string
  readonly metric: OptionMetric
  readonly heatmapTheme: OptionHeatmapTheme
  readonly sensitivity: number
  readonly expiry: string
  readonly strike: number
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

export function parseOptionsDemoArgs(argv: ReadonlyArray<string>): OptionsDemoArgs {
  let quotesPath: string | null = null
  let metric: OptionMetric | null = null
  let heatmapTheme: OptionHeatmapTheme | null = null
  let sensitivity: number | null = null
  let expiry: string | null = null
  let strike: number | null = null
  for (const arg of argv) {
    if (arg.startsWith("--quotes=")) {
      quotesPath = arg.slice("--quotes=".length)
    } else if (arg.startsWith("--metric=")) {
      metric = parseOptionChoice(arg.slice("--metric=".length), ["iv", "openInterest", "bid", "ask", "theo"], "metric")
    } else if (arg.startsWith("--theme=")) {
      heatmapTheme = parseOptionChoice(arg.slice("--theme=".length), OPTION_HEATMAP_THEMES, "theme")
    } else if (arg.startsWith("--sens=") || arg.startsWith("--sensitivity=")) {
      const raw = arg.includes("--sens=") ? arg.slice("--sens=".length) : arg.slice("--sensitivity=".length)
      const parsed = Number(raw)
      if (!Number.isFinite(parsed) || parsed <= 0) throw new Error(`invalid --sensitivity=${raw}`)
      sensitivity = parsed
    } else if (arg.startsWith("--expiry=")) {
      expiry = arg.slice("--expiry=".length)
    } else if (arg.startsWith("--strike=")) {
      const raw = arg.slice("--strike=".length)
      const parsed = Number(raw)
      if (!Number.isFinite(parsed)) throw new Error(`invalid --strike=${raw}`)
      strike = parsed
    } else if (!arg.startsWith("--") && quotesPath === null) {
      quotesPath = arg
    }
  }
  return { quotesPath, metric, heatmapTheme, sensitivity, expiry, strike }
}

function parseOptionChoice<const T extends string>(value: string, choices: ReadonlyArray<T>, name: string): T {
  if ((choices as ReadonlyArray<string>).includes(value)) return value as T
  throw new Error(`invalid --${name}=${value}; expected ${choices.join("|")}`)
}

export function formatOptionMetricLegend(metric: OptionMetric, domain: OptionMetricDomain): string {
  const label = metricLabel(metric)
  if (metric === "iv") return `${label} ${formatPercent(domain.min)}-${formatPercent(domain.max)}`
  if (metric === "openInterest") return `${label} ${domain.min.toFixed(0)}-${domain.max.toFixed(0)}`
  return `${label} $${domain.min.toFixed(2)}-$${domain.max.toFixed(2)}`
}

export function formatOptionColorLegend(
  metric: OptionMetric,
  domain: OptionMetricDomain,
  steps: number = 12,
): string {
  const count = Math.max(2, Math.floor(steps))
  const ramp = "▁▂▃▄▅▆▇█"
  let swatches = ""
  for (let i = 0; i < count; i++) {
    const idx = Math.round((i / (count - 1)) * (ramp.length - 1))
    swatches += ramp[idx]
  }
  return `${formatOptionMetricValue(metric, domain.min)} ${swatches} ${formatOptionMetricValue(metric, domain.max)}`
}

export function optionLegendPalette(
  metric: OptionMetric,
  heatmapTheme: OptionHeatmapTheme = "surface",
  steps = 16,
): RGBA[] {
  const theme = optionSideTheme("call", metric, heatmapTheme)
  const palette = theme.palette ?? ivSurfaceGradient(160)
  const count = Math.max(2, Math.floor(steps))
  if (palette.length === count) return [...palette]
  const out: RGBA[] = []
  for (let i = 0; i < count; i++) {
    const idx = Math.round((i / (count - 1)) * (palette.length - 1))
    out.push(palette[idx]!)
  }
  return out
}

export function adjustOptionMetricDomain(
  domain: OptionMetricDomain,
  sensitivity: number,
): OptionMetricDomain {
  if (!Number.isFinite(sensitivity) || sensitivity <= 0 || domain.max <= domain.min) return domain
  const mid = (domain.min + domain.max) / 2
  const halfWidth = ((domain.max - domain.min) / 2) / sensitivity
  return {
    min: Math.max(0, mid - halfWidth),
    max: Math.max(mid + halfWidth, mid),
  }
}

export function formatOptionHeatmapSensitivity(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "sens ?"
  return `sens ${value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}x`
}

export function formatOptionSideMetricLegend(
  side: "call" | "put",
  metric: OptionMetric,
  domain: OptionMetricDomain,
): string {
  return `${optionSideLabel(side)} · ${formatOptionMetricLegend(metric, domain)}`
}

export function optionSideTheme(
  side: "call" | "put",
  metric: OptionMetric = "iv",
  heatmapTheme: OptionHeatmapTheme = "surface",
): Partial<OptionChainTheme> {
  const useSurfacePalette = heatmapTheme === "surface" && metric === "iv"
  if (side === "call") {
    return {
      palette: useSurfacePalette
        ? ivSurfaceGradient(160)
        : [
          RGBA.fromValues(0.02, 0.18, 0.16, 1),
          RGBA.fromValues(0.03, 0.60, 0.50, 1),
          RGBA.fromValues(0.30, 0.82, 0.31, 1),
          RGBA.fromValues(0.00, 0.90, 0.46, 1),
        ],
      header: RGBA.fromValues(0.33, 0.88, 0.70, 1),
      strike: RGBA.fromValues(0.58, 0.72, 0.68, 1),
      selection: RGBA.fromValues(0.86, 1.00, 0.75, 1),
    }
  }

  return {
    palette: useSurfacePalette
      ? ivSurfaceGradient(160)
      : [
        RGBA.fromValues(0.17, 0.06, 0.24, 1),
        RGBA.fromValues(0.48, 0.12, 0.62, 1),
        RGBA.fromValues(0.88, 0.25, 0.98, 1),
        RGBA.fromValues(0.95, 0.21, 0.27, 1),
      ],
    header: RGBA.fromValues(0.96, 0.46, 0.70, 1),
    strike: RGBA.fromValues(0.72, 0.60, 0.70, 1),
    selection: RGBA.fromValues(1.00, 0.82, 0.90, 1),
  }
}

export function formatOptionHeatmapTheme(theme: OptionHeatmapTheme): string {
  return theme === "surface" ? "theme surface" : "theme side"
}

export function formatOptionsScreenshotName(metric: OptionMetric, theme: OptionHeatmapTheme, iso = new Date().toISOString()): string {
  const safeTs = iso.replace(/[:.]/g, "-")
  return `options-${metric}-${theme}-${safeTs}.png`
}

export function optionsScreenshotManifestPath(pngPath: string): string {
  return pngPath.endsWith(".png") ? `${pngPath.slice(0, -4)}.options.json` : `${pngPath}.options.json`
}

export function buildOptionsScreenshotManifest(args: Omit<OptionsScreenshotManifest, "kind" | "version">): OptionsScreenshotManifest {
  return {
    kind: "options-screenshot",
    version: 1,
    ...args,
  }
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

export function formatOptionMetricValue(metric: OptionMetric, value: number): string {
  if (metric === "iv") return formatPercent(value)
  if (metric === "openInterest") return value.toFixed(0)
  return `$${value.toFixed(2)}`
}

function optionSideLabel(side: "call" | "put"): string {
  return side === "call" ? "CALLS" : "PUTS"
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
