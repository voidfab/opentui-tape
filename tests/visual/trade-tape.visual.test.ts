/**
 * Visual snapshot tests for TradeTape.
 *
 * Exercises layout (timestamp / price / size columns), side colouring
 * via the ↑ / ↓ / · arrow markers, and ring-buffer scroll behaviour
 * (newest trade always at row 0).
 */

import { test, expect, describe } from "bun:test"
import { TradeTape } from "../../src/index.ts"
import type { Tick } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

function tick(ts: number, price: number, side?: Tick["side"], size = 1): Tick {
  return { symbol: "DEMO", ts, price, size, ...(side !== undefined ? { side } : {}) }
}

describe("TradeTape visual", () => {
  test("mixed buy / sell / neutral trades — newest at top", async () => {
    const trades: Tick[] = [
      tick(7000, 100.05, "ask", 4),   // buy (newest)
      tick(6000, 100.03, "bid", 12),
      tick(5000, 100.04, "ask", 7),
      tick(4000, 100.04, undefined, 3),
      tick(3000, 100.02, "bid", 9),
      tick(2000, 100.05, "ask", 1),   // (oldest)
    ]
    const frame = await renderToFrame(22, 6, (ctx, root) => {
      const tape = new TradeTape(ctx, {
        width: 22, height: 6,
        trades,
      })
      root.add(tape)
      return tape
    })
    expect(frame).toMatchSnapshot()
  })

  test("ring buffer overflow — older entries scroll off", async () => {
    const frame = await renderToFrame(22, 4, (ctx, root) => {
      const tape = new TradeTape(ctx, {
        width: 22, height: 4,
        capacity: 4,
      })
      // Push 8 trades — only the 4 newest should appear.
      for (let i = 0; i < 8; i++) {
        const side: Tick["side"] = i % 2 === 0 ? "ask" : "bid"
        tape.push(tick(1000 * (i + 1), 100 + i * 0.05, side, i + 1))
      }
      root.add(tape)
      return tape
    })
    expect(frame).toMatchSnapshot()
  })

  test("size column collapses when width is too narrow", async () => {
    const trades: Tick[] = [
      tick(1000, 100.05, "ask", 4),
      tick(2000, 100.03, "bid", 12),
    ]
    const frame = await renderToFrame(15, 3, (ctx, root) => {
      const tape = new TradeTape(ctx, {
        width: 15, height: 3,
        trades,
      })
      root.add(tape)
      return tape
    })
    expect(frame).toMatchSnapshot()
  })

  test("size formatter handles K / M suffixes", async () => {
    const trades: Tick[] = [
      tick(3000, 200.00, "ask", 1_500_000),
      tick(2000, 199.95, "bid",   25_000),
      tick(1000, 199.90, "ask",      750),
    ]
    const frame = await renderToFrame(24, 3, (ctx, root) => {
      const tape = new TradeTape(ctx, {
        width: 24, height: 3,
        trades,
      })
      root.add(tape)
      return tape
    })
    expect(frame).toMatchSnapshot()
  })

  test("timestamps off — only price + size", async () => {
    const trades: Tick[] = [
      tick(1000, 100.05, "ask", 4),
      tick(2000, 100.03, "bid", 12),
    ]
    const frame = await renderToFrame(14, 2, (ctx, root) => {
      const tape = new TradeTape(ctx, {
        width: 14, height: 2,
        trades,
        showTimestamp: false,
      })
      root.add(tape)
      return tape
    })
    expect(frame).toMatchSnapshot()
  })
})
