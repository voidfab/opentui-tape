import { describe, expect, test } from "bun:test"
import type { OptionQuote } from "../src/index.ts"
import {
  adjustOptionMetricDomain,
  buildOptionsScreenshotManifest,
  formatOptionColorLegend,
  formatOptionHeatmapSensitivity,
  formatOptionHeatmapTheme,
  formatOptionMetricLegend,
  formatOptionSideMetricLegend,
  formatOptionsScreenshotName,
  optionLegendPalette,
  optionMetricDomain,
  optionMetricTitle,
  optionSideTheme,
  optionsScreenshotManifestPath,
  parseOptionsDemoArgs,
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

  test("formats compact colour legend labels for metric domains", () => {
    expect(formatOptionColorLegend("iv", { min: 0.2, max: 0.65 }, 4))
      .toBe("20% ▁▃▆█ 65%")
    expect(formatOptionColorLegend("openInterest", { min: 0, max: 2200 }, 3))
      .toBe("0 ▁▅█ 2200")
    expect(formatOptionColorLegend("ask", { min: 0, max: 9 }, 2))
      .toBe("$0.00 ▁█ $9.00")
  })

  test("derives true-colour legend palettes from active metric theme", () => {
    expect(optionLegendPalette("iv", "surface", 12)).toHaveLength(12)
    expect(optionLegendPalette("openInterest", "surface", 4)).toHaveLength(4)
    expect(optionLegendPalette("iv", "side", 4)).not.toEqual(optionLegendPalette("iv", "surface", 4))
  })

  test("formats stable options screenshot names", () => {
    expect(formatOptionsScreenshotName("openInterest", "side", "2026-05-08T12:34:56.789Z"))
      .toBe("options-openInterest-side-2026-05-08T12-34-56-789Z.png")
  })

  test("options screenshot manifests use stable adjacent JSON metadata", () => {
    expect(optionsScreenshotManifestPath("screenshots/options-iv-surface.png"))
      .toBe("screenshots/options-iv-surface.options.json")
    expect(buildOptionsScreenshotManifest({
      createdAt: "2026-05-08T12:34:56.789Z",
      pngPath: "screenshots/options-iv-surface.png",
      metric: "iv",
      heatmapTheme: "surface",
      sensitivity: 2,
      expiry: "2026-02-20",
      strike: 100,
    })).toEqual({
      kind: "options-screenshot",
      version: 1,
      createdAt: "2026-05-08T12:34:56.789Z",
      pngPath: "screenshots/options-iv-surface.png",
      metric: "iv",
      heatmapTheme: "surface",
      sensitivity: 2,
      expiry: "2026-02-20",
      strike: 100,
    })
  })

  test("parses options demo startup presets", () => {
    expect(parseOptionsDemoArgs([
      "--metric=openInterest",
      "--theme=side",
      "--sens=2",
      "--expiry=2026-03-20",
      "--strike=95",
    ])).toEqual({
      quotesPath: null,
      metric: "openInterest",
      heatmapTheme: "side",
      sensitivity: 2,
      expiry: "2026-03-20",
      strike: 95,
    })
    expect(parseOptionsDemoArgs(["--sensitivity=0.5"]).sensitivity).toBe(0.5)
    expect(() => parseOptionsDemoArgs(["--metric=volume"])).toThrow(/metric/)
  })

  test("parses options demo quote fixture paths", () => {
    expect(parseOptionsDemoArgs(["fixtures/theta-bootstrap.json"]).quotesPath)
      .toBe("fixtures/theta-bootstrap.json")
    expect(parseOptionsDemoArgs(["--quotes=fixtures/theta-bootstrap.json"]).quotesPath)
      .toBe("fixtures/theta-bootstrap.json")
  })

  test("heatmap sensitivity narrows or widens the displayed domain", () => {
    expect(adjustOptionMetricDomain({ min: 0.2, max: 0.8 }, 2))
      .toEqual({ min: 0.35, max: 0.65 })
    expect(adjustOptionMetricDomain({ min: 0.2, max: 0.8 }, 0.5))
      .toEqual({ min: 0, max: 1.1 })
    expect(adjustOptionMetricDomain({ min: 0.2, max: 0.8 }, 0))
      .toEqual({ min: 0.2, max: 0.8 })
    expect(formatOptionHeatmapSensitivity(2)).toBe("sens 2x")
    expect(formatOptionHeatmapSensitivity(0.5)).toBe("sens 0.5x")
  })

  test("heatmap theme controls shared surface versus side palettes", () => {
    const callIv = optionSideTheme("call", "iv")
    const putIv = optionSideTheme("put", "iv")
    const callSideIv = optionSideTheme("call", "iv", "side")
    const putSideIv = optionSideTheme("put", "iv", "side")
    const callOi = optionSideTheme("call", "openInterest")
    const putOi = optionSideTheme("put", "openInterest")

    expect(callIv.palette?.length).toBe(160)
    expect(putIv.palette?.length).toBe(160)
    expect(callIv.palette).toEqual(putIv.palette)
    expect(callSideIv.palette?.length).toBe(4)
    expect(putSideIv.palette?.length).toBe(4)
    expect(callSideIv.palette).not.toEqual(putSideIv.palette)
    expect(callOi.palette?.length).toBe(4)
    expect(putOi.palette?.length).toBe(4)
    expect(callOi.palette).not.toEqual(putOi.palette)
    expect(formatOptionHeatmapTheme("surface")).toBe("theme surface")
    expect(formatOptionHeatmapTheme("side")).toBe("theme side")
  })
})
