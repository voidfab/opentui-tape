import { describe, expect, test } from "bun:test"
import { IvolSurfaceChart, type IvolRasterCellMode, type OptionQuote } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

const QUOTES: OptionQuote[] = [
  { expiry: "2026-01-16", strike: 80, type: "put", iv: 0.58, delta: -0.82 },
  { expiry: "2026-02-20", strike: 80, type: "put", iv: 0.62, delta: -0.78 },
  { expiry: "2026-03-20", strike: 80, type: "put", iv: 0.66, delta: -0.75 },
  { expiry: "2026-01-16", strike: 90, type: "put", iv: 0.40, delta: -0.62 },
  { expiry: "2026-02-20", strike: 90, type: "put", iv: 0.44, delta: -0.58 },
  { expiry: "2026-03-20", strike: 90, type: "put", iv: 0.50, delta: -0.55 },
  { expiry: "2026-01-16", strike: 100, type: "call", iv: 0.28, delta: 0.50 },
  { expiry: "2026-02-20", strike: 100, type: "call", iv: 0.32, delta: 0.50 },
  { expiry: "2026-03-20", strike: 100, type: "call", iv: 0.36, delta: 0.50 },
  { expiry: "2026-01-16", strike: 110, type: "call", iv: 0.36, delta: 0.32 },
  { expiry: "2026-02-20", strike: 110, type: "call", iv: 0.42, delta: 0.35 },
  { expiry: "2026-03-20", strike: 110, type: "call", iv: 0.48, delta: 0.38 },
  { expiry: "2026-01-16", strike: 120, type: "call", iv: 0.48, delta: 0.18 },
  { expiry: "2026-02-20", strike: 120, type: "call", iv: 0.54, delta: 0.22 },
  { expiry: "2026-03-20", strike: 120, type: "call", iv: 0.60, delta: 0.25 },
]

describe("IvolSurface visual", () => {
  test("renders a log-moneyness IV heat surface with labels", async () => {
    const frame = await renderToFrame(34, 8, (ctx, root) => {
      const surface = new IvolSurfaceChart(ctx, {
        width: 34,
        height: 8,
        quotes: QUOTES,
        referencePrice: 100,
        yAxis: "logMoneyness",
        min: 0.20,
        max: 0.70,
      })
      root.add(surface)
      return surface
    })
    expect(frame).toMatchSnapshot()
  })

  test("can render raw strike without chrome", async () => {
    const frame = await renderToFrame(12, 5, (ctx, root) => {
      const surface = new IvolSurfaceChart(ctx, {
        width: 12,
        height: 5,
        quotes: QUOTES,
        yAxis: "strike",
        yOrder: "descending",
        showExpiryLabels: false,
        showYLabels: false,
        showLegend: false,
        min: 0.20,
        max: 0.70,
      })
      root.add(surface)
      return surface
    })
    expect(frame).toMatchSnapshot()
  })

  test("can focus a put delta surface", async () => {
    const frame = await renderToFrame(28, 6, (ctx, root) => {
      const surface = new IvolSurfaceChart(ctx, {
        width: 28,
        height: 6,
        quotes: QUOTES,
        optionType: "put",
        yAxis: "delta",
        yOrder: "ascending",
        yLabelWidth: 5,
        min: 0.20,
        max: 0.70,
      })
      root.add(surface)
      return surface
    })
    expect(frame).toMatchSnapshot()
  })

  test("renders an isometric IV surface mode", async () => {
    const frame = await renderToFrame(36, 10, (ctx, root) => {
      const surface = new IvolSurfaceChart(ctx, {
        width: 36,
        height: 10,
        quotes: QUOTES,
        referencePrice: 100,
        yAxis: "moneyness",
        yOrder: "ascending",
        mode: "isometric",
        yLabelWidth: 6,
        min: 0.20,
        max: 0.70,
      })
      root.add(surface)
      return surface
    })
    expect(frame).toMatchSnapshot()
  })

  test("renders a raster IV surface mode", async () => {
    const frame = await renderToFrame(36, 10, (ctx, root) => {
      const surface = new IvolSurfaceChart(ctx, {
        width: 36,
        height: 10,
        quotes: QUOTES,
        referencePrice: 100,
        yAxis: "moneyness",
        yOrder: "ascending",
        mode: "raster",
        rasterCellMode: "quarter",
        min: 0.20,
        max: 0.70,
      })
      root.add(surface)
      return surface
    })
    expect(frame).toContain("raster/qu")
    expect(/[▘▝▀▖▌▞▛▗▚▐▜▄▙▟]/.test(frame)).toBe(true)
    expect(frame).toMatchSnapshot()
  })

  test("can render a color legend layer", async () => {
    const frame = await renderToFrame(38, 8, (ctx, root) => {
      const surface = new IvolSurfaceChart(ctx, {
        width: 38,
        height: 8,
        quotes: QUOTES,
        referencePrice: 100,
        yAxis: "logMoneyness",
        min: 0.20,
        max: 0.70,
        showColorLegend: true,
      })
      root.add(surface)
      return surface
    })
    expect(frame).toMatchSnapshot()
  })

  for (const rasterCellMode of ["native", "quarter", "sextant", "braille", "block"] as const satisfies readonly IvolRasterCellMode[]) {
    test(`snapshots raster cell mode ${rasterCellMode}`, async () => {
      const frame = await renderToFrame(44, 12, (ctx, root) => {
        const surface = new IvolSurfaceChart(ctx, {
          width: 44,
          height: 12,
          quotes: QUOTES,
          referencePrice: 100,
          yAxis: "strike",
          yOrder: "ascending",
          mode: "raster",
          rasterCamera: "balanced",
          rasterCellMode,
          min: 0.20,
          max: 0.70,
          showColorLegend: true,
        })
        root.add(surface)
        return surface
      })
      expect(frame).toContain(`raster/${rasterCellMode}`)
      expect(frame).toContain("IV")
      expect(frame).toContain("term")
      expect(frame).toMatchSnapshot()
    })
  }
})
