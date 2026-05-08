import { describe, expect, test } from "bun:test"
import type { OptionQuote } from "../src/index.ts"
import {
  formatOptionMetricLegend,
  formatOptionSideMetricLegend,
  optionMetricDomain,
  optionMetricTitle,
  optionSideTheme,
} from "../demos/options-metrics.ts"

const QUOTES: OptionQuote[] = [
  { expiry: "2026-01-16", strike: 100, type: "call", iv: 0.234, openInterest: 1040, bid: 1.20, ask: 1.35, theo: 1.28 },
  { expiry: "2026-01-16", strike: 105, type: "call", iv: 0.612, openInterest: 2141, bid: 8.10, ask: 8.35, theo: 8.22 },
]

describe("options demo metric domains", () => {
  test("derives rounded IV domains and legend labels", () => {
    const domain = optionMetricDomain(QUOTES, "iv")
    expect(domain).toEqual({ min: 0.20, max: 0.65 })
    expect(formatOptionMetricLegend("iv", domain)).toBe("IV 20%-65%")
  })

  test("open interest and premium metrics anchor at zero", () => {
    expect(optionMetricDomain(QUOTES, "openInterest")).toEqual({ min: 0, max: 2200 })
    expect(optionMetricDomain(QUOTES, "ask")).toEqual({ min: 0, max: 9 })
    expect(formatOptionMetricLegend("ask", { min: 0, max: 9 })).toBe("ASK $0.00-$9.00")
  })

  test("metric titles match demo copy", () => {
    expect(optionMetricTitle("iv")).toBe("IV surface")
    expect(optionMetricTitle("theo")).toBe("theoretical premium")
  })

  test("side legends include contract side and active metric domain", () => {
    expect(formatOptionSideMetricLegend("call", "iv", { min: 0.2, max: 0.65 })).toBe("CALLS · IV 20%-65%")
    expect(formatOptionSideMetricLegend("put", "openInterest", { min: 0, max: 2200 })).toBe("PUTS · OI 0-2200")
  })

  test("IV uses a shared vol palette while non-IV metrics keep side palettes", () => {
    const callIv = optionSideTheme("call", "iv")
    const putIv = optionSideTheme("put", "iv")
    const callOi = optionSideTheme("call", "openInterest")
    const putOi = optionSideTheme("put", "openInterest")

    expect(callIv.palette?.length).toBe(160)
    expect(putIv.palette?.length).toBe(160)
    expect(callIv.palette).toEqual(putIv.palette)
    expect(callOi.palette?.length).toBe(4)
    expect(putOi.palette?.length).toBe(4)
    expect(callOi.palette).not.toEqual(putOi.palette)
  })
})
