import { describe, expect, test } from "bun:test"
import { RGBA } from "@opentui/core"
import { lineCells } from "../src/index.ts"

const THEME = {
  fg: RGBA.fromValues(1, 1, 1, 1),
  bg: RGBA.fromValues(0, 0, 0, 1),
}

describe("lineCells", () => {
  test("connects adjacent values with braille codepoints", () => {
    const cells = [...lineCells(
      [0, 1, 0],
      { min: 0, max: 1 },
      { x: 2, y: 3, width: 3, height: 3 },
      THEME,
    )]

    expect(cells.length).toBeGreaterThan(3)
    expect(cells.every(cell => cell.cp !== undefined && cell.cp >= 0x2800)).toBe(true)
    expect(Math.min(...cells.map(cell => cell.x))).toBeGreaterThanOrEqual(2)
    expect(Math.max(...cells.map(cell => cell.x))).toBeLessThan(5)
    expect(Math.min(...cells.map(cell => cell.y))).toBeGreaterThanOrEqual(3)
    expect(Math.max(...cells.map(cell => cell.y))).toBeLessThan(6)
  })

  test("right-anchors fewer values than columns", () => {
    const cells = [...lineCells(
      [1, 2],
      { min: 0, max: 3 },
      { x: 0, y: 0, width: 5, height: 2 },
      THEME,
    )]

    expect(Math.min(...cells.map(cell => cell.x))).toBeGreaterThanOrEqual(3)
  })
})
