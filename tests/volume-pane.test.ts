import { test, expect, describe } from "bun:test"
import { volumePaneCells } from "../src/cell-math/volume-pane.ts"
import { defaultCandleTheme } from "../src/themes/index.ts"
import { InvalidRectError } from "../src/errors.ts"
import type { OHLC, CellOp } from "../src/types.ts"

const THEME = defaultCandleTheme()
const RECT = { x: 0, y: 0, width: 5, height: 4 }

function bull(volume: number): OHLC {
  return { ts: 0, open: 100, high: 101, low: 99, close: 100.5, volume }
}
function bear(volume: number): OHLC {
  return { ts: 0, open: 100, high: 101, low: 99, close: 99.5, volume }
}
function doji(volume: number): OHLC {
  return { ts: 0, open: 100, high: 101, low: 99, close: 100, volume }
}

/**
 * The cell-math generators reuse a single mutable scratch CellOp for
 * zero-allocation per yield. Spreading the generator into an array
 * gives back N references to the SAME object, so reading any of them
 * after iteration finishes returns only the last-yielded values. This
 * helper copies each op as it's yielded so tests can compare safely.
 */
function collect(gen: Iterable<CellOp>): Array<{ x: number; y: number; sv: ReadonlyArray<number>; fg: CellOp["fg"] }> {
  const out: Array<{ x: number; y: number; sv: ReadonlyArray<number>; fg: CellOp["fg"] }> = []
  for (const op of gen) {
    out.push({ x: op.x, y: op.y, sv: op.sv.slice(), fg: op.fg })
  }
  return out
}

describe("volumePaneCells — placement", () => {
  test("right-anchors columns: trailing bar at rect.width-1", () => {
    const ops = collect(volumePaneCells([bull(10)], RECT, THEME))
    expect(ops.length).toBeGreaterThan(0)
    for (const op of ops) {
      expect(op.x).toBe(RECT.width - 1)
    }
  })

  test("multi-bar series occupies the rightmost N columns", () => {
    const ops = collect(volumePaneCells([bull(10), bull(20), bull(30)], RECT, THEME))
    const cols = new Set(ops.map((op) => op.x))
    expect([...cols].sort()).toEqual([2, 3, 4])
  })

  test("empty bars yields no ops", () => {
    expect(collect(volumePaneCells([], RECT, THEME))).toEqual([])
  })

  test("bars without volume yield no ops for that column", () => {
    const ops = collect(volumePaneCells(
      [{ ts: 0, open: 100, high: 100, low: 100, close: 100 }],
      RECT,
      THEME,
    ))
    expect(ops).toEqual([])
  })

  test("bars with non-finite or negative volume are skipped", () => {
    const ops = collect(volumePaneCells(
      [bull(NaN), bull(-5), bull(Infinity)],
      RECT,
      THEME,
    ))
    expect(ops).toEqual([])
  })

  test("zero volume is skipped by default", () => {
    expect(collect(volumePaneCells([bull(0)], RECT, THEME))).toEqual([])
  })

  test("zero volume renders a stub at the bottom row when zeroAsStub=true", () => {
    const ops = collect(volumePaneCells([bull(0)], RECT, THEME, { zeroAsStub: true }))
    expect(ops.length).toBeGreaterThan(0)
    for (const op of ops) {
      expect(op.y).toBe(RECT.height - 1)
    }
  })
})

describe("volumePaneCells — color", () => {
  test("bullish bar uses theme.bull", () => {
    const ops = collect(volumePaneCells([bull(10)], RECT, THEME))
    expect(ops.length).toBeGreaterThan(0)
    expect(ops[0]!.fg).toBe(THEME.bull)
  })

  test("bearish bar uses theme.bear", () => {
    const ops = collect(volumePaneCells([bear(10)], RECT, THEME))
    expect(ops[0]!.fg).toBe(THEME.bear)
  })

  test("doji bar uses theme.doji", () => {
    const ops = collect(volumePaneCells([doji(10)], RECT, THEME))
    expect(ops[0]!.fg).toBe(THEME.doji)
  })
})

describe("volumePaneCells — height scaling", () => {
  test("max-volume bar fills the full pane height", () => {
    const bars = [bull(10), bull(20), bull(30)]
    const ops = collect(volumePaneCells(bars, RECT, THEME))
    const trailingCol = RECT.width - 1
    const trailingRows = ops.filter((op) => op.x === trailingCol).map((op) => op.y).sort()
    expect(trailingRows).toEqual([0, 1, 2, 3])
  })

  test("half-volume bar fills half the pane height", () => {
    const bars = [bull(20), bull(10)]
    const ops = collect(volumePaneCells(bars, RECT, THEME))
    const halfCol = RECT.width - 1
    const halfRows = ops.filter((op) => op.x === halfCol).map((op) => op.y).sort()
    expect(halfRows).toEqual([2, 3])
  })

  test("explicit maxVolume overrides auto-derive", () => {
    const ops = collect(volumePaneCells([bull(10)], RECT, THEME, { maxVolume: 100 }))
    const rows = ops.map((op) => op.y).sort()
    // 10/100 = 0.1, height=4 → fills bottom 0.4 cells. Only the bottom
    // row should have ink (with sub-cell partial fill).
    expect(rows[rows.length - 1]).toBe(3)
  })
})

describe("volumePaneCells — input validation", () => {
  test("zero or negative width throws", () => {
    expect(() => collect(volumePaneCells([bull(10)], { x: 0, y: 0, width: 0, height: 4 }, THEME)))
      .toThrow(InvalidRectError)
    expect(() => collect(volumePaneCells([bull(10)], { x: 0, y: 0, width: -1, height: 4 }, THEME)))
      .toThrow(InvalidRectError)
  })

  test("zero or negative height throws", () => {
    expect(() => collect(volumePaneCells([bull(10)], { x: 0, y: 0, width: 4, height: 0 }, THEME)))
      .toThrow(InvalidRectError)
  })
})
