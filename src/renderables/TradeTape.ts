import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import type { Tick } from "../types.ts"

export interface TradeTapeTheme {
  /** Timestamp column. */
  readonly time: RGBA
  /** Buyer-initiated trade (`tick.side === "ask"` — taker hit the ask). */
  readonly buy: RGBA
  /** Seller-initiated trade (`tick.side === "bid"` — taker hit the bid). */
  readonly sell: RGBA
  /** Side-unspecified or `tick.side === "trade"`. */
  readonly neutral: RGBA
  /** Size column colour. */
  readonly size: RGBA
  /** Cell background. */
  readonly bg: RGBA
}

export function defaultTradeTapeTheme(): TradeTapeTheme {
  return {
    time:    RGBA.fromValues(0.50, 0.50, 0.50, 1),
    buy:     RGBA.fromValues(0.40, 0.85, 0.55, 1),
    sell:    RGBA.fromValues(0.95, 0.35, 0.40, 1),
    neutral: RGBA.fromValues(0.75, 0.75, 0.75, 1),
    size:    RGBA.fromValues(0.65, 0.65, 0.65, 1),
    bg:      RGBA.fromValues(0,    0,    0,    1),
  }
}

export interface TradeTapeOptions extends RenderableOptions<TradeTapeRenderable> {
  /** Initial trade list. Order is "newest first" — index 0 renders at the top. */
  trades?: ReadonlyArray<Tick>
  /**
   * Maximum stored trades. Older entries beyond this are dropped on push.
   * If omitted, defaults to `height` so the buffer matches what's visible.
   * Set higher than `height` if you want the buffer to outlast the visible
   * window (e.g. for a "scroll-to-history" feature later).
   */
  capacity?: number
  /** Decimals shown for the price column. Default 2. */
  pricePrecision?: number
  /** Show the timestamp column. Default true. */
  showTimestamp?: boolean
  /** Show the size column. Default true. */
  showSize?: boolean
  /** Theme overrides. */
  theme?: Partial<TradeTapeTheme>
}

/**
 * Scrolling list of recent trade prints — the "ticker tape" half of
 * the package's name made literal.
 *
 * Layout per row:
 *
 *     HH:MM:SS  100.05↑  4
 *     HH:MM:SS   99.95↓ 12
 *
 * Newest trade renders at the top, older trades scroll down and off
 * the bottom. The arrow next to the price reflects taker direction:
 * `↑` for buyer-initiated (hit the ask), `↓` for seller-initiated
 * (hit the bid), `·` when the side is unknown. Price text colour
 * matches the arrow.
 *
 * Streaming use: call `push(tick)` once per print. The internal ring
 * buffer is a pre-allocated array (capacity = `capacity` option, or
 * `height` if omitted) — push is O(1) and never allocates after
 * construction. Bulk replace via `setTrades(...)` for backfill.
 */
export class TradeTapeRenderable extends Renderable {
  private buffer: Tick[]
  private writeIdx: number
  private filled: number
  private pricePrecision: number
  private showTimestamp: boolean
  private showSize: boolean
  private theme: TradeTapeTheme

  constructor(ctx: RenderContext, options: TradeTapeOptions) {
    super(ctx, options)
    const cap = Math.max(1, options.capacity ?? Math.max(1, this.height))
    this.buffer = new Array<Tick>(cap)
    this.writeIdx = 0
    this.filled = 0
    this.pricePrecision = clampInt(options.pricePrecision ?? 2, 0, 8)
    this.showTimestamp = options.showTimestamp ?? true
    this.showSize = options.showSize ?? true
    this.theme = { ...defaultTradeTapeTheme(), ...(options.theme ?? {}) }
    if (options.trades) this.setTrades(options.trades)
  }

  /**
   * Push a single tick onto the head of the tape. O(1) amortised — the
   * underlying storage is a ring buffer; once filled, the oldest entry
   * is overwritten in place rather than rotated.
   */
  push(tick: Tick): void {
    this.buffer[this.writeIdx] = tick
    this.writeIdx = (this.writeIdx + 1) % this.buffer.length
    if (this.filled < this.buffer.length) this.filled++
    this.requestRender()
  }

  /**
   * Replace the entire history. Order is "newest first" — index 0
   * becomes the top row. Truncates to the configured capacity and
   * drops older entries silently.
   */
  setTrades(trades: ReadonlyArray<Tick>): void {
    const cap = this.buffer.length
    const used = Math.min(trades.length, cap)
    // Walk newest-first input in REVERSE order so the writeIdx ends
    // up positioned correctly (next push goes after the most recent).
    for (let i = used - 1; i >= 0; i--) {
      this.buffer[i] = trades[used - 1 - i]!
    }
    this.writeIdx = used % cap
    this.filled = used
    this.requestRender()
  }

  /** Drop all stored trades. */
  clear(): void {
    this.writeIdx = 0
    this.filled = 0
    this.requestRender()
  }

  /** Number of stored trades (≤ capacity). */
  size(): number {
    return this.filled
  }

  /** Merge partial theme overrides. */
  setTheme(partial: Partial<TradeTapeTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  /**
   * Resize the ring buffer. Preserves up to the new capacity's worth
   * of most-recent entries. Useful when the tape's `height` changes
   * after a parent layout reflow.
   */
  setCapacity(capacity: number): void {
    const cap = Math.max(1, Math.floor(capacity))
    if (cap === this.buffer.length) return
    const recent = this.collectNewestFirst()
    this.buffer = new Array<Tick>(cap)
    const used = Math.min(recent.length, cap)
    for (let i = used - 1; i >= 0; i--) {
      this.buffer[i] = recent[used - 1 - i]!
    }
    this.writeIdx = used % cap
    this.filled = used
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)
    if (this.filled === 0) return

    const widths = computeColumnWidths(width, this.showTimestamp, this.showSize, this.pricePrecision)
    const visible = Math.min(this.filled, height)

    for (let row = 0; row < visible; row++) {
      // Walk the ring backwards from writeIdx-1 → newest at row 0.
      const idx = (this.writeIdx - 1 - row + this.buffer.length * 2) % this.buffer.length
      const tick = this.buffer[idx]
      if (tick === undefined) continue
      this.renderRow(buffer, this.y + row, tick, widths)
    }
  }

  private renderRow(
    buffer: OptimizedBuffer,
    y: number,
    tick: Tick,
    widths: ColumnWidths,
  ): void {
    const { time, price, size, gap1, gap2 } = widths
    const tone = sideTone(tick.side, this.theme)

    let col = this.x
    if (time > 0) {
      const text = padLeft(formatTime(tick.ts), time)
      buffer.drawText(text, col, y, this.theme.time, this.theme.bg)
      col += time + gap1
    }
    if (price > 0) {
      const arrow = sideArrow(tick.side)
      const text = padLeft(`${tick.price.toFixed(this.pricePrecision)}${arrow}`, price)
      buffer.drawText(text, col, y, tone, this.theme.bg)
      col += price + gap2
    }
    if (size > 0) {
      const text = padLeft(formatSize(tick.size), size)
      buffer.drawText(text, col, y, this.theme.size, this.theme.bg)
    }
  }

  private collectNewestFirst(): Tick[] {
    const out: Tick[] = []
    for (let i = 0; i < this.filled; i++) {
      const idx = (this.writeIdx - 1 - i + this.buffer.length * 2) % this.buffer.length
      const tick = this.buffer[idx]
      if (tick !== undefined) out.push(tick)
    }
    return out
  }
}

interface ColumnWidths {
  time: number
  price: number
  size: number
  gap1: number
  gap2: number
}

function computeColumnWidths(
  width: number,
  showTimestamp: boolean,
  showSize: boolean,
  precision: number,
): ColumnWidths {
  // Time is always 8 chars (HH:MM:SS); price gets a precision-derived
  // natural width PLUS an arrow column; size gets whatever remains,
  // capped at 6 cells.
  //
  // Allocation priority: time → price → size. Columns are dropped (not
  // truncated) when there isn't room for them. Price is the load-bearing
  // column — the others can collapse but truncating a price silently
  // loses the leading digit and is worse than no price at all.
  const PRICE_NATURAL = 4 + precision + 1 // e.g. 7 for precision=2 (`NNN.NN↑`)

  let remaining = width
  const time = showTimestamp && remaining >= 8 ? 8 : 0
  remaining -= time
  const gap1 = time > 0 && remaining >= 1 + PRICE_NATURAL ? 1 : 0
  remaining -= gap1

  // If we can't fit the natural price width, shrink it down to the bare
  // precision string (no arrow) before giving up entirely.
  let price = 0
  if (remaining >= PRICE_NATURAL) price = PRICE_NATURAL
  else if (remaining >= 4 + precision) price = 4 + precision
  remaining -= price

  let size = 0
  let gap2 = 0
  if (showSize && price > 0 && remaining >= 1 + 1) {
    gap2 = 1
    size = Math.min(6, remaining - gap2)
  } else if (showSize && time === 0 && remaining >= 1) {
    // No time column means no gap1 either — size can sit immediately
    // adjacent to price with one gap cell between.
    if (remaining >= 2) { gap2 = 1; size = Math.min(6, remaining - 1) }
  }

  return { time, price, size, gap1, gap2 }
}

function sideTone(side: Tick["side"] | undefined, theme: TradeTapeTheme): RGBA {
  if (side === "ask") return theme.buy
  if (side === "bid") return theme.sell
  return theme.neutral
}

function sideArrow(side: Tick["side"] | undefined): string {
  if (side === "ask") return "↑"
  if (side === "bid") return "↓"
  return "·"
}

function formatTime(ts: number): string {
  // Render as wall-clock HH:MM:SS in UTC. Ticks from `syntheticTicks`
  // start at 0 by default; that renders as "00:00:00" which is the
  // canonical "tick zero" badge. Real-feed timestamps in ms-since-epoch
  // render as their local UTC time.
  if (!Number.isFinite(ts)) return "--:--:--"
  const secondsTotal = Math.floor(ts / 1000)
  const h = Math.floor(secondsTotal / 3600) % 24
  const m = Math.floor(secondsTotal / 60) % 60
  const s = secondsTotal % 60
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

function formatSize(size: number | undefined): string {
  if (size === undefined || !Number.isFinite(size)) return "—"
  if (size >= 1e9) return (size / 1e9).toFixed(1) + "B"
  if (size >= 1e6) return (size / 1e6).toFixed(1) + "M"
  if (size >= 1e4) return (size / 1e3).toFixed(1) + "K"
  if (Number.isInteger(size)) return String(size)
  return size.toFixed(2)
}

function padLeft(text: string, width: number): string {
  if (text.length >= width) return text.slice(0, width)
  return " ".repeat(width - text.length) + text
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  const n = Math.floor(value)
  return n < min ? min : n > max ? max : n
}

export { TradeTapeRenderable as TradeTape }
