/**
 * Long-stream replay visual tests — canary regression coverage.
 *
 * These run thousands of seeded ticks through the major Renderables
 * and snapshot the final character frame. Because the streams are
 * deterministic, the snapshots are stable across runs and serve as
 * a "did anything in the cell-math / renderable layer change its
 * cumulative output?" check.
 *
 * On intentional changes (PRNG algorithm, default volatility, render
 * geometry), regenerate with `bun test tests/visual/replay -u` and
 * commit the snapshot diff alongside the source change.
 */

import { test, expect, describe } from "bun:test"
import { Candle, OrderBook } from "../../src/index.ts"
import {
  syntheticTicks, syntheticBookEvolver, take,
} from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

describe("Replay visual — long deterministic streams", () => {
  test("Candle absorbs 5 000 seeded ticks and renders a stable frame", async () => {
    const SEED = 42
    const N_TICKS = 5000

    const frame = await renderToFrame(60, 16, (ctx, root) => {
      const candle = new Candle(ctx, {
        width: 60, height: 16,
        barInterval: 500,
      })
      root.add(candle)
      for (const tick of take(syntheticTicks({ seed: SEED, startTs: 0 }), N_TICKS)) {
        candle.onTick(tick)
      }
      return candle
    })
    expect(frame).toMatchSnapshot()
  })

  test("OrderBook absorbs 5 000 seeded mid prices and renders a stable frame", async () => {
    const SEED = 1337
    const N_TICKS = 5000

    const frame = await renderToFrame(34, 9, (ctx, root) => {
      const book = new OrderBook(ctx, {
        width: 34, height: 9,
        pricePrecision: 2,
      })
      root.add(book)
      const evolver = syntheticBookEvolver({ seed: SEED })
      let lastBook = evolver.next(100)
      for (const tick of take(syntheticTicks({ seed: SEED, startTs: 0 }), N_TICKS)) {
        lastBook = evolver.next(tick.price)
      }
      book.setBook(lastBook)
      return book
    })
    expect(frame).toMatchSnapshot()
  })

  test("box-style Candle is also deterministic across long replays", async () => {
    const SEED = 0xBEEF
    const N_TICKS = 3000

    async function once(): Promise<string> {
      return renderToFrame(40, 12, (ctx, root) => {
        const candle = new Candle(ctx, {
          width: 40, height: 12,
          barInterval: 500,
          style: "box",
        })
        root.add(candle)
        for (const tick of take(syntheticTicks({ seed: SEED, startTs: 0 }), N_TICKS)) {
          candle.onTick(tick)
        }
        return candle
      })
    }

    const a = await once()
    const b = await once()
    expect(a).toBe(b)
    expect(a).toMatchSnapshot()
  })
})
