import {
  aggregateTicksToBars,
  aggregateTicksToRangeBars,
  heikinAshiBars,
  lineBars,
} from "../src/index.ts"
import type { CandleStyle, OHLC, Tick } from "../src/index.ts"

export const DEMO_CHART_MODES = ["candles", "box", "ohlc", "heikin-ashi", "line", "range"] as const
export type DemoChartMode = typeof DEMO_CHART_MODES[number]

export const DEMO_RANGE_SIZES = [0.25, 0.5, 1] as const

export interface DemoTimeframeRebuild {
  readonly bars: readonly OHLC[]
  readonly finalizedBars: readonly OHLC[]
  readonly currentBar: number
  readonly lastPrice: number | null
}

export interface DemoBarBuildOptions {
  readonly mode?: DemoChartMode
  readonly rangeSize?: number
}

export function rebuildDemoTimeframe(
  ticks: ReadonlyArray<Tick>,
  intervalMs: number,
  fallbackTs: number,
  options: DemoBarBuildOptions = {},
): DemoTimeframeRebuild {
  const bars = buildDemoBars(ticks, intervalMs, options)
  const lastTick = ticks[ticks.length - 1]
  return {
    bars,
    finalizedBars: bars.slice(0, -1),
    currentBar: bucketOf(lastTick?.ts ?? fallbackTs, intervalMs),
    lastPrice: lastTick?.price ?? null,
  }
}

export function buildDemoBars(
  ticks: ReadonlyArray<Tick>,
  intervalMs: number,
  options: DemoBarBuildOptions = {},
): OHLC[] {
  const mode = options.mode ?? "candles"
  if (mode === "range") {
    return aggregateTicksToRangeBars(ticks, {
      rangeSize: options.rangeSize ?? DEMO_RANGE_SIZES[0]!,
    })
  }

  const bars = aggregateTicksToBars(ticks, { barIntervalMs: intervalMs })
  switch (mode) {
    case "candles":
    case "box":
    case "ohlc":
      return bars
    case "heikin-ashi": return heikinAshiBars(bars)
    case "line": return lineBars(bars)
  }
}

export function formatDemoChartMode(mode: DemoChartMode, rangeSize: number = DEMO_RANGE_SIZES[0]!): string {
  switch (mode) {
    case "candles": return "candles"
    case "box": return "box"
    case "ohlc": return "OHLC"
    case "heikin-ashi": return "HA"
    case "line": return "line"
    case "range": return `range=${formatRangeSize(rangeSize)}`
  }
}

export function candleStyleForDemoChartMode(mode: DemoChartMode): CandleStyle {
  switch (mode) {
    case "box": return "box"
    case "ohlc":
    case "range":
      return "bar"
    case "candles":
    case "heikin-ashi":
    case "line":
      return "block"
  }
}

export function isLineDemoChartMode(mode: DemoChartMode): boolean {
  return mode === "line"
}

export function formatRebuildWindow(used: number, max: number | null): string {
  const safeUsed = Math.max(0, Math.floor(used))
  if (max === null) return `${safeUsed}/all`
  return `${safeUsed}/${Math.max(0, Math.floor(max))}`
}

export function parseRebuildTickLimit(
  value: string | undefined,
  fallback: number,
): number | null {
  const raw = value?.trim().toLowerCase()
  if (raw === "all" || raw === "unbounded") return null
  if (raw === undefined || raw.length === 0) return normalizeFallback(fallback)
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed < 1) return normalizeFallback(fallback)
  return Math.floor(parsed)
}

function bucketOf(ts: number, intervalMs: number): number {
  return Math.floor(ts / intervalMs) * intervalMs
}

function formatRangeSize(value: number): string {
  return Number.isInteger(value) ? value.toString() : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")
}

function normalizeFallback(value: number): number {
  return Math.max(1, Math.floor(value))
}
