import { describe, expect, test } from "bun:test"
import { formatDeribitPreflight, type DeribitPreflightResult } from "../demos/source-deribit.ts"

describe("Deribit demo source preflight", () => {
  test("formats bounded source samples for startup status", () => {
    const result: DeribitPreflightResult = {
      sample: {
        ticks: [{ symbol: "BTC-PERPETUAL", ts: 1, price: 100, size: 2, side: "ask" }],
        books: [{
          ts: 1,
          symbol: "BTC-PERPETUAL",
          bids: [{ price: 99, size: 1, side: "bid" }],
          asks: [{ price: 101, size: 1, side: "ask" }],
        }],
      },
      diagnostics: ["ok"],
    }

    expect(formatDeribitPreflight(result)).toBe("ticks=1 · books=1 · last=100 · book=99x101")
  })

  test("formats empty samples without pretending live data exists", () => {
    expect(formatDeribitPreflight({
      sample: { ticks: [], books: [] },
      diagnostics: [],
    })).toBe("ticks=0 · books=0 · last=- · book=-")
  })
})
