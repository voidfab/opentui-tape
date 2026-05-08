import { describe, expect, test } from "bun:test"
import { RGBA } from "@opentui/core"
import {
  AXIS as GLYPHFIT_AXIS,
  CANDLE as GLYPHFIT_CANDLE,
  DEPTH as GLYPHFIT_DEPTH,
  SPARK as GLYPHFIT_SPARK,
} from "opentui-glyphfit"
import {
  AXIS,
  CANDLE,
  DEPTH,
  SPARK,
  drawShapeCells,
  horizontalFill,
  verticalFill,
  verticalWick,
} from "../src/index.ts"

class TestBuffer {
  calls: Array<{ cp: number, x: number, y: number, attributes?: number }> = []
  width = 4
  height = 4

  drawChar(
    cp: number,
    x: number,
    y: number,
    _fg: RGBA,
    _bg: RGBA,
    attributes?: number,
  ): void {
    const call: { cp: number, x: number, y: number, attributes?: number } = { cp, x, y }
    if (attributes !== undefined) call.attributes = attributes
    this.calls.push(call)
  }
}

describe("glyphfit interop", () => {
  test("chart charsets are re-exported from glyphfit", () => {
    expect(CANDLE).toBe(GLYPHFIT_CANDLE)
    expect(SPARK).toBe(GLYPHFIT_SPARK)
    expect(DEPTH).toBe(GLYPHFIT_DEPTH)
    expect(AXIS).toBe(GLYPHFIT_AXIS)
  })

  test("sub-cell builders keep their compatibility exports", () => {
    expect(verticalFill(0, 1)).toEqual([1, 1, 1, 1, 1, 1])
    expect(horizontalFill(0, 0.5)).toEqual([1, 0, 1, 0, 1, 0])
    expect(verticalWick(0, 1)).toEqual([0.5, 0.5, 0.5, 0.5, 0.5, 0.5])
  })

  test("drawShapeCells compatibility export forwards explicit codepoints", () => {
    const fg = RGBA.fromValues(1, 1, 1, 1)
    const bg = RGBA.fromValues(0, 0, 0, 1)
    const buffer = new TestBuffer()

    drawShapeCells(buffer, [{
      x: 2,
      y: 3,
      sv: [0, 0, 0, 0, 0, 0],
      fg,
      bg,
      cp: 0x2500,
      attributes: 7,
    }], AXIS)

    expect(buffer.calls).toEqual([{ cp: 0x2500, x: 2, y: 3, attributes: 7 }])
  })
})
