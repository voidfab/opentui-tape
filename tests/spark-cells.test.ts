import { test, expect, describe } from "bun:test"
import { RGBA } from "@opentui/core"
import { sparkCells } from "../src/cell-math/spark.ts"
import type { CellOp, SparkTheme } from "../src/types.ts"

const THEME: SparkTheme = {
  fg: RGBA.fromValues(0.3, 0.95, 0.6, 1),
  bg: RGBA.fromValues(0, 0, 0, 1),
}

function collect(gen: Iterable<CellOp>): CellOp[] {
  const out: CellOp[] = []
  for (const op of gen) {
    out.push({ x: op.x, y: op.y, sv: [...op.sv] as CellOp["sv"], fg: op.fg, bg: op.bg })
  }
  return out
}

describe("sparkCells", () => {
  test("flat series at midpoint produces a fill at half-height", () => {
    const ops = collect(sparkCells([50, 50, 50], { min: 0, max: 100 }, { x: 0, y: 0, width: 3, height: 4 }, THEME))
    expect(ops.length).toBeGreaterThan(0)
    // Each column should have at least one cell
    const cols = new Set(ops.map(o => o.x))
    expect(cols.size).toBe(3)
  })

  test("max value fills entire column", () => {
    const ops = collect(sparkCells([100], { min: 0, max: 100 }, { x: 0, y: 0, width: 1, height: 4 }, THEME))
    // Top cell is the value boundary; below cells are full blocks
    expect(ops.length).toBe(4)
    const fullBlocks = ops.filter(o => o.sv.every(v => v === 1))
    expect(fullBlocks.length).toBe(4)
  })

  test("min value produces no cells (everything above the value)", () => {
    const ops = collect(sparkCells([0], { min: 0, max: 100 }, { x: 0, y: 0, width: 1, height: 4 }, THEME))
    // value 0 → row 4 (== height), so all cell tops >= 4 → none rendered
    expect(ops.length).toBe(0)
  })

  test("right-anchored", () => {
    const ops = collect(sparkCells([10, 20], { min: 0, max: 100 }, { x: 0, y: 0, width: 4, height: 2 }, THEME))
    const xs = new Set(ops.map(o => o.x))
    expect(xs.has(2)).toBe(true)
    expect(xs.has(3)).toBe(true)
    expect(xs.has(0)).toBe(false)
  })

  test("ignores non-finite values", () => {
    const ops = collect(sparkCells([NaN, 50, Infinity], { min: 0, max: 100 }, { x: 0, y: 0, width: 3, height: 2 }, THEME))
    const finiteCols = new Set(ops.map(o => o.x))
    expect(finiteCols.size).toBe(1)
  })
})
