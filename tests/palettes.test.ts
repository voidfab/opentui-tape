import { describe, expect, test } from "bun:test"
import { IV_SURFACE_STOPS, ivSurfaceGradient, rgbaGradient } from "../src/index.ts"
import { optionSideTheme } from "../demos/options-metrics.ts"

describe("24-bit palette helpers", () => {
  test("ivSurfaceGradient produces a dense true-colour ramp", () => {
    const palette = ivSurfaceGradient(160)
    const unique = new Set(palette.map(c => `${byte(c.r)},${byte(c.g)},${byte(c.b)}`))

    expect(palette).toHaveLength(160)
    expect(unique.size).toBeGreaterThan(120)
    expect(byte(palette[0]!.r)).toBe(IV_SURFACE_STOPS[0]!.r)
    expect(byte(palette[palette.length - 1]!.r)).toBe(IV_SURFACE_STOPS[IV_SURFACE_STOPS.length - 1]!.r)
  })

  test("rgbaGradient interpolates between arbitrary RGB stops", () => {
    const palette = rgbaGradient([
      { offset: 0, r: 0, g: 0, b: 0 },
      { offset: 1, r: 255, g: 128, b: 64 },
    ], 3)

    expect(palette.map(c => [byte(c.r), byte(c.g), byte(c.b)])).toEqual([
      [0, 0, 0],
      [128, 64, 32],
      [255, 128, 64],
    ])
  })

  test("options demo uses the dense IV palette only for IV mode", () => {
    expect(optionSideTheme("call", "iv").palette).toHaveLength(160)
    expect(optionSideTheme("put", "iv").palette).toHaveLength(160)
    expect(optionSideTheme("call", "openInterest").palette).toHaveLength(4)
  })
})

function byte(value: number): number {
  return Math.round(value * 255)
}
