import { test, expect, describe } from "bun:test"
import { yAxisTicks, autoPrecision } from "../src/cell-math/y-axis.ts"
import { InvalidScaleError } from "../src/errors.ts"

describe("yAxisTicks — tick placement", () => {
  test("row 0 carries scale.max", () => {
    const ticks = yAxisTicks({ min: 90, max: 100 }, 10, { spacing: 4 })
    expect(ticks[0]!.row).toBe(0)
    expect(ticks[0]!.price).toBeCloseTo(100, 5)
  })

  test("last tick carries scale.min when includeBottom is true", () => {
    const ticks = yAxisTicks({ min: 90, max: 100 }, 10, { spacing: 4, includeBottom: true })
    const last = ticks[ticks.length - 1]!
    expect(last.row).toBe(9)
    expect(last.price).toBeCloseTo(90, 5)
  })

  test("ticks land on the spacing grid except the forced bottom", () => {
    const ticks = yAxisTicks({ min: 0, max: 100 }, 13, { spacing: 4 })
    expect(ticks.map((t) => t.row)).toEqual([0, 4, 8, 12])
  })

  test("non-grid heights still get a bottom tick when forced", () => {
    const ticks = yAxisTicks({ min: 0, max: 100 }, 14, { spacing: 4, includeBottom: true })
    expect(ticks.map((t) => t.row)).toEqual([0, 4, 8, 12, 13])
  })

  test("spacing of 1 ticks every row", () => {
    const ticks = yAxisTicks({ min: 0, max: 100 }, 5, { spacing: 1 })
    expect(ticks.map((t) => t.row)).toEqual([0, 1, 2, 3, 4])
  })

  test("prices interpolate linearly between max (row 0) and min (row height-1)", () => {
    const ticks = yAxisTicks({ min: 0, max: 100 }, 11, { spacing: 5 })
    expect(ticks[0]!.price).toBeCloseTo(100, 5)
    expect(ticks[1]!.price).toBeCloseTo(50, 5)
    expect(ticks[ticks.length - 1]!.price).toBeCloseTo(0, 5)
  })
})

describe("yAxisTicks — label formatting", () => {
  test("default label width is 8, right-aligned", () => {
    const ticks = yAxisTicks({ min: 90, max: 100 }, 5, { spacing: 4, precision: 2 })
    for (const t of ticks) {
      expect(t.label.length).toBe(8)
      expect(t.label).toBe(t.price.toFixed(2).padStart(8))
    }
  })

  test("custom width respected", () => {
    const ticks = yAxisTicks({ min: 1, max: 2 }, 5, { spacing: 4, precision: 4, width: 10 })
    expect(ticks[0]!.label.length).toBe(10)
    expect(ticks[0]!.label).toBe("    2.0000")
  })

  test("precision auto picks fewer decimals for wider scales", () => {
    const t1 = yAxisTicks({ min: 0, max: 0.5 }, 5, { spacing: 4, precision: "auto" })
    const t2 = yAxisTicks({ min: 0, max: 50_000 }, 5, { spacing: 4, precision: "auto" })
    expect(t1[0]!.label.includes(".")).toBe(true)
    expect(t2[0]!.label.includes(".")).toBe(false)
  })

  test("explicit precision is honoured", () => {
    const ticks = yAxisTicks({ min: 0, max: 100 }, 5, { spacing: 4, precision: 4 })
    expect(ticks[0]!.label.endsWith(".0000")).toBe(true)
  })
})

describe("autoPrecision", () => {
  test("tiny spans get high precision", () => {
    expect(autoPrecision(0.005)).toBe(5)
    expect(autoPrecision(0.05)).toBe(4)
    expect(autoPrecision(0.5)).toBe(3)
  })

  test("wide spans get low precision", () => {
    expect(autoPrecision(50)).toBe(1)
    expect(autoPrecision(500)).toBe(0)
  })

  test("non-finite or non-positive falls back to 2", () => {
    expect(autoPrecision(Number.NaN)).toBe(2)
    expect(autoPrecision(0)).toBe(2)
    expect(autoPrecision(-1)).toBe(2)
  })
})

describe("yAxisTicks — edge cases", () => {
  test("zero height returns empty list", () => {
    expect(yAxisTicks({ min: 0, max: 1 }, 0)).toEqual([])
  })

  test("invalid scale throws", () => {
    expect(() => yAxisTicks({ min: 1, max: 1 }, 5)).toThrow(InvalidScaleError)
    expect(() => yAxisTicks({ min: 2, max: 1 }, 5)).toThrow(InvalidScaleError)
  })

  test("includeBottom=false omits the forced bottom row", () => {
    const ticks = yAxisTicks({ min: 0, max: 100 }, 14, { spacing: 4, includeBottom: false })
    expect(ticks.map((t) => t.row)).toEqual([0, 4, 8, 12])
  })

  test("spacing larger than height returns just the top tick (and bottom)", () => {
    const ticks = yAxisTicks({ min: 0, max: 100 }, 5, { spacing: 99 })
    expect(ticks.map((t) => t.row)).toEqual([0, 4])
  })
})
