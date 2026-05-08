import { describe, expect, test } from "bun:test"
import {
  BAR_INTERVAL_MS,
  DESK_THEMES,
  PRO_THEME,
  REPLAY_THEMES,
  TRADE_TAPE_HEIGHT,
  VOLUME_HEIGHT,
  Y_AXIS_WIDTH,
  formatPatternTag,
  livePriceLineThemeFor,
} from "../demos/demo-layout.ts"

describe("demo-layout shared constants", () => {
  test("layout dimensions match the demo contract", () => {
    expect(Y_AXIS_WIDTH).toBe(9)
    expect(VOLUME_HEIGHT).toBe(4)
    expect(TRADE_TAPE_HEIGHT).toBe(8)
    expect(BAR_INTERVAL_MS).toBe(500)
  })

  test("desk keeps the extra bloomberg theme while replay stays smaller", () => {
    expect(DESK_THEMES.map((t) => t.name)).toEqual(["default", "bloomberg", "phosphor", "pro"])
    expect(REPLAY_THEMES.map((t) => t.name)).toEqual(["default", "phosphor", "pro"])
  })

  test("pro theme uses the requested palette anchors", () => {
    const pro = DESK_THEMES.find((t) => t.name === "pro")
    expect(pro?.candle.bull).toEqual(expect.objectContaining({ r: 8 / 255, g: 153 / 255, b: 129 / 255 }))
    expect(pro?.candle.bear).toEqual(expect.objectContaining({ r: 242 / 255, g: 54 / 255, b: 69 / 255 }))
    expect(pro?.candle.bg).toEqual(expect.objectContaining({ r: 54 / 255, g: 58 / 255, b: 69 / 255 }))
    expect(pro?.title).toEqual(expect.objectContaining({ r: 1, g: 1, b: 1 }))
  })

  test("live price marker uses dark text on the coloured tag", () => {
    expect(livePriceLineThemeFor(PRO_THEME)).toEqual(expect.objectContaining({
      line: PRO_THEME.candle.bull,
      label: PRO_THEME.candle.bg,
      labelBg: PRO_THEME.candle.bull,
      bg: PRO_THEME.candle.bg,
    }))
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
