import type { CellOp, Rect, DepthLevel } from "../types.ts"
import type { RGBA } from "@opentui/core"
import { horizontalFill } from "./sv-builders.ts"
import { InvalidRectError } from "../errors.ts"

/**
 * Theme for the depth ladder.
 *
 * `bidFg` colours bid-side bars; `askFg` colours ask-side bars.
 * `bg` is used wherever no ink is drawn.
 */
export interface DepthTheme {
  readonly bidFg: RGBA
  readonly askFg: RGBA
  readonly bg: RGBA
}

export type DepthViewMode = "level" | "cumulativeFromMid"

export interface DepthTransformOptions {
  /** Per-price-level bars, or cumulative liquidity from spread outward. */
  readonly mode?: DepthViewMode
  /** Optional price bucket size. Asks round up, bids round down. */
  readonly priceGroup?: number | null
}

/**
 * Normalize book levels before rendering. The function preserves the
 * OrderBook display contract: asks are highest-price first, bids are
 * highest-price first. In cumulative mode, sizes accumulate away from
 * the midpoint/spread so farther rows include all nearer liquidity.
 */
export function transformDepthLevels(
  levels: ReadonlyArray<DepthLevel>,
  options: DepthTransformOptions = {},
): DepthLevel[] {
  const grouped = groupDepthLevels(levels, options.priceGroup ?? null)
  if ((options.mode ?? "level") === "level") return grouped
  return cumulativeFromMid(grouped)
}

function groupDepthLevels(levels: ReadonlyArray<DepthLevel>, priceGroup: number | null): DepthLevel[] {
  const validGroup = Number.isFinite(priceGroup) && priceGroup !== null && priceGroup > 0
    ? priceGroup
    : null
  if (validGroup === null) {
    return levels.filter(isFiniteLevel).map(level => ({ ...level }))
  }

  const buckets = new Map<string, DepthLevel>()
  for (const level of levels) {
    if (!isFiniteLevel(level)) continue
    const price = bucketPrice(level.price, validGroup, level.side)
    const key = `${level.side}:${price}`
    const existing = buckets.get(key)
    if (existing) {
      buckets.set(key, { ...existing, size: existing.size + level.size })
    } else {
      buckets.set(key, { price, size: level.size, side: level.side })
    }
  }

  return [...buckets.values()].sort((a, b) => {
    if (a.side !== b.side) return a.side === "ask" ? -1 : 1
    return b.price - a.price
  })
}

function cumulativeFromMid(levels: ReadonlyArray<DepthLevel>): DepthLevel[] {
  if (levels.length === 0) return []
  const side = levels[0]!.side
  const inMidOutOrder = side === "ask" ? [...levels].reverse() : [...levels]
  let running = 0
  const cumulative = inMidOutOrder.map(level => {
    running += level.size
    return { ...level, size: running }
  })
  return side === "ask" ? cumulative.reverse() : cumulative
}

function bucketPrice(price: number, group: number, side: DepthLevel["side"]): number {
  const scaled = price / group
  const bucket = side === "ask" ? Math.ceil(scaled - 1e-9) : Math.floor(scaled + 1e-9)
  return normalizePrice(bucket * group)
}

function normalizePrice(value: number): number {
  return Math.round(value * 1e8) / 1e8
}

function isFiniteLevel(level: DepthLevel | undefined): level is DepthLevel {
  return level !== undefined
    && Number.isFinite(level.price)
    && Number.isFinite(level.size)
    && level.size > 0
    && (level.side === "ask" || level.side === "bid")
}

/**
 * Yield CellOps for a horizontal depth bar of fractional `length` cells
 * starting at `(rect.x, row)`. Length is in **cells**, not source units.
 *
 *   length = 0     → no cells
 *   length = 3     → three full blocks
 *   length = 3.5   → three full blocks + one half-block (left half)
 *
 * The bar grows left-to-right. Used as the inner primitive for both
 * `depthLadderCells` (horizontal stack) and any other horizontal bar
 * visualisation we add later (volume profile, IV gauges).
 *
 * Reuses one mutable CellOp across yields.
 */
export function* horizontalBarCells(
  length: number,
  row: number,
  rect: Rect,
  fg: RGBA,
  bg: RGBA,
): Generator<CellOp, void, undefined> {
  if (rect.width <= 0 || rect.height <= 0)
    throw new InvalidRectError(`rect dims must be positive, got ${rect.width}x${rect.height}`)
  if (row < 0 || row >= rect.height) return
  if (!Number.isFinite(length) || length <= 0) return

  const clamped = Math.min(length, rect.width)
  const fullCells = Math.floor(clamped)
  const fraction  = clamped - fullCells

  const scratch: CellOp = {
    x: 0, y: rect.y + row,
    sv: [1, 1, 1, 1, 1, 1],
    fg, bg,
  }

  // Full blocks first.
  for (let i = 0; i < fullCells; i++) {
    scratch.x = rect.x + i
    scratch.sv = [1, 1, 1, 1, 1, 1]
    yield scratch
  }

  // Trailing partial cell.
  if (fraction > 0 && fullCells < rect.width) {
    scratch.x = rect.x + fullCells
    scratch.sv = horizontalFill(0, fraction)
    yield scratch
  }
}

/**
 * Yield CellOps for a vertical stack of horizontal depth bars — one bar
 * per row in `rect`, one level per bar.
 *
 * Bars are sized proportionally to `maxSize`: a level whose `size` equals
 * `maxSize` fills the entire row width; a level half that size fills
 * exactly half. Bid levels use `theme.bidFg`, ask levels use `theme.askFg`.
 *
 * `levels` is consumed in order — caller is responsible for sorting
 * (typically asks descending price at top, bids descending price below).
 * If `levels.length > rect.height`, excess levels are ignored (no clipping
 * of in-row geometry).
 */
export function* depthLadderCells(
  levels: ReadonlyArray<DepthLevel>,
  maxSize: number,
  rect: Rect,
  theme: DepthTheme,
): Generator<CellOp, void, undefined> {
  if (rect.width <= 0 || rect.height <= 0)
    throw new InvalidRectError(`rect dims must be positive, got ${rect.width}x${rect.height}`)
  if (!Number.isFinite(maxSize) || maxSize <= 0) return

  const visibleLevels = Math.min(levels.length, rect.height)
  for (let row = 0; row < visibleLevels; row++) {
    const level = levels[row]
    if (level === undefined || !Number.isFinite(level.size) || level.size <= 0) continue

    const length = (level.size / maxSize) * rect.width
    const fg = level.side === "bid" ? theme.bidFg : theme.askFg
    yield* horizontalBarCells(length, row, rect, fg, theme.bg)
  }
}
