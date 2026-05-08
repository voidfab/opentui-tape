import { aggregateTicksToBars } from "../src/index.ts"
import type { OHLC, Tick } from "../src/index.ts"

export interface DemoTimeframeRebuild {
  readonly bars: readonly OHLC[]
  readonly finalizedBars: readonly OHLC[]
  readonly currentBar: number
  readonly lastPrice: number | null
}

export function rebuildDemoTimeframe(
  ticks: ReadonlyArray<Tick>,
  intervalMs: number,
  fallbackTs: number,
): DemoTimeframeRebuild {
  const bars = aggregateTicksToBars(ticks, { barIntervalMs: intervalMs })
  const lastTick = ticks[ticks.length - 1]
  return {
    bars,
    finalizedBars: bars.slice(0, -1),
    currentBar: bucketOf(lastTick?.ts ?? fallbackTs, intervalMs),
    lastPrice: lastTick?.price ?? null,
  }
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

function normalizeFallback(value: number): number {
  return Math.max(1, Math.floor(value))
}
