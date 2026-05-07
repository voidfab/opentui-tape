/**
 * PerfMonitor unit tests.
 *
 * The injected clock makes every test deterministic — no real
 * setTimeout / setInterval, no fragility under CI load. Each test
 * builds a fake clock backed by a simple closure-state counter so
 * window-eviction logic exercises without flakes.
 */

import { test, expect, describe } from "bun:test"
import { PerfMonitor } from "../src/index.ts"

function fakeClock(start = 0) {
  let now = start
  return {
    advance(ms: number) { now += ms },
    set(ms: number) { now = ms },
    fn: () => now,
  }
}

describe("PerfMonitor — empty state", () => {
  test("rates are 0 with no events", () => {
    const m = new PerfMonitor()
    expect(m.ticksPerSecond()).toBe(0)
    expect(m.framesPerSecond()).toBe(0)
  })

  test("reset clears stored events", () => {
    const clock = fakeClock()
    const m = new PerfMonitor({ now: clock.fn, windowMs: 1000 })
    for (let i = 0; i < 5; i++) {
      m.recordTick()
      clock.advance(100)
    }
    expect(m.ticksPerSecond()).toBeGreaterThan(0)
    m.reset()
    expect(m.ticksPerSecond()).toBe(0)
  })
})

describe("PerfMonitor — sliding window math", () => {
  test("10 events evenly spaced over 1 s yield 10 TPS", () => {
    const clock = fakeClock()
    const m = new PerfMonitor({ now: clock.fn, windowMs: 1000 })
    // Record 10 ticks at t=0,100,200,...,900. After the last call,
    // all 10 timestamps are inside [now - 1000, now] = [0, 900].
    for (let i = 0; i < 10; i++) {
      m.recordTick()
      if (i < 9) clock.advance(100)
    }
    expect(m.ticksPerSecond()).toBe(10)
  })

  test("events older than window are evicted", () => {
    const clock = fakeClock()
    const m = new PerfMonitor({ now: clock.fn, windowMs: 1000 })
    for (let i = 0; i < 10; i++) {
      m.recordTick()
      clock.advance(100)
    }
    // 1 s after the last tick — all but the very first should still
    // be inside the window. Advance further so all have aged out.
    clock.advance(2000)
    expect(m.ticksPerSecond()).toBe(0)
    expect(m.windowCount().ticks).toBe(0)
  })

  test("frames and ticks are tracked independently", () => {
    const clock = fakeClock()
    const m = new PerfMonitor({ now: clock.fn, windowMs: 1000 })
    // 5 ticks @ 200ms apart, 30 frames @ 33ms apart. After we've
    // recorded all 30 frames, only the most recent ~30 frames within
    // the 1s window are counted (all of them); ticks from the slow
    // stream may have aged out.
    for (let i = 0; i < 30; i++) {
      m.recordFrame()
      if (i % 6 === 0) m.recordTick()
      clock.advance(33)
    }
    const fps = m.framesPerSecond()
    const tps = m.ticksPerSecond()
    expect(fps).toBeGreaterThan(20)
    expect(fps).toBeLessThanOrEqual(31)
    // Tick stream is much slower → TPS reflects only events still in
    // the window.
    expect(tps).toBeLessThan(fps)
  })

  test("sub-second windows scale correctly", () => {
    const clock = fakeClock()
    const m = new PerfMonitor({ now: clock.fn, windowMs: 250 })
    // 4 events in the most recent 200ms window.
    for (let i = 0; i < 4; i++) {
      m.recordTick()
      clock.advance(50)
    }
    // 4 events in 250ms window = 16 events/sec.
    expect(m.ticksPerSecond()).toBe(16)
  })
})

describe("PerfMonitor — bounded memory", () => {
  test("maxEvents caps the buffer regardless of age", () => {
    const clock = fakeClock()
    const m = new PerfMonitor({ now: clock.fn, windowMs: 60_000, maxEvents: 100 })
    // Record 500 ticks in a tight burst — buffer must cap at 100.
    for (let i = 0; i < 500; i++) m.recordTick()
    expect(m.windowCount().ticks).toBe(100)
  })

  test("maxEvents can be set to 1", () => {
    const clock = fakeClock()
    const m = new PerfMonitor({ now: clock.fn, windowMs: 60_000, maxEvents: 1 })
    m.recordTick()
    clock.advance(1)
    m.recordTick()
    expect(m.windowCount().ticks).toBe(1)
  })
})

describe("PerfMonitor — robust defaults", () => {
  test("windowMs is clamped to ≥ 1", () => {
    const m = new PerfMonitor({ windowMs: 0 })
    // Should not throw; with effective window of 1ms, a single event
    // gives 1000 EPS — but more importantly, the call doesn't div-zero.
    m.recordTick()
    const rate = m.ticksPerSecond()
    expect(Number.isFinite(rate)).toBe(true)
  })

  test("default windowMs is 1000", () => {
    const clock = fakeClock()
    const m = new PerfMonitor({ now: clock.fn }) // no windowMs override
    m.recordTick()
    clock.advance(500)
    m.recordTick()
    // 2 events in 1000ms window → 2 EPS
    expect(m.ticksPerSecond()).toBe(2)
  })
})
