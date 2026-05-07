import type { OHLC, Tick } from "../types.ts"

export interface AggregateTicksOptions {
  /** Bar interval in milliseconds. */
  readonly barIntervalMs: number
}

/**
 * Aggregate tick records into OHLCV bars by timestamp bucket.
 *
 * Buckets are keyed by `floor(ts / barIntervalMs) * barIntervalMs`.
 * Bars are returned oldest first. Within each bucket, open is the first
 * finite-price tick seen and close is the last finite-price tick seen.
 */
export function aggregateTicksToBars(
  ticks: ReadonlyArray<Tick>,
  options: AggregateTicksOptions,
): OHLC[] {
  const interval = options.barIntervalMs
  if (!Number.isFinite(interval) || interval <= 0) return []

  const buckets = new Map<number, OHLC>()
  for (const tick of ticks) {
    if (!Number.isFinite(tick.ts) || !Number.isFinite(tick.price)) continue
    const bucket = Math.floor(tick.ts / interval) * interval
    const size = tick.size !== undefined && Number.isFinite(tick.size) && tick.size >= 0
      ? tick.size
      : 0
    const existing = buckets.get(bucket)
    if (existing === undefined) {
      buckets.set(bucket, {
        ts: bucket,
        open: tick.price,
        high: tick.price,
        low: tick.price,
        close: tick.price,
        ...(size > 0 ? { volume: size } : {}),
      })
      continue
    }

    const volume = (existing.volume ?? 0) + size
    buckets.set(bucket, {
      ts: existing.ts,
      open: existing.open,
      high: tick.price > existing.high ? tick.price : existing.high,
      low: tick.price < existing.low ? tick.price : existing.low,
      close: tick.price,
      ...(volume > 0 ? { volume } : {}),
    })
  }

  return [...buckets.values()].sort((a, b) => a.ts - b.ts)
}
