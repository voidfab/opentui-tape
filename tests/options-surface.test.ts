import { describe, expect, test } from "bun:test"
import { buildOptionChainSurface, type OptionQuote } from "../src/index.ts"

describe("buildOptionChainSurface", () => {
  test("sorts expiries ascending and strikes descending by default", () => {
    const quotes: OptionQuote[] = [
      { expiry: "2026-02-20", strike: 100, type: "call", iv: 0.50 },
      { expiry: "2026-01-16", strike: 110, type: "call", iv: 0.30 },
      { expiry: "2026-01-16", strike: 100, type: "call", iv: 0.20 },
    ]

    const surface = buildOptionChainSurface(quotes)
    expect(surface.expiries).toEqual(["2026-01-16", "2026-02-20"])
    expect(surface.strikes).toEqual([110, 100])
    expect(surface.columns).toBe(2)
    expect(surface.rows).toBe(2)
    expect(surface.values[0]).toBe(0.30)
    expect(Number.isNaN(surface.values[1]!)).toBe(true)
    expect(surface.values[2]).toBe(0.20)
    expect(surface.values[3]).toBe(0.50)
    expect(surface.min).toBe(0.20)
    expect(surface.max).toBe(0.50)
  })

  test("averages duplicate cells unless a contract type filter is applied", () => {
    const quotes: OptionQuote[] = [
      { expiry: "2026-01-16", strike: 100, type: "call", iv: 0.20 },
      { expiry: "2026-01-16", strike: 100, type: "put", iv: 0.40 },
    ]

    expect(buildOptionChainSurface(quotes).values[0]).toBeCloseTo(0.30)
    expect(buildOptionChainSurface(quotes, { optionType: "call" }).values).toEqual([0.20])
    expect(buildOptionChainSurface(quotes, { optionType: "put" }).values).toEqual([0.40])
  })

  test("projects open interest with explicit axes and sparse cells", () => {
    const quotes: OptionQuote[] = [
      { expiry: "2026-01-16", strike: 95, type: "put", openInterest: 1200 },
      { expiry: "2026-02-20", strike: 105, type: "call", openInterest: 800 },
      { expiry: "2026-02-20", strike: Number.NaN, type: "call", openInterest: 999 },
    ]

    const surface = buildOptionChainSurface(quotes, {
      metric: "openInterest",
      expiries: ["2026-01-16", "2026-02-20"],
      strikes: [105, 100, 95],
    })

    expect(surface.values.length).toBe(6)
    expect(Number.isNaN(surface.values[0]!)).toBe(true)
    expect(surface.values[1]).toBe(800)
    expect(Number.isNaN(surface.values[2]!)).toBe(true)
    expect(Number.isNaN(surface.values[3]!)).toBe(true)
    expect(surface.values[4]).toBe(1200)
    expect(Number.isNaN(surface.values[5]!)).toBe(true)
    expect(surface.min).toBe(800)
    expect(surface.max).toBe(1200)
  })

  test("projects premium fields as heat metrics", () => {
    const quotes: OptionQuote[] = [
      { expiry: "2026-01-16", strike: 100, type: "call", bid: 1.20, ask: 1.30, theo: 1.25 },
      { expiry: "2026-01-16", strike: 105, type: "call", bid: 2.20, ask: 2.40, theo: 2.30 },
    ]

    expect(buildOptionChainSurface(quotes, { metric: "bid" }).values).toEqual([2.20, 1.20])
    expect(buildOptionChainSurface(quotes, { metric: "ask" }).values).toEqual([2.40, 1.30])
    expect(buildOptionChainSurface(quotes, { metric: "theo" }).values).toEqual([2.30, 1.25])
  })

  test("returns empty axes when no finite strikes or expiries exist", () => {
    const surface = buildOptionChainSurface([
      { expiry: "2026-01-16", strike: Number.NaN, iv: 0.20 },
    ])
    expect(surface.columns).toBe(1)
    expect(surface.rows).toBe(0)
    expect(surface.values).toEqual([])
    expect(surface.min).toBeNull()
    expect(surface.max).toBeNull()
  })
})
