import type { OHLC } from "../types.ts"

/** A single x-axis tick: column index and the formatted label to draw there. */
export interface XAxisTick {
  /** Column index from the left of the axis area, 0-indexed. */
  readonly col: number
  /** Bar timestamp at this tick in milliseconds. */
  readonly ts: number
  /** Pre-formatted label string. */
  readonly label: string
}

export interface XAxisOptions {
  /**
   * Number of ticks to place across the width. Default 3 (start, middle,
   * end). Pass 5+ for denser axes; ticks distribute as evenly as the
   * column geometry allows.
   */
  readonly tickCount?: number
  /**
   * How to format each timestamp. If omitted, picks `"time"` for
   * intra-day intervals (`barInterval < 24h`) and `"date"` otherwise.
   * Custom formatters receive the timestamp and the bar interval.
   */
  readonly format?: "time" | "date" | "datetime" | ((ts: number, barInterval: number) => string)
  /**
   * The bar interval in milliseconds — affects auto label format and is
   * passed to custom formatters. Default 60_000 (one minute).
   */
  readonly barInterval?: number
  /** Locale for time / date formatting. Default `"en-US"`. */
  readonly locale?: string
}

/**
 * Compute x-axis tick positions for a bar series rendered into a fixed
 * column width. Bars are right-anchored (matching `Candle`'s layout):
 * the most recent bar sits at the rightmost column. When fewer bars
 * than columns exist, the leading columns are blank and ticks fall on
 * actual bar columns only.
 *
 * Pure function — no I/O, no allocation per tick beyond the result
 * array.
 *
 * Example:
 *
 *   const ticks = xAxisTicks(bars, 60, { tickCount: 3 })
 *   // → [{ col: <leftmost-bar-col>, ts: ..., label: "09:30" },
 *   //    { col: <middle>,           ts: ..., label: "10:00" },
 *   //    { col: 59,                 ts: ..., label: "10:30" }]
 *
 * Width 0 or empty bars return an empty list.
 */
export function xAxisTicks(
  bars: ReadonlyArray<OHLC>,
  width: number,
  opts: XAxisOptions = {},
): XAxisTick[] {
  if (width <= 0 || bars.length === 0) return []
  const tickCount = clampInt(opts.tickCount ?? 3, 1, width)
  const barInterval = opts.barInterval ?? 60_000
  const format = opts.format ?? (barInterval < 24 * 60 * 60 * 1000 ? "time" : "date")
  const locale = opts.locale ?? "en-US"

  // Right-anchor: the trailing `visibleBars` bars occupy columns
  // [width - visibleBars, width - 1]. Earlier columns are blank.
  const visibleBars = Math.min(bars.length, width)
  const startCol = width - visibleBars
  const startBar = bars.length - visibleBars

  if (visibleBars === 1 || tickCount === 1) {
    const onlyCol = width - 1
    const onlyBar = bars[bars.length - 1]!
    return [{ col: onlyCol, ts: onlyBar.ts, label: formatTs(onlyBar.ts, barInterval, format, locale) }]
  }

  const ticks: XAxisTick[] = []
  for (let i = 0; i < tickCount; i++) {
    const t = i / (tickCount - 1)
    const col = startCol + Math.round(t * (visibleBars - 1))
    const barIdx = startBar + (col - startCol)
    const bar = bars[barIdx]!
    ticks.push({ col, ts: bar.ts, label: formatTs(bar.ts, barInterval, format, locale) })
  }
  return ticks
}

/**
 * Render a row of x-axis labels as a single string of length `width`.
 * Spaces fill the gaps.
 *
 * Collision handling:
 * - A label whose right edge would exceed `width` shifts left until it
 *   fits.
 * - A label that would overlap a label already drawn earlier in the
 *   row is dropped silently. This means tick order matters: callers
 *   should pass ticks in the order they want priority. The conventional
 *   order from `xAxisTicks` (left-to-right) gives the leftmost label
 *   priority on collisions.
 *
 * Pure presentation helper — useful for the X-axis Renderable, but
 * also usable directly by tests / consumers that want a one-shot
 * string instead of per-cell ops.
 */
export function renderXAxisRow(ticks: ReadonlyArray<XAxisTick>, width: number): string {
  if (width <= 0) return ""
  const out = Array.from({ length: width }, () => " ")
  const occupied = new Uint8Array(width)
  for (const tick of ticks) {
    const len = tick.label.length
    if (len === 0) continue
    let start = tick.col
    if (start + len > width) start = Math.max(0, width - len)
    if (start < 0) start = 0
    if (start + len > width) continue
    let collides = false
    for (let i = 0; i < len; i++) {
      if (occupied[start + i] === 1) { collides = true; break }
    }
    if (collides) continue
    for (let i = 0; i < len; i++) {
      out[start + i] = tick.label[i]!
      occupied[start + i] = 1
    }
  }
  return out.join("")
}

function formatTs(
  ts: number,
  barInterval: number,
  format: XAxisOptions["format"],
  locale: string,
): string {
  if (typeof format === "function") return format(ts, barInterval)
  const date = new Date(ts)
  if (format === "time") {
    return date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false })
  }
  if (format === "date") {
    return date.toLocaleDateString(locale, { month: "short", day: "2-digit" })
  }
  return date.toLocaleString(locale, {
    month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  })
}

function clampInt(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo
  return Math.max(lo, Math.min(hi, Math.floor(n)))
}
