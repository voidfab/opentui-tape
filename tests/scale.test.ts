import { test, expect, describe } from "bun:test"
import { priceToRow, autoScale, validateScale } from "../src/cell-math/scale.ts"
import { InvalidScaleError } from "../src/errors.ts"

describe("priceToRow", () => {
  test("max price → row 0", () => {
    expect(priceToRow(100, { min: 90, max: 100 }, 10)).toBe(0)
  })

  test("min price → row height", () => {
    expect(priceToRow(90, { min: 90, max: 100 }, 10)).toBe(10)
  })

  test("midpoint → height/2", () => {
    expect(priceToRow(95, { min: 90, max: 100 }, 10)).toBe(5)
  })

  test("fractional row for fractional price", () => {
    // price 96.5 is 0.65 of the way from min (90) to max (100)
    // → 0.35 from max → row = 0.35 * 10 = 3.5
    expect(priceToRow(96.5, { min: 90, max: 100 }, 10)).toBeCloseTo(3.5, 5)
  })

  test("degenerate scale returns 0", () => {
    expect(priceToRow(50, { min: 100, max: 100 }, 10)).toBe(0)
  })
})

describe("validateScale", () => {
  test("rejects min >= max", () => {
    expect(() => validateScale({ min: 100, max: 100 })).toThrow(InvalidScaleError)
    expect(() => validateScale({ min: 101, max: 100 })).toThrow(InvalidScaleError)
  })

  test("rejects non-finite", () => {
    expect(() => validateScale({ min: NaN, max: 1 })).toThrow(InvalidScaleError)
    expect(() => validateScale({ min: 0, max: Infinity })).toThrow(InvalidScaleError)
  })

  test("accepts valid", () => {
    expect(() => validateScale({ min: -1, max: 1 })).not.toThrow()
  })
})

describe("autoScale", () => {
  test("padding around min/max", () => {
    const s = autoScale([10, 20], 0.1)
    expect(s.min).toBeCloseTo(9, 5)
    expect(s.max).toBeCloseTo(21, 5)
  })

  test("flat series gets epsilon padding", () => {
    const s = autoScale([100, 100, 100])
    expect(s.min).toBeLessThan(100)
    expect(s.max).toBeGreaterThan(100)
  })

  test("empty input returns sensible default", () => {
    const s = autoScale([])
    expect(s.min).toBe(0)
    expect(s.max).toBe(1)
  })

  test("ignores NaN/Infinity", () => {
    const s = autoScale([10, NaN, 20, Infinity], 0)
    expect(s.min).toBe(10)
    expect(s.max).toBe(20)
  })
})
