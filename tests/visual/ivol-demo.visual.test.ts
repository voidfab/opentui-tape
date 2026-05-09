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
  loadIvolQuotesFile,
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
    expect(frame).toContain("axes")
    expect(frame).not.toContain("skew")
    expect(frame).not.toContain("term")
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

  test("SPX fixture raster composition stays reviewable", async () => {
    const fixture = fixtureIvolSurfaceOptions()
    const frame = await renderToFrame(120, 36, (ctx, root) => {
      root.flexDirection = "column"
      return attachIvolDemo(ctx, root, fixture)
    })

    expect(frame).toContain("ivol-demo-spx.jsonl")
    expect(frame).toContain("spot 5200.00")
    expect(frame).toContain("axes")
    expect(frame).toMatchSnapshot()
  })

  test("SPX fixture raster PNG has reviewable color and text", async () => {
    const fixture = fixtureIvolSurfaceOptions()
    const { renderer, renderOnce } = await createTestRenderer({ width: 120, height: 36 })
    const root = new BoxRenderable(renderer.root.ctx, {
      width: "100%",
      height: "100%",
      flexDirection: "column",
      backgroundColor: RGBA.fromValues(0, 0, 0, 1),
    })
    renderer.root.add(root)
    attachIvolDemo(renderer.root.ctx, root, fixture)

    await renderOnce()
    const png = PNG.sync.read(renderFrameToPng(captureFrame(renderer.currentRenderBuffer), { cellWidth: 4, cellHeight: 8 }))
    renderer.destroy()

    expect(uniqueOpaqueColors(png)).toBeGreaterThan(18)
    expect(nonBlackPixels(png)).toBeGreaterThan(1400)
  })
})

function attachDefaultIvolDemo(ctx: RenderContext, root: BoxRenderable): IvolSurfaceChart {
  return attachIvolDemo(ctx, root, defaultIvolSurfaceOptions())
}

function attachIvolDemo(
  ctx: RenderContext,
  root: BoxRenderable,
  options: {
    title: string
    subtitle: string
    surface: IvolSurfaceChartOptions
  },
): IvolSurfaceChart {
  root.add(new TextRenderable(ctx, {
    width: "100%",
    height: 1,
    content: options.title,
    fg: RGBA.fromValues(0.82, 0.84, 0.88, 1),
  }))
  root.add(new TextRenderable(ctx, {
    width: "100%",
    height: 1,
    content: options.subtitle,
    fg: RGBA.fromValues(0.52, 0.56, 0.64, 1),
  }))
  const surface = new IvolSurfaceChart(ctx, options.surface)
  root.add(surface)
  root.add(new TextRenderable(ctx, {
    width: "100%",
    height: 1,
    content: "q quit · v view · c camera · y y-axis · o side · t theme · [/] sensitivity · l legend on · a axes off · m mesh off · s shot",
    fg: RGBA.fromValues(0.50, 0.50, 0.50, 1),
  }))
  return surface
}

function defaultIvolSurfaceOptions(): { title: string, subtitle: string, surface: IvolSurfaceChartOptions } {
  const sensitivity = 1
  const domain = sensitivityDomain(sensitivity)
  return {
    title: `${formatIvolTitle("strike", null, "raster", "balanced", "native")} · vol · sens ${sensitivity.toFixed(2)}x`,
    subtitle: "synthetic DEMO product · forward-adjusted moneyness · IV encoded by colour and glyph",
    surface: {
      width: "100%",
      flexGrow: 1,
      quotes: syntheticIvolQuotes(100),
      referencePrice: forwardByExpiry(100),
      yAxis: "strike",
      yOrder: "ascending",
      yLabelWidth: 8,
      min: domain.min,
      max: domain.max,
      showColorLegend: true,
      showRasterLabels: false,
      rasterMesh: false,
      mode: "raster",
      rasterCamera: "balanced",
      rasterCellMode: "native",
      theme: { palette: ivSurfaceGradient(160) },
    },
  }
}

function fixtureIvolSurfaceOptions(): { title: string, subtitle: string, surface: IvolSurfaceChartOptions } {
  const sensitivity = 1
  const domain = sensitivityDomain(sensitivity)
  return {
    title: `${formatIvolTitle("moneyness", null, "raster", "balanced", "native")} · vol · sens ${sensitivity.toFixed(2)}x`,
    subtitle: "ivol-demo-spx.jsonl product · spot 5200.00 · forward-adjusted moneyness · IV encoded by colour and glyph",
    surface: {
      width: "100%",
      flexGrow: 1,
      quotes: loadIvolQuotesFile(new URL("../../demos/fixtures/ivol-demo-spx.jsonl", import.meta.url).pathname),
      referencePrice: 5200,
      yAxis: "moneyness",
      yOrder: "ascending",
      yLabelWidth: 8,
      min: domain.min,
      max: domain.max,
      showColorLegend: true,
      showRasterLabels: false,
      rasterMesh: false,
      mode: "raster",
      rasterCamera: "balanced",
      rasterCellMode: "native",
      theme: { palette: ivSurfaceGradient(160) },
    },
  }
}

function uniqueOpaqueColors(png: PNG): number {
  const colors = new Set<string>()
  for (let i = 0; i < png.data.length; i += 4) {
    if (png.data[i + 3] !== 255) continue
    colors.add(`${png.data[i]},${png.data[i + 1]},${png.data[i + 2]}`)
  }
  return colors.size
}

function nonBlackPixels(png: PNG): number {
  let count = 0
  for (let i = 0; i < png.data.length; i += 4) {
    if (png.data[i] !== 0 || png.data[i + 1] !== 0 || png.data[i + 2] !== 0) count++
  }
  return count
}
