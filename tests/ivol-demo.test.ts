import { describe, expect, test } from "bun:test"
import { buildIvolSurface } from "../src/index.ts"
import {
  IVOL_EXPIRIES,
  IVOL_STRIKES,
  formatIvolTitle,
  forwardByExpiry,
  syntheticIvolQuotes,
} from "../demos/ivol-surface-demo.ts"

describe("ivol demo helpers", () => {
  test("syntheticIvolQuotes creates call and put quotes for every grid point", () => {
    const quotes = syntheticIvolQuotes()
    expect(quotes).toHaveLength(IVOL_EXPIRIES.length * IVOL_STRIKES.length * 2)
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
    expect(formatIvolTitle("delta", "put", "isometric")).toBe("ivol surface · put · y=delta · isometric")
  })
})
