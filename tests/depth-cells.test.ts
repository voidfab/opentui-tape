import { test, expect, describe } from "bun:test"
import { RGBA } from "@opentui/core"
import { horizontalBarCells, depthLadderCells } from "../src/cell-math/depth.ts"
import type { CellOp, DepthLevel } from "../src/types.ts"
import type { DepthTheme } from "../src/cell-math/depth.ts"
import { InvalidRectError } from "../src/errors.ts"

const THEME: DepthTheme = {
  bidFg: RGBA.fromValues(0, 1, 0, 1),
  askFg: RGBA.fromValues(1, 0, 0, 1),
  bg:    RGBA.fromValues(0, 0, 0, 1),
}

const FG = RGBA.fromValues(0.5, 0.5, 0.5, 1)
const BG = RGBA.fromValues(0, 0, 0, 1)

function collect(gen: Iterable<CellOp>): CellOp[] {
  const out: CellOp[] = []
  for (const op of gen) {
    out.push({ x: op.x, y: op.y, sv: [...op.sv] as CellOp["sv"], fg: op.fg, bg: op.bg })
  }
  return out
}

describe("horizontalBarCells", () => {
  test("integer length emits N full blocks", () => {
    const ops = collect(horizontalBarCells(3, 0, { x: 0, y: 0, width: 5, height: 1 }, FG, BG))
    expect(ops).toHaveLength(3)
    for (const op of ops) {
      expect(op.sv).toEqual([1, 1, 1, 1, 1, 1])
    }
    expect(ops.map(o => o.x)).toEqual([0, 1, 2])
  })

  test("fractional length emits N full + 1 partial", () => {
    const ops = collect(horizontalBarCells(3.5, 0, { x: 0, y: 0, width: 5, height: 1 }, FG, BG))
    expect(ops).toHaveLength(4)
    expect(ops[3]!.sv).toEqual([1, 0, 1, 0, 1, 0]) // left half
  })

  test("zero/negative/non-finite length yields nothing", () => {
    expect(collect(horizontalBarCells(0,    0, { x: 0, y: 0, width: 5, height: 1 }, FG, BG))).toHaveLength(0)
    expect(collect(horizontalBarCells(-2,   0, { x: 0, y: 0, width: 5, height: 1 }, FG, BG))).toHaveLength(0)
    expect(collect(horizontalBarCells(NaN,  0, { x: 0, y: 0, width: 5, height: 1 }, FG, BG))).toHaveLength(0)
  })

  test("length clamped to rect.width", () => {
    const ops = collect(horizontalBarCells(100, 0, { x: 0, y: 0, width: 4, height: 1 }, FG, BG))
    expect(ops).toHaveLength(4)
    for (const op of ops) {
      expect(op.sv).toEqual([1, 1, 1, 1, 1, 1])
    }
  })

  test("row out of range yields nothing", () => {
    expect(collect(horizontalBarCells(3,  -1, { x: 0, y: 0, width: 5, height: 3 }, FG, BG))).toHaveLength(0)
    expect(collect(horizontalBarCells(3,   3, { x: 0, y: 0, width: 5, height: 3 }, FG, BG))).toHaveLength(0)
  })

  test("rect offset is respected", () => {
    const ops = collect(horizontalBarCells(2, 1, { x: 5, y: 4, width: 10, height: 3 }, FG, BG))
    expect(ops).toHaveLength(2)
    expect(ops[0]!.x).toBe(5)
    expect(ops[0]!.y).toBe(5)
    expect(ops[1]!.x).toBe(6)
  })

  test("throws on zero-area rect", () => {
    expect(() =>
      [...horizontalBarCells(1, 0, { x: 0, y: 0, width: 0, height: 3 }, FG, BG)],
    ).toThrow(InvalidRectError)
  })
})

describe("depthLadderCells", () => {
  test("bid and ask levels render with their respective colours", () => {
    const levels: DepthLevel[] = [
      { price: 100.05, size: 10, side: "ask" },
      { price: 100.04, size: 5,  side: "ask" },
      { price: 100.02, size: 8,  side: "bid" },
      { price: 100.01, size: 4,  side: "bid" },
    ]
    const ops = collect(depthLadderCells(levels, 10, { x: 0, y: 0, width: 10, height: 4 }, THEME))
    const askOps = ops.filter(o => o.fg === THEME.askFg)
    const bidOps = ops.filter(o => o.fg === THEME.bidFg)
    expect(askOps.length).toBeGreaterThan(0)
    expect(bidOps.length).toBeGreaterThan(0)
  })

  test("largest level fills the entire row width", () => {
    const levels: DepthLevel[] = [
      { price: 100, size: 10, side: "bid" },
    ]
    const ops = collect(depthLadderCells(levels, 10, { x: 0, y: 0, width: 8, height: 1 }, THEME))
    expect(ops).toHaveLength(8)
  })

  test("levels beyond rect.height are dropped", () => {
    const levels: DepthLevel[] = Array.from({ length: 8 }, (_, i) => ({
      price: 100 + i, size: 5, side: "bid" as const,
    }))
    const ops = collect(depthLadderCells(levels, 5, { x: 0, y: 0, width: 5, height: 3 }, THEME))
    const ys = new Set(ops.map(o => o.y))
    expect(ys.size).toBeLessThanOrEqual(3)
  })

  test("zero-size or invalid levels are skipped", () => {
    const levels: DepthLevel[] = [
      { price: 100, size: 0,    side: "bid" },
      { price: 101, size: NaN,  side: "ask" },
      { price: 102, size: 5,    side: "bid" },
    ]
    const ops = collect(depthLadderCells(levels, 10, { x: 0, y: 0, width: 10, height: 3 }, THEME))
    const ys = new Set(ops.map(o => o.y))
    expect(ys.size).toBe(1)        // only the size=5 level renders
    expect(ys.has(2)).toBe(true)   // it's the third (row index 2)
  })

  test("non-positive maxSize yields nothing", () => {
    const levels: DepthLevel[] = [{ price: 100, size: 5, side: "bid" }]
    expect(collect(depthLadderCells(levels, 0,    { x: 0, y: 0, width: 5, height: 1 }, THEME))).toHaveLength(0)
    expect(collect(depthLadderCells(levels, -1,   { x: 0, y: 0, width: 5, height: 1 }, THEME))).toHaveLength(0)
    expect(collect(depthLadderCells(levels, NaN,  { x: 0, y: 0, width: 5, height: 1 }, THEME))).toHaveLength(0)
  })
})
