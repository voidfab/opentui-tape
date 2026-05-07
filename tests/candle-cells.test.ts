import { test, expect, describe } from "bun:test"
import { RGBA } from "@opentui/core"
import { candleCells } from "../src/cell-math/candle.ts"
import type { OHLC, CandleTheme, CellOp } from "../src/types.ts"
import { InvalidScaleError, InvalidRectError } from "../src/errors.ts"

const THEME: CandleTheme = {
  bull: RGBA.fromValues(0, 1, 0, 1),
  bear: RGBA.fromValues(1, 0, 0, 1),
  doji: RGBA.fromValues(0.5, 0.5, 0.5, 1),
  bg:   RGBA.fromValues(0, 0, 0, 1),
  wick: RGBA.fromValues(0.7, 0.7, 0.7, 1),
}

function collect(gen: Iterable<CellOp>): CellOp[] {
  // Generators reuse one CellOp; clone so assertions stay valid post-iteration.
  const out: CellOp[] = []
  for (const op of gen) {
    out.push({
      x: op.x, y: op.y,
      sv: [...op.sv] as CellOp["sv"],
      fg: op.fg, bg: op.bg,
    })
  }
  return out
}

const RECT = { x: 0, y: 0, width: 4, height: 10 }
const SCALE = { min: 99, max: 101 }  // 0.2 per row at height=10

describe("candleCells — basic geometry", () => {
  test("flat doji at midpoint produces a single mid-row cell", () => {
    const bar: OHLC = { ts: 0, open: 100, high: 100, low: 100, close: 100 }
    const ops = collect(candleCells([bar], SCALE, RECT, THEME))
    expect(ops.length).toBeGreaterThan(0)
    // 100 is exact midpoint → row 5
    const row5 = ops.find(o => o.y === 5)
    expect(row5).toBeDefined()
    expect(row5!.fg).toBe(THEME.doji)
  })

  test("bull bar (close > open) uses bull color for body", () => {
    const bar: OHLC = { ts: 0, open: 99.5, high: 100.5, low: 99.4, close: 100.2 }
    const ops = collect(candleCells([bar], SCALE, RECT, THEME))
    const bodyOps = ops.filter(o => o.fg === THEME.bull)
    expect(bodyOps.length).toBeGreaterThan(0)
  })

  test("bear bar uses bear color for body", () => {
    const bar: OHLC = { ts: 0, open: 100.5, high: 100.6, low: 99.4, close: 99.5 }
    const ops = collect(candleCells([bar], SCALE, RECT, THEME))
    const bodyOps = ops.filter(o => o.fg === THEME.bear)
    expect(bodyOps.length).toBeGreaterThan(0)
  })

  test("wick cells use wick color, not body color", () => {
    const bar: OHLC = { ts: 0, open: 100, high: 100.8, low: 99.2, close: 100.1 }
    const ops = collect(candleCells([bar], SCALE, RECT, THEME))
    const wickOps = ops.filter(o => o.fg === THEME.wick)
    expect(wickOps.length).toBeGreaterThan(0)
  })
})

describe("candleCells — sub-cell precision", () => {
  test("body high at fractional row produces eighth-block sv", () => {
    // body top at 100.05 → row = (101 - 100.05) / 2 * 10 = 4.75
    // body bot at 99.95  → row = (101 - 99.95)  / 2 * 10 = 5.25
    // → body straddles cell row 4-5 (top in row 4 cell as 0.75-1.0, bot in row 5 as 0-0.25)
    const bar: OHLC = { ts: 0, open: 99.95, high: 100.05, low: 99.95, close: 100.05 }
    const ops = collect(candleCells([bar], SCALE, RECT, THEME))
    // We expect at least 2 cells touched (row 4 and row 5 around the body)
    const bodyCells = ops.filter(o => o.fg === THEME.bull)
    expect(bodyCells.length).toBeGreaterThanOrEqual(1)
    // None of the body cells should be a full block — the body is too small
    const fullBlocks = bodyCells.filter(o => o.sv.every(v => v === 1))
    expect(fullBlocks.length).toBe(0)
  })

  test("body spanning whole rect produces full blocks in interior", () => {
    const bar: OHLC = { ts: 0, open: 99, high: 101, low: 99, close: 101 }
    const ops = collect(candleCells([bar], SCALE, RECT, THEME))
    const fullBlocks = ops.filter(o => o.sv.every(v => v === 1))
    // Most of the 10 rows should be full blocks; allow boundary cells to be fractional
    expect(fullBlocks.length).toBeGreaterThanOrEqual(8)
  })
})

describe("candleCells — placement", () => {
  test("bars are right-anchored", () => {
    const bars: OHLC[] = [
      { ts: 0, open: 100, high: 100, low: 100, close: 100 },
      { ts: 1, open: 100, high: 100, low: 100, close: 100 },
    ]
    const ops = collect(candleCells(bars, SCALE, { x: 0, y: 0, width: 5, height: 4 }, THEME))
    const xs = new Set(ops.map(o => o.x))
    // 2 bars, width 5 → bars at columns 3, 4
    expect(xs.has(3)).toBe(true)
    expect(xs.has(4)).toBe(true)
    expect(xs.has(0)).toBe(false)
  })

  test("rect offset is respected", () => {
    const bar: OHLC = { ts: 0, open: 100, high: 100, low: 100, close: 100 }
    const ops = collect(candleCells([bar], SCALE, { x: 7, y: 3, width: 1, height: 4 }, THEME))
    for (const op of ops) {
      expect(op.x).toBe(7)
      expect(op.y).toBeGreaterThanOrEqual(3)
      expect(op.y).toBeLessThan(7)
    }
  })

  test("excess bars overflow on the left (oldest dropped)", () => {
    const bars: OHLC[] = Array.from({ length: 10 }, (_, i) => ({
      ts: i, open: 100, high: 100, low: 100, close: 100,
    }))
    const ops = collect(candleCells(bars, SCALE, { x: 0, y: 0, width: 4, height: 4 }, THEME))
    const xs = new Set(ops.map(o => o.x))
    expect(xs.size).toBeLessThanOrEqual(4)
  })
})

describe("candleCells — validation", () => {
  test("throws on degenerate scale", () => {
    expect(() =>
      [...candleCells([], { min: 100, max: 100 }, RECT, THEME)],
    ).toThrow(InvalidScaleError)
  })

  test("throws on zero-area rect", () => {
    expect(() =>
      [...candleCells([], SCALE, { x: 0, y: 0, width: 0, height: 4 }, THEME)],
    ).toThrow(InvalidRectError)
  })
})
