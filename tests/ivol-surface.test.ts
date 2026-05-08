import { describe, expect, test } from "bun:test"
import { RGBA } from "@opentui/core"
import { buildIvolSurface, ivolSurfaceIsoCells, type OptionQuote } from "../src/index.ts"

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
})
