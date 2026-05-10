import { describe, expect, test } from "bun:test"
import {
  DEFAULT_DEMO_SOURCE_ARGS,
  formatDemoSourceArgs,
  parseDemoSourceArgs,
} from "../demos/source-controls.ts"

describe("demo source controls", () => {
  test("defaults to the synthetic source", () => {
    expect(parseDemoSourceArgs([])).toEqual(DEFAULT_DEMO_SOURCE_ARGS)
    expect(formatDemoSourceArgs(parseDemoSourceArgs([]))).toBe("source=synthetic")
  })

  test("parses Deribit source flags", () => {
    const args = parseDemoSourceArgs([
      "--source=deribit",
      "--instrument=eth-perpetual",
      "--currency=eth",
      "--source-depth=20",
      "--source-timeout-ms=5000",
    ])

    expect(args).toEqual({
      source: "deribit",
      instrumentId: "ETH-PERPETUAL",
      currency: "ETH",
      depth: 20,
      timeoutMs: 5000,
    })
    expect(formatDemoSourceArgs(args)).toBe("source=deribit ETH-PERPETUAL")
  })

  test("rejects invalid source controls", () => {
    expect(() => parseDemoSourceArgs(["--source=coinbase"])).toThrow(/source/)
    expect(() => parseDemoSourceArgs(["--instrument="])).toThrow(/instrument/)
    expect(() => parseDemoSourceArgs(["--source-depth=0"])).toThrow(/source-depth/)
    expect(() => parseDemoSourceArgs(["--source-timeout-ms=1.5"])).toThrow(/source-timeout/)
  })
})
