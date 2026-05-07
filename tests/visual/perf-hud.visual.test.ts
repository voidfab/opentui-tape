/**
 * Visual snapshots for PerfHud. Uses an injected fake clock so the
 * resulting frames are deterministic — without it the rates would
 * depend on real wall-clock time between `recordTick` and `renderSelf`.
 */

import { test, expect, describe } from "bun:test"
import { PerfHud, PerfMonitor } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

function fakeClock(start = 0) {
  let now = start
  return { advance(ms: number) { now += ms }, fn: () => now }
}

describe("PerfHud visual", () => {
  test("60 FPS / 1 200 TPS reads as expected", async () => {
    const clock = fakeClock()
    const monitor = new PerfMonitor({ now: clock.fn, windowMs: 1000 })

    // Pre-fill the frame window. The render inside renderToFrame records
    // one additional frame, so the HUD displays 61.0 FPS.
    for (let i = 0; i < 60; i++) {
      monitor.recordFrame()
      clock.advance(16)
    }
    // Record ticks at the same timestamp; TPS is an event count over the
    // window, so bursty and evenly-spaced streams report the same rate.
    for (let i = 0; i < 1200; i++) monitor.recordTick()

    const frame = await renderToFrame(20, 1, (ctx, root) => {
      const hud = new PerfHud(ctx, {
        width: 20, height: 1,
        monitor,
      })
      root.add(hud)
      return hud
    })
    expect(frame).toMatchSnapshot()
  })

  test("low FPS triggers warn colour (not visible in char snapshot but snapshot stable)", async () => {
    const clock = fakeClock()
    const monitor = new PerfMonitor({ now: clock.fn, windowMs: 1000 })
    // 15 frames in the last second → below the default warnFps=30.
    for (let i = 0; i < 15; i++) {
      monitor.recordFrame()
      clock.advance(60)
    }
    const frame = await renderToFrame(20, 1, (ctx, root) => {
      const hud = new PerfHud(ctx, {
        width: 20, height: 1,
        monitor,
        showTps: false, // FPS-only HUD
      })
      root.add(hud)
      return hud
    })
    expect(frame).toMatchSnapshot()
  })

  test("high TPS uses k-suffix formatting", async () => {
    const clock = fakeClock()
    // Bump maxEvents above 5 000 so the buffer cap doesn't artificially
    // shrink the rate. Real consumers monitoring high-rate streams
    // should size maxEvents to ≥ peak_rate × window_seconds.
    const monitor = new PerfMonitor({ now: clock.fn, windowMs: 1000, maxEvents: 8_000 })
    for (let i = 0; i < 5_000; i++) monitor.recordTick()
    const frame = await renderToFrame(20, 1, (ctx, root) => {
      const hud = new PerfHud(ctx, {
        width: 20, height: 1,
        monitor,
        showFps: false,
      })
      root.add(hud)
      return hud
    })
    expect(frame).toMatchSnapshot()
  })

  test("empty monitor renders zero TPS and the current frame", async () => {
    const monitor = new PerfMonitor({ windowMs: 1000 })
    const frame = await renderToFrame(20, 1, (ctx, root) => {
      const hud = new PerfHud(ctx, {
        width: 20, height: 1,
        monitor,
      })
      root.add(hud)
      return hud
    })
    expect(frame).toMatchSnapshot()
  })
})
