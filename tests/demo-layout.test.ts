import { describe, expect, test } from "bun:test"
import {
  BAR_INTERVAL_MS,
  DESK_THEMES,
  REPLAY_THEMES,
  TRADE_TAPE_HEIGHT,
  VOLUME_HEIGHT,
  Y_AXIS_WIDTH,
  formatPatternTag,
} from "../demos/demo-layout.ts"

describe("demo-layout shared constants", () => {
  test("layout dimensions match the demo contract", () => {
    expect(Y_AXIS_WIDTH).toBe(9)
    expect(VOLUME_HEIGHT).toBe(4)
    expect(TRADE_TAPE_HEIGHT).toBe(8)
    expect(BAR_INTERVAL_MS).toBe(500)
  })

  test("desk keeps the extra bloomberg theme while replay stays smaller", () => {
    expect(DESK_THEMES.map((t) => t.name)).toEqual(["default", "bloomberg", "phosphor"])
    expect(REPLAY_THEMES.map((t) => t.name)).toEqual(["default", "phosphor"])
  })
})

describe("formatPatternTag", () => {
  test("formats bullish, bearish, neutral, and empty matches", () => {
    expect(formatPatternTag(null)).toBe("")
    expect(formatPatternTag({ name: "bullish-engulfing", confidence: 0.781, bullish: true }))
      .toBe("▲ bullish-engulfing 0.78")
    expect(formatPatternTag({ name: "shooting-star", confidence: 0.9, bullish: false }))
      .toBe("▼ shooting-star 0.90")
    expect(formatPatternTag({ name: "doji", confidence: 1, bullish: null }))
      .toBe("◆ doji 1.00")
  })
})
