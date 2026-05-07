/**
 * Multi-bar candlestick pattern catalog — visual snapshot tests.
 *
 * Each test:
 *   - Names the pattern as it appears in `docs/patterns.md`.
 *   - Documents the canonical OHLC sequence in the test description.
 *   - Renders the bars side-by-side and snapshots the resulting frame.
 *
 * Fixtures here use the SAME OHLC values as the classifier unit tests
 * in `tests/patterns.test.ts`. A change to one suite that breaks the
 * other surfaces a contradiction between the rendered shape and what
 * `classify()` would name it.
 *
 * Layout: each bar gets a 5-cell column with a 2-cell gutter so wicks
 * and bodies don't visually fuse across bars. The full buffer width is
 * `n * 5 + (n-1) * 2` for `n` bars.
 *
 * Run with:
 *   bun test tests/visual/multi-bar-patterns.visual.test.ts
 *
 * Update with:
 *   bun test --update-snapshots tests/visual/multi-bar-patterns.visual.test.ts
 */

import { test, expect, describe } from "bun:test"
import { BoxRenderable } from "@opentui/core"
import { Candle } from "../../src/index.ts"
import type { OHLC } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

const HEIGHT = 13
const SCALE = { min: 98, max: 102.5 }
const BAR_WIDTH = 5
const GUTTER = 2

function widthFor(n: number): number {
  return n * BAR_WIDTH + (n - 1) * GUTTER
}

async function frameForBars(bars: OHLC[], scale = SCALE): Promise<string> {
  const width = widthFor(bars.length)
  return renderToFrame(width, HEIGHT, (ctx, root) => {
    const row = new BoxRenderable(ctx, {
      flexDirection: "row",
      width: "100%",
      height: HEIGHT,
    })
    root.add(row)
    bars.forEach((bar, i) => {
      const c = new Candle(ctx, {
        width: BAR_WIDTH,
        height: HEIGHT,
        bars: [bar],
        scale,
        marginLeft: i === 0 ? 0 : GUTTER,
      })
      row.add(c)
    })
    return row
  })
}

const bar = (open: number, high: number, low: number, close: number, ts = 0): OHLC =>
  ({ ts, open, high, low, close })

// ─── Two-bar — Engulfing ────────────────────────────────────────────────

describe("Engulfing (two-bar)", () => {
  test("bullish engulfing — bear, then larger bull engulfing the body", async () => {
    const a = bar(100.5, 100.7, 100.0, 100.1)         // small bear
    const b = bar(100.0, 101.2, 99.9,  101.0)         // bull engulfing
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })

  test("bearish engulfing — bull, then larger bear engulfing the body", async () => {
    const a = bar(100.1, 100.7, 100.0, 100.5)         // small bull
    const b = bar(101.0, 101.2, 99.8,  99.9)          // bear engulfing
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })
})

// ─── Two-bar — Harami ───────────────────────────────────────────────────

describe("Harami (two-bar)", () => {
  test("bullish harami — long bear, then small bull inside the bear body", async () => {
    const a = bar(102, 102.2, 99.5, 99.8)             // long bear
    const b = bar(100.4, 100.7, 100.2, 100.6)         // small bull inside
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })

  test("bearish harami — long bull, then small bear inside the bull body", async () => {
    const a = bar(99.8, 102.2, 99.5, 102)             // long bull
    const b = bar(100.7, 100.8, 100.4, 100.5)         // small bear inside
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })
})

// ─── Two-bar — Piercing Line / Dark Cloud Cover ─────────────────────────

describe("Piercing Line / Dark Cloud Cover (two-bar)", () => {
  test("piercing line — long bear, then bull gapping below low and closing past A's midpoint", async () => {
    const a = bar(102, 102.2, 99.5, 99.8)
    const b = bar(99.3, 101.5, 99.2, 101.2)
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })

  test("dark cloud cover — long bull, then bear gapping above high and closing below A's midpoint", async () => {
    const a = bar(99.8, 102.2, 99.5, 102)
    const b = bar(102.5, 102.7, 100.5, 100.6)
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })
})

// ─── Three-bar — Soldiers / Crows ───────────────────────────────────────

describe("Three Soldiers / Three Crows (three-bar)", () => {
  test("three white soldiers — three stair-stepped large bull bars", async () => {
    const a = bar(100.0, 101.0, 99.95, 100.95)
    const b = bar(100.5, 101.6, 100.45, 101.55)
    const c = bar(101.1, 102.2, 101.05, 102.15)
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })

  test("three black crows — three stair-stepped large bear bars", async () => {
    const a = bar(102.0, 102.05, 101.0, 101.05)
    const b = bar(101.5, 101.55, 100.4, 100.45)
    const c = bar(100.9, 100.95, 99.7, 99.75)
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })
})

// ─── Three-bar — Morning / Evening Star ─────────────────────────────────

describe("Morning Star / Evening Star (three-bar)", () => {
  test("morning star — long bear, small star gapping down, long bull closing into bear body", async () => {
    const a = bar(102.0, 102.2, 99.5, 99.7)
    const b = bar(99.4, 99.6, 99.2, 99.5)
    const c = bar(99.8, 101.5, 99.7, 101.3)
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })

  test("evening star — long bull, small star gapping up, long bear closing into bull body", async () => {
    const a = bar(99.7, 102.2, 99.5, 102.0)
    const b = bar(102.4, 102.6, 102.3, 102.5)
    const c = bar(102.0, 102.1, 100.4, 100.5)
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })
})

// ─── Geometric invariants — same OHLC, asserted at the cell-stream level ─

import { candleCells } from "../../src/cell-math/candle.ts"
import { defaultCandleTheme } from "../../src/themes/index.ts"
import type { CellOp } from "../../src/types.ts"

const THEME = defaultCandleTheme()

function cellsForBar(b: OHLC, scale = SCALE): CellOp[] {
  const out: CellOp[] = []
  for (const op of candleCells(
    [b],
    scale,
    { x: 0, y: 0, width: BAR_WIDTH, height: HEIGHT },
    THEME,
  )) {
    out.push({ x: op.x, y: op.y, sv: [...op.sv] as CellOp["sv"], fg: op.fg, bg: op.bg })
  }
  return out
}

describe("Geometric invariants — multi-bar fixtures", () => {
  test("bullish engulfing — bar B has more body cells than bar A", () => {
    const aCells = cellsForBar(bar(100.5, 100.7, 100.0, 100.1))
    const bCells = cellsForBar(bar(100.0, 101.2, 99.9,  101.0))
    const aBody = aCells.filter((op) => op.fg === THEME.bear).length
    const bBody = bCells.filter((op) => op.fg === THEME.bull).length
    expect(bBody).toBeGreaterThan(aBody)
  })

  test("bullish harami — bar B's body cells are all between bar A's body extremes (in row coords)", () => {
    const aCells = cellsForBar(bar(102, 102.2, 99.5, 99.8))
    const bCells = cellsForBar(bar(100.4, 100.7, 100.2, 100.6))
    const aBodyRows = aCells.filter((op) => op.fg === THEME.bear).map((op) => op.y)
    const bBodyRows = bCells.filter((op) => op.fg === THEME.bull).map((op) => op.y)
    expect(aBodyRows.length).toBeGreaterThan(0)
    expect(bBodyRows.length).toBeGreaterThan(0)
    const aMin = Math.min(...aBodyRows)
    const aMax = Math.max(...aBodyRows)
    for (const y of bBodyRows) {
      expect(y).toBeGreaterThanOrEqual(aMin)
      expect(y).toBeLessThanOrEqual(aMax)
    }
  })

  test("three white soldiers — each bar's body sits strictly higher (smaller min y) than the previous", () => {
    const cellsA = cellsForBar(bar(100.0, 101.0, 99.95, 100.95))
    const cellsB = cellsForBar(bar(100.5, 101.6, 100.45, 101.55))
    const cellsC = cellsForBar(bar(101.1, 102.2, 101.05, 102.15))
    const minY = (cells: CellOp[]) =>
      Math.min(...cells.filter((op) => op.fg === THEME.bull).map((op) => op.y))
    expect(minY(cellsB)).toBeLessThan(minY(cellsA))
    expect(minY(cellsC)).toBeLessThan(minY(cellsB))
  })

  test("morning star — middle bar's body cell count is much smaller than outer bars'", () => {
    const aCells = cellsForBar(bar(102.0, 102.2, 99.5, 99.7))
    const bCells = cellsForBar(bar(99.4, 99.6, 99.2, 99.5))
    const cCells = cellsForBar(bar(99.8, 101.5, 99.7, 101.3))
    const aBody = aCells.filter((op) => op.fg === THEME.bear).length
    const bBody = bCells.filter((op) =>
      op.fg === THEME.bull || op.fg === THEME.bear || op.fg === THEME.doji,
    ).length
    const cBody = cCells.filter((op) => op.fg === THEME.bull).length
    expect(bBody).toBeLessThan(aBody)
    expect(bBody).toBeLessThan(cBody)
  })
})
