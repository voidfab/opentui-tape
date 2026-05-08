/**
 * Smoke tests for `captureFrame` + `renderFrameToPng`.
 *
 * Verifies:
 *  - A captured frame's dimensions match the buffer.
 *  - PNG output is valid (recognisable header + decodable back to pixels).
 *  - Cell colors round-trip correctly: a known-coloured cell produces
 *    pixels with the expected fg/bg in the rendered PNG.
 */

import { test, expect, describe } from "bun:test"
import { createTestRenderer } from "@opentui/core/testing"
import { BoxRenderable, RGBA, TextRenderable } from "@opentui/core"
import { PNG } from "pngjs"
import { Candle, captureFrame, renderFrameToPng } from "../src/index.ts"
import type { OHLC } from "../src/index.ts"

describe("captureFrame", () => {
  test("captures the buffer's full grid dimensions", async () => {
    const { renderer, renderOnce } = await createTestRenderer({ width: 20, height: 8 })
    await renderOnce()
    const frame = captureFrame(renderer.currentRenderBuffer)
    expect(frame.width).toBe(20)
    expect(frame.height).toBe(8)
    expect(frame.cells.length).toBe(20 * 8)
    renderer.destroy()
  })

  test("captures rendered candle cells with their fg colour", async () => {
    const { renderer, renderOnce } = await createTestRenderer({ width: 6, height: 6 })
    const ctx = renderer.root.ctx
    const root = new BoxRenderable(ctx, {
      width: "100%", height: "100%",
      backgroundColor: RGBA.fromValues(0, 0, 0, 1),
    })
    renderer.root.add(root)
    const bars: OHLC[] = [
      { ts: 0, open: 99, high: 101.5, low: 99, close: 101.5 },  // bull marubozu
    ]
    const c = new Candle(ctx, {
      width: 6, height: 6,
      bars,
      scale: { min: 98, max: 102 },
    })
    root.add(c)
    await renderOnce()

    const frame = captureFrame(renderer.currentRenderBuffer)
    // At least one cell should be a full block (█) — the marubozu interior.
    const filled = frame.cells.filter((cell) => cell.char === 0x2588)
    expect(filled.length).toBeGreaterThan(0)
    renderer.destroy()
  })
})

describe("renderFrameToPng", () => {
  test("produces a valid PNG of the correct dimensions", async () => {
    const { renderer, renderOnce } = await createTestRenderer({ width: 10, height: 5 })
    await renderOnce()
    const frame = captureFrame(renderer.currentRenderBuffer)
    const cw = 8, ch = 16
    const png = renderFrameToPng(frame, { cellWidth: cw, cellHeight: ch })

    // PNG signature is 89 50 4e 47 0d 0a 1a 0a
    expect(png[0]).toBe(0x89)
    expect(png[1]).toBe(0x50)
    expect(png[2]).toBe(0x4e)
    expect(png[3]).toBe(0x47)

    // Decode and verify dimensions.
    const decoded = PNG.sync.read(png)
    expect(decoded.width).toBe(10 * cw)
    expect(decoded.height).toBe(5 * ch)
    renderer.destroy()
  })

  test("renders █ cells as solid foreground rectangles", async () => {
    const { renderer, renderOnce } = await createTestRenderer({ width: 4, height: 3 })
    const ctx = renderer.root.ctx
    const root = new BoxRenderable(ctx, {
      width: "100%", height: "100%",
      backgroundColor: RGBA.fromValues(0, 0, 0, 1),
    })
    renderer.root.add(root)
    // Single solid bull marubozu.
    const c = new Candle(ctx, {
      width: 4, height: 3,
      bars: [{ ts: 0, open: 99, high: 101, low: 99, close: 101 }],
      scale: { min: 99, max: 101 },
    })
    root.add(c)
    await renderOnce()

    const frame = captureFrame(renderer.currentRenderBuffer)
    const png = renderFrameToPng(frame, { cellWidth: 4, cellHeight: 4 })
    const decoded = PNG.sync.read(png)

    // Find a cell that captured `█`. Read a center pixel of that cell —
    // it should match the cell's fg colour, not the bg.
    const fullCellIdx = frame.cells.findIndex((cell) => cell.char === 0x2588)
    expect(fullCellIdx).toBeGreaterThan(-1)
    const fullCell = frame.cells[fullCellIdx]!
    const cellY = Math.floor(fullCellIdx / 4)
    const cellX = fullCellIdx % 4
    const px = cellX * 4 + 2  // middle of cell
    const py = cellY * 4 + 2
    const pixIdx = (py * decoded.width + px) * 4
    const r = decoded.data[pixIdx]!
    const g = decoded.data[pixIdx + 1]!
    const b = decoded.data[pixIdx + 2]!
    // Pixel should equal the captured cell's fg (rounded to 0..255).
    expect(r).toBe(Math.round(fullCell.fg.r * 255))
    expect(g).toBe(Math.round(fullCell.fg.g * 255))
    expect(b).toBe(Math.round(fullCell.fg.b * 255))
    renderer.destroy()
  })

  test("renders ASCII text cells with the foreground colour", async () => {
    const { renderer, renderOnce } = await createTestRenderer({ width: 4, height: 1 })
    const ctx = renderer.root.ctx
    renderer.root.add(new TextRenderable(ctx, {
      width: 4,
      height: 1,
      content: "A",
      fg: RGBA.fromValues(1, 0, 0, 1),
      bg: RGBA.fromValues(0, 0, 0, 1),
    }))
    await renderOnce()

    const frame = captureFrame(renderer.currentRenderBuffer)
    const png = renderFrameToPng(frame, { cellWidth: 10, cellHeight: 14 })
    const decoded = PNG.sync.read(png)
    let redPixels = 0
    for (let i = 0; i < decoded.data.length; i += 4) {
      if (decoded.data[i] === 255 && decoded.data[i + 1] === 0 && decoded.data[i + 2] === 0)
        redPixels++
    }
    expect(redPixels).toBeGreaterThan(20)
    renderer.destroy()
  })
})
