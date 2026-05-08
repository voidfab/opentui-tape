import { describe, expect, test } from "bun:test"
import type { OptionQuote } from "../src/index.ts"
import { formatOptionComparison, formatOptionDetail, selectedOptionQuote } from "../demos/options-detail.ts"

const QUOTES: OptionQuote[] = [
  {
    expiry: "2026-02-20",
    strike: 100,
    type: "call",
    iv: 0.50,
    openInterest: 1480,
    bid: 2.10,
    ask: 2.22,
    theo: 2.16,
    delta: 0.55,
    gamma: 0.09,
    theta: -0.04,
    vega: 0.30,
  },
  {
    expiry: "2026-02-20",
    strike: 100,
    type: "put",
    iv: 0.62,
    openInterest: 1600,
    bid: 2.40,
    ask: 2.58,
    theo: 2.49,
    delta: -0.45,
  },
]

describe("options demo detail rows", () => {
  test("selects by expiry, strike, and side", () => {
    const quote = selectedOptionQuote(QUOTES, { expiry: "2026-02-20", strike: 100 }, "put")
    expect(quote?.type).toBe("put")
    expect(quote?.iv).toBe(0.62)
  })

  test("formats per-side detail with compact Greeks", () => {
    const quote = selectedOptionQuote(QUOTES, { expiry: "2026-02-20", strike: 100 }, "call")
    expect(formatOptionDetail("CALL", quote))
      .toBe("CALL 02/20 100 IV 0.50 OI 1480 B 2.10 A 2.22 TH 2.16 D 0.55 G 0.09 T -0.04 V 0.30")
  })

  test("focuses the active metric first with a fuller metric label", () => {
    const quote = selectedOptionQuote(QUOTES, { expiry: "2026-02-20", strike: 100 }, "call")
    expect(formatOptionDetail("CALL", quote, "ask"))
      .toBe("CALL 02/20 100 ASK 2.22 IV 0.50 OI 1480 B 2.10 TH 2.16 D 0.55 G 0.09 T -0.04 V 0.30")
    expect(formatOptionDetail("CALL", quote, "theo"))
      .toContain("THEO 2.16")
  })

  test("missing selections get a stable detail row", () => {
    const quote = selectedOptionQuote(QUOTES, { expiry: "2026-03-20", strike: 105 }, "call")
    expect(formatOptionDetail("CALL", quote)).toBe("CALL no contract")
  })

  test("compares the selected call and put for the active metric", () => {
    const call = selectedOptionQuote(QUOTES, { expiry: "2026-02-20", strike: 100 }, "call")
    const put = selectedOptionQuote(QUOTES, { expiry: "2026-02-20", strike: 100 }, "put")

    expect(formatOptionComparison(call, put, "iv"))
      .toBe("PAIR 02/20 100 IV C 0.50 P 0.62 C-P -0.12")
    expect(formatOptionComparison(call, put, "openInterest"))
      .toBe("PAIR 02/20 100 OI C 1480 P 1600 C-P -120")
    expect(formatOptionComparison(call, put, "bid"))
      .toBe("PAIR 02/20 100 BID C 2.10 P 2.40 C-P -0.30")
  })

  test("comparison rows tolerate missing sides or metrics", () => {
    const call = selectedOptionQuote(QUOTES, { expiry: "2026-02-20", strike: 100 }, "call")
    expect(formatOptionComparison(call, null, "ask"))
      .toBe("PAIR 02/20 100 ASK C 2.22 P -- C-P --")
    expect(formatOptionComparison(null, null, "theo")).toBe("PAIR no contracts")
  })
})
