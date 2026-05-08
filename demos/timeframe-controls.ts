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

function bucketOf(ts: number, intervalMs: number): number {
  return Math.floor(ts / intervalMs) * intervalMs
}
