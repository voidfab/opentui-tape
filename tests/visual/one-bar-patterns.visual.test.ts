/**
 * One-bar candlestick pattern catalog — visual snapshot tests.
 *
 * Each test:
 *   - Names the pattern as it appears in `docs/patterns.md`.
 *   - Documents the canonical OHLC and the expected silhouette in the
 *     test description.
 *   - Renders the bar in a fixed 5-wide × 11-tall buffer with scale
 *     [98, 102] for predictability and snapshots the result.
 *
 * Patterns whose silhouettes are identical (Hammer ≡ Hanging Man,
 * Inverted Hammer ≡ Shooting Star) have separate fixtures because
 * the typical body colour differs (bull vs bear) — but the geometry
 * is the same. Both shapes are tested.
 *
 * Run with:
 *   bun test tests/visual/one-bar-patterns.visual.test.ts
 *
 * Update with:
 *   bun test --update-snapshots tests/visual/one-bar-patterns.visual.test.ts
 *
 * Inspect: tests/visual/__snapshots__/one-bar-patterns.visual.test.ts.snap
 */

import { test, expect, describe } from "bun:test"
import { Candle } from "../../src/index.ts"
import type { OHLC } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

const RECT = { width: 5, height: 11 }
const SCALE = { min: 98, max: 102 }

async function frameForBar(bar: OHLC): Promise<string> {
  return renderToFrame(RECT.width, RECT.height, (ctx, root) => {
    const c = new Candle(ctx, {
      width: RECT.width, height: RECT.height,
      bars: [bar],
      scale: SCALE,
    })
    root.add(c)
    return c
  })
}

// ─── Doji family ─────────────────────────────────────────────────────────

describe("Doji family", () => {
  test("doji — small body, modest wicks both sides", async () => {
    const bar: OHLC = { ts: 0, open: 100, high: 100.5, low: 99.5, close: 100 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })

  test("long-legged doji — open == close, very long wicks both sides", async () => {
    const bar: OHLC = { ts: 0, open: 100, high: 101.5, low: 98.5, close: 100 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })

  test("gravestone doji — open == close == low, body at BOTTOM, long wick UP", async () => {
    // Tombstone silhouette: ─ at bottom, │ rising up to high.
    // Bearish reversal pattern at tops.
    const bar: OHLC = { ts: 0, open: 99, high: 101.5, low: 99, close: 99 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })

  test("dragonfly doji — open == close == high, body at TOP, long wick DOWN", async () => {
    // T-shape: ─ at top, │ descending to low.
    // Bullish reversal pattern at bottoms.
    const bar: OHLC = { ts: 0, open: 101.5, high: 101.5, low: 99, close: 101.5 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })
})

// ─── Marubozu (no-wick) ─────────────────────────────────────────────────

describe("Marubozu", () => {
  test("bullish marubozu — open == low, close == high (no wicks, full bull body)", async () => {
    const bar: OHLC = { ts: 0, open: 99, high: 101.5, low: 99, close: 101.5 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })

  test("bearish marubozu — open == high, close == low (no wicks, full bear body)", async () => {
    const bar: OHLC = { ts: 0, open: 101.5, high: 101.5, low: 99, close: 99 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })
})

// ─── Hammer / Hanging Man (same silhouette) ─────────────────────────────

describe("Hammer-shape (small body at TOP, long lower wick)", () => {
  test("hammer — small bull body at top, long lower wick", async () => {
    // Bullish reversal at bottoms. Body is bull (close > open) but
    // small; wick descends to test lows.
    const bar: OHLC = { ts: 0, open: 100.8, high: 101, low: 98.5, close: 101 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })

  test("hanging man — small bear body at top, long lower wick (same silhouette as hammer)", async () => {
    // Bearish reversal at tops. Same shape as hammer; the small body
    // is typically bear-coloured to differentiate visually.
    const bar: OHLC = { ts: 0, open: 100.9, high: 101, low: 98.5, close: 100.7 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })
})

// ─── Inverted Hammer / Shooting Star (same silhouette) ──────────────────

describe("Inverted-hammer-shape (small body at BOTTOM, long upper wick)", () => {
  test("inverted hammer — small bull body at bottom, long upper wick", async () => {
    // Bullish reversal attempt at bottoms. Buyers tested highs.
    const bar: OHLC = { ts: 0, open: 99, high: 101.5, low: 99, close: 99.2 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })

  test("shooting star — small bear body at bottom, long upper wick", async () => {
    // Bearish reversal at tops. Same shape as inverted hammer; body
    // typically bear-coloured.
    const bar: OHLC = { ts: 0, open: 99.5, high: 101.5, low: 99.4, close: 99.4 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })
})

// ─── Spinning Top family ────────────────────────────────────────────────

describe("Spinning Top — small body, wicks both sides", () => {
  test("bullish spinning top — small bull body with wicks both sides", async () => {
    const bar: OHLC = { ts: 0, open: 100, high: 101, low: 99, close: 100.2 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })

  test("bearish spinning top — small bear body with wicks both sides", async () => {
    const bar: OHLC = { ts: 0, open: 100.2, high: 101, low: 99, close: 100 }
    expect(await frameForBar(bar)).toMatchSnapshot()
  })
})

// ─── Geometric invariants — independent of glyph rendering ──────────────

import { candleCells } from "../../src/cell-math/candle.ts"
import { defaultCandleTheme } from "../../src/themes/index.ts"
import type { CellOp } from "../../src/types.ts"

// Single shared theme instance — RGBA values are compared by reference,
// and `defaultCandleTheme()` returns a fresh object each call, so we
// must reuse the same instance for both rendering and assertion.
const THEME = defaultCandleTheme()

function cellsFor(bar: OHLC): CellOp[] {
  const out: CellOp[] = []
  for (const op of candleCells(
    [bar],
    SCALE,
    { x: 0, y: 0, ...RECT },
    THEME,
  )) {
    out.push({ x: op.x, y: op.y, sv: [...op.sv] as CellOp["sv"], fg: op.fg, bg: op.bg })
  }
  return out
}

const isFullBlock = (op: CellOp): boolean => op.sv.every((v) => v === 1)
const yOf = (op: CellOp): number => op.y

describe("Geometric invariants — assertions on the cell stream itself", () => {
  test("bullish marubozu fills its full price range with full blocks (no wick cells)", () => {
    const cells = cellsFor({ ts: 0, open: 99, high: 101.5, low: 99, close: 101.5 })
    const fullBlocks = cells.filter(isFullBlock)
    // The body spans (101.5 → 99) of a (102 → 98) scale on 11 rows:
    // body top row = (102-101.5)/4 * 11 = 1.375
    // body bot row = (102-99)/4 * 11   = 8.25
    // So cells 2..7 (6 cells) are full body interior; cells 1 and 8 are partial.
    expect(fullBlocks.length).toBeGreaterThanOrEqual(6)
    // No cell uses the wick colour — body fully fills the bar.
    const wickCells = cells.filter((op) => op.fg === THEME.wick)
    expect(wickCells.length).toBe(0)
  })

  test("bearish marubozu fills its full range, no wick cells", () => {
    const cells = cellsFor({ ts: 0, open: 101.5, high: 101.5, low: 99, close: 99 })
    const wickCells = cells.filter((op) => op.fg === THEME.wick)
    expect(wickCells.length).toBe(0)
  })

  test("gravestone doji — body cell is at MAX y (bottom), wick cells are ABOVE", () => {
    // body at bottom row, wick rising up.
    const cells = cellsFor({ ts: 0, open: 99, high: 101.5, low: 99, close: 99 })
    const bodyCells = cells.filter((op) => op.fg === THEME.doji)
    const wickCells = cells.filter((op) => op.fg === THEME.wick)
    expect(bodyCells.length).toBeGreaterThan(0)
    expect(wickCells.length).toBeGreaterThan(0)
    const maxBodyY = Math.max(...bodyCells.map(yOf))
    const maxWickY = Math.max(...wickCells.map(yOf))
    // Every wick cell is ABOVE every body cell — wick rising up to high.
    expect(maxWickY).toBeLessThan(maxBodyY)
    // Body sits in the lower portion of the bar's range.
    expect(maxBodyY).toBeGreaterThanOrEqual(7)  // height 11, low at row ~8
  })

  test("dragonfly doji — body cell is at MIN y (top), wick cells are BELOW", () => {
    const cells = cellsFor({ ts: 0, open: 101.5, high: 101.5, low: 99, close: 101.5 })
    const bodyCells = cells.filter((op) => op.fg === THEME.doji)
    const wickCells = cells.filter((op) => op.fg === THEME.wick)
    expect(bodyCells.length).toBeGreaterThan(0)
    expect(wickCells.length).toBeGreaterThan(0)
    const minBodyY = Math.min(...bodyCells.map(yOf))
    const minWickY = Math.min(...wickCells.map(yOf))
    // Every wick cell is BELOW every body cell — wick descending to low.
    expect(minWickY).toBeGreaterThan(minBodyY)
    // Body sits in the upper portion of the bar's range.
    expect(minBodyY).toBeLessThanOrEqual(2)  // height 11, high at row ~1
  })

  test("hammer — body at top of range, wick cells only BELOW body", () => {
    // O=100.8, H=101, L=98.5, C=101 → body 100.8..101 at top, wick 98.5..100.8
    const cells = cellsFor({ ts: 0, open: 100.8, high: 101, low: 98.5, close: 101 })
    const bodyCells = cells.filter((op) => op.fg === THEME.bull)
    const wickCells = cells.filter((op) => op.fg === THEME.wick)
    expect(bodyCells.length).toBeGreaterThan(0)
    expect(wickCells.length).toBeGreaterThan(0)
    const maxBodyY = Math.max(...bodyCells.map(yOf))
    const minWickY = Math.min(...wickCells.map(yOf))
    // Wick is strictly below body — no upper wick at this resolution.
    expect(minWickY).toBeGreaterThan(maxBodyY)
  })

  test("shooting star — body at bottom of range, wick cells only ABOVE body", () => {
    const cells = cellsFor({ ts: 0, open: 99.5, high: 101.5, low: 99.4, close: 99.4 })
    const bodyCells = cells.filter((op) => op.fg === THEME.bear)
    const wickCells = cells.filter((op) => op.fg === THEME.wick)
    expect(bodyCells.length).toBeGreaterThan(0)
    expect(wickCells.length).toBeGreaterThan(0)
    const minBodyY = Math.min(...bodyCells.map(yOf))
    const maxWickY = Math.max(...wickCells.map(yOf))
    // Wick strictly above body.
    expect(maxWickY).toBeLessThan(minBodyY)
  })

  test("spinning top — body in the middle, wick cells both ABOVE and BELOW", () => {
    const cells = cellsFor({ ts: 0, open: 100, high: 101, low: 99, close: 100.2 })
    const bodyCells = cells.filter((op) => op.fg === THEME.bull)
    const wickCells = cells.filter((op) => op.fg === THEME.wick)
    expect(bodyCells.length).toBeGreaterThan(0)
    expect(wickCells.length).toBeGreaterThan(0)
    const minBodyY = Math.min(...bodyCells.map(yOf))
    const maxBodyY = Math.max(...bodyCells.map(yOf))
    const wickAbove = wickCells.filter((op) => op.y < minBodyY)
    const wickBelow = wickCells.filter((op) => op.y > maxBodyY)
    expect(wickAbove.length).toBeGreaterThan(0)
    expect(wickBelow.length).toBeGreaterThan(0)
  })
})
