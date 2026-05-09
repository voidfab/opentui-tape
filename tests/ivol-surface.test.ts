import { describe, expect, test } from "bun:test"
import { RGBA } from "@opentui/core"
import {
  buildIvolSurface,
  ivolSurfaceIsoCells,
  ivolSurfaceRasterPixels,
  ivolSurfaceRasterProjectionBounds,
  type OptionQuote,
} from "../src/index.ts"

const QUOTES: OptionQuote[] = [
  { expiry: "2026-01-16", strike: 90, type: "call", iv: 0.34, delta: 0.70 },
  { expiry: "2026-01-16", strike: 100, type: "call", iv: 0.22, delta: 0.52 },
  { expiry: "2026-02-20", strike: 90, type: "call", iv: 0.38, delta: 0.68 },
  { expiry: "2026-02-20", strike: 100, type: "call", iv: 0.26, delta: 0.50 },
  { expiry: "2026-01-16", strike: 100, type: "put", iv: 0.30, delta: -0.48 },
]

describe("buildIvolSurface", () => {
  test("projects IV into a strike x expiry grid", () => {
    const surface = buildIvolSurface(QUOTES, { optionType: "call" })

    expect(surface.expiries).toEqual(["2026-01-16", "2026-02-20"])
    expect(surface.yValues).toEqual([100, 90])
    expect(surface.columns).toBe(2)
    expect(surface.rows).toBe(2)
    expect(surface.values).toEqual([0.22, 0.26, 0.34, 0.38])
    expect(surface.min).toBe(0.22)
    expect(surface.max).toBe(0.38)
  })

  test("aggregates duplicate cells unless side-filtered", () => {
    const all = buildIvolSurface(QUOTES, {
      expiries: ["2026-01-16"],
      yValues: [100],
    })
    const call = buildIvolSurface(QUOTES, {
      optionType: "call",
      expiries: ["2026-01-16"],
      yValues: [100],
    })

    expect(all.values).toEqual([0.26])
    expect(call.values).toEqual([0.22])
  })

  test("supports moneyness buckets from a product reference price", () => {
    const surface = buildIvolSurface(QUOTES, {
      optionType: "call",
      yAxis: "moneyness",
      referencePrice: 100,
    })

    expect(surface.yValues).toEqual([1.0, 0.9])
    expect(surface.values).toEqual([0.22, 0.26, 0.34, 0.38])
  })

  test("supports expiry-specific forwards for log-moneyness", () => {
    const surface = buildIvolSurface(QUOTES, {
      optionType: "call",
      yAxis: "logMoneyness",
      referencePrice: {
        "string:2026-01-16": 100,
        "string:2026-02-20": 95,
      },
      yOrder: "ascending",
      yPrecision: 3,
    })

    expect(surface.yValues).toEqual([-0.105, -0.054, 0, 0.051])
    expect(surface.values.length).toBe(8)
    expect(surface.values.filter(Number.isFinite)).toHaveLength(4)
  })

  test("can use delta as the y-axis", () => {
    const surface = buildIvolSurface(QUOTES, {
      optionType: "put",
      yAxis: "delta",
    })

    expect(surface.yValues).toEqual([-0.48])
    expect(surface.values[0]).toBe(0.30)
    expect(Number.isNaN(surface.values[1]!)).toBe(true)
  })

  test("returns empty rows when moneyness lacks a valid reference", () => {
    const surface = buildIvolSurface(QUOTES, {
      yAxis: "moneyness",
      referencePrice: 0,
    })

    expect(surface.columns).toBe(2)
    expect(surface.rows).toBe(0)
    expect(surface.values).toEqual([])
    expect(surface.min).toBeNull()
    expect(surface.max).toBeNull()
  })

  test("isometric cells project finite IV points into the target rect", () => {
    const surface = buildIvolSurface(QUOTES, { optionType: "call" })
    const cells = [...ivolSurfaceIsoCells(
      surface,
      { x: 10, y: 4, width: 20, height: 8 },
      {
        palette: [
          RGBA.fromValues(0, 0, 1, 1),
          RGBA.fromValues(1, 0, 0, 1),
        ],
        bg: RGBA.fromValues(0, 0, 0, 1),
      },
      { min: 0.20, max: 0.40 },
    )]

    expect(cells.length).toBeGreaterThan(surface.columns * surface.rows)
    expect(cells.length).toBeLessThanOrEqual(20 * 8)
    for (const cell of cells) {
      expect(cell.x).toBeGreaterThanOrEqual(10)
      expect(cell.x).toBeLessThan(30)
      expect(cell.y).toBeGreaterThanOrEqual(4)
      expect(cell.y).toBeLessThan(12)
      expect(cell.cp).toBeDefined()
    }
  })

  test("raster renderer produces non-background 24-bit pixels", () => {
    const surface = buildIvolSurface(QUOTES, { optionType: "call" })
    const bg = RGBA.fromValues(0, 0, 0, 1)
    const pixels = ivolSurfaceRasterPixels(
      surface,
      {
        palette: [
          RGBA.fromValues(0, 0, 1, 1),
          RGBA.fromValues(0, 1, 1, 1),
          RGBA.fromValues(1, 0, 0, 1),
        ],
        bg,
      },
      { pixelWidth: 80, pixelHeight: 48, min: 0.20, max: 0.40 },
    )

    expect(pixels.byteLength).toBe(80 * 48 * 4)
    let coloured = 0
    const seen = new Set<string>()
    for (let i = 0; i < pixels.length; i += 4) {
      const key = `${pixels[i]},${pixels[i + 1]},${pixels[i + 2]},${pixels[i + 3]}`
      seen.add(key)
      if (key !== "0,0,0,255") coloured++
    }
    expect(coloured).toBeGreaterThan(100)
    expect(seen.size).toBeGreaterThan(8)
  })

  test("raster camera presets change the projected pixel output", () => {
    const surface = buildIvolSurface(QUOTES, { optionType: "call" })
    const theme = {
      palette: [
        RGBA.fromValues(0, 0, 1, 1),
        RGBA.fromValues(1, 0, 0, 1),
      ],
      bg: RGBA.fromValues(0, 0, 0, 1),
    }
    const balanced = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 60,
      pixelHeight: 40,
      min: 0.20,
      max: 0.40,
      camera: "balanced",
    })
    const front = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 60,
      pixelHeight: 40,
      min: 0.20,
      max: 0.40,
      camera: "front",
    })

    expect(Buffer.compare(Buffer.from(balanced), Buffer.from(front))).not.toBe(0)
  })

  test("raster projection bounds report unclamped camera fit", () => {
    const surface = buildIvolSurface(QUOTES, { optionType: "call" })
    const bounds = ivolSurfaceRasterProjectionBounds(surface, {
      pixelWidth: 80,
      pixelHeight: 48,
      min: 0.20,
      max: 0.40,
      camera: "balanced",
    })

    expect(bounds).not.toBeNull()
    expect(bounds!.finitePoints).toBeGreaterThan(100)
    expect(bounds!.clipped).toBe(false)
    expect(bounds!.minX).toBeGreaterThanOrEqual(0)
    expect(bounds!.maxX).toBeLessThan(80)
    expect(bounds!.minY).toBeGreaterThanOrEqual(0)
    expect(bounds!.maxY).toBeLessThan(48)
  })

  test("raster triangle fills create shaded colours beyond palette stops", () => {
    const surface = buildIvolSurface(QUOTES, { optionType: "call" })
    const bg = RGBA.fromValues(0, 0, 0, 1)
    const pixels = ivolSurfaceRasterPixels(
      surface,
      {
        palette: [
          RGBA.fromValues(0, 0, 1, 1),
          RGBA.fromValues(1, 0, 0, 1),
        ],
        bg,
      },
      { pixelWidth: 80, pixelHeight: 48, min: 0.20, max: 0.40 },
    )

    const paletteStops = new Set(["0,0,255,255", "255,0,0,255", "0,0,0,255"])
    const shaded = new Set<string>()
    for (let i = 0; i < pixels.length; i += 4) {
      const key = `${pixels[i]},${pixels[i + 1]},${pixels[i + 2]},${pixels[i + 3]}`
      if (!paletteStops.has(key)) shaded.add(key)
    }

    expect(shaded.size).toBeGreaterThan(12)
  })

  test("raster mesh can be disabled for smoother review output", () => {
    const surface = buildIvolSurface(QUOTES, { optionType: "call" })
    const theme = {
      palette: [
        RGBA.fromValues(0, 0, 1, 1),
        RGBA.fromValues(0, 1, 1, 1),
        RGBA.fromValues(1, 0, 0, 1),
      ],
      bg: RGBA.fromValues(0, 0, 0, 1),
    }
    const withMesh = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 80,
      pixelHeight: 48,
      min: 0.20,
      max: 0.40,
      mesh: true,
    })
    const withoutMesh = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 80,
      pixelHeight: 48,
      min: 0.20,
      max: 0.40,
      mesh: false,
    })

    expect(Buffer.compare(Buffer.from(withMesh), Buffer.from(withoutMesh))).not.toBe(0)
    expect(countNonBackground(withoutMesh)).toBeGreaterThan(100)
  })

  test("raster contour overlay changes pixels without replacing the surface", () => {
    const surface = buildIvolSurface(QUOTES, { optionType: "call" })
    const theme = {
      palette: [
        RGBA.fromValues(0, 0, 1, 1),
        RGBA.fromValues(0, 1, 1, 1),
        RGBA.fromValues(1, 0, 0, 1),
      ],
      bg: RGBA.fromValues(0, 0, 0, 1),
    }
    const base = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 80,
      pixelHeight: 48,
      min: 0.20,
      max: 0.40,
      mesh: false,
      contours: false,
    })
    const contoured = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 80,
      pixelHeight: 48,
      min: 0.20,
      max: 0.40,
      mesh: false,
      contours: true,
    })

    expect(Buffer.compare(Buffer.from(base), Buffer.from(contoured))).not.toBe(0)
    expect(countNonBackground(contoured)).toBeGreaterThan(100)
  })

  test("raster contour level count changes overlay density", () => {
    const surface = buildIvolSurface(QUOTES, { optionType: "call" })
    const theme = {
      palette: [
        RGBA.fromValues(0, 0, 1, 1),
        RGBA.fromValues(0, 1, 1, 1),
        RGBA.fromValues(1, 0, 0, 1),
      ],
      bg: RGBA.fromValues(0, 0, 0, 1),
    }
    const sparse = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 80,
      pixelHeight: 48,
      min: 0.20,
      max: 0.40,
      mesh: false,
      contours: true,
      contourLevels: 3,
    })
    const dense = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 80,
      pixelHeight: 48,
      min: 0.20,
      max: 0.40,
      mesh: false,
      contours: true,
      contourLevels: 9,
    })

    expect(Buffer.compare(Buffer.from(sparse), Buffer.from(dense))).not.toBe(0)
  })

  test("raster contour colour and alpha are configurable", () => {
    const surface = buildIvolSurface(QUOTES, { optionType: "call" })
    const theme = {
      palette: [
        RGBA.fromValues(0, 0, 1, 1),
        RGBA.fromValues(0, 1, 1, 1),
        RGBA.fromValues(1, 0, 0, 1),
      ],
      bg: RGBA.fromValues(0, 0, 0, 1),
    }
    const blue = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 80,
      pixelHeight: 48,
      min: 0.20,
      max: 0.40,
      mesh: false,
      contours: true,
      contourColor: RGBA.fromValues(0, 0.25, 1, 1),
      contourAlpha: 0.25,
    })
    const white = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 80,
      pixelHeight: 48,
      min: 0.20,
      max: 0.40,
      mesh: false,
      contours: true,
      contourColor: RGBA.fromValues(1, 1, 1, 1),
      contourAlpha: 0.95,
    })

    expect(Buffer.compare(Buffer.from(blue), Buffer.from(white))).not.toBe(0)
  })

  test("raster viewport fit changes projected surface placement", () => {
    const surface = buildIvolSurface(QUOTES, { optionType: "call" })
    const theme = {
      palette: [
        RGBA.fromValues(0, 0, 1, 1),
        RGBA.fromValues(0, 1, 1, 1),
        RGBA.fromValues(1, 0, 0, 1),
      ],
      bg: RGBA.fromValues(0, 0, 0, 1),
    }
    const raw = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 80,
      pixelHeight: 48,
      min: 0.20,
      max: 0.40,
      mesh: false,
      viewportFit: false,
    })
    const fitted = ivolSurfaceRasterPixels(surface, theme, {
      pixelWidth: 80,
      pixelHeight: 48,
      min: 0.20,
      max: 0.40,
      mesh: false,
      viewportFit: true,
    })

    expect(Buffer.compare(Buffer.from(raw), Buffer.from(fitted))).not.toBe(0)
    expect(countNonBackground(fitted)).toBeGreaterThan(countNonBackground(raw))
  })
})

function countNonBackground(pixels: Uint8Array): number {
  let coloured = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (`${pixels[i]},${pixels[i + 1]},${pixels[i + 2]},${pixels[i + 3]}` !== "0,0,0,255") coloured++
  }
  return coloured
}
