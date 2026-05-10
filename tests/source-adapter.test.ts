import { describe, expect, test } from "bun:test"
import {
  collectSourceSample,
  collectSourceBooks,
  collectSourceTicks,
  sourceBookToOrderBookSnapshot,
  sourceTradeToTick,
  startSourceLive,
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

  test("collects a bounded source sample and aborts subscriptions", async () => {
    let tradeSignal: AbortSignal | undefined
    let bookSignal: AbortSignal | undefined
    let requestedDepth: number | undefined
    const adapter: DemoSourceAdapter = {
      async *trades(subscription) {
        tradeSignal = subscription.signal
        yield { type: "trade", instrumentId: "DEMO", ts: 1, price: 100, size: 1, side: "buy" }
      },
      async *books(subscription) {
        bookSignal = subscription.signal
        requestedDepth = subscription.depth
        yield {
          type: "book-snapshot",
          instrumentId: "DEMO",
          ts: 1,
          bids: [{ price: 99, size: 1 }],
          asks: [{ price: 101, size: 1 }],
        }
      },
    }

    const sample = await collectSourceSample(adapter, {
      instrumentId: "DEMO",
      tradeLimit: 1,
      bookLimit: 1,
      depth: 20,
      timeoutMs: 100,
    })

    expect(sample.ticks).toHaveLength(1)
    expect(sample.books).toHaveLength(1)
    expect(requestedDepth).toBe(20)
    expect(tradeSignal?.aborted).toBe(true)
    expect(bookSignal?.aborted).toBe(true)
  })

  test("returns partial sample on timeout abort", async () => {
    const adapter: DemoSourceAdapter = {
      async *trades(subscription) {
        while (subscription.signal?.aborted !== true) await Bun.sleep(1)
        throw new DOMException("aborted", "AbortError")
      },
      async *books(subscription) {
        while (subscription.signal?.aborted !== true) await Bun.sleep(1)
        throw new DOMException("aborted", "AbortError")
      },
    }

    const sample = await collectSourceSample(adapter, {
      instrumentId: "DEMO",
      tradeLimit: 1,
      bookLimit: 1,
      timeoutMs: 1,
    })

    expect(sample).toEqual({ ticks: [], books: [] })
  })

  test("pumps live trades and books until closed", async () => {
    let tradeAborted = false
    let bookAborted = false
    let requestedDepth: number | undefined
    const adapter: DemoSourceAdapter = {
      async *trades(subscription) {
        yield { type: "trade", instrumentId: "DEMO", ts: 1, price: 100, size: 1, side: "buy" }
        while (subscription.signal?.aborted !== true) await Bun.sleep(1)
        tradeAborted = true
      },
      async *books(subscription) {
        requestedDepth = subscription.depth
        yield {
          type: "book-snapshot",
          instrumentId: "DEMO",
          ts: 1,
          bids: [{ price: 99, size: 1 }],
          asks: [{ price: 101, size: 1 }],
        }
        while (subscription.signal?.aborted !== true) await Bun.sleep(1)
        bookAborted = true
      },
    }

    const ticks: unknown[] = []
    const books: unknown[] = []
    const session = startSourceLive(adapter, {
      instrumentId: "DEMO",
      depth: 10,
      onTick: tick => ticks.push(tick),
      onBook: snapshot => books.push(snapshot),
    })
    await waitFor(() => ticks.length === 1 && books.length === 1)
    session.close()
    await session.done

    expect(requestedDepth).toBe(10)
    expect(tradeAborted).toBe(true)
    expect(bookAborted).toBe(true)
    expect(ticks).toHaveLength(1)
    expect(books).toHaveLength(1)
  })

  test("routes live stream errors without rejecting done", async () => {
    const errors: string[] = []
    const adapter: DemoSourceAdapter = {
      async *trades() {
        throw new Error("trade stream failed")
      },
      async *books(subscription) {
        while (subscription.signal?.aborted !== true) await Bun.sleep(1)
      },
    }

    const session = startSourceLive(adapter, {
      instrumentId: "DEMO",
      onTick: () => {},
      onBook: () => {},
      onError: (_err, stream) => errors.push(stream),
    })
    await waitFor(() => errors.length === 1)
    session.close()
    await session.done

    expect(errors).toEqual(["trades"])
  })
})

async function waitFor(predicate: () => boolean): Promise<void> {
  for (let i = 0; i < 50; i++) {
    if (predicate()) return
    await Bun.sleep(1)
  }
  throw new Error("timed out waiting for condition")
}
