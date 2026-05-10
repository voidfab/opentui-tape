import { describe, expect, test } from "bun:test"
import {
  collectSourceBooks,
  collectSourceTicks,
  sourceBookToOrderBookSnapshot,
  sourceTradeToTick,
  type DemoSourceAdapter,
} from "../demos/source-adapter.ts"

describe("demo source adapter bridge", () => {
  test("maps source trades to tape ticks", () => {
    expect(sourceTradeToTick({
      type: "trade",
      instrumentId: "BTC-PERPETUAL",
      ts: 1,
      price: 100,
      size: 2,
      side: "buy",
    })).toEqual({
      symbol: "BTC-PERPETUAL",
      ts: 1,
      price: 100,
      size: 2,
      side: "ask",
    })

    expect(sourceTradeToTick({
      type: "trade",
      instrumentId: "BTC-PERPETUAL",
      symbol: "BTC",
      ts: 2,
      price: 99,
      size: 1,
      side: "sell",
    }).side).toBe("bid")
  })

  test("maps source book rows into tape snapshot ordering", () => {
    const snapshot = sourceBookToOrderBookSnapshot({
      type: "book-snapshot",
      instrumentId: "BTC-PERPETUAL",
      ts: 1,
      bids: [{ price: 99, size: 1 }, { price: 100, size: 2 }],
      asks: [{ price: 101, size: 3 }, { price: 103, size: 4 }],
    })

    expect(snapshot.bids).toEqual([
      { price: 100, size: 2, side: "bid" },
      { price: 99, size: 1, side: "bid" },
    ])
    expect(snapshot.asks).toEqual([
      { price: 103, size: 4, side: "ask" },
      { price: 101, size: 3, side: "ask" },
    ])
  })

  test("collects bounded source ticks and books", async () => {
    const adapter: DemoSourceAdapter = {
      async *trades() {
        yield { type: "trade", instrumentId: "DEMO", ts: 1, price: 100, size: 1, side: "unknown" }
        yield { type: "trade", instrumentId: "DEMO", ts: 2, price: 101, size: 1, side: "buy" }
      },
      async *books() {
        yield {
          type: "book-snapshot",
          instrumentId: "DEMO",
          ts: 1,
          bids: [{ price: 99, size: 1 }],
          asks: [{ price: 101, size: 1 }],
        }
      },
    }

    const ticks = await collectSourceTicks(adapter, "DEMO", 1)
    const books = await collectSourceBooks(adapter, "DEMO", 1)

    expect(ticks).toEqual([{ symbol: "DEMO", ts: 1, price: 100, size: 1, side: "trade" }])
    expect(books[0]?.symbol).toBe("DEMO")
  })
})
