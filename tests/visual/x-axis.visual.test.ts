import { test, expect, describe } from "bun:test"
import { XAxis } from "../../src/renderables/XAxis.ts"
import type { OHLC } from "../../src/types.ts"
import { renderToFrame } from "./helpers.ts"

const MIN_TS = Date.UTC(2026, 0, 1, 9, 30) // 09:30 UTC
const ONE_MIN = 60_000
const ONE_DAY = 24 * 60 * 60 * 1000

function bars(count: number, intervalMs: number = ONE_MIN): OHLC[] {
  const out: OHLC[] = []
  for (let i = 0; i < count; i++) {
    out.push({ ts: MIN_TS + i * intervalMs, open: 100, high: 100, low: 100, close: 100 })
  }
  return out
}

describe("XAxis — silhouette", () => {
  test("intra-day series renders HH:MM ticks", async () => {
    const frame = await renderToFrame(40, 1, (ctx, root) => {
      const x = new XAxis(ctx, {
        width: 40,
        height: 1,
        bars: bars(40),
        barInterval: ONE_MIN,
        tickCount: 3,
        locale: "en-GB",
      })
      root.add(x)
      return x
    })
    expect(frame).toMatchSnapshot()
  })

  test("daily series renders date ticks", async () => {
    const frame = await renderToFrame(40, 1, (ctx, root) => {
      const x = new XAxis(ctx, {
        width: 40,
        height: 1,
        bars: bars(40, ONE_DAY),
        barInterval: ONE_DAY,
        tickCount: 3,
        locale: "en-US",
      })
      root.add(x)
      return x
    })
    expect(frame).toMatchSnapshot()
  })

  test("right-anchors when fewer bars than columns", async () => {
    const frame = await renderToFrame(40, 1, (ctx, root) => {
      const x = new XAxis(ctx, {
        width: 40,
        height: 1,
        bars: bars(5),
        barInterval: ONE_MIN,
        tickCount: 3,
        locale: "en-GB",
      })
      root.add(x)
      return x
    })
    expect(frame).toMatchSnapshot()
  })

  test("custom formatter (bar index)", async () => {
    const frame = await renderToFrame(40, 1, (ctx, root) => {
      const x = new XAxis(ctx, {
        width: 40,
        height: 1,
        bars: bars(20),
        barInterval: ONE_MIN,
        tickCount: 5,
        format: (ts) => `${(ts - MIN_TS) / ONE_MIN}`,
      })
      root.add(x)
      return x
    })
    expect(frame).toMatchSnapshot()
  })
})
