import { BoxRenderable, TextRenderable, RGBA } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import {
  captureFrame,
  buildIvolSurface,
  IvolSurfaceChart,
  ivolSurfaceRasterProjectionBounds,
  ivSurfaceGradient,
  renderFrameToPng,
  type IvolRasterCamera,
  type IvolRasterCellMode,
} from "../src/index.ts"
import {
  IVOL_RASTER_CAMERAS,
  IVOL_RASTER_CELL_MODES,
  IVOL_THEME_NAMES,
  formatIvolTitle,
  forwardByExpiry,
  loadIvolQuoteSourceFile,
  sensitivityDomain,
  syntheticIvolQuotes,
  type IvolThemeName,
} from "../demos/ivol-surface-demo.ts"

const OUT_DIR = process.env["TAPE_IVOL_SNAPSHOT_DIR"] ?? "screenshots/ivol-raster-review"
const WIDTH = Number(process.env["TAPE_IVOL_SNAPSHOT_WIDTH"] ?? 140)
const HEIGHT = Number(process.env["TAPE_IVOL_SNAPSHOT_HEIGHT"] ?? 40)
const CELL_WIDTH = Number(process.env["TAPE_IVOL_CELL_WIDTH"] ?? 6)
const CELL_HEIGHT = Number(process.env["TAPE_IVOL_CELL_HEIGHT"] ?? 12)
const CAMERA = envChoice("TAPE_IVOL_CAMERA", IVOL_RASTER_CAMERAS, "balanced")
const CAMERAS = envCameraList()
const THEME = envChoice("TAPE_IVOL_THEME", IVOL_THEME_NAMES, "vol")
const QUOTES_PATH = process.env["TAPE_IVOL_QUOTES"]?.trim() ?? ""
const SENSITIVITY = envPositiveNumber("TAPE_IVOL_SENSITIVITY", 1)
const SHOW_COLOR_LEGEND = envBool("TAPE_IVOL_LEGEND", true)
const SHOW_RASTER_LABELS = envBool("TAPE_IVOL_RASTER_LABELS", false)
const SHOW_RASTER_MESH = envBool("TAPE_IVOL_RASTER_MESH", false)
const SHOW_RASTER_CONTOURS = envBool("TAPE_IVOL_RASTER_CONTOURS", false)
const RASTER_CONTOUR_LEVELS = envPositiveInt("TAPE_IVOL_RASTER_CONTOUR_LEVELS", 5)
const RASTER_CONTOUR_ALPHA = envUnitNumber("TAPE_IVOL_RASTER_CONTOUR_ALPHA", 0.58)
const RASTER_VIEWPORT_FIT = envBool("TAPE_IVOL_RASTER_FIT", true)

mkdirSync(OUT_DIR, { recursive: true })

const quoteSource = QUOTES_PATH.length === 0
  ? { quotes: syntheticIvolQuotes(100), spot: 100, label: "synthetic DEMO" }
  : loadIvolQuoteSourceFile(QUOTES_PATH)
const referenceSpot = quoteSource.spot ?? 100
const referencePrice = forwardByExpiry(referenceSpot)

interface ProjectionFitSummary {
  readonly minX: number
  readonly maxX: number
  readonly minY: number
  readonly maxY: number
  readonly finitePoints: number
  readonly clippedPoints: number
  readonly clipped: boolean
}

const manifest: {
  kind: "ivol-raster-review"
  version: 1
  createdAt: string
  width: number
  height: number
  cellWidth: number
  cellHeight: number
  camera: IvolRasterCamera
  cameras: IvolRasterCamera[]
  theme: IvolThemeName
  sensitivity: number
  colorLegend: boolean
  rasterLabels: boolean
  rasterMesh: boolean
  rasterContours: boolean
  rasterContourLevels: number
  rasterContourAlpha: number
  rasterViewportFit: boolean
  quoteSource: string
  productLabel: string
  nativeReview: Array<{ camera: IvolRasterCamera, path: string, projectionFit: ProjectionFitSummary | null }>
  outputs: Array<{
    camera: IvolRasterCamera
    rasterCellMode: IvolRasterCellMode
    path: string
    review: boolean
    projectionFit: ProjectionFitSummary | null
  }>
} = {
  kind: "ivol-raster-review",
  version: 1,
  createdAt: new Date().toISOString(),
  width: WIDTH,
  height: HEIGHT,
  cellWidth: CELL_WIDTH,
  cellHeight: CELL_HEIGHT,
  camera: CAMERA,
  cameras: [...CAMERAS],
  theme: THEME,
  sensitivity: SENSITIVITY,
  colorLegend: SHOW_COLOR_LEGEND,
  rasterLabels: SHOW_RASTER_LABELS,
  rasterMesh: SHOW_RASTER_MESH,
  rasterContours: SHOW_RASTER_CONTOURS,
  rasterContourLevels: RASTER_CONTOUR_LEVELS,
  rasterContourAlpha: RASTER_CONTOUR_ALPHA,
  rasterViewportFit: RASTER_VIEWPORT_FIT,
  quoteSource: QUOTES_PATH.length === 0 ? "synthetic" : QUOTES_PATH,
  productLabel: quoteSource.label ?? (QUOTES_PATH.length === 0 ? "synthetic DEMO" : QUOTES_PATH),
  nativeReview: [],
  outputs: [],
}

for (const camera of CAMERAS) {
  const projectionFit = projectionFitForCamera(camera)
  for (const mode of IVOL_RASTER_CELL_MODES) {
    const path = await writeRasterSnapshot(camera, mode)
    const review = mode === "native"
    if (review) manifest.nativeReview.push({ camera, path, projectionFit })
    manifest.outputs.push({ camera, rasterCellMode: mode, path, review, projectionFit })
    console.log(path)
  }
}
const manifestPath = join(OUT_DIR, "manifest.ivol-raster.json")
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(manifestPath)

async function writeRasterSnapshot(camera: IvolRasterCamera, rasterCellMode: IvolRasterCellMode): Promise<string> {
  const { renderer, renderOnce } = await createTestRenderer({ width: WIDTH, height: HEIGHT })
  try {
    const root = new BoxRenderable(renderer.root.ctx, {
      width: "100%",
      height: "100%",
      flexDirection: "column",
      backgroundColor: RGBA.fromValues(0, 0, 0, 1),
    })
    renderer.root.add(root)

    const domain = sensitivityDomain(SENSITIVITY)
    root.add(new TextRenderable(root.ctx, {
      width: "100%",
      height: 1,
      content: `${formatIvolTitle("strike", null, "raster", camera, rasterCellMode)} · ${THEME} · sens ${SENSITIVITY.toFixed(2)}x`,
      fg: RGBA.fromValues(0.82, 0.84, 0.88, 1),
    }))
    root.add(new TextRenderable(root.ctx, {
      width: "100%",
      height: 1,
      content: `${manifest.productLabel} · strike axis · ${camera} camera · generated by bun run snap:ivol`,
      fg: RGBA.fromValues(0.52, 0.56, 0.64, 1),
    }))
    root.add(new IvolSurfaceChart(root.ctx, {
      width: "100%",
      flexGrow: 1,
      quotes: quoteSource.quotes,
      referencePrice,
      yAxis: "strike",
      yOrder: "ascending",
      mode: "raster",
      rasterCamera: camera,
      rasterCellMode,
      yLabelWidth: 8,
      min: domain.min,
      max: domain.max,
      showColorLegend: SHOW_COLOR_LEGEND,
      showRasterLabels: SHOW_RASTER_LABELS,
      rasterMesh: SHOW_RASTER_MESH,
      rasterContours: SHOW_RASTER_CONTOURS,
      rasterContourLevels: RASTER_CONTOUR_LEVELS,
      rasterContourAlpha: RASTER_CONTOUR_ALPHA,
      rasterViewportFit: RASTER_VIEWPORT_FIT,
      theme: { palette: paletteForTheme(THEME) },
    }))
    root.add(new TextRenderable(root.ctx, {
      width: "100%",
      height: 1,
      content: `mode=${rasterCellMode} · ${WIDTH}x${HEIGHT} cells · ${CELL_WIDTH}x${CELL_HEIGHT} px/cell`,
      fg: RGBA.fromValues(0.50, 0.50, 0.50, 1),
    }))

    await renderOnce()
    const frame = captureFrame(renderer.currentRenderBuffer)
    const png = renderFrameToPng(frame, { cellWidth: CELL_WIDTH, cellHeight: CELL_HEIGHT })
    const cameraTag = CAMERAS.length > 1 ? `${camera}-` : ""
    const path = join(OUT_DIR, `ivol-raster-${cameraTag}${rasterCellMode}.png`)
    writeFileSync(path, png)
    return path
  } finally {
    renderer.destroy()
  }
}

function projectionFitForCamera(camera: IvolRasterCamera): ProjectionFitSummary | null {
  const domain = sensitivityDomain(SENSITIVITY)
  const surface = buildIvolSurface(quoteSource.quotes, {
    referencePrice,
    yAxis: "strike",
    yOrder: "ascending",
  })
  return ivolSurfaceRasterProjectionBounds(surface, {
    pixelWidth: WIDTH * CELL_WIDTH,
    pixelHeight: Math.max(1, HEIGHT - 3) * CELL_HEIGHT,
    camera,
    min: domain.min,
    max: domain.max,
  })
}

function paletteForTheme(theme: IvolThemeName): RGBA[] {
  switch (theme) {
    case "vol":
      return ivSurfaceGradient(160)
    case "vol-inv":
      return [...ivSurfaceGradient(160)].reverse()
    case "ice":
      return [
        RGBA.fromValues(0.02, 0.04, 0.12, 1),
        RGBA.fromValues(0.05, 0.25, 0.65, 1),
        RGBA.fromValues(0.00, 0.75, 0.95, 1),
        RGBA.fromValues(0.88, 1.00, 1.00, 1),
      ]
  }
}

function envChoice<const T extends string>(name: string, choices: ReadonlyArray<T>, fallback: T): T {
  const raw = process.env[name]
  if (raw === undefined || raw.length === 0) return fallback
  if ((choices as ReadonlyArray<string>).includes(raw)) return raw as T
  throw new Error(`invalid ${name}=${raw}; expected ${choices.join("|")}`)
}

function envCameraList(): IvolRasterCamera[] {
  const raw = process.env["TAPE_IVOL_CAMERAS"]
  if (raw === undefined || raw.length === 0) return [CAMERA]
  if (raw === "all") return [...IVOL_RASTER_CAMERAS]
  const cameras = raw.split(",").map(part => part.trim()).filter(part => part.length > 0)
  if (cameras.length === 0) return [CAMERA]
  for (const camera of cameras) {
    if (!(IVOL_RASTER_CAMERAS as ReadonlyArray<string>).includes(camera))
      throw new Error(`invalid TAPE_IVOL_CAMERAS=${raw}; expected ${IVOL_RASTER_CAMERAS.join("|")}|all`)
  }
  return [...new Set(cameras)] as IvolRasterCamera[]
}

function envPositiveNumber(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw.length === 0) return fallback
  const parsed = Number(raw)
  if (Number.isFinite(parsed) && parsed > 0) return parsed
  throw new Error(`invalid ${name}=${raw}; expected a positive number`)
}

function envPositiveInt(name: string, fallback: number): number {
  return Math.floor(envPositiveNumber(name, fallback))
}

function envUnitNumber(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw.length === 0) return fallback
  const parsed = Number(raw)
  if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) return parsed
  throw new Error(`invalid ${name}=${raw}; expected 0..1`)
}

function envBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name]
  if (raw === undefined || raw.length === 0) return fallback
  if (raw === "1" || raw === "true" || raw === "yes" || raw === "on") return true
  if (raw === "0" || raw === "false" || raw === "no" || raw === "off") return false
  throw new Error(`invalid ${name}=${raw}; expected true|false`)
}
