/**
 * IV surface demo.
 *
 * Hotkeys:
 *   q       quit
 *   v       toggle heatmap / isometric view
 *   y       cycle strike / moneyness / log-moneyness / delta axis
 *   s       cycle all / call / put side filter
 */

import { TextRenderable, createCliRenderer, RGBA } from "@opentui/core"
import { IvolSurfaceChart, ivSurfaceGradient } from "../src/index.ts"
import {
  IVOL_SIDES,
  IVOL_Y_AXES,
  formatIvolTitle,
  forwardByExpiry,
  syntheticIvolQuotes,
} from "./ivol-surface-demo.ts"

const SPOT = 100
const quotes = syntheticIvolQuotes(SPOT)
const forwards = forwardByExpiry(SPOT)

const renderer = await createCliRenderer({ exitOnCtrlC: true })
const root = renderer.root
root.flexDirection = "column"

const title = new TextRenderable(root.ctx, {
  id: "title",
  width: "100%",
  height: 1,
  content: "",
  fg: RGBA.fromValues(0.82, 0.84, 0.88, 1),
})
root.add(title)

const subtitle = new TextRenderable(root.ctx, {
  id: "subtitle",
  width: "100%",
  height: 1,
  content: "synthetic DEMO product · forward-adjusted moneyness · IV encoded by colour and glyph",
  fg: RGBA.fromValues(0.52, 0.56, 0.64, 1),
})
root.add(subtitle)

const surface = new IvolSurfaceChart(root.ctx, {
  id: "ivolSurface",
  width: "100%",
  flexGrow: 1,
  quotes,
  referencePrice: forwards,
  yAxis: "logMoneyness",
  yOrder: "ascending",
  yLabelWidth: 8,
  min: 0.18,
  max: 0.85,
  theme: {
    palette: ivSurfaceGradient(160),
  },
})
root.add(surface)

const help = new TextRenderable(root.ctx, {
  id: "help",
  width: "100%",
  height: 1,
  content: "q quit · v view · y y-axis · s side",
  fg: RGBA.fromValues(0.50, 0.50, 0.50, 1),
})
root.add(help)

let yAxisIdx = 0
let sideIdx = 0
let mode: "heatmap" | "isometric" = "heatmap"

function refresh(): void {
  const yAxis = IVOL_Y_AXES[yAxisIdx]!
  const side = IVOL_SIDES[sideIdx]!
  surface.setYAxis(yAxis)
  surface.setOptionType(side)
  surface.setMode(mode)
  title.content = formatIvolTitle(yAxis, side, mode)
}

refresh()

renderer.keyInput.on("keypress", (event) => {
  switch (event.name) {
    case "q":
      renderer.destroy()
      process.exit(0)
      return
    case "v":
      mode = mode === "heatmap" ? "isometric" : "heatmap"
      refresh()
      return
    case "y":
      yAxisIdx = (yAxisIdx + 1) % IVOL_Y_AXES.length
      refresh()
      return
    case "s":
      sideIdx = (sideIdx + 1) % IVOL_SIDES.length
      refresh()
      return
  }
})
