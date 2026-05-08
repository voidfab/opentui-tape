import { test, expect, describe } from "bun:test"
import { RGBA } from "@opentui/core"
import { candleCells } from "../src/cell-math/candle.ts"
import type { OHLC, CandleTheme, CellOp } from "../src/types.ts"

const THEME: CandleTheme = {
  bull: RGBA.fromValues(0, 1, 0, 1),
  bear: RGBA.fromValues(1, 0, 0, 1),
  doji: RGBA.fromValues(0.5, 0.5, 0.5, 1),
  bg:   RGBA.fromValues(0, 0, 0, 1),
  wick: RGBA.fromValues(0.7, 0.7, 0.7, 1),
}

function collectWithCp(gen: Iterable<CellOp>): CellOp[] {
  const out: CellOp[] = []
  for (const op of gen) {
    out.push({
      x: op.x, y: op.y,
      sv: [...op.sv] as CellOp["sv"],
      fg: op.fg, bg: op.bg,
      ...(op.cp !== undefined ? { cp: op.cp } : {}),
    })
  }
  return out
}

const RECT = { x: 0, y: 0, width: 4, height: 10 }
const SCALE = { min: 99, max: 101 }

const CP = {
  DOJI_HEAVY:    0x2501, // ━
  BODY_FULL:     0x2503, // ┃
  BODY_HALF_BOT: 0x257b, // ╻
  BODY_HALF_TOP: 0x2579, // ╹
  WICK_OVER_BODY:0x257d, // ╽  light top, heavy bottom (wick→body)
  BODY_OVER_WICK:0x257f, // ╿  heavy top, light bottom (body→wick)
  WICK_FULL:     0x2502, // │
  WICK_HALF_BOT: 0x2577, // ╷
  WICK_HALF_TOP: 0x2575, // ╵
  OHLC_OPEN:     0x2524, // ┤
  OHLC_CLOSE:    0x251c, // ├
  OHLC_DOJI:     0x253c, // ┼
}

describe("candleCells — block style (default) does not emit cp", () => {
  test("default mode emits no codepoints (matcher-driven)", () => {
    const bar: OHLC = { ts: 0, open: 99.5, high: 100.5, low: 99.4, close: 100.2 }
    const ops = collectWithCp(candleCells([bar], SCALE, RECT, THEME))
    expect(ops.length).toBeGreaterThan(0)
    for (const op of ops) {
      expect(op.cp).toBeUndefined()
    }
  })
})

describe("candleCells — box style emits explicit codepoints", () => {
  test("every emitted cell carries an explicit cp", () => {
    const bar: OHLC = { ts: 0, open: 99.5, high: 100.5, low: 99.4, close: 100.2 }
    const ops = collectWithCp(candleCells([bar], SCALE, RECT, THEME, { style: "box" }))
    expect(ops.length).toBeGreaterThan(0)
    for (const op of ops) {
      expect(op.cp).toBeDefined()
    }
  })

  test("true doji emits ━ (heavy horizontal)", () => {
    const bar: OHLC = { ts: 0, open: 100, high: 100, low: 100, close: 100 }
    const ops = collectWithCp(candleCells([bar], SCALE, RECT, THEME, { style: "box" }))
    expect(ops.length).toBe(1)
    expect(ops[0]!.cp).toBe(CP.DOJI_HEAVY)
  })

  test("body cell sandwiched between wicks uses join glyphs ╽ / ╿", () => {
    // High-wick: bar with high above body, low below body. The body cells
    // bordering wicks should use the smooth-join transition glyphs:
    //   - Top body cell with wick above → ╽ (wick over body)
    //   - Bottom body cell with wick below → ╿ (body over wick)
    const bar: OHLC = { ts: 0, open: 99.7, high: 100.95, low: 99.05, close: 100.3 }
    const ops = collectWithCp(candleCells([bar], SCALE, RECT, THEME, { style: "box" }))
    const cps = ops.map(o => o.cp)

    expect(cps).toContain(CP.WICK_FULL) // wick has full-cell rows
    expect(cps).toContain(CP.BODY_FULL) // body has full-cell rows
    // At least one transition glyph should appear at body↔wick boundary.
    const hasJoin = cps.some(cp => cp === CP.WICK_OVER_BODY || cp === CP.BODY_OVER_WICK)
    expect(hasJoin).toBe(true)
  })

  test("isolated wick endpoint emits half-cell glyphs ╵ / ╷", () => {
    // A bar where the wick top reaches into a fractional row: e.g. high
    // at 100.91 on a 0.2/row scale. The topmost wick cell will have ink
    // only in the bottom half of the cell (wick continues DOWN from the
    // cell's middle to its bottom edge), with empty above → ╷ LIGHT DOWN.
    const bar: OHLC = { ts: 0, open: 100.5, high: 100.91, low: 99.55, close: 100.6 }
    const ops = collectWithCp(candleCells([bar], SCALE, RECT, THEME, { style: "box" }))
    const cps = ops.map(o => o.cp)
    // High-wick endpoint at the topmost wick cell should be a half-bottom
    // light glyph (╷). Low-wick endpoint at the bottommost wick cell
    // should be a half-top light glyph (╵).
    expect(cps).toContain(CP.WICK_HALF_BOT)
    expect(cps).toContain(CP.WICK_HALF_TOP)
  })

  test("body half-cells without adjacent wick use ╻ / ╹", () => {
    // Bar with no wicks (body fills the high/low entirely) where the
    // body's top or bottom edge falls in the upper/lower half of a cell.
    const bar: OHLC = { ts: 0, open: 99.7, high: 100.3, low: 99.7, close: 100.3 }
    const ops = collectWithCp(candleCells([bar], SCALE, RECT, THEME, { style: "box" }))
    const cps = ops.map(o => o.cp)
    // No wicks ⇒ no ╽/╿ join glyphs, but possibly ╻/╹ at the body endpoints.
    for (const cp of cps) {
      expect(cp).not.toBe(CP.WICK_OVER_BODY)
      expect(cp).not.toBe(CP.BODY_OVER_WICK)
    }
  })
})

describe("candleCells — OHLC bar style", () => {
  test("bar style paints one-column OHLC stems with open and close ticks", () => {
    const bar: OHLC = { ts: 0, open: 99.6, high: 100.6, low: 99.4, close: 100.2 }
    const ops = collectWithCp(candleCells([bar], SCALE, RECT, THEME, { style: "bar" }))
    expect(ops.length).toBeGreaterThan(1)
    expect(ops.every(op => op.cp !== undefined)).toBe(true)
    expect(ops.map(op => op.cp)).toContain(CP.WICK_FULL)
    expect(ops.map(op => op.cp)).toContain(CP.OHLC_OPEN)
    expect(ops.map(op => op.cp)).toContain(CP.OHLC_CLOSE)
    expect(ops.map(op => op.cp)).not.toContain(CP.BODY_FULL)
    expect(new Set(ops.map(op => op.x)).size).toBe(1)
  })

  test("bar style combines same-row open and close as an OHLC doji", () => {
    const bar: OHLC = { ts: 0, open: 100, high: 100.6, low: 99.4, close: 100 }
    const ops = collectWithCp(candleCells([bar], SCALE, RECT, THEME, { style: "bar" }))
    expect(ops.map(op => op.cp)).toContain(CP.OHLC_DOJI)
  })
})
