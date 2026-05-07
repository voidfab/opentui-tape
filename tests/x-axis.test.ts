import { test, expect, describe } from "bun:test"
import { xAxisTicks, renderXAxisRow } from "../src/cell-math/x-axis.ts"
import type { OHLC } from "../src/types.ts"

const MIN_TS = Date.UTC(2026, 0, 1, 9, 30) // 2026-01-01 09:30 UTC
const ONE_MIN = 60_000

function bars(count: number, intervalMs: number = ONE_MIN): OHLC[] {
  const out: OHLC[] = []
  for (let i = 0; i < count; i++) {
    out.push({ ts: MIN_TS + i * intervalMs, open: 100, high: 100, low: 100, close: 100 })
  }
  return out
}

describe("xAxisTicks — placement", () => {
  test("right-anchors the trailing bar at width-1", () => {
    const ticks = xAxisTicks(bars(60), 60, { tickCount: 3, barInterval: ONE_MIN })
    expect(ticks[ticks.length - 1]!.col).toBe(59)
  })

  test("with 3 ticks, places start, middle, end on bar columns", () => {
    const ticks = xAxisTicks(bars(11), 11, { tickCount: 3, barInterval: ONE_MIN })
    expect(ticks.map((t) => t.col)).toEqual([0, 5, 10])
  })

  test("returns 1 tick when tickCount is 1", () => {
    const ticks = xAxisTicks(bars(60), 60, { tickCount: 1 })
    expect(ticks.length).toBe(1)
    expect(ticks[0]!.col).toBe(59)
  })

  test("when fewer bars than columns, ticks fall on bar columns only", () => {
    const ticks = xAxisTicks(bars(3), 10, { tickCount: 3, barInterval: ONE_MIN })
    // Bars right-anchored at columns 7, 8, 9 — start, mid, end map there.
    expect(ticks.map((t) => t.col)).toEqual([7, 8, 9])
  })

  test("ticks reference the correct timestamps", () => {
    const ticks = xAxisTicks(bars(11), 11, { tickCount: 3, barInterval: ONE_MIN })
    expect(ticks[0]!.ts).toBe(MIN_TS)
    expect(ticks[1]!.ts).toBe(MIN_TS + 5 * ONE_MIN)
    expect(ticks[2]!.ts).toBe(MIN_TS + 10 * ONE_MIN)
  })
})

describe("xAxisTicks — formatting", () => {
  test("intra-day intervals format as time (HH:MM)", () => {
    const ticks = xAxisTicks(bars(11), 11, {
      tickCount: 3, barInterval: ONE_MIN, locale: "en-GB",
    })
    for (const t of ticks) {
      expect(t.label).toMatch(/^\d{2}:\d{2}$/)
    }
  })

  test("daily and longer intervals format as date by default", () => {
    const oneDay = 24 * 60 * 60 * 1000
    const ticks = xAxisTicks(bars(11, oneDay), 11, {
      tickCount: 3, barInterval: oneDay, locale: "en-US",
    })
    for (const t of ticks) {
      expect(t.label).toMatch(/[A-Za-z]/) // contains a month abbreviation
    }
  })

  test("custom formatter is honoured", () => {
    const ticks = xAxisTicks(bars(11), 11, {
      tickCount: 3, barInterval: ONE_MIN, format: (ts) => `t=${ts}`,
    })
    expect(ticks[0]!.label).toBe(`t=${MIN_TS}`)
    expect(ticks[2]!.label).toBe(`t=${MIN_TS + 10 * ONE_MIN}`)
  })
})

describe("xAxisTicks — edge cases", () => {
  test("zero width returns empty list", () => {
    expect(xAxisTicks(bars(10), 0)).toEqual([])
  })

  test("empty bars returns empty list", () => {
    expect(xAxisTicks([], 60)).toEqual([])
  })

  test("tickCount > visibleBars is clamped", () => {
    const ticks = xAxisTicks(bars(2), 2, { tickCount: 99 })
    // visibleBars=2, tickCount clamps to width=2, ticks are at cols 0 and 1.
    expect(ticks.map((t) => t.col)).toEqual([0, 1])
  })
})

describe("renderXAxisRow", () => {
  test("renders labels at their column positions", () => {
    const row = renderXAxisRow(
      [
        { col: 0, ts: 0, label: "AB" },
        { col: 5, ts: 0, label: "CD" },
        { col: 9, ts: 0, label: "EF" },
      ],
      11,
    )
    expect(row).toBe("AB   CD  EF")
  })

  test("right-edge label shifts left to fit", () => {
    const row = renderXAxisRow(
      [{ col: 9, ts: 0, label: "12345" }],
      10,
    )
    expect(row).toBe("     12345")
  })

  test("label wider than the row is dropped", () => {
    const row = renderXAxisRow(
      [{ col: 0, ts: 0, label: "this-is-too-long" }],
      5,
    )
    expect(row).toBe("     ")
  })

  test("zero width returns empty string", () => {
    expect(renderXAxisRow([], 0)).toBe("")
  })
})
