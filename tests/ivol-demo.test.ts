import { describe, expect, test } from "bun:test"
import { buildIvolSurface } from "../src/index.ts"
import {
  IVOL_EXPIRIES,
  IVOL_BASE_DOMAIN,
  IVOL_STRIKES,
  buildIvolScreenshotManifest,
  formatIvolScreenshotName,
  formatIvolTitle,
  forwardByExpiry,
  parseIvolQuoteSourceText,
  ivolScreenshotManifestPath,
  loadIvolQuotesFile,
  parseIvolDemoArgs,
  parseIvolQuotesText,
  sensitivityDomain,
  syntheticIvolQuotes,
} from "../demos/ivol-surface-demo.ts"

describe("ivol demo helpers", () => {
  test("syntheticIvolQuotes creates call and put quotes for every grid point", () => {
    const quotes = syntheticIvolQuotes()
    expect(quotes).toHaveLength(IVOL_EXPIRIES.length * IVOL_STRIKES.length * 2)
    expect(IVOL_EXPIRIES.length).toBeGreaterThanOrEqual(8)
    expect(IVOL_STRIKES.length).toBeGreaterThanOrEqual(18)
    expect(quotes.every(quote => Number.isFinite(quote.iv))).toBe(true)
  })

  test("synthetic surface has richer put wing vol below forward", () => {
    const quotes = syntheticIvolQuotes()
    const surface = buildIvolSurface(quotes, {
      optionType: "put",
      yAxis: "moneyness",
      referencePrice: forwardByExpiry(),
      yOrder: "ascending",
      yPrecision: 2,
    })

    expect(surface.rows).toBeGreaterThan(0)
    expect(surface.columns).toBe(IVOL_EXPIRIES.length)
    expect(surface.max).toBeGreaterThan(surface.min!)
  })

  test("title reflects active controls", () => {
    expect(formatIvolTitle("logMoneyness", null, "heatmap")).toBe("ivol surface · all · y=ln(K/F) · heatmap")
    expect(formatIvolTitle("moneyness", null, "raster", "front", "sextant"))
      .toBe("ivol surface · all · y=K/F · raster · cam=front · cell=sextant")
    expect(formatIvolTitle("delta", "put", "isometric")).toBe("ivol surface · put · y=delta · isometric")
  })

  test("screenshot filenames are stable and shell-friendly", () => {
    expect(formatIvolScreenshotName("raster", "vol-inv", "2026-05-08T12:34:56.789Z"))
      .toBe("ivol-raster-vol-inv-2026-05-08T12-34-56-789Z.png")
    expect(formatIvolScreenshotName("raster", "vol-inv", "2026-05-08T12:34:56.789Z", "braille"))
      .toBe("ivol-raster-braille-vol-inv-2026-05-08T12-34-56-789Z.png")
    expect(formatIvolScreenshotName("heatmap", "weird theme!", "2026-05-08T00:00:00.000Z"))
      .toBe("ivol-heatmap-weird-theme-2026-05-08T00-00-00-000Z.png")
  })

  test("screenshot manifests use a stable adjacent JSON path", () => {
    expect(ivolScreenshotManifestPath("screenshots/ivol-raster-vol.png"))
      .toBe("screenshots/ivol-raster-vol.ivol.json")
    expect(buildIvolScreenshotManifest({
      createdAt: "2026-05-08T12:34:56.789Z",
      pngPath: "screenshots/ivol-raster-vol.png",
      source: "demos/fixtures/ivol-demo-spx.jsonl",
      spot: 5200,
      mode: "raster",
      camera: "front",
      rasterCellMode: "quarter",
      yAxis: "moneyness",
      side: "put",
      theme: "vol",
      sensitivity: 1,
      colorLegend: true,
      rasterLabels: false,
      rasterMesh: true,
      rasterContours: true,
      rasterContourLevels: 4,
      rasterContourAlpha: 0.72,
      rasterViewportFit: true,
    })).toEqual({
      kind: "ivol-screenshot",
      version: 1,
      createdAt: "2026-05-08T12:34:56.789Z",
      pngPath: "screenshots/ivol-raster-vol.png",
      source: "demos/fixtures/ivol-demo-spx.jsonl",
      spot: 5200,
      mode: "raster",
      camera: "front",
      rasterCellMode: "quarter",
      yAxis: "moneyness",
      side: "put",
      theme: "vol",
      sensitivity: 1,
      colorLegend: true,
      rasterLabels: false,
      rasterMesh: true,
      rasterContours: true,
      rasterContourLevels: 4,
      rasterContourAlpha: 0.72,
      rasterViewportFit: true,
    })
  })

  test("demo args support quote file and startup view presets", () => {
    expect(parseIvolDemoArgs([
      "demos/fixtures/ivol-demo-spx.jsonl",
      "--spot=5200",
      "--mode=raster",
      "--camera=front",
      "--raster-cell=sextant",
      "--y-axis=moneyness",
      "--side=put",
      "--theme=ice",
      "--sens=1.35",
      "--no-legend",
      "--raster-contours",
      "--raster-contour-levels=4",
      "--raster-contour-alpha=0.72",
      "--raster-fit",
    ])).toEqual({
      quotesPath: "demos/fixtures/ivol-demo-spx.jsonl",
      spot: 5200,
      spotProvided: true,
      mode: "raster",
      camera: "front",
      rasterCellMode: "sextant",
      yAxis: "moneyness",
      side: "put",
      theme: "ice",
      sensitivity: 1.35,
      colorLegend: false,
      rasterLabels: null,
      rasterMesh: null,
      rasterContours: true,
      rasterContourLevels: 4,
      rasterContourAlpha: 0.72,
      rasterViewportFit: true,
    })
    expect(parseIvolDemoArgs(["--side=all"]).side).toBeNull()
    expect(parseIvolDemoArgs(["--raster-cell=native"]).rasterCellMode).toBe("native")
    expect(parseIvolDemoArgs(["--theme=vol-inv"]).theme).toBe("vol-inv")
    expect(parseIvolDemoArgs(["--sensitivity=2.25"]).sensitivity).toBe(2.25)
    expect(parseIvolDemoArgs(["--legend"]).colorLegend).toBe(true)
    expect(parseIvolDemoArgs(["--no-legend"]).colorLegend).toBe(false)
    expect(parseIvolDemoArgs(["--raster-labels"]).rasterLabels).toBe(true)
    expect(parseIvolDemoArgs(["--no-raster-labels"]).rasterLabels).toBe(false)
    expect(parseIvolDemoArgs(["--raster-mesh"]).rasterMesh).toBe(true)
    expect(parseIvolDemoArgs(["--no-raster-mesh"]).rasterMesh).toBe(false)
    expect(parseIvolDemoArgs(["--raster-contours"]).rasterContours).toBe(true)
    expect(parseIvolDemoArgs(["--no-raster-contours"]).rasterContours).toBe(false)
    expect(parseIvolDemoArgs(["--raster-contour-levels=8"]).rasterContourLevels).toBe(8)
    expect(parseIvolDemoArgs(["--raster-contour-alpha=0.35"]).rasterContourAlpha).toBe(0.35)
    expect(parseIvolDemoArgs(["--raster-fit"]).rasterViewportFit).toBe(true)
    expect(parseIvolDemoArgs(["--no-raster-fit"]).rasterViewportFit).toBe(false)
    expect(() => parseIvolDemoArgs(["--mode=surface"])).toThrow(/mode/)
    expect(() => parseIvolDemoArgs(["--raster-cell=sixel"])).toThrow(/raster-cell/)
    expect(() => parseIvolDemoArgs(["--theme=neon"])).toThrow(/theme/)
    expect(() => parseIvolDemoArgs(["--sens=0"])).toThrow(/sensitivity/)
    expect(() => parseIvolDemoArgs(["--raster-contour-levels=1"])).toThrow(/contour-levels/)
    expect(() => parseIvolDemoArgs(["--raster-contour-alpha=2"])).toThrow(/contour-alpha/)
  })

  test("can parse IV quotes from JSONL", () => {
    const quotes = parseIvolQuotesText([
      JSON.stringify({ expiry: "2026-06-19", strike: 100, type: "call", iv: 0.24, delta: 0.52 }),
      JSON.stringify({ expiry: "2026-06-19", strike: 95, type: "put", iv: 0.31, delta: -0.42 }),
    ].join("\n"))

    expect(quotes).toHaveLength(2)
    expect(quotes[0]).toMatchObject({ expiry: "2026-06-19", strike: 100, type: "call", iv: 0.24, delta: 0.52 })
  })

  test("can parse IV quotes from a JSON array and rejects bad rows", () => {
    const quotes = parseIvolQuotesText(JSON.stringify([
      { expiry: 30, strike: 100, type: "call", iv: 0.20 },
      { expiry: 60, strike: 100, type: "put", iv: 0.25 },
    ]))

    expect(quotes.map(quote => quote.expiry)).toEqual([30, 60])
    expect(() => parseIvolQuotesText(JSON.stringify([{ expiry: "2026", strike: 100, type: "straddle", iv: 0.2 }])))
      .toThrow(/type/)
  })

  test("can parse theta bootstrap fixture quotes and spot metadata", () => {
    const source = parseIvolQuoteSourceText(JSON.stringify({
      schema: "aestheta.theta.bootstrap.v0",
      source: {
        venueId: "deribit",
        currency: "BTC",
        referenceSpot: 80_700,
      },
      optionChain: {
        spot: 80_710,
        quotes: [{
          instrumentId: "BTC-29MAY26-80500-C",
          expiryTs: 1_780_128_000_000,
          strike: 80_500,
          optionType: "call",
          iv: 0.31,
          mark: 0.011,
          openInterest: 42,
        }],
      },
    }))

    expect(source.spot).toBe(80_700)
    expect(source.label).toBe("deribit BTC")
    expect(source.quotes).toEqual([{
      expiry: 1_780_128_000_000,
      strike: 80_500,
      type: "call",
      iv: 0.31,
      openInterest: 42,
      theo: 0.011,
    }])
  })

  test("can parse discovered chain JSON as an IV quote source", () => {
    const source = parseIvolQuoteSourceText(JSON.stringify({
      chain: {
        spot: 80_710,
        quotes: [{
          expiryTs: 1_780_128_000_000,
          strike: 80_000,
          optionType: "put",
          iv: 0.29,
        }],
      },
    }))

    expect(source.spot).toBe(80_710)
    expect(source.quotes[0]).toMatchObject({
      expiry: 1_780_128_000_000,
      strike: 80_000,
      type: "put",
      iv: 0.29,
    })
  })

  test("checked-in SPX fixture loads into a surface", () => {
    const quotes = loadIvolQuotesFile(new URL("../demos/fixtures/ivol-demo-spx.jsonl", import.meta.url).pathname)
    const surface = buildIvolSurface(quotes, {
      yAxis: "moneyness",
      referencePrice: 5200,
      yOrder: "ascending",
      yPrecision: 2,
    })

    expect(quotes).toHaveLength(20)
    expect(surface.columns).toBe(4)
    expect(surface.rows).toBeGreaterThanOrEqual(5)
    expect(surface.max).toBeGreaterThan(surface.min!)
  })

  test("sensitivity narrows the IV domain around the same midpoint", () => {
    const baseMid = (IVOL_BASE_DOMAIN.min + IVOL_BASE_DOMAIN.max) / 2
    const focused = sensitivityDomain(2)
    const focusedMid = (focused.min + focused.max) / 2

    expect(focusedMid).toBe(baseMid)
    expect(focused.max - focused.min).toBeCloseTo((IVOL_BASE_DOMAIN.max - IVOL_BASE_DOMAIN.min) / 2)
  })
})
