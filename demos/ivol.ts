/**
 * IV surface demo.
 *
 * Hotkeys:
 *   q       quit
 *   v       cycle heatmap / raster / isometric view
 *   c       cycle raster camera
 *   x       cycle raster cell encoder
 *   y       cycle strike / moneyness / log-moneyness / delta axis
 *   o       cycle all / call / put side filter
 *   t       cycle heat palette theme
 *   [ / ]   lower / raise heatmap sensitivity
 *   l       toggle color legend layer
 *   a       toggle raster axis labels
 *   m       toggle raster mesh overlay
 *   k       toggle raster contour overlay
 *   s       save current frame as PNG into screenshots/
 *
 * Data:
 *   bun run d:ivol --quotes=quotes.jsonl --spot=5320 --mode=raster --camera=front --raster-cell=sextant --theme=ice --sens=1.35 --raster-mesh
 *   bun run d:ivol quotes.json
 */

import { TextRenderable, createCliRenderer, RGBA } from "@opentui/core"
import { mkdirSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import {
  captureFrame,
  IvolSurfaceChart,
  ivSurfaceGradient,
  renderFrameToPng,
  type IvolRasterCellMode,
  type IvolSurfaceMode,
} from "../src/index.ts"
import {
  IVOL_BASE_DOMAIN,
  IVOL_RASTER_CAMERAS,
  IVOL_RASTER_CELL_MODES,
  IVOL_SENSITIVITY,
  IVOL_SIDES,
  IVOL_Y_AXES,
  IVOL_THEME_NAMES,
  buildIvolScreenshotManifest,
  formatIvolScreenshotName,
  formatIvolTitle,
  ivolScreenshotManifestPath,
  forwardByExpiry,
  loadIvolQuoteSourceFile,
  parseIvolDemoArgs,
  sensitivityDomain,
  syntheticIvolQuotes,
} from "./ivol-surface-demo.ts"

const args = parseIvolDemoArgs(process.argv.slice(2))
const quoteSource = args.quotesPath === null
  ? { quotes: syntheticIvolQuotes(args.spot), spot: args.spot, label: "synthetic DEMO" }
  : loadIvolQuoteSourceFile(args.quotesPath)
const SPOT = args.spotProvided ? args.spot : quoteSource.spot ?? args.spot
const quotes = args.quotesPath === null ? syntheticIvolQuotes(SPOT) : quoteSource.quotes
const forwards = forwardByExpiry(SPOT)
const productLabel = quoteSource.label ?? (args.quotesPath === null ? "synthetic DEMO" : basename(args.quotesPath))
const THEMES = [
  { name: "vol", palette: ivSurfaceGradient(160) },
  { name: "vol-inv", palette: [...ivSurfaceGradient(160)].reverse() },
  {
    name: "ice",
    palette: [
      RGBA.fromValues(0.02, 0.04, 0.12, 1),
      RGBA.fromValues(0.05, 0.25, 0.65, 1),
      RGBA.fromValues(0.00, 0.75, 0.95, 1),
      RGBA.fromValues(0.88, 1.00, 1.00, 1),
    ],
  },
] as const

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
  content: `${productLabel} product · spot ${SPOT.toFixed(2)} · forward-adjusted moneyness · IV encoded by colour and glyph`,
  fg: RGBA.fromValues(0.52, 0.56, 0.64, 1),
})
root.add(subtitle)

const surface = new IvolSurfaceChart(root.ctx, {
  id: "ivolSurface",
  width: "100%",
  flexGrow: 1,
  quotes,
  referencePrice: forwards,
  yAxis: "strike",
  yOrder: "ascending",
  yLabelWidth: 8,
  min: IVOL_BASE_DOMAIN.min,
  max: IVOL_BASE_DOMAIN.max,
  showColorLegend: true,
  showRasterLabels: false,
  rasterMesh: false,
  rasterContours: false,
  rasterContourLevels: 5,
  mode: "raster",
  rasterCamera: "balanced",
  rasterCellMode: "native",
  theme: {
    palette: THEMES[0].palette,
  },
})
root.add(surface)

const help = new TextRenderable(root.ctx, {
  id: "help",
  width: "100%",
  height: 1,
  content: "",
  fg: RGBA.fromValues(0.50, 0.50, 0.50, 1),
})
root.add(help)

let yAxisIdx = 0
let sideIdx = 0
let themeIdx = 0
let sensitivityIdx = 0
let showColorLegend = true
let showRasterLabels = false
let showRasterMesh = false
let showRasterContours = false
let rasterContourLevels = 5
let rasterContourAlpha = 0.58
let rasterViewportFit = true
const MODES: IvolSurfaceMode[] = ["raster", "heatmap", "isometric"]
let modeIdx = 0
let cameraIdx = 0
let rasterCellIdx = 0
let lastScreenshot: string | null = null
if (args.yAxis !== null) yAxisIdx = IVOL_Y_AXES.indexOf(args.yAxis)
if (args.side !== undefined) sideIdx = IVOL_SIDES.indexOf(args.side)
if (args.mode !== null) modeIdx = MODES.indexOf(args.mode)
if (args.camera !== null) cameraIdx = IVOL_RASTER_CAMERAS.indexOf(args.camera)
if (args.rasterCellMode !== null) rasterCellIdx = IVOL_RASTER_CELL_MODES.indexOf(args.rasterCellMode)
if (args.theme !== null) themeIdx = IVOL_THEME_NAMES.indexOf(args.theme)
if (args.sensitivity !== null) sensitivityIdx = nearestIndex(IVOL_SENSITIVITY, args.sensitivity)
if (args.colorLegend !== null) showColorLegend = args.colorLegend
if (args.rasterLabels !== null) showRasterLabels = args.rasterLabels
if (args.rasterMesh !== null) showRasterMesh = args.rasterMesh
if (args.rasterContours !== null) showRasterContours = args.rasterContours
if (args.rasterContourLevels !== null) rasterContourLevels = args.rasterContourLevels
if (args.rasterContourAlpha !== null) rasterContourAlpha = args.rasterContourAlpha
if (args.rasterViewportFit !== null) rasterViewportFit = args.rasterViewportFit

function refresh(): void {
  const yAxis = IVOL_Y_AXES[yAxisIdx]!
  const side = IVOL_SIDES[sideIdx]!
  const theme = THEMES[themeIdx]!
  const sensitivity = IVOL_SENSITIVITY[sensitivityIdx]!
  const camera = IVOL_RASTER_CAMERAS[cameraIdx]!
  const rasterCellMode = IVOL_RASTER_CELL_MODES[rasterCellIdx]!
  const domain = sensitivityDomain(sensitivity)
  surface.setYAxis(yAxis)
  surface.setOptionType(side)
  const mode = MODES[modeIdx]!
  surface.setMode(mode)
  surface.setRasterCamera(camera)
  surface.setRasterCellMode(rasterCellMode)
  surface.setTheme({ palette: theme.palette })
  surface.setDomain(domain.min, domain.max)
  surface.setShowColorLegend(showColorLegend)
  surface.setShowRasterLabels(showRasterLabels)
  surface.setRasterMesh(showRasterMesh)
  surface.setRasterContours(showRasterContours)
  surface.setRasterContourLevels(rasterContourLevels)
  surface.setRasterContourAlpha(rasterContourAlpha)
  surface.setRasterViewportFit(rasterViewportFit)
  title.content = `${formatIvolTitle(yAxis, side, mode, camera, rasterCellMode)} · ${theme.name} · sens ${sensitivity.toFixed(2)}x`
  help.content = `q quit · v view · c camera · x cell · y y-axis · o side · t theme · [/] sensitivity · l legend ${showColorLegend ? "on" : "off"} · a axes ${showRasterLabels ? "on" : "off"} · m mesh ${showRasterMesh ? "on" : "off"} · k contours ${showRasterContours ? "on" : "off"}:${rasterContourLevels}/${rasterContourAlpha.toFixed(2)} · f fit ${rasterViewportFit ? "on" : "off"} · s shot${lastScreenshot === null ? "" : ` ${lastScreenshot}`}`
}

refresh()

renderer.keyInput.on("keypress", (event) => {
  switch (event.name) {
    case "q":
      renderer.destroy()
      process.exit(0)
      return
    case "v":
      modeIdx = (modeIdx + 1) % MODES.length
      refresh()
      return
    case "c":
      cameraIdx = (cameraIdx + 1) % IVOL_RASTER_CAMERAS.length
      refresh()
      return
    case "x":
      rasterCellIdx = (rasterCellIdx + 1) % IVOL_RASTER_CELL_MODES.length
      refresh()
      return
    case "y":
      yAxisIdx = (yAxisIdx + 1) % IVOL_Y_AXES.length
      refresh()
      return
    case "o":
      sideIdx = (sideIdx + 1) % IVOL_SIDES.length
      refresh()
      return
    case "t":
      themeIdx = (themeIdx + 1) % THEMES.length
      refresh()
      return
    case "[":
      sensitivityIdx = Math.max(0, sensitivityIdx - 1)
      refresh()
      return
    case "]":
      sensitivityIdx = Math.min(IVOL_SENSITIVITY.length - 1, sensitivityIdx + 1)
      refresh()
      return
    case "l":
      showColorLegend = !showColorLegend
      refresh()
      return
    case "a":
      showRasterLabels = !showRasterLabels
      refresh()
      return
    case "m":
      showRasterMesh = !showRasterMesh
      refresh()
      return
    case "k":
      showRasterContours = !showRasterContours
      refresh()
      return
    case "f":
      rasterViewportFit = !rasterViewportFit
      refresh()
      return
    case "s":
      saveScreenshot()
      refresh()
      return
  }
})

function saveScreenshot(): void {
  const mode = MODES[modeIdx]!
  const theme = THEMES[themeIdx]!
  const yAxis = IVOL_Y_AXES[yAxisIdx]!
  const side = IVOL_SIDES[sideIdx]!
  const sensitivity = IVOL_SENSITIVITY[sensitivityIdx]!
  const camera = IVOL_RASTER_CAMERAS[cameraIdx]!
  const rasterCellMode: IvolRasterCellMode = IVOL_RASTER_CELL_MODES[rasterCellIdx]!
  const dir = process.env["TAPE_SCREENSHOT_DIR"] ?? "screenshots"
  mkdirSync(dir, { recursive: true })
  const createdAt = new Date().toISOString()
  const filename = formatIvolScreenshotName(mode, theme.name, createdAt, rasterCellMode)
  const path = join(dir, filename)
  const frame = captureFrame(renderer.currentRenderBuffer)
  const png = renderFrameToPng(frame, { cellWidth: 8, cellHeight: 16 })
  writeFileSync(path, png)
  writeFileSync(ivolScreenshotManifestPath(path), `${JSON.stringify(buildIvolScreenshotManifest({
    createdAt,
    pngPath: path,
    source: args.quotesPath ?? "synthetic",
    spot: SPOT,
    mode,
    camera,
    rasterCellMode,
    yAxis,
    side,
    theme: theme.name,
    sensitivity,
    colorLegend: showColorLegend,
    rasterLabels: showRasterLabels,
    rasterMesh: showRasterMesh,
    rasterContours: showRasterContours,
    rasterContourLevels,
    rasterContourAlpha,
    rasterViewportFit,
  }), null, 2)}\n`)
  lastScreenshot = filename
}

function nearestIndex(values: ReadonlyArray<number>, value: number): number {
  let bestIdx = 0
  let bestDistance = Infinity
  for (let i = 0; i < values.length; i++) {
    const distance = Math.abs(values[i]! - value)
    if (distance < bestDistance) {
      bestDistance = distance
      bestIdx = i
    }
  }
  return bestIdx
}
