/**
 * Regression tests for the "stale ink" bug from checkpoint 5.
 *
 * Symptom: when the y-axis scale shifts (because a new local high or low
 * arrives and `autoScale` widens the range), wick cells from the previous
 * frame stayed on screen because the renderable did not clear its rect
 * before redrawing — only inked cells were touched.
 *
 * Fix: each Renderable now calls `buffer.fillRect` over its rect before
 * emitting drawShapeCells.
 *
 * Verification strategy: render frame A, mutate the data + auto-scale to
 * a different shape, render frame B in the SAME renderer, and assert the
 * captured frame matches a fresh render of just frame B's data. If stale
 * ink leaked, the captured frame would have extra non-space cells.
 */

import { test, expect, describe } from "bun:test"
import { createTestRenderer } from "@opentui/core/testing"
import { BoxRenderable, RGBA } from "@opentui/core"
import { Candle, Sparkline, DepthLadder } from "../../src/index.ts"
import type { OHLC, DepthLevel } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

async function renderTwiceAndCapture<T>(
  width: number, height: number,
  build: (ctx: import("@opentui/core").RenderContext, root: BoxRenderable) => T,
  mutate: (instance: T) => void,
): Promise<string> {
  const { renderer, renderOnce, captureCharFrame } = await createTestRenderer({ width, height })
  const ctx = renderer.root.ctx
  const root = new BoxRenderable(ctx, {
    width: "100%", height: "100%",
    backgroundColor: RGBA.fromValues(0, 0, 0, 1),
  })
  renderer.root.add(root)
  const instance = build(ctx, root)
  await renderOnce()       // frame 1: initial state
  mutate(instance)
  await renderOnce()       // frame 2: after mutation; fillRect must clear stale cells
  const frame = captureCharFrame()
  renderer.destroy()
  // Match the leading-newline format used by `renderToFrame` so the
  // two frames produced by this test align byte-for-byte.
  return "\n" + frame
}

describe("Rescale / data churn — no stale ink", () => {
  test("Candle: scale shift on new high produces same output as fresh render", async () => {
    // Frame 1: bars in tight range. Frame 2: same bars + a new high that
    // forces autoScale to expand the range, shifting every previous bar's
    // y-position downward.
    const initialBars: OHLC[] = Array.from({ length: 6 }, (_, i) => ({
      ts: i,
      open: 100, high: 100.2, low: 99.8, close: 100.1,
    }))
    const expandedBars: OHLC[] = [
      ...initialBars,
      { ts: 6, open: 100.1, high: 105.0, low: 100, close: 104.5 },
    ]

    const captured = await renderTwiceAndCapture(
      14, 8,
      (ctx, root) => {
        const c = new Candle(ctx, {
          width: 14, height: 8,
          bars: initialBars,
        })
        root.add(c)
        return c
      },
      (c) => c.setBars(expandedBars),
    )

    const fresh = await renderToFrame(14, 8, (ctx, root) => {
      const c = new Candle(ctx, {
        width: 14, height: 8,
        bars: expandedBars,
      })
      root.add(c)
      return c
    })

    expect(captured).toBe(fresh)
  })

  test("Sparkline: shrinking range produces same output as fresh render", async () => {
    const captured = await renderTwiceAndCapture(
      10, 4,
      (ctx, root) => {
        const s = new Sparkline(ctx, {
          width: 10, height: 4,
          data: [10, 50, 90, 70, 30, 50, 80, 95],
        })
        root.add(s)
        return s
      },
      (s) => s.setData([45, 50, 48, 52, 49, 51]),
    )

    const fresh = await renderToFrame(10, 4, (ctx, root) => {
      const s = new Sparkline(ctx, {
        width: 10, height: 4,
        data: [45, 50, 48, 52, 49, 51],
      })
      root.add(s)
      return s
    })

    expect(captured).toBe(fresh)
  })

  test("DepthLadder: level swap produces same output as fresh render", async () => {
    const initial: DepthLevel[] = [
      { price: 100.5, size: 10, side: "ask" },
      { price: 100.4, size: 8,  side: "ask" },
      { price: 100.3, size: 5,  side: "ask" },
      { price: 100.2, size: 6,  side: "bid" },
      { price: 100.1, size: 9,  side: "bid" },
      { price: 100.0, size: 12, side: "bid" },
    ]
    const replaced: DepthLevel[] = [
      { price: 100.5, size: 1, side: "ask" },
      { price: 100.4, size: 2, side: "ask" },
      { price: 100.0, size: 3, side: "bid" },
    ]

    const captured = await renderTwiceAndCapture(
      12, 6,
      (ctx, root) => {
        const d = new DepthLadder(ctx, {
          width: 12, height: 6,
          levels: initial,
          maxSize: 12,
        })
        root.add(d)
        return d
      },
      (d) => d.setLevels(replaced),
    )

    const fresh = await renderToFrame(12, 6, (ctx, root) => {
      const d = new DepthLadder(ctx, {
        width: 12, height: 6,
        levels: replaced,
        maxSize: 12,
      })
      root.add(d)
      return d
    })

    expect(captured).toBe(fresh)
  })
})
