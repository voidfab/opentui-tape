import { test, expect, describe } from "bun:test"
import { verticalFill, horizontalFill, verticalWick } from "../src/cell-math/sv-builders.ts"

describe("verticalFill", () => {
  test("full cell → full block", () => {
    expect(verticalFill(0, 1)).toEqual([1, 1, 1, 1, 1, 1])
  })

  test("empty range → zero", () => {
    expect(verticalFill(0.3, 0.3)).toEqual([0, 0, 0, 0, 0, 0])
    expect(verticalFill(0.5, 0.2)).toEqual([0, 0, 0, 0, 0, 0])
  })

  test("upper half (▀) — fill from 0 to 0.5", () => {
    const sv = verticalFill(0, 0.5)
    expect(sv[0]).toBe(1)        // top band [0, 1/3] entirely filled
    expect(sv[1]).toBe(1)
    expect(sv[2]).toBeCloseTo(0.5, 5) // mid band [1/3, 2/3] half-filled (0.5 reaches 1/2)
    expect(sv[3]).toBeCloseTo(0.5, 5)
    expect(sv[4]).toBe(0)        // bot band untouched
    expect(sv[5]).toBe(0)
  })

  test("lower half (▄) — fill from 0.5 to 1", () => {
    const sv = verticalFill(0.5, 1)
    expect(sv[0]).toBe(0)
    expect(sv[1]).toBe(0)
    expect(sv[2]).toBeCloseTo(0.5, 5)
    expect(sv[3]).toBeCloseTo(0.5, 5)
    expect(sv[4]).toBe(1)
    expect(sv[5]).toBe(1)
  })

  test("eighth-block fractions are monotone", () => {
    const fills = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map(
      f => verticalFill(1 - f, 1),
    )
    for (let i = 1; i < fills.length; i++) {
      const prev = fills[i - 1]!
      const curr = fills[i]!
      const prevSum = prev.reduce((a, b) => a + b, 0)
      const currSum = curr.reduce((a, b) => a + b, 0)
      expect(currSum).toBeGreaterThanOrEqual(prevSum)
    }
  })
})

describe("horizontalFill", () => {
  test("full cell", () => {
    expect(horizontalFill(0, 1)).toEqual([1, 1, 1, 1, 1, 1])
  })

  test("left half (▌) — fill from 0 to 0.5", () => {
    expect(horizontalFill(0, 0.5)).toEqual([1, 0, 1, 0, 1, 0])
  })

  test("right half (▐) — fill from 0.5 to 1", () => {
    expect(horizontalFill(0.5, 1)).toEqual([0, 1, 0, 1, 0, 1])
  })
})

describe("verticalWick", () => {
  test("full-height wick is half-density (centred line)", () => {
    const sv = verticalWick(0, 1)
    expect(sv[0]).toBe(0.5)
    expect(sv[1]).toBe(0.5)
    expect(sv[5]).toBe(0.5)
  })

  test("empty range → zero", () => {
    expect(verticalWick(0.4, 0.4)).toEqual([0, 0, 0, 0, 0, 0])
  })
})
