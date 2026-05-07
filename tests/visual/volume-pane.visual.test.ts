import { test, expect, describe } from "bun:test"
import { VolumePane } from "../../src/renderables/VolumePane.ts"
import type { OHLC } from "../../src/types.ts"
import { renderToFrame } from "./helpers.ts"

function bar(close: number, open: number, volume: number): OHLC {
  return { ts: 0, open, high: Math.max(open, close) + 0.5, low: Math.min(open, close) - 0.5, close, volume }
}

describe("VolumePane — silhouette", () => {
  test("ascending volume fills more rows toward the right", async () => {
    const bars: OHLC[] = [
      bar(101, 100, 5),
      bar(102, 101, 10),
      bar(103, 102, 15),
      bar(104, 103, 20),
      bar(105, 104, 25),
      bar(106, 105, 30),
    ]
    const frame = await renderToFrame(8, 6, (ctx, root) => {
      const pane = new VolumePane(ctx, { width: 8, height: 6, bars })
      root.add(pane)
      return pane
    })
    expect(frame).toMatchSnapshot()
  })

  test("mixed bull / bear / doji series", async () => {
    const bars: OHLC[] = [
      bar(101, 100, 30),  // bull
      bar(99, 101, 20),   // bear
      bar(99, 99, 10),    // doji
      bar(102, 99, 25),   // bull
      bar(98, 102, 35),   // bear
    ]
    const frame = await renderToFrame(7, 5, (ctx, root) => {
      const pane = new VolumePane(ctx, { width: 7, height: 5, bars })
      root.add(pane)
      return pane
    })
    expect(frame).toMatchSnapshot()
  })

  test("right-anchors fewer-bars-than-width", async () => {
    const bars: OHLC[] = [bar(101, 100, 10), bar(102, 101, 20)]
    const frame = await renderToFrame(8, 4, (ctx, root) => {
      const pane = new VolumePane(ctx, { width: 8, height: 4, bars })
      root.add(pane)
      return pane
    })
    expect(frame).toMatchSnapshot()
  })

  test("explicit maxVolume keeps scale stable across runs", async () => {
    const bars: OHLC[] = [bar(101, 100, 10)]
    const frame = await renderToFrame(4, 4, (ctx, root) => {
      const pane = new VolumePane(ctx, { width: 4, height: 4, bars, maxVolume: 100 })
      root.add(pane)
      return pane
    })
    expect(frame).toMatchSnapshot()
  })

  test("zero volume column is empty by default", async () => {
    const bars: OHLC[] = [bar(101, 100, 0), bar(102, 101, 10)]
    const frame = await renderToFrame(4, 4, (ctx, root) => {
      const pane = new VolumePane(ctx, { width: 4, height: 4, bars })
      root.add(pane)
      return pane
    })
    expect(frame).toMatchSnapshot()
  })

  test("zero volume column shows a stub when zeroAsStub=true", async () => {
    const bars: OHLC[] = [bar(101, 100, 0), bar(102, 101, 10)]
    const frame = await renderToFrame(4, 4, (ctx, root) => {
      const pane = new VolumePane(ctx, { width: 4, height: 4, bars, zeroAsStub: true })
      root.add(pane)
      return pane
    })
    expect(frame).toMatchSnapshot()
  })
})
