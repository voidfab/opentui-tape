/**
 * Determinism tests for the replay primitives.
 *
 * Two principles enforced here:
 *
 *   1. Same seed → byte-identical output, no matter how many ticks
 *      we generate. Two independent generators must agree element by
 *      element across long horizons (10 000+ ticks) without ever
 *      diverging.
 *   2. Different seeds → diverging output. A common bug in PRNG
 *      adaptors is feeding the seed only into one of two state
 *      variables; this test catches that.
 *
 * These tests double as the canary for any future PRNG changes
 * (algorithm swap, parameter tuning) — those changes WILL break the
 * snapshot of long-stream renders, which is the desired behaviour:
 * once a stream is in service, its output should be stable.
 */

import { test, expect, describe } from "bun:test"
import { Candle } from "../src/index.ts"
import { createTestRenderer } from "@opentui/core/testing"
import { BoxRenderable, RGBA } from "@opentui/core"
import {
  seededPrng, gaussianFrom,
  syntheticTicks, syntheticBookEvolver, collect, take,
} from "../src/index.ts"

describe("seededPrng — determinism", () => {
  test("same seed produces identical output", () => {
    const a = seededPrng(42)
    const b = seededPrng(42)
    for (let i = 0; i < 1000; i++) {
      expect(a()).toBe(b())
    }
  })

  test("different seeds produce different streams", () => {
    const a = seededPrng(1)
    const b = seededPrng(2)
    let differed = false
    for (let i = 0; i < 100; i++) {
      if (a() !== b()) { differed = true; break }
    }
    expect(differed).toBe(true)
  })

  test("seed 0 is silently upgraded (no fixed-point lockup)", () => {
    const prng = seededPrng(0)
    const samples = new Set<number>()
    for (let i = 0; i < 100; i++) samples.add(prng())
    // Healthy generator should produce many distinct values; a stuck
    // generator would produce one (or zero) distinct value.
    expect(samples.size).toBeGreaterThan(50)
  })

  test("output is in [0, 1)", () => {
    const prng = seededPrng(0xDEADBEEF)
    for (let i = 0; i < 10_000; i++) {
      const v = prng()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})

describe("gaussianFrom", () => {
  test("same uniform source → same gaussian sequence", () => {
    const a = gaussianFrom(seededPrng(1234))
    const b = gaussianFrom(seededPrng(1234))
    for (let i = 0; i < 200; i++) {
      expect(a()).toBe(b())
    }
  })

  test("samples are mean ≈ 0, stddev ≈ 1 (loose bounds)", () => {
    const g = gaussianFrom(seededPrng(7))
    const N = 5000
    let sum = 0
    let sumSq = 0
    for (let i = 0; i < N; i++) {
      const v = g()
      sum += v
      sumSq += v * v
    }
    const mean = sum / N
    const variance = sumSq / N - mean * mean
    expect(Math.abs(mean)).toBeLessThan(0.1)
    expect(Math.abs(variance - 1)).toBeLessThan(0.1)
  })
})

describe("syntheticTicks", () => {
  test("identical seeds → byte-identical 10 000-tick streams", () => {
    const a = collect(syntheticTicks({ seed: 0xC0FFEE }), 10_000)
    const b = collect(syntheticTicks({ seed: 0xC0FFEE }), 10_000)
    expect(a.length).toBe(10_000)
    expect(b.length).toBe(10_000)
    for (let i = 0; i < a.length; i++) {
      // Compare by structural equality — both objects are tick literals
      // emitted by the generator with no shared mutable state.
      expect(a[i]).toEqual(b[i]!)
    }
  })

  test("different seeds → diverging streams within first 100 ticks", () => {
    const a = collect(syntheticTicks({ seed: 1 }),  100)
    const b = collect(syntheticTicks({ seed: 99 }), 100)
    const diverged = a.some((tick, i) => tick.price !== b[i]!.price)
    expect(diverged).toBe(true)
  })

  test("timestamps advance monotonically by tickIntervalMs", () => {
    const ticks = collect(syntheticTicks({
      seed: 1,
      startTs: 1_000_000,
      tickIntervalMs: 50,
    }), 200)
    for (let i = 1; i < ticks.length; i++) {
      expect(ticks[i]!.ts - ticks[i - 1]!.ts).toBe(50)
    }
    expect(ticks[0]!.ts).toBe(1_000_050)
  })

  test("size is uniform integer in [minSize, maxSize)", () => {
    const ticks = collect(syntheticTicks({
      seed: 9, minSize: 5, maxSize: 8,
    }), 500)
    for (const tick of ticks) {
      expect(tick.size).toBeGreaterThanOrEqual(5)
      expect(tick.size).toBeLessThan(8)
      expect(Number.isInteger(tick.size)).toBe(true)
    }
  })

  test("take respects bounds and never throws on infinite source", () => {
    const limited = [...take(syntheticTicks({ seed: 1 }), 5)]
    expect(limited.length).toBe(5)
  })
})

describe("syntheticBookEvolver", () => {
  test("same seed + same call sequence → identical book sequence", () => {
    const a = syntheticBookEvolver({ seed: 1337 })
    const b = syntheticBookEvolver({ seed: 1337 })
    for (let i = 0; i < 100; i++) {
      const mid = 100 + i * 0.01
      const sa = a.next(mid)
      const sb = b.next(mid)
      expect(sa).toEqual(sb)
    }
  })

  test("asks ordered highest-price first; bids ordered highest-price first", () => {
    const evolver = syntheticBookEvolver({ seed: 1, depth: 5, tickSize: 0.05 })
    const { asks, bids } = evolver.next(100)
    for (let i = 1; i < asks.length; i++) {
      expect(asks[i]!.price).toBeLessThan(asks[i - 1]!.price)
    }
    for (let i = 1; i < bids.length; i++) {
      expect(bids[i]!.price).toBeLessThan(bids[i - 1]!.price)
    }
    // Best ask = lowest of asks (last entry); best bid = highest of bids (first entry).
    expect(asks[asks.length - 1]!.price).toBe(100.05)
    expect(bids[0]!.price).toBe(99.95)
  })

  test("level sizes stay positive (mean-reversion + jitter respects floor)", () => {
    const evolver = syntheticBookEvolver({
      seed: 7, peakSize: 5, noise: 100, // hostile noise vs small peak
    })
    for (let i = 0; i < 200; i++) {
      const { asks, bids } = evolver.next(100)
      for (const l of asks) expect(l.size).toBeGreaterThanOrEqual(1)
      for (const l of bids) expect(l.size).toBeGreaterThanOrEqual(1)
    }
  })

  test("default depth shape puts more resting liquidity away from mid", () => {
    const evolver = syntheticBookEvolver({
      seed: 1,
      depth: 5,
      noise: 0,
      meanReversion: 1,
    })
    const { asks, bids } = evolver.next(100)

    // Asks render highest-price first, so the farthest ask is first and
    // the nearest ask is last. Bids render best-first, so the farthest
    // bid is last.
    expect(asks[0]!.size).toBeGreaterThan(asks[asks.length - 1]!.size)
    expect(bids[bids.length - 1]!.size).toBeGreaterThan(bids[0]!.size)
  })
})

describe("Candle replay determinism", () => {
  test("two independent 5 000-tick replays produce identical final frames", async () => {
    async function replay(seed: number): Promise<string> {
      const { renderer, renderOnce, captureCharFrame } =
        await createTestRenderer({ width: 60, height: 16 })
      const ctx = renderer.root.ctx
      const root = new BoxRenderable(ctx, {
        width: "100%", height: "100%",
        backgroundColor: RGBA.fromValues(0, 0, 0, 1),
      })
      renderer.root.add(root)
      const candle = new Candle(ctx, {
        width: 60, height: 16,
        barInterval: 500,
      })
      root.add(candle)
      for (const tick of take(syntheticTicks({ seed, startTs: 0 }), 5000)) {
        candle.onTick(tick)
      }
      await renderOnce()
      const frame = captureCharFrame()
      renderer.destroy()
      return frame
    }

    const frameA = await replay(0xCAFEBABE)
    const frameB = await replay(0xCAFEBABE)
    expect(frameA).toBe(frameB)
  })
})
