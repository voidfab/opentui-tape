/**
 * Unit tests for TradeTape's ring buffer and accessors. Buffer-side
 * rendering is exercised separately by visual snapshot tests in
 * `tests/visual/trade-tape.visual.test.ts`.
 */

import { test, expect, describe } from "bun:test"
import { TradeTape } from "../src/index.ts"
import type { Tick } from "../src/index.ts"
import { createTestRenderer } from "@opentui/core/testing"

function tick(ts: number, price: number, side?: Tick["side"], size = 1): Tick {
  return { symbol: "DEMO", ts, price, size, ...(side !== undefined ? { side } : {}) }
}

async function makeTape(opts: { capacity?: number, height?: number } = {}) {
  const { renderer } = await createTestRenderer({ width: 30, height: 10 })
  const ctx = renderer.root.ctx
  const tape = new TradeTape(ctx, {
    width: 30,
    height: opts.height ?? 6,
    ...(opts.capacity !== undefined ? { capacity: opts.capacity } : {}),
  })
  renderer.root.add(tape)
  return { tape, renderer }
}

describe("TradeTape ring buffer", () => {
  test("starts empty", async () => {
    const { tape, renderer } = await makeTape()
    expect(tape.size()).toBe(0)
    renderer.destroy()
  })

  test("push grows size up to capacity", async () => {
    const { tape, renderer } = await makeTape({ capacity: 3 })
    tape.push(tick(1, 100))
    tape.push(tick(2, 100))
    tape.push(tick(3, 100))
    tape.push(tick(4, 100)) // overwrites oldest
    expect(tape.size()).toBe(3)
    renderer.destroy()
  })

  test("clear resets size to 0", async () => {
    const { tape, renderer } = await makeTape({ capacity: 5 })
    tape.push(tick(1, 100))
    tape.push(tick(2, 100))
    expect(tape.size()).toBe(2)
    tape.clear()
    expect(tape.size()).toBe(0)
    renderer.destroy()
  })

  test("setTrades replaces history; truncates beyond capacity", async () => {
    const { tape, renderer } = await makeTape({ capacity: 4 })
    // 6 trades → only the 4 newest survive
    tape.setTrades([
      tick(6, 106), tick(5, 105), tick(4, 104), tick(3, 103),
      tick(2, 102), tick(1, 101),
    ])
    expect(tape.size()).toBe(4)
    // Subsequent push goes after the most recent (ts=6).
    tape.push(tick(7, 107))
    expect(tape.size()).toBe(4) // still capped
    renderer.destroy()
  })

  test("setCapacity preserves the most recent N when shrinking", async () => {
    const { tape, renderer } = await makeTape({ capacity: 6 })
    for (let i = 1; i <= 6; i++) tape.push(tick(i, 100 + i))
    expect(tape.size()).toBe(6)
    tape.setCapacity(3)
    expect(tape.size()).toBe(3)
    // Push a new trade — the oldest of the surviving 3 should now be
    // evicted. We can't observe internal state directly, but size() must
    // stay at 3 and a subsequent push doesn't grow it.
    tape.push(tick(7, 107))
    expect(tape.size()).toBe(3)
    renderer.destroy()
  })

  test("setCapacity preserves all entries when growing", async () => {
    const { tape, renderer } = await makeTape({ capacity: 2 })
    tape.push(tick(1, 101))
    tape.push(tick(2, 102))
    tape.setCapacity(5)
    expect(tape.size()).toBe(2)
    tape.push(tick(3, 103))
    tape.push(tick(4, 104))
    tape.push(tick(5, 105))
    expect(tape.size()).toBe(5) // grew without eviction
    renderer.destroy()
  })
})

describe("TradeTape default capacity", () => {
  test("capacity defaults to height when not specified", async () => {
    const { tape, renderer } = await makeTape({ height: 4 })
    for (let i = 1; i <= 10; i++) tape.push(tick(i, 100))
    expect(tape.size()).toBe(4)
    renderer.destroy()
  })
})
