import { describe, expect, test } from "bun:test"
import { RGBA } from "@opentui/core"
import { heatmapCells, type HeatmapTheme, type CellOp } from "../src/index.ts"

const BLUE = RGBA.fromValues(0, 0, 1, 1)
const GREEN = RGBA.fromValues(0, 1, 0, 1)
const YELLOW = RGBA.fromValues(1, 1, 0, 1)
const RED = RGBA.fromValues(1, 0, 0, 1)
const BG = RGBA.fromValues(0, 0, 0, 1)

const THEME: HeatmapTheme = {
  palette: [BLUE, GREEN, YELLOW, RED],
  bg: BG,
}

function collect(gen: Iterable<CellOp>): CellOp[] {
  const out: CellOp[] = []
  for (const op of gen) {
    const copy: CellOp = {
      x: op.x, y: op.y,
      sv: [...op.sv] as CellOp["sv"],
      fg: op.fg, bg: op.bg,
    }
    if (op.cp !== undefined) copy.cp = op.cp
    out.push(copy)
  }
  return out
}

function chars(ops: ReadonlyArray<CellOp>): string {
  return ops.map(op => String.fromCodePoint(op.cp ?? 32)).join("")
}

describe("heatmapCells", () => {
  test("maps a 2x2 grid to one terminal cell per value", () => {
    const ops = collect(heatmapCells(
      [0, 0.33, 0.66, 1],
      2, 2,
      { x: 0, y: 0, width: 2, height: 2 },
      THEME,
      { min: 0, max: 1 },
    ))
    expect(ops.map(op => [op.x, op.y])).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]])
    expect(chars(ops)).toBe("░▒▓█")
  })

  test("samples source cells when the rect is larger than the grid", () => {
    const ops = collect(heatmapCells(
      [0, 1],
      2, 1,
      { x: 0, y: 0, width: 4, height: 1 },
      THEME,
      { min: 0, max: 1 },
    ))
    expect(chars(ops)).toBe("░░██")
  })

  test("non-finite values are skipped", () => {
    const ops = collect(heatmapCells(
      [0, Number.NaN, 1],
      3, 1,
      { x: 0, y: 0, width: 3, height: 1 },
      THEME,
      { min: 0, max: 1 },
    ))
    expect(ops.map(op => op.x)).toEqual([0, 2])
  })

  test("explicit min/max clamps out-of-domain values", () => {
    const ops = collect(heatmapCells(
      [-10, 5, 20],
      3, 1,
      { x: 0, y: 0, width: 3, height: 1 },
      THEME,
      { min: 0, max: 10 },
    ))
    expect(chars(ops)).toBe("░▓█")
    expect(ops[0]!.fg).toBe(BLUE)
    expect(ops[2]!.fg).toBe(RED)
  })

  test("throws on zero-area rects", () => {
    expect(() => collect(heatmapCells(
      [1],
      1, 1,
      { x: 0, y: 0, width: 0, height: 1 },
      THEME,
    ))).toThrow()
  })
})
