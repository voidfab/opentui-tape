/**
 * Visual tests for `PatternAnnotated` — the marker-row overlay that
 * pairs with a `Candle` and surfaces top-of-confidence pattern
 * matches as glyphs above each bar's column.
 *
 * Layout: a single column box with PatternAnnotated (1 row tall) at
 * the top and Candle (rest of the height) below. Both use the same
 * width so the marker glyphs land directly above their bars.
 */

import { test, expect, describe } from "bun:test"
import { BoxRenderable } from "@opentui/core"
import { Candle, PatternAnnotated } from "../../src/index.ts"
import type { OHLC } from "../../src/index.ts"
import { autoScale } from "../../src/cell-math/scale.ts"
import { renderToFrame } from "./helpers.ts"

const HEIGHT = 14   // 1 row marker + 13 rows candle
const CANDLE_HEIGHT = 13

function scaleForBars(bars: ReadonlyArray<OHLC>) {
  const prices: number[] = []
  for (const b of bars) prices.push(b.high, b.low)
  return autoScale(prices, 0.05)
}

async function annotatedFrame(bars: OHLC[], width: number = bars.length): Promise<string> {
  const scale = scaleForBars(bars)
  return renderToFrame(width, HEIGHT, (ctx, root) => {
    const col = new BoxRenderable(ctx, {
      flexDirection: "column",
      width: "100%",
      height: HEIGHT,
    })
    root.add(col)

    const annotation = new PatternAnnotated(ctx, {
      width: "100%",
      height: 1,
      bars,
      confidenceFloor: 0.30,
    })
    col.add(annotation)

    const candle = new Candle(ctx, {
      width: "100%",
      height: CANDLE_HEIGHT,
      bars,
      scale,
    })
    col.add(candle)
    return col
  })
}

const bar = (open: number, high: number, low: number, close: number, ts = 0): OHLC =>
  ({ ts, open, high, low, close })

describe("PatternAnnotated — marker row above Candle", () => {
  test("bullish-engulfing sequence shows ▲ above the engulfing bar", async () => {
    const bars: OHLC[] = [
      bar(100.5, 100.7, 100.0, 100.1),    // small bear
      bar(100.0, 101.2, 99.9,  101.0),    // bullish engulfing
    ]
    expect(await annotatedFrame(bars, 3)).toMatchSnapshot()
  })

  test("bearish-engulfing sequence shows ▼ above the engulfing bar", async () => {
    const bars: OHLC[] = [
      bar(100.1, 100.7, 100.0, 100.5),    // small bull
      bar(101.0, 101.2, 99.8,  99.9),     // bearish engulfing
    ]
    expect(await annotatedFrame(bars, 3)).toMatchSnapshot()
  })

  test("long-legged doji shows ◆ (neutral marker) at the rightmost column", async () => {
    const bars: OHLC[] = [
      bar(100, 101, 99, 100),             // long-legged doji
    ]
    // Width 3 leaves the doji bar at column 2 (rightmost) and the
    // marker at the same column.
    expect(await annotatedFrame(bars, 3)).toMatchSnapshot()
  })

  test("three-bar morning-star shows ▲ above the third bar", async () => {
    const bars: OHLC[] = [
      bar(102, 102.2, 99.5, 99.7),
      bar(99.4, 99.6, 99.2, 99.5),
      bar(99.8, 101.5, 99.7, 101.3),
    ]
    expect(await annotatedFrame(bars, 5)).toMatchSnapshot()
  })

  test("low-confidence patterns are suppressed when floor is high", async () => {
    // Asymmetric thin-bodied bar: doji branch matches as plain "doji"
    // with confidence ~0.6 — neither long-legged (asymmetric wicks) nor
    // gravestone/dragonfly (lower wick > 0.05). Floor 0.90 suppresses.
    const bars: OHLC[] = [
      bar(100, 100.5, 99.95, 100.01),
    ]
    const frame = await renderToFrame(3, HEIGHT, (ctx, root) => {
      const col = new BoxRenderable(ctx, {
        flexDirection: "column",
        width: "100%",
        height: HEIGHT,
      })
      root.add(col)
      const annotation = new PatternAnnotated(ctx, {
        width: "100%",
        height: 1,
        bars,
        confidenceFloor: 0.90,
      })
      col.add(annotation)
      const candle = new Candle(ctx, {
        width: "100%",
        height: CANDLE_HEIGHT,
        bars,
        scale: scaleForBars(bars),
      })
      col.add(candle)
      return col
    })
    // First row should be fully empty — no marker since floor was 0.90
    // and the doji confidence falls below it for this near-doji body.
    const firstRow = frame.split("\n")[1]   // [0] is the leading newline
    expect(firstRow?.trim()).toBe("")
  })
})

// ─── Behavioural assertions on the cached classifier output ──────────────────

describe("PatternAnnotated — getMatches() reflects the bar series", () => {
  test("getMatches returns one entry per bar position with a hit", () => {
    const bars: OHLC[] = [
      bar(100, 100.5, 99.5, 100),         // 0: doji
      bar(100.5, 100.7, 100.0, 100.1),    // 1: bear (no single-bar match)
      bar(100.0, 101.2, 99.9, 101.0),     // 2: bull engulfing
    ]
    let captured: ReadonlyArray<{ index: number, matches: { name: string }[] }> = []
    return renderToFrame(3, 1, (ctx, root) => {
      const annotation = new PatternAnnotated(ctx, {
        width: 3, height: 1, bars,
      })
      root.add(annotation)
      // Force render so the cache populates.
      Promise.resolve().then(() => {
        captured = annotation.getMatches() as never
      })
      return annotation
    }).then(() => {
      // Index 0 should have a doji match. Index 2 should have an engulfing match.
      const indexes = captured.map((e) => e.index)
      expect(indexes).toContain(0)
      expect(indexes).toContain(2)
    })
  })
})
