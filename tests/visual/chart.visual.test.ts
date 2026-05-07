import { test, expect, describe } from "bun:test"
import { Chart } from "../../src/renderables/Chart.ts"
import type { OHLC } from "../../src/types.ts"
import { renderToFrame } from "./helpers.ts"

const ONE_MIN = 60_000
const T0 = Date.UTC(2026, 0, 1, 9, 30)

function bars(count: number, opts: { volume?: boolean; vary?: boolean } = {}): OHLC[] {
  const out: OHLC[] = []
  let price = 100
  for (let i = 0; i < count; i++) {
    const open = price
    const drift = opts.vary === false ? 0.2 : (i % 3 === 0 ? -0.4 : 0.5)
    const close = price + drift
    out.push({
      ts: T0 + i * ONE_MIN,
      open,
      high: Math.max(open, close) + 0.2,
      low: Math.min(open, close) - 0.2,
      close,
      ...(opts.volume === false ? {} : { volume: 100 + (i % 5) * 30 }),
    })
    price = close
  }
  return out
}

describe("Chart — composite silhouette", () => {
  test("default layout renders InfoBar + Y-axis + candle + volume + X-axis", async () => {
    const frame = await renderToFrame(60, 18, (ctx, root) => {
      const chart = new Chart(ctx, {
        width: 60,
        height: 18,
        symbol: "DEMO",
        bars: bars(40),
        barInterval: ONE_MIN,
        xAxisLocale: "en-GB",
      })
      root.add(chart)
      return chart
    })
    expect(frame).toMatchSnapshot()
  })

  test("hide all chrome leaves only the candle body", async () => {
    const frame = await renderToFrame(40, 12, (ctx, root) => {
      const chart = new Chart(ctx, {
        width: 40,
        height: 12,
        bars: bars(20, { volume: false }),
        barInterval: ONE_MIN,
        showInfoBar: false,
        showAnnotation: false,
        showYAxis: false,
        showXAxis: false,
        showVolume: false,
      })
      root.add(chart)
      return chart
    })
    expect(frame).toMatchSnapshot()
  })

  test("InfoBar + Y-axis only (annotations and volume hidden)", async () => {
    const frame = await renderToFrame(50, 12, (ctx, root) => {
      const chart = new Chart(ctx, {
        width: 50,
        height: 12,
        symbol: "BTC",
        bars: bars(30),
        barInterval: ONE_MIN,
        showAnnotation: false,
        showVolume: false,
        showXAxis: false,
        xAxisLocale: "en-GB",
      })
      root.add(chart)
      return chart
    })
    expect(frame).toMatchSnapshot()
  })
})

describe("Chart — wiring", () => {
  test("setBars updates all sub-renderables", async () => {
    const frame = await renderToFrame(50, 14, (ctx, root) => {
      const chart = new Chart(ctx, {
        width: 50,
        height: 14,
        symbol: "T",
        bars: bars(5),
        barInterval: ONE_MIN,
        xAxisLocale: "en-GB",
      })
      root.add(chart)
      chart.setBars(bars(40))
      return chart
    })
    expect(frame).toMatchSnapshot()
  })

  test("onTick rolls bars via the candle and propagates to peers", async () => {
    const frame = await renderToFrame(50, 14, (ctx, root) => {
      const chart = new Chart(ctx, {
        width: 50,
        height: 14,
        symbol: "T",
        bars: bars(20),
        barInterval: ONE_MIN,
        xAxisLocale: "en-GB",
      })
      root.add(chart)
      chart.onTick({ symbol: "T", ts: T0 + 25 * ONE_MIN, price: 105.5, size: 50 })
      return chart
    })
    expect(frame).toMatchSnapshot()
  })

  test("custom yAxisWidth shifts the chart geometry", async () => {
    const frame = await renderToFrame(50, 14, (ctx, root) => {
      const chart = new Chart(ctx, {
        width: 50,
        height: 14,
        bars: bars(30),
        barInterval: ONE_MIN,
        yAxisWidth: 5,
        showInfoBar: false,
        showAnnotation: false,
        xAxisLocale: "en-GB",
      })
      root.add(chart)
      return chart
    })
    expect(frame).toMatchSnapshot()
  })
})

describe("Chart — sub-renderable accessors", () => {
  test("returns null for hidden sub-renderables", async () => {
    let chart: Chart | null = null
    await renderToFrame(40, 10, (ctx, root) => {
      chart = new Chart(ctx, {
        width: 40,
        height: 10,
        bars: bars(5, { volume: false }),
        showInfoBar: false,
        showAnnotation: false,
        showYAxis: false,
        showXAxis: false,
        showVolume: false,
      })
      root.add(chart)
      return chart
    })
    expect(chart!.infoBar).toBeNull()
    expect(chart!.annotation).toBeNull()
    expect(chart!.yAxis).toBeNull()
    expect(chart!.xAxis).toBeNull()
    expect(chart!.volume).toBeNull()
    expect(chart!.candle).toBeDefined()
  })

  test("exposes sub-renderables when shown", async () => {
    let chart: Chart | null = null
    await renderToFrame(50, 14, (ctx, root) => {
      chart = new Chart(ctx, {
        width: 50,
        height: 14,
        symbol: "X",
        bars: bars(10),
      })
      root.add(chart)
      return chart
    })
    expect(chart!.infoBar).not.toBeNull()
    expect(chart!.annotation).not.toBeNull()
    expect(chart!.yAxis).not.toBeNull()
    expect(chart!.xAxis).not.toBeNull()
    expect(chart!.volume).not.toBeNull()
  })
})
