import { describe, expect, test } from "bun:test"
import { RGBA } from "@opentui/core"
import { rgbaToTerminalCells, terminalRasterCellSize } from "../src/index.ts"

const BLACK = RGBA.fromValues(0, 0, 0, 1)

describe("terminal raster cells", () => {
  test("reports virtual pixel density per terminal mode", () => {
    expect(terminalRasterCellSize("block")).toEqual({ width: 1, height: 1 })
    expect(terminalRasterCellSize("quarter")).toEqual({ width: 2, height: 2 })
    expect(terminalRasterCellSize("sextant")).toEqual({ width: 2, height: 3 })
    expect(terminalRasterCellSize("braille")).toEqual({ width: 2, height: 4 })
  })

  test("quarter mode preserves diagonal subcell shape", () => {
    const pixels = rgbaPixels(2, 2, [
      [255, 0, 0, 255], [0, 0, 0, 255],
      [0, 0, 0, 255], [255, 0, 0, 255],
    ])

    const cells = [...rgbaToTerminalCells(pixels, 2, 2, { mode: "quarter", background: BLACK })]

    expect(cells).toHaveLength(1)
    expect(cells[0]!.char).toBe("▚")
    expect(cells[0]!.fg.r).toBeGreaterThan(0.9)
    expect(cells[0]!.bg.r).toBeLessThan(0.1)
  })

  test("braille mode maps 2x4 subpixels to Braille dots", () => {
    const pixels = rgbaPixels(2, 4, [
      [255, 255, 255, 255], [0, 0, 0, 255],
      [0, 0, 0, 255], [255, 255, 255, 255],
      [255, 255, 255, 255], [0, 0, 0, 255],
      [0, 0, 0, 255], [255, 255, 255, 255],
    ])

    const cells = [...rgbaToTerminalCells(pixels, 2, 4, { mode: "braille", background: BLACK })]

    expect(cells).toHaveLength(1)
    expect(cells[0]!.char.codePointAt(0)).toBe(0x2800 + 0x01 + 0x10 + 0x04 + 0x80)
  })

  test("sextant mode uses 2x3 symbols for vertical detail", () => {
    const pixels = rgbaPixels(2, 3, [
      [0, 200, 255, 255], [0, 0, 0, 255],
      [0, 200, 255, 255], [0, 0, 0, 255],
      [0, 0, 0, 255], [0, 200, 255, 255],
    ])

    const cells = [...rgbaToTerminalCells(pixels, 2, 3, { mode: "sextant", background: BLACK })]

    expect(cells).toHaveLength(1)
    expect(cells[0]!.char).not.toBe("█")
    expect(cells[0]!.char).not.toBe(" ")
  })

  test("block mode averages visible pixels into one full cell", () => {
    const pixels = rgbaPixels(2, 1, [
      [255, 0, 0, 255], [0, 0, 255, 255],
    ])

    const cells = [...rgbaToTerminalCells(pixels, 2, 1, { mode: "block", background: BLACK })]

    expect(cells).toHaveLength(2)
    expect(cells.every(cell => cell.char === "█")).toBe(true)
  })

  test("background-only cells are skipped unless requested", () => {
    const pixels = rgbaPixels(2, 2, [
      [0, 0, 0, 255], [0, 0, 0, 255],
      [0, 0, 0, 255], [0, 0, 0, 255],
    ])

    expect([...rgbaToTerminalCells(pixels, 2, 2, { mode: "quarter", background: BLACK })])
      .toHaveLength(0)
    expect([...rgbaToTerminalCells(pixels, 2, 2, { mode: "quarter", background: BLACK, includeEmpty: true })])
      .toHaveLength(1)
  })

  test("origin offsets cell coordinates", () => {
    const pixels = rgbaPixels(1, 1, [[255, 255, 255, 255]])
    const [cell] = [...rgbaToTerminalCells(pixels, 1, 1, {
      mode: "block",
      background: BLACK,
      originX: 7,
      originY: 3,
    })]

    expect(cell?.x).toBe(7)
    expect(cell?.y).toBe(3)
  })
})

function rgbaPixels(width: number, height: number, values: ReadonlyArray<readonly [number, number, number, number]>): Uint8Array {
  expect(values).toHaveLength(width * height)
  const pixels = new Uint8Array(width * height * 4)
  for (let i = 0; i < values.length; i++) {
    const value = values[i]!
    pixels[i * 4] = value[0]
    pixels[i * 4 + 1] = value[1]
    pixels[i * 4 + 2] = value[2]
    pixels[i * 4 + 3] = value[3]
  }
  return pixels
}

