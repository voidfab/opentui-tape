import type { OHLC, Tick } from "../types.ts"

export type LineBarValue = "close" | "hl2" | "hlc3" | "ohlc4"

export interface LineBarsOptions {
  readonly value?: LineBarValue
}

export interface RangeBarsOptions {
  /** Price distance required before the active range bar is closed. */
  readonly rangeSize: number
  /** Include the still-forming final bar. Default true. */
  readonly includePartial?: boolean
}

export function heikinAshiBars(bars: ReadonlyArray<OHLC>): OHLC[] {
  const out: OHLC[] = []
  let prevOpen = 0
  let prevClose = 0

  for (const bar of bars) {
    if (!isFiniteBar(bar)) continue

    const close = (bar.open + bar.high + bar.low + bar.close) / 4
    const open = out.length === 0
      ? (bar.open + bar.close) / 2
      : (prevOpen + prevClose) / 2
    const high = Math.max(bar.high, open, close)
    const low = Math.min(bar.low, open, close)
    const next = makeBar(bar.ts, open, high, low, close, bar.volume)

    out.push(next)
    prevOpen = open
    prevClose = close
  }

  return out
}

export function lineBars(bars: ReadonlyArray<OHLC>, options: LineBarsOptions = {}): OHLC[] {
  const valueMode = options.value ?? "close"
  const out: OHLC[] = []

  for (const bar of bars) {
    if (!isFiniteBar(bar)) continue
    const value = lineValue(bar, valueMode)
    out.push(makeBar(bar.ts, value, value, value, value, bar.volume))
  }

  return out
}

export function aggregateTicksToRangeBars(
  ticks: ReadonlyArray<Tick>,
  options: RangeBarsOptions,
): OHLC[] {
  const rangeSize = options.rangeSize
  if (!Number.isFinite(rangeSize) || rangeSize <= 0) return []

  const includePartial = options.includePartial ?? true
  const out: OHLC[] = []
  let current: MutableBar | null = null

  for (const tick of ticks) {
    if (!Number.isFinite(tick.ts) || !Number.isFinite(tick.price)) continue
    const size = tick.size !== undefined && Number.isFinite(tick.size) && tick.size >= 0
      ? tick.size
      : 0

    if (current === null) {
      current = {
        ts: tick.ts,
        open: tick.price,
        high: tick.price,
        low: tick.price,
        close: tick.price,
        volume: size,
      }
      continue
    }

    current.high = Math.max(current.high, tick.price)
    current.low = Math.min(current.low, tick.price)
    current.close = tick.price
    current.volume += size

    if (current.high - current.low >= rangeSize) {
      out.push(freezeBar(current))
      current = null
    }
  }

  if (includePartial && current !== null) out.push(freezeBar(current))
  return out
}

interface MutableBar {
  ts: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

function isFiniteBar(bar: OHLC): boolean {
  return Number.isFinite(bar.ts)
    && Number.isFinite(bar.open)
    && Number.isFinite(bar.high)
    && Number.isFinite(bar.low)
    && Number.isFinite(bar.close)
}

function lineValue(bar: OHLC, mode: LineBarValue): number {
  switch (mode) {
    case "close": return bar.close
    case "hl2": return (bar.high + bar.low) / 2
    case "hlc3": return (bar.high + bar.low + bar.close) / 3
    case "ohlc4": return (bar.open + bar.high + bar.low + bar.close) / 4
  }
}

function makeBar(
  ts: number,
  open: number,
  high: number,
  low: number,
  close: number,
  volume: number | undefined,
): OHLC {
  return {
    ts,
    open,
    high,
    low,
    close,
    ...(volume !== undefined && Number.isFinite(volume) && volume > 0 ? { volume } : {}),
  }
}

function freezeBar(bar: MutableBar): OHLC {
  return makeBar(bar.ts, bar.open, bar.high, bar.low, bar.close, bar.volume)
}
