import { describe, expect, test } from "bun:test"
import { createTestRenderer } from "@opentui/core/testing"
import { OptionChain, type OptionQuote } from "../src/index.ts"

const QUOTES: OptionQuote[] = [
  { expiry: "2026-01-16", strike: 100, type: "call", iv: 0.40, openInterest: 100, delta: 0.50 },
  { expiry: "2026-01-16", strike: 100, type: "put", iv: 0.60, openInterest: 300, delta: -0.50 },
  { expiry: "2026-02-20", strike: 100, type: "call", iv: 0.70, openInterest: 500, delta: 0.60 },
]

async function makeChain() {
  const { renderer } = await createTestRenderer({ width: 30, height: 6 })
  const chain = new OptionChain(renderer.root.ctx, {
    width: 30,
    height: 6,
    quotes: QUOTES,
    selection: { expiry: "2026-01-16", strike: 100 },
    showSelection: true,
  })
  renderer.root.add(chain)
  return { chain, renderer }
}

describe("OptionChain selection", () => {
  test("selection summary includes both call and put by default", async () => {
    const { chain, renderer } = await makeChain()
    const summary = chain.getSelectionSummary()
    expect(summary?.quotes.length).toBe(2)
    expect(summary?.expiry).toBe("2026-01-16")
    expect(summary?.strike).toBe(100)
    renderer.destroy()
  })

  test("optionType narrows the selected summary", async () => {
    const { chain, renderer } = await makeChain()
    chain.setOptionType("call")
    expect(chain.getSelectionSummary()?.quotes.map(quote => quote.type)).toEqual(["call"])
    chain.setOptionType("put")
    expect(chain.getSelectionSummary()?.quotes.map(quote => quote.type)).toEqual(["put"])
    renderer.destroy()
  })

  test("setSelection moves or clears the selected contract", async () => {
    const { chain, renderer } = await makeChain()
    chain.setSelection({ expiry: "2026-02-20", strike: 100 })
    expect(chain.getSelectionSummary()?.quotes[0]?.iv).toBe(0.70)
    chain.setSelection(null)
    expect(chain.getSelectionSummary()).toBeNull()
    renderer.destroy()
  })
})
