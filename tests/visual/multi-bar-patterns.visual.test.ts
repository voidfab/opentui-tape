/**
 * Multi-bar candlestick pattern catalog — visual snapshot tests.
 *
 * Each test:
 *   - Names the pattern as it appears in `docs/patterns.md`.
 *   - Documents the canonical OHLC sequence in the test description.
 *   - Renders the bars side-by-side and snapshots the resulting frame.
 *
 * Fixtures here use the SAME OHLC values as the classifier unit tests
 * in `tests/patterns.test.ts`. A change to one suite that breaks the
 * other surfaces a contradiction between the rendered shape and what
 * `classify()` would name it.
 *
 * Layout: one cell per bar (`BAR_WIDTH = 1`) with a single empty
 * gutter cell between bars (`GUTTER = 1`). Bars sit at columns
 * `i * 2`, so the geometric relationships between adjacent bars
 * (bar B inside bar A's body for harami, bar B engulfing bar A
 * for engulfing, etc.) are visually adjacent and easy to verify.
 *
 * Scale: derived from the fixture's own bar prices via `autoScale`
 * with 5% padding. Each snapshot fills ~90% of the available
 * height regardless of which pattern it depicts. Snapshots are
 * NOT directly comparable across patterns (a price of 100 can
 * appear at different rows in different snapshots) but each
 * snapshot is internally consistent across its bars.
 *
 * Run with:
 *   bun test tests/visual/multi-bar-patterns.visual.test.ts
 *
 * Update with:
 *   bun test --update-snapshots tests/visual/multi-bar-patterns.visual.test.ts
 */

import { test, expect, describe } from "bun:test"
import { BoxRenderable } from "@opentui/core"
import { Candle } from "../../src/index.ts"
import type { OHLC, Scale } from "../../src/index.ts"
import { autoScale } from "../../src/cell-math/scale.ts"
import { renderToFrame } from "./helpers.ts"

const HEIGHT = 15
const BAR_WIDTH = 1
const GUTTER = 1

function widthFor(n: number): number {
  return n * BAR_WIDTH + (n - 1) * GUTTER
}

/**
 * Snug auto-scale across every bar in the fixture, with 5% padding.
 * Pulls high/low from each bar so the entire price range is visible
 * at maximum vertical resolution.
 */
function scaleForBars(bars: ReadonlyArray<OHLC>): Scale {
  const prices: number[] = []
  for (const b of bars) {
    prices.push(b.high, b.low)
  }
  return autoScale(prices, 0.05)
}

async function frameForBars(bars: OHLC[], scale?: Scale): Promise<string> {
  const width = widthFor(bars.length)
  const resolved = scale ?? scaleForBars(bars)
  return renderToFrame(width, HEIGHT, (ctx, root) => {
    const row = new BoxRenderable(ctx, {
      flexDirection: "row",
      width: "100%",
      height: HEIGHT,
    })
    root.add(row)
    bars.forEach((bar, i) => {
      const c = new Candle(ctx, {
        width: BAR_WIDTH,
        height: HEIGHT,
        bars: [bar],
        scale: resolved,
        marginLeft: i === 0 ? 0 : GUTTER,
      })
      row.add(c)
    })
    return row
  })
}

const bar = (open: number, high: number, low: number, close: number, ts = 0): OHLC =>
  ({ ts, open, high, low, close })

// ─── Two-bar — Engulfing ────────────────────────────────────────────────

describe("Engulfing (two-bar)", () => {
  // Liquid-market continuity: bar B opens at bar A's close (no gap).
  // The engulfing classifier accepts boundary-inclusive body
  // containment (`mb.bodyBot <= ma.bodyBot`), so bodies that touch
  // at the engulfee's bottom still count as engulfing.
  test("bullish engulfing — bear, then larger bull engulfing the body (B.open == A.close)", async () => {
    const a = bar(100.4, 100.5, 100.0, 100.0)         // small bear, body 100.0..100.4
    const b = bar(100.0, 101.0, 100.0, 100.9)         // bull body 100.0..100.9 engulfs
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })

  test("bearish engulfing — bull, then larger bear engulfing the body (B.open == A.close)", async () => {
    const a = bar(100.0, 100.5, 100.0, 100.4)         // small bull, body 100.0..100.4
    const b = bar(100.4, 100.4, 99.5, 99.6)           // bear body 99.6..100.4 engulfs
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })
})

// ─── Two-bar — Harami ───────────────────────────────────────────────────

describe("Harami (two-bar)", () => {
  // Liquid-market continuity: bar B opens at bar A's close. The
  // harami contract is that B's body fits inside A's body — a B that
  // opens at A.close starts at the boundary of A's body and closes
  // somewhere inside.
  test("bullish harami — long bear, then small bull inside (B.open == A.close)", async () => {
    const a = bar(102, 102.2, 99.5, 99.8)             // long bear, body 99.8..102
    const b = bar(99.8, 100.5, 99.7, 100.4)           // small bull body 99.8..100.4
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })

  test("bearish harami — long bull, then small bear inside (B.open == A.close)", async () => {
    const a = bar(99.8, 102.2, 99.5, 102)             // long bull, body 99.8..102
    const b = bar(102, 102.1, 101.3, 101.4)           // small bear body 101.4..102
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })
})

// ─── Two-bar — Piercing Line / Dark Cloud Cover ─────────────────────────

describe("Piercing Line / Dark Cloud Cover (two-bar)", () => {
  test("piercing line — long bear, then bull gapping below low and closing past A's midpoint", async () => {
    const a = bar(102, 102.2, 99.5, 99.8)
    const b = bar(99.3, 101.5, 99.2, 101.2)
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })

  test("dark cloud cover — long bull, then bear gapping above high and closing below A's midpoint", async () => {
    const a = bar(99.8, 102.2, 99.5, 102)
    const b = bar(102.5, 102.7, 100.5, 100.6)
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })
})

// ─── Three-bar — Soldiers / Crows ───────────────────────────────────────

describe("Three Soldiers / Three Crows (three-bar)", () => {
  // Liquid-market continuity: each bar opens where the prior bar
  // closed. Soldiers' bodies stair-step upward in unbroken contact;
  // crows' bodies stair-step downward in unbroken contact.
  test("three white soldiers — three stair-stepped bull bars (B.open == A.close, C.open == B.close)", async () => {
    const a = bar(99.5,  100.55, 99.45, 100.5)        // bull 99.5..100.5
    const b = bar(100.5, 101.55, 100.45, 101.5)       // bull 100.5..101.5
    const c = bar(101.5, 102.55, 101.45, 102.5)       // bull 101.5..102.5
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })

  test("three black crows — three stair-stepped bear bars (B.open == A.close, C.open == B.close)", async () => {
    const a = bar(100.5, 100.55, 99.45, 99.5)         // bear 99.5..100.5
    const b = bar(99.5,  99.55,  98.45, 98.5)         // bear 98.5..99.5
    const c = bar(98.5,  98.55,  97.45, 97.5)         // bear 97.5..98.5
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })
})

// ─── Three-bar — Morning / Evening Star ─────────────────────────────────

describe("Morning Star / Evening Star (three-bar)", () => {
  test("morning star — long bear, small star gapping down, long bull closing into bear body", async () => {
    const a = bar(102.0, 102.2, 99.5, 99.7)
    const b = bar(99.4, 99.6, 99.2, 99.5)
    const c = bar(99.8, 101.5, 99.7, 101.3)
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })

  test("evening star — long bull, small star gapping up, long bear closing into bull body", async () => {
    const a = bar(99.7, 102.2, 99.5, 102.0)
    const b = bar(102.4, 102.6, 102.3, 102.5)
    const c = bar(102.0, 102.1, 100.4, 100.5)
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })
})

// ─── Two-bar — Kicker ───────────────────────────────────────────────────

describe("Kicker (two-bar)", () => {
  test("bullish kicker — long bear, then long bull opening at or above A.open (gap up)", async () => {
    const a = bar(102, 102.1, 99, 99.1)
    const b = bar(103, 104.1, 102.9, 104)
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })

  test("bearish kicker — long bull, then long bear opening at or below A.open (gap down)", async () => {
    const a = bar(99, 102, 98.9, 102)
    const b = bar(98, 98.1, 96.9, 97)
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })
})

// ─── Two-bar — Tweezer ──────────────────────────────────────────────────

describe("Tweezer (two-bar)", () => {
  // Liquid-market continuity: B.open == A.close. The tweezer
  // signature is the matching high (top) or low (bottom) reached by
  // both bars' wicks.
  test("tweezer top — bull then bear, matching highs (B.open == A.close)", async () => {
    const a = bar(99,    102.0, 99,    101.8)         // bull, high 102
    const b = bar(101.8, 102.0, 100.5, 100.6)         // bear, high 102 — same high
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })

  test("tweezer bottom — bear then bull, matching lows (B.open == A.close)", async () => {
    const a = bar(101,  101.5, 99.0, 99.2)            // bear, low 99
    const b = bar(99.2, 100.5, 99.0, 100.4)           // bull, low 99 — same low
    expect(await frameForBars([a, b])).toMatchSnapshot()
  })
})

// ─── Three-bar — Doji-Star variants ─────────────────────────────────────

describe("Morning / Evening Doji Star (three-bar)", () => {
  test("morning doji star — long bear, doji middle gapping down, long bull closing into bear body", async () => {
    const a = bar(102, 102.2, 99.5, 99.7)
    const b = bar(99.4, 99.5, 99.3, 99.4)
    const c = bar(99.6, 101.6, 99.5, 101.4)
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })

  test("evening doji star — long bull, doji middle gapping up, long bear closing into bull body", async () => {
    const a = bar(99.5, 102.2, 99.3, 102)
    const b = bar(102.5, 102.6, 102.4, 102.5)
    const c = bar(102.2, 102.3, 100.4, 100.5)
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })
})

// ─── Three-bar — Abandoned Baby ─────────────────────────────────────────

describe("Abandoned Baby (three-bar)", () => {
  test("bullish abandoned baby — doji's full range gaps below A's range AND below C's range", async () => {
    const a = bar(102, 102.2, 99.3, 99.5)
    const b = bar(98.8, 99.0, 98.6, 98.8)
    const c = bar(99.5, 101.5, 99.4, 101.4)
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })

  test("bearish abandoned baby — doji's full range gaps above A's range AND above C's range", async () => {
    const a = bar(99.5, 102.2, 99.3, 102)
    const b = bar(102.5, 102.7, 102.4, 102.5)
    const c = bar(102, 102.2, 100.4, 100.5)
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })
})

// ─── Three-bar — Three Inside Up / Down ─────────────────────────────────

describe("Three Inside Up / Down (three-bar, confirmed harami)", () => {
  // Liquid-market continuity: B.open == A.close, C.open == B.close.
  // The harami body of B sits inside A's body; bar C confirms by
  // closing past A's open.
  test("three inside up — bullish-harami + bull confirming (B.open == A.close, C.open == B.close)", async () => {
    const a = bar(102,   102.2, 99.5,  99.8)          // long bear, body 99.8..102
    const b = bar(99.8,  100.5, 99.7,  100.4)         // small bull body 99.8..100.4
    const c = bar(100.4, 102.5, 100.3, 102.3)         // bull, c.close 102.3 > A.open 102
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })

  test("three inside down — bearish-harami + bear confirming (B.open == A.close, C.open == B.close)", async () => {
    const a = bar(99.8,  102.2, 99.5,  102)           // long bull, body 99.8..102
    const b = bar(102,   102.1, 101.3, 101.4)         // small bear body 101.4..102
    const c = bar(101.4, 101.5, 99.5,  99.7)          // bear, c.close 99.7 < A.open 99.8
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })
})

// ─── Three-bar — Three Outside Up / Down ────────────────────────────────

describe("Three Outside Up / Down (three-bar, confirmed engulfing)", () => {
  // Liquid-market continuity: B.open == A.close, C.open == B.close.
  test("three outside up — bullish-engulfing + bull confirming (B.open == A.close, C.open == B.close)", async () => {
    const a = bar(100.4, 100.5, 100,   100)           // small bear, body 100..100.4
    const b = bar(100,   101.0, 100,   100.9)         // bull body 100..100.9 engulfs
    const c = bar(100.9, 101.5, 100.9, 101.4)         // bull, c.close 101.4 > B.close 100.9
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })

  test("three outside down — bearish-engulfing + bear confirming (B.open == A.close, C.open == B.close)", async () => {
    const a = bar(100,   100.5, 100,  100.4)          // small bull, body 100..100.4
    const b = bar(100.4, 100.4, 99.4, 99.5)           // bear body 99.5..100.4 engulfs
    const c = bar(99.5,  99.5,  98.6, 98.7)           // bear, c.close 98.7 < B.close 99.5
    expect(await frameForBars([a, b, c])).toMatchSnapshot()
  })
})

// ─── Geometric invariants — same OHLC, asserted at the cell-stream level ─

import { candleCells } from "../../src/cell-math/candle.ts"
import { defaultCandleTheme } from "../../src/themes/index.ts"
import type { CellOp } from "../../src/types.ts"

const THEME = defaultCandleTheme()

/**
 * Render a single bar through `candleCells` using the SAME scale as
 * the visual snapshot for the multi-bar fixture it belongs to. The
 * scale is derived from ALL bars in the fixture (matching the
 * `frameForBars` helper above) so cell-row coordinates produced here
 * line up with what's snapshotted.
 */
function cellsForBar(b: OHLC, fixtureBars: ReadonlyArray<OHLC>): CellOp[] {
  const out: CellOp[] = []
  const scale = scaleForBars(fixtureBars)
  for (const op of candleCells(
    [b],
    scale,
    { x: 0, y: 0, width: BAR_WIDTH, height: HEIGHT },
    THEME,
  )) {
    out.push({ x: op.x, y: op.y, sv: [...op.sv] as CellOp["sv"], fg: op.fg, bg: op.bg })
  }
  return out
}

describe("Geometric invariants — multi-bar fixtures", () => {
  test("bullish engulfing — bar B has more body cells than bar A", () => {
    const a = bar(100.4, 100.5, 100.0, 100.0)
    const b = bar(100.0, 101.0, 100.0, 100.9)
    const aCells = cellsForBar(a, [a, b])
    const bCells = cellsForBar(b, [a, b])
    const aBody = aCells.filter((op) => op.fg === THEME.bear).length
    const bBody = bCells.filter((op) => op.fg === THEME.bull).length
    expect(bBody).toBeGreaterThan(aBody)
  })

  test("bullish harami — bar B's body cells are all between bar A's body extremes (in row coords)", () => {
    const a = bar(102, 102.2, 99.5, 99.8)
    const b = bar(99.8, 100.5, 99.7, 100.4)
    const aCells = cellsForBar(a, [a, b])
    const bCells = cellsForBar(b, [a, b])
    const aBodyRows = aCells.filter((op) => op.fg === THEME.bear).map((op) => op.y)
    const bBodyRows = bCells.filter((op) => op.fg === THEME.bull).map((op) => op.y)
    expect(aBodyRows.length).toBeGreaterThan(0)
    expect(bBodyRows.length).toBeGreaterThan(0)
    const aMin = Math.min(...aBodyRows)
    const aMax = Math.max(...aBodyRows)
    for (const y of bBodyRows) {
      expect(y).toBeGreaterThanOrEqual(aMin)
      expect(y).toBeLessThanOrEqual(aMax)
    }
  })

  test("bullish harami — bar B's open price equals bar A's close price (no gap)", () => {
    const a = { ts: 0, open: 102, high: 102.2, low: 99.5, close: 99.8 }
    const b = { ts: 0, open: 99.8, high: 100.5, low: 99.7, close: 100.4 }
    expect(b.open).toBe(a.close)
  })

  test("three white soldiers — each bar's body sits strictly higher (smaller min y) than the previous", () => {
    const a = bar(99.5,  100.55, 99.45, 100.5)
    const b = bar(100.5, 101.55, 100.45, 101.5)
    const c = bar(101.5, 102.55, 101.45, 102.5)
    const cellsA = cellsForBar(a, [a, b, c])
    const cellsB = cellsForBar(b, [a, b, c])
    const cellsC = cellsForBar(c, [a, b, c])
    const minY = (cells: CellOp[]) =>
      Math.min(...cells.filter((op) => op.fg === THEME.bull).map((op) => op.y))
    expect(minY(cellsB)).toBeLessThan(minY(cellsA))
    expect(minY(cellsC)).toBeLessThan(minY(cellsB))
  })

  test("three white soldiers — each bar opens at the previous bar's close (no gap)", () => {
    const a = { ts: 0, open: 99.5, close: 100.5, high: 100.55, low: 99.45 }
    const b = { ts: 0, open: 100.5, close: 101.5, high: 101.55, low: 100.45 }
    const c = { ts: 0, open: 101.5, close: 102.5, high: 102.55, low: 101.45 }
    expect(b.open).toBe(a.close)
    expect(c.open).toBe(b.close)
  })

  test("morning star — middle bar's body cell count is much smaller than outer bars'", () => {
    const a = bar(102.0, 102.2, 99.5, 99.7)
    const b = bar(99.4, 99.6, 99.2, 99.5)
    const c = bar(99.8, 101.5, 99.7, 101.3)
    const aCells = cellsForBar(a, [a, b, c])
    const bCells = cellsForBar(b, [a, b, c])
    const cCells = cellsForBar(c, [a, b, c])
    const aBody = aCells.filter((op) => op.fg === THEME.bear).length
    const bBody = bCells.filter((op) =>
      op.fg === THEME.bull || op.fg === THEME.bear || op.fg === THEME.doji,
    ).length
    const cBody = cCells.filter((op) => op.fg === THEME.bull).length
    expect(bBody).toBeLessThan(aBody)
    expect(bBody).toBeLessThan(cBody)
  })

  test("three inside up — bar B's body sits inside A's body extremes; bar C reaches above A's top", () => {
    const a = bar(102,   102.2, 99.5,  99.8)
    const b = bar(99.8,  100.5, 99.7,  100.4)
    const c = bar(100.4, 102.5, 100.3, 102.3)
    const aCells = cellsForBar(a, [a, b, c])
    const bCells = cellsForBar(b, [a, b, c])
    const cCells = cellsForBar(c, [a, b, c])
    const aBodyY = aCells.filter((op) => op.fg === THEME.bear).map((op) => op.y)
    const bBodyY = bCells.filter((op) => op.fg === THEME.bull).map((op) => op.y)
    const cBodyY = cCells.filter((op) => op.fg === THEME.bull).map((op) => op.y)
    expect(aBodyY.length).toBeGreaterThan(0)
    expect(bBodyY.length).toBeGreaterThan(0)
    expect(cBodyY.length).toBeGreaterThan(0)
    const aMin = Math.min(...aBodyY), aMax = Math.max(...aBodyY)
    for (const y of bBodyY) {
      expect(y).toBeGreaterThanOrEqual(aMin)
      expect(y).toBeLessThanOrEqual(aMax)
    }
    // Bar C closes above bar A's open → smaller min row index than A.
    expect(Math.min(...cBodyY)).toBeLessThan(aMin)
  })

  test("three inside up — B.open == A.close == bar A's body bottom row (no visual gap)", () => {
    const a = bar(102,   102.2, 99.5,  99.8)
    const b = bar(99.8,  100.5, 99.7,  100.4)
    const c = bar(100.4, 102.5, 100.3, 102.3)
    const aCells = cellsForBar(a, [a, b, c])
    const bCells = cellsForBar(b, [a, b, c])
    // Bar A is bear: close (99.8) sits at the BOTTOM of A's body (highest row index).
    const aBodyMaxY = Math.max(...aCells.filter((op) => op.fg === THEME.bear).map((op) => op.y))
    // Bar B is bull: open (99.8) sits at the BOTTOM of B's body (highest row index).
    const bBodyMaxY = Math.max(...bCells.filter((op) => op.fg === THEME.bull).map((op) => op.y))
    // Both should land at the same row — exit of A == entry of B.
    expect(bBodyMaxY).toBe(aBodyMaxY)
  })
})
