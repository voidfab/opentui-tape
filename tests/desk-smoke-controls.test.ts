import { describe, expect, test } from "bun:test"
import { parseDeskSmokeControls } from "../demos/desk-smoke-controls.ts"

describe("desk smoke controls", () => {
  test("defaults to no automated record smoke", () => {
    expect(parseDeskSmokeControls([])).toEqual({ recordSmokeMs: null })
  })

  test("parses automated record smoke duration", () => {
    expect(parseDeskSmokeControls(["--record-smoke-ms=750"])).toEqual({ recordSmokeMs: 750 })
  })

  test("rejects invalid durations", () => {
    expect(() => parseDeskSmokeControls(["--record-smoke-ms=0"])).toThrow(/record-smoke-ms/)
    expect(() => parseDeskSmokeControls(["--record-smoke-ms=1.5"])).toThrow(/record-smoke-ms/)
  })
})
