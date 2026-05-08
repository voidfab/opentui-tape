import { describe, expect, test } from "bun:test"
import { TextRenderable, RGBA } from "@opentui/core"
import { IvolSurfaceChart, ivSurfaceGradient } from "../../src/index.ts"
import {
  IVOL_BASE_DOMAIN,
  formatIvolTitle,
  forwardByExpiry,
  sensitivityDomain,
  syntheticIvolQuotes,
} from "../../demos/ivol-surface-demo.ts"
import { renderToFrame } from "./helpers.ts"

describe("ivol demo visual", () => {
  test("default raster demo composition stays framed at terminal scale", async () => {
    const sensitivity = 1
    const domain = sensitivityDomain(sensitivity)
    const frame = await renderToFrame(120, 36, (ctx, root) => {
      root.flexDirection = "column"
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
      const surface = new IvolSurfaceChart(ctx, {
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
      })
      root.add(surface)
      root.add(new TextRenderable(ctx, {
        width: "100%",
        height: 1,
        content: "q quit · v view · c camera · y y-axis · s side · t theme · [/] sensitivity · l legend on",
        fg: RGBA.fromValues(0.50, 0.50, 0.50, 1),
      }))
      return surface
    })

    expect(frame).toContain("cam=balanced")
    expect(frame).toContain("IV")
    expect(frame).toContain("skew")
    expect(frame).toContain("term")
    expect(frame).toMatchSnapshot()
  })
})
