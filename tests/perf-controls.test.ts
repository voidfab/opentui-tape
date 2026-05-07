import { describe, expect, test } from "bun:test"
import {
  cyclePresetIndex,
  formatTargetTps,
  stepPresetIndex,
} from "../demos/perf-controls.ts"

describe("demo perf controls", () => {
  test("stepPresetIndex clamps at both ends", () => {
    expect(stepPresetIndex(6, 2, 1)).toBe(3)
    expect(stepPresetIndex(6, 2, -1)).toBe(1)
    expect(stepPresetIndex(6, 0, -1)).toBe(0)
    expect(stepPresetIndex(6, 5, 1)).toBe(5)
  })

  test("cyclePresetIndex wraps", () => {
    expect(cyclePresetIndex(4, 0)).toBe(1)
    expect(cyclePresetIndex(4, 3)).toBe(0)
  })

  test("invalid preset lengths fall back to zero", () => {
    expect(stepPresetIndex(0, 2, 1)).toBe(0)
    expect(cyclePresetIndex(0, 2)).toBe(0)
  })

  test("formatTargetTps formats whole and fractional rates", () => {
    expect(formatTargetTps(50)).toBe("20")
    expect(formatTargetTps(25)).toBe("40")
    expect(formatTargetTps(125)).toBe("8.00")
    expect(formatTargetTps(0)).toBe("MAX")
  })
})
