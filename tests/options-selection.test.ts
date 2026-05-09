import { describe, expect, test } from "bun:test"
import { moveOptionSelectionIndex } from "../demos/options-selection.ts"

describe("options demo selection movement", () => {
  test("wraps forward and backward through finite lists", () => {
    expect(moveOptionSelectionIndex(0, -1, 4)).toBe(3)
    expect(moveOptionSelectionIndex(3, 1, 4)).toBe(0)
    expect(moveOptionSelectionIndex(1, 2, 4)).toBe(3)
  })

  test("handles empty lists and invalid current indexes defensively", () => {
    expect(moveOptionSelectionIndex(2, 1, 0)).toBe(0)
    expect(moveOptionSelectionIndex(1.5, 1, 4)).toBe(1)
  })
})
