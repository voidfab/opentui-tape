import { describe, expect, test } from "bun:test"
import { BoxRenderable, TextRenderable, RGBA, type RenderContext } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import { PNG } from "pngjs"
import {
  captureFrame,
  IvolSurfaceChart,
  ivSurfaceGradient,
  renderFrameToPng,
  type IvolSurfaceChartOptions,
} from "../../src/index.ts"
import {
  formatIvolTitle,
  forwardByExpiry,
  sensitivityDomain,
  syntheticIvolQuotes,
} from "../../demos/ivol-surface-demo.ts"
import { renderToFrame } from "./helpers.ts"

describe("ivol demo visual", () => {
  test("default raster demo composition stays framed at terminal scale", async () => {
    const frame = await renderToFrame(120, 36, (ctx, root) => {
      root.flexDirection = "column"
      return attachDefaultIvolDemo(ctx, root)
    })

    expect(frame).toContain("cam=balanced")
    expect(frame).toContain("IV")
    expect(frame).toContain("skew")
    expect(frame).toContain("term")
    expect(frame).toMatchSnapshot()
  })

  test("default raster demo can be reviewed as a color PNG", async () => {
    const { renderer, renderOnce } = await createTestRenderer({ width: 120, height: 36 })
    const root = new BoxRenderable(renderer.root.ctx, {
      width: "100%",
      height: "100%",
      flexDirection: "column",
      backgroundColor: RGBA.fromValues(0, 0, 0, 1),
    })
    renderer.root.add(root)
    attachDefaultIvolDemo(renderer.root.ctx, root)

    await renderOnce()
    const frame = captureFrame(renderer.currentRenderBuffer)
    const png = renderFrameToPng(frame, { cellWidth: 4, cellHeight: 8 })
    const decoded = PNG.sync.read(png)
    renderer.destroy()

    expect(decoded.width).toBe(480)
    expect(decoded.height).toBe(288)
    expect(uniqueOpaqueColors(decoded)).toBeGreaterThan(24)
  })
})

function attachDefaultIvolDemo(ctx: RenderContext, root: BoxRenderable): IvolSurfaceChart {
  const sensitivity = 1
  const domain = sensitivityDomain(sensitivity)
  root.add(new TextRenderable(ctx, {
    width: "100%",
    height: 1,
    content: `${formatIvolTitle("logMoneyness", null, "raster", "balanced")} · vol · sens ${sensitivity.toFixed(2)}x`,
    fg: RGBA.fromValues(0.82, 0.84, 0.88, 1),
  }))
  root.add(new TextRenderable(ctx, {
    width: "100%",
    height: 1,
    content: "synthetic DEMO product · forward-adjusted moneyness · IV encoded by colour and glyph",
    fg: RGBA.fromValues(0.52, 0.56, 0.64, 1),
  }))
  const surfaceOptions: IvolSurfaceChartOptions = {
    width: "100%",
    flexGrow: 1,
    quotes: syntheticIvolQuotes(100),
    referencePrice: forwardByExpiry(100),
    yAxis: "logMoneyness",
    yOrder: "ascending",
    yLabelWidth: 8,
    min: domain.min,
    max: domain.max,
    showColorLegend: true,
    mode: "raster",
    rasterCamera: "balanced",
    theme: { palette: ivSurfaceGradient(160) },
  }
  const surface = new IvolSurfaceChart(ctx, surfaceOptions)
  root.add(surface)
  root.add(new TextRenderable(ctx, {
    width: "100%",
    height: 1,
    content: "q quit · v view · c camera · y y-axis · s side · t theme · [/] sensitivity · l legend on",
    fg: RGBA.fromValues(0.50, 0.50, 0.50, 1),
  }))
  return surface
}

function uniqueOpaqueColors(png: PNG): number {
  const colors = new Set<string>()
  for (let i = 0; i < png.data.length; i += 4) {
    if (png.data[i + 3] !== 255) continue
    colors.add(`${png.data[i]},${png.data[i + 1]},${png.data[i + 2]}`)
  }
  return colors.size
}
