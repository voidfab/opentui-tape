import type { RGBA } from "@opentui/core"
import type { HeatmapTheme } from "./heatmap.ts"
import type { CellOp, Rect } from "../types.ts"
import { InvalidRectError } from "../errors.ts"
import type { OptionExpiry, OptionQuote, OptionType, StrikeOrder } from "./options.ts"

export type IvolYAxis = "strike" | "moneyness" | "logMoneyness" | "delta"
export type IvolXAxis = "expiry" | "dte"
export type IvolReferencePrice =
  | number
  | Readonly<Record<string, number>>
  | ReadonlyMap<string, number>
  | ((expiry: OptionExpiry) => number | null | undefined)

export interface IvolSurfaceOptions {
  /** Optional contract-side filter. Pass null/omit to aggregate both sides. */
  readonly optionType?: OptionType | null
  /** Y-axis transform. Default "strike". */
  readonly yAxis?: IvolYAxis
  /** X-axis projection. Default "expiry"; "dte" sorts numeric days to expiry. */
  readonly xAxis?: IvolXAxis
  /** Spot/forward reference used by moneyness transforms. Defaults to 1. */
  readonly referencePrice?: IvolReferencePrice
  /** Explicit expiry columns. If omitted, expiries are sorted ascending. */
  readonly expiries?: ReadonlyArray<OptionExpiry>
  /** Explicit y-axis values. If omitted, derived from quotes. */
  readonly yValues?: ReadonlyArray<number>
  /** Row order for auto-derived y values. Default "descending". */
  readonly yOrder?: StrikeOrder
  /** Decimals used to bucket transformed y values. Default depends on yAxis. */
  readonly yPrecision?: number
}

export interface IvolSurface {
  readonly values: number[]
  readonly columns: number
  readonly rows: number
  readonly expiries: OptionExpiry[]
  readonly xValues: number[]
  readonly yValues: number[]
  readonly yAxis: IvolYAxis
  readonly xAxis: IvolXAxis
  readonly min: number | null
  readonly max: number | null
}

export interface IvolSurfaceIsoOptions {
  readonly min?: number
  readonly max?: number
  readonly sampleColumns?: number
  readonly sampleRows?: number
}

export interface IvolSurfaceRasterOptions extends IvolSurfaceIsoOptions {
  readonly pixelWidth: number
  readonly pixelHeight: number
  readonly camera?: IvolRasterCamera
  readonly mesh?: boolean
  readonly contours?: boolean
  readonly contourLevels?: number
  readonly contourColor?: RGBA
  readonly contourAlpha?: number
  readonly viewportFit?: boolean
  readonly viewportFitPadding?: number
}

export type IvolRasterCamera = "balanced" | "front" | "steep"

export interface IvolSurfaceRasterProjectionBounds {
  readonly minX: number
  readonly maxX: number
  readonly minY: number
  readonly maxY: number
  readonly finitePoints: number
  readonly clippedPoints: number
  readonly clipped: boolean
}

const ISO_CHARS = [".", ".", "·", "•", "•"] as const
const FULL: CellOp["sv"] = [1, 1, 1, 1, 1, 1]

export function buildIvolSurface(
  quotes: ReadonlyArray<OptionQuote>,
  options: IvolSurfaceOptions = {},
): IvolSurface {
  const yAxis = options.yAxis ?? "strike"
  const xAxis = options.xAxis ?? "expiry"
  const expiries = options.expiries ? uniqueExpiries(options.expiries) : deriveExpiries(quotes, xAxis)
  const yPrecision = clampInt(options.yPrecision ?? defaultYPrecision(yAxis), 0, 8)
  const yValues = options.yValues
    ? uniqueFiniteRounded(options.yValues, yPrecision)
    : deriveYValues(quotes, { ...options, yAxis, yPrecision })

  const columns = expiries.length
  const rows = yValues.length
  const values = new Array<number>(columns * rows).fill(Number.NaN)
  const xValues = expiries.map(expiry => xValueForExpiry(expiry, xAxis))
  if (columns === 0 || rows === 0) {
    return { values, columns, rows, expiries, xValues, yValues, yAxis, xAxis, min: null, max: null }
  }

  const expiryIndex = new Map(expiries.map((expiry, i) => [expiryKey(expiry), i]))
  const yIndex = new Map(yValues.map((value, i) => [roundedKey(value, yPrecision), i]))
  const sums = new Array<number>(columns * rows).fill(0)
  const counts = new Array<number>(columns * rows).fill(0)

  for (const quote of quotes) {
    if (options.optionType !== undefined && options.optionType !== null && quote.type !== options.optionType)
      continue

    const iv = finiteValue(quote.iv)
    if (iv === null) continue

    const col = expiryIndex.get(expiryKey(quote.expiry))
    if (col === undefined) continue

    const yValue = transformedYValue(quote, yAxis, options.referencePrice)
    if (yValue === null) continue

    const row = yIndex.get(roundedKey(roundTo(yValue, yPrecision), yPrecision))
    if (row === undefined) continue

    const idx = row * columns + col
    sums[idx]! += iv
    counts[idx]!++
  }

  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < values.length; i++) {
    const count = counts[i]!
    if (count === 0) continue
    const value = sums[i]! / count
    values[i] = value
    if (value < min) min = value
    if (value > max) max = value
  }

  return {
    values,
    columns,
    rows,
    expiries,
    xValues,
    yValues,
    yAxis,
    xAxis,
    min: min === Infinity ? null : min,
    max: max === -Infinity ? null : max,
  }
}

export function* ivolSurfaceIsoCells(
  surface: IvolSurface,
  rect: Rect,
  theme: HeatmapTheme,
  opts: IvolSurfaceIsoOptions = {},
): Generator<CellOp, void, undefined> {
  if (rect.width <= 0 || rect.height <= 0)
    throw new InvalidRectError(`rect dims must be positive, got ${rect.width}x${rect.height}`)
  if (surface.columns <= 0 || surface.rows <= 0 || surface.values.length === 0) return

  const bounds = resolveIvolBounds(surface, opts)
  if (bounds === null) return
  const [min, max] = bounds
  const palette = theme.palette.length > 0 ? theme.palette : [theme.bg]
  const zBuffer = new Array<number>(rect.width * rect.height).fill(-Infinity)
  const ops = new Array<CellOp | null>(rect.width * rect.height).fill(null)
  const sampleColumns = Math.max(
    surface.columns,
    Math.floor(opts.sampleColumns ?? Math.min(rect.width * 2, Math.max(28, surface.columns * 12))),
  )
  const sampleRows = Math.max(
    surface.rows,
    Math.floor(opts.sampleRows ?? Math.min(rect.height * 2, Math.max(14, surface.rows * 5))),
  )

  for (let row = 0; row < sampleRows; row++) {
    const ny = sampleRows <= 1 ? 0.5 : row / (sampleRows - 1)
    for (let col = 0; col < sampleColumns; col++) {
      const nx = sampleColumns <= 1 ? 0.5 : col / (sampleColumns - 1)
      const value = sampleSurfaceValue(surface, nx, ny)
      if (value === null) continue
      const nz = normalize(value, min, max)
      const [px, py] = projectIso(nx, ny, nz, rect.width, rect.height)
      const idx = py * rect.width + px
      const depth = nx + ny + nz * 0.5
      if (depth < zBuffer[idx]!) continue

      const charIdx = paletteIndex(nz, ISO_CHARS.length)
      zBuffer[idx] = depth
      ops[idx] = {
        x: rect.x + px,
        y: rect.y + py,
        sv: FULL,
        fg: palette[paletteIndex(nz, palette.length)]!,
        bg: theme.bg,
        cp: ISO_CHARS[charIdx]!.codePointAt(0)!,
      }
    }
  }

  for (const op of ops) {
    if (op !== null) yield op
  }
}

export function ivolSurfaceRasterPixels(
  surface: IvolSurface,
  theme: HeatmapTheme,
  opts: IvolSurfaceRasterOptions,
): Uint8Array {
  const width = Math.max(0, Math.floor(opts.pixelWidth))
  const height = Math.max(0, Math.floor(opts.pixelHeight))
  const pixels = new Uint8Array(width * height * 4)
  fillPixels(pixels, theme.bg)
  if (width <= 0 || height <= 0 || surface.columns <= 0 || surface.rows <= 0) return pixels

  const bounds = resolveIvolBounds(surface, opts)
  if (bounds === null) return pixels
  const [min, max] = bounds
  const palette = theme.palette.length > 0 ? theme.palette : [theme.bg]
  const sampleColumns = Math.max(surface.columns, Math.floor(opts.sampleColumns ?? Math.max(48, width * 0.9)))
  const sampleRows = Math.max(surface.rows, Math.floor(opts.sampleRows ?? Math.max(28, height * 0.75)))
  const mesh = opts.mesh ?? true
  const contours = opts.contours ?? false
  const contourLevels = clampInt(opts.contourLevels ?? 5, 2, 16)
  const contourColor = opts.contourColor === undefined ? { r: 74, g: 82, b: 96, a: 255 } : rgbaBytes(opts.contourColor)
  const contourAlpha = clamp01(opts.contourAlpha ?? 0.58)
  const transform = opts.viewportFit === true
    ? rasterProjectionTransform(surface, min, max, width, height, opts.camera ?? "balanced", sampleColumns, sampleRows, opts.viewportFitPadding)
    : null
  const zBuffer = new Float32Array(width * height)
  zBuffer.fill(-Infinity)

  drawRasterFrame(pixels, width, height, theme, opts.camera ?? "balanced", transform)

  let prevRow: RasterPoint[] = []
  const meshRows: RasterPoint[][] = []
  for (let row = 0; row < sampleRows; row++) {
    const ny = sampleRows <= 1 ? 0.5 : row / (sampleRows - 1)
    const currentRow: RasterPoint[] = []
    let prev: RasterPoint | null = null

    for (let col = 0; col < sampleColumns; col++) {
      const nx = sampleColumns <= 1 ? 0.5 : col / (sampleColumns - 1)
      const value = sampleSurfaceValue(surface, nx, ny)
      if (value === null) {
        currentRow.push(nullPoint())
        prev = null
        continue
      }

      const nz = normalize(value, min, max)
      const point = projectRaster(nx, ny, nz, width, height, opts.camera ?? "balanced", transform)
      point.depth = nx + ny + nz * 0.7
      point.norm = nz
      point.color = interpolatePalette(palette, nz)
      currentRow.push(point)

      const left = prev
      const above = prevRow[col]
      const aboveLeft = col > 0 ? prevRow[col - 1] : undefined
      if (left !== null && above !== undefined && above.valid && aboveLeft !== undefined && aboveLeft.valid) {
        fillRasterTriangle(pixels, zBuffer, width, height, aboveLeft, above, point, 0.84)
        fillRasterTriangle(pixels, zBuffer, width, height, aboveLeft, point, left, 0.84)
      }

      splatPixel(pixels, zBuffer, width, height, point.x, point.y, point.depth, point.color, 1)
      prev = point
    }
    if (mesh || contours) meshRows.push(currentRow)
    prevRow = currentRow
  }

  if (contours) drawRasterContours(pixels, zBuffer, width, height, meshRows, contourLevels, contourColor, contourAlpha)
  if (mesh) drawRasterMesh(pixels, zBuffer, width, height, meshRows)

  return pixels
}

export function ivolSurfaceRasterProjectionBounds(
  surface: IvolSurface,
  opts: IvolSurfaceRasterOptions,
): IvolSurfaceRasterProjectionBounds | null {
  const width = Math.max(0, Math.floor(opts.pixelWidth))
  const height = Math.max(0, Math.floor(opts.pixelHeight))
  if (width <= 0 || height <= 0 || surface.columns <= 0 || surface.rows <= 0) return null

  const bounds = resolveIvolBounds(surface, opts)
  if (bounds === null) return null
  const [min, max] = bounds
  const sampleColumns = Math.max(surface.columns, Math.floor(opts.sampleColumns ?? Math.max(48, width * 0.9)))
  const sampleRows = Math.max(surface.rows, Math.floor(opts.sampleRows ?? Math.max(28, height * 0.75)))
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let finitePoints = 0
  let clippedPoints = 0

  for (let row = 0; row < sampleRows; row++) {
    const ny = sampleRows <= 1 ? 0.5 : row / (sampleRows - 1)
    for (let col = 0; col < sampleColumns; col++) {
      const nx = sampleColumns <= 1 ? 0.5 : col / (sampleColumns - 1)
      const value = sampleSurfaceValue(surface, nx, ny)
      if (value === null) continue
      const nz = normalize(value, min, max)
      const point = projectRasterRaw(nx, ny, nz, width, height, opts.camera ?? "balanced")
      minX = Math.min(minX, point.x)
      maxX = Math.max(maxX, point.x)
      minY = Math.min(minY, point.y)
      maxY = Math.max(maxY, point.y)
      finitePoints++
      if (point.x < 0 || point.x >= width || point.y < 0 || point.y >= height) clippedPoints++
    }
  }

  if (finitePoints === 0) return null
  return { minX, maxX, minY, maxY, finitePoints, clippedPoints, clipped: clippedPoints > 0 }
}

function sampleSurfaceValue(surface: IvolSurface, nx: number, ny: number): number | null {
  if (surface.columns <= 0 || surface.rows <= 0) return null
  if (surface.columns === 1 && surface.rows === 1) return finiteAt(surface, 0, 0)

  const x = surface.columns <= 1 ? 0 : nx * (surface.columns - 1)
  const y = surface.rows <= 1 ? 0 : ny * (surface.rows - 1)
  const x0 = clampInt(Math.floor(x), 0, surface.columns - 1)
  const x1 = clampInt(Math.ceil(x), 0, surface.columns - 1)
  const y0 = clampInt(Math.floor(y), 0, surface.rows - 1)
  const y1 = clampInt(Math.ceil(y), 0, surface.rows - 1)
  const q00 = finiteAt(surface, x0, y0)
  const q10 = finiteAt(surface, x1, y0)
  const q01 = finiteAt(surface, x0, y1)
  const q11 = finiteAt(surface, x1, y1)

  if (q00 !== null && q10 !== null && q01 !== null && q11 !== null) {
    const tx = x1 === x0 ? 0 : x - x0
    const ty = y1 === y0 ? 0 : y - y0
    const top = q00 * (1 - tx) + q10 * tx
    const bot = q01 * (1 - tx) + q11 * tx
    return top * (1 - ty) + bot * ty
  }

  return nearestFinite(surface, x, y)
}

function finiteAt(surface: IvolSurface, x: number, y: number): number | null {
  const value = surface.values[y * surface.columns + x]
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function nearestFinite(surface: IvolSurface, x: number, y: number): number | null {
  let bestValue: number | null = null
  let bestDistance = Infinity
  for (let row = 0; row < surface.rows; row++) {
    for (let col = 0; col < surface.columns; col++) {
      const value = finiteAt(surface, col, row)
      if (value === null) continue
      const dx = col - x
      const dy = row - y
      const d = dx * dx + dy * dy
      if (d < bestDistance) {
        bestDistance = d
        bestValue = value
      }
    }
  }
  return bestValue
}

function resolveIvolBounds(surface: IvolSurface, opts: IvolSurfaceIsoOptions): [number, number] | null {
  if (
    opts.min !== undefined && opts.max !== undefined &&
    Number.isFinite(opts.min) && Number.isFinite(opts.max) &&
    opts.max > opts.min
  ) {
    return [opts.min, opts.max]
  }
  if (surface.min === null || surface.max === null) return null
  return surface.max > surface.min ? [surface.min, surface.max] : [surface.min, surface.min + 1]
}

function projectIso(nx: number, ny: number, nz: number, width: number, height: number): [number, number] {
  const isoX = 0.5 + (nx - ny) * 0.36
  const isoY = 0.76 + (nx + ny) * 0.14 - nz * 0.52
  return [
    clampInt(Math.round(isoX * (width - 1)), 0, width - 1),
    clampInt(Math.round(isoY * (height - 1)), 0, height - 1),
  ]
}

interface RasterPoint {
  x: number
  y: number
  depth: number
  norm: number
  color: RgbaBytes
  valid: boolean
}

interface RasterProjectionTransform {
  readonly scale: number
  readonly offsetX: number
  readonly offsetY: number
}

interface RgbaBytes {
  r: number
  g: number
  b: number
  a: number
}

function nullPoint(): RasterPoint {
  return { x: 0, y: 0, depth: -Infinity, norm: 0, color: { r: 0, g: 0, b: 0, a: 0 }, valid: false }
}

function projectRaster(
  nx: number,
  ny: number,
  nz: number,
  width: number,
  height: number,
  camera: IvolRasterCamera,
  transform: RasterProjectionTransform | null = null,
): RasterPoint {
  const raw = projectRasterRaw(nx, ny, nz, width, height, camera)
  const x = transform === null ? raw.x : Math.round(raw.x * transform.scale + transform.offsetX)
  const y = transform === null ? raw.y : Math.round(raw.y * transform.scale + transform.offsetY)
  return {
    x: clampInt(x, 0, width - 1),
    y: clampInt(y, 0, height - 1),
    depth: 0,
    norm: nz,
    color: { r: 255, g: 255, b: 255, a: 255 },
    valid: true,
  }
}

function rasterProjectionTransform(
  surface: IvolSurface,
  min: number,
  max: number,
  width: number,
  height: number,
  camera: IvolRasterCamera,
  sampleColumns: number,
  sampleRows: number,
  paddingRatio: number | undefined,
): RasterProjectionTransform | null {
  const padRatio = Number.isFinite(paddingRatio) ? Math.max(0, Math.min(0.35, paddingRatio!)) : 0.06
  const padX = Math.max(1, Math.round(width * padRatio))
  const padY = Math.max(1, Math.round(height * padRatio))
  const bounds = rasterProjectionRawBounds(surface, min, max, width, height, camera, sampleColumns, sampleRows)
  if (bounds === null) return null
  const spanX = Math.max(1, bounds.maxX - bounds.minX)
  const spanY = Math.max(1, bounds.maxY - bounds.minY)
  const targetW = Math.max(1, width - 1 - padX * 2)
  const targetH = Math.max(1, height - 1 - padY * 2)
  const scale = Math.min(targetW / spanX, targetH / spanY)
  const offsetX = padX + (targetW - spanX * scale) / 2 - bounds.minX * scale
  const offsetY = padY + (targetH - spanY * scale) / 2 - bounds.minY * scale
  return { scale, offsetX, offsetY }
}

function rasterProjectionRawBounds(
  surface: IvolSurface,
  min: number,
  max: number,
  width: number,
  height: number,
  camera: IvolRasterCamera,
  sampleColumns: number,
  sampleRows: number,
): { minX: number, maxX: number, minY: number, maxY: number } | null {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let finitePoints = 0
  for (let row = 0; row < sampleRows; row++) {
    const ny = sampleRows <= 1 ? 0.5 : row / (sampleRows - 1)
    for (let col = 0; col < sampleColumns; col++) {
      const nx = sampleColumns <= 1 ? 0.5 : col / (sampleColumns - 1)
      const value = sampleSurfaceValue(surface, nx, ny)
      if (value === null) continue
      const nz = normalize(value, min, max)
      const point = projectRasterRaw(nx, ny, nz, width, height, camera)
      minX = Math.min(minX, point.x)
      maxX = Math.max(maxX, point.x)
      minY = Math.min(minY, point.y)
      maxY = Math.max(maxY, point.y)
      finitePoints++
    }
  }
  return finitePoints === 0 ? null : { minX, maxX, minY, maxY }
}

function projectRasterRaw(
  nx: number,
  ny: number,
  nz: number,
  width: number,
  height: number,
  camera: IvolRasterCamera,
): { x: number, y: number } {
  const params = rasterCameraParams(camera)
  const px = params.xBase + (nx - ny) * params.skew
  const py = params.yBase + (nx + ny) * params.termSlope - nz * params.heightScale
  return {
    x: Math.round(px * (width - 1)),
    y: Math.round(py * (height - 1)),
  }
}

function rasterCameraParams(camera: IvolRasterCamera): {
  xBase: number
  skew: number
  yBase: number
  termSlope: number
  heightScale: number
} {
  switch (camera) {
    case "front":
      return { xBase: 0.24, skew: 0.22, yBase: 0.20, termSlope: 0.035, heightScale: 0.13 }
    case "steep":
      return { xBase: 0.25, skew: 0.20, yBase: 0.22, termSlope: 0.065, heightScale: 0.20 }
    case "balanced":
      return { xBase: 0.24, skew: 0.21, yBase: 0.18, termSlope: 0.05, heightScale: 0.16 }
  }
}

function drawRasterFrame(
  pixels: Uint8Array,
  width: number,
  height: number,
  theme: HeatmapTheme,
  camera: IvolRasterCamera,
  transform: RasterProjectionTransform | null,
): void {
  if (width < 12 || height < 8) return
  const axis = scaleColor(rgbaBytes(theme.bg), 0.85)
  axis.r = Math.max(axis.r, 36)
  axis.g = Math.max(axis.g, 42)
  axis.b = Math.max(axis.b, 52)
  const frame = rasterFramePoints(width, height, camera, transform)
  const { origin, xEnd, yEnd, zEnd, farEnd } = frame
  drawPixelLine(pixels, width, height, origin.x, origin.y, xEnd.x, xEnd.y, axis)
  drawPixelLine(pixels, width, height, origin.x, origin.y, yEnd.x, yEnd.y, axis)
  drawPixelLine(pixels, width, height, origin.x, origin.y, zEnd.x, zEnd.y, axis)
  for (let i = 1; i <= 4; i++) {
    const t = i / 5
    drawPixelLine(
      pixels, width, height,
      Math.round(origin.x * (1 - t) + xEnd.x * t),
      Math.round(origin.y * (1 - t) + xEnd.y * t),
      Math.round(yEnd.x * (1 - t) + farEnd.x * t),
      Math.round(yEnd.y * (1 - t) + farEnd.y * t),
      scaleColor(axis, 0.65),
    )
  }
}

function rasterFramePoints(width: number, height: number, camera: IvolRasterCamera, transform: RasterProjectionTransform | null): {
  origin: { x: number, y: number }
  xEnd: { x: number, y: number }
  yEnd: { x: number, y: number }
  zEnd: { x: number, y: number }
  farEnd: { x: number, y: number }
} {
  const project = (nx: number, ny: number, nz: number) => {
    const point = projectRaster(nx, ny, nz, width, height, camera, transform)
    return { x: point.x, y: point.y }
  }
  const far = project(1, 1, 1)
  return {
    origin: project(0, 0, 0),
    xEnd: project(1, 0, 0),
    yEnd: project(0, 1, 0),
    zEnd: project(0, 0, 1),
    farEnd: far,
  }
}

function drawRasterLine(
  pixels: Uint8Array,
  zBuffer: Float32Array,
  width: number,
  height: number,
  a: RasterPoint,
  b: RasterPoint,
  alpha: number,
): void {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = Math.round(a.x * (1 - t) + b.x * t)
    const y = Math.round(a.y * (1 - t) + b.y * t)
    const depth = a.depth * (1 - t) + b.depth * t
    const color = mixColor(a.color, b.color, t, alpha)
    splatPixel(pixels, zBuffer, width, height, x, y, depth, color, 0)
  }
}

function drawRasterMesh(
  pixels: Uint8Array,
  zBuffer: Float32Array,
  width: number,
  height: number,
  rows: ReadonlyArray<ReadonlyArray<RasterPoint>>,
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y]!
    const prevRow = y > 0 ? rows[y - 1] : undefined
    for (let x = 0; x < row.length; x++) {
      const point = row[x]
      if (point === undefined || !point.valid) continue
      const lifted = liftRasterPoint(point)
      const left = x > 0 ? row[x - 1] : undefined
      if (left !== undefined && left.valid) drawRasterLine(pixels, zBuffer, width, height, liftRasterPoint(left), lifted, 0.44)
      const above = prevRow?.[x]
      if (above !== undefined && above.valid) drawRasterLine(pixels, zBuffer, width, height, liftRasterPoint(above), lifted, 0.24)
    }
  }
}

function drawRasterContours(
  pixels: Uint8Array,
  zBuffer: Float32Array,
  width: number,
  height: number,
  rows: ReadonlyArray<ReadonlyArray<RasterPoint>>,
  levelCount: number,
  contourColor: RgbaBytes,
  contourAlpha: number,
): void {
  const levels = contourLevelValues(levelCount)
  for (let y = 1; y < rows.length; y++) {
    const top = rows[y - 1]!
    const bot = rows[y]!
    for (let x = 1; x < bot.length; x++) {
      const p00 = top[x - 1]
      const p10 = top[x]
      const p01 = bot[x - 1]
      const p11 = bot[x]
      if (
        p00 === undefined || p10 === undefined || p01 === undefined || p11 === undefined ||
        !p00.valid || !p10.valid || !p01.valid || !p11.valid
      ) continue
      for (const level of levels) {
        const points: RasterPoint[] = []
        pushContourCrossing(points, p00, p10, level, contourColor)
        pushContourCrossing(points, p10, p11, level, contourColor)
        pushContourCrossing(points, p11, p01, level, contourColor)
        pushContourCrossing(points, p01, p00, level, contourColor)
        if (points.length >= 2) {
          drawRasterLine(pixels, zBuffer, width, height, points[0]!, points[1]!, contourAlpha)
          if (points.length >= 4) drawRasterLine(pixels, zBuffer, width, height, points[2]!, points[3]!, contourAlpha)
        }
      }
    }
  }
}

function contourLevelValues(count: number): number[] {
  const out: number[] = []
  const n = clampInt(count, 2, 16)
  for (let i = 1; i <= n; i++) out.push(i / (n + 1))
  return out
}

function pushContourCrossing(out: RasterPoint[], a: RasterPoint, b: RasterPoint, level: number, color: RgbaBytes): void {
  const da = a.norm - level
  const db = b.norm - level
  if ((da < 0 && db < 0) || (da > 0 && db > 0) || da === db) return
  const t = Math.max(0, Math.min(1, (level - a.norm) / (b.norm - a.norm)))
  out.push({
    x: Math.round(a.x * (1 - t) + b.x * t),
    y: Math.round(a.y * (1 - t) + b.y * t),
    depth: a.depth * (1 - t) + b.depth * t + 4,
    norm: level,
    color,
    valid: true,
  })
}

function liftRasterPoint(point: RasterPoint): RasterPoint {
  return { ...point, depth: point.depth + 0.04 }
}

function fillRasterTriangle(
  pixels: Uint8Array,
  zBuffer: Float32Array,
  width: number,
  height: number,
  a: RasterPoint,
  b: RasterPoint,
  c: RasterPoint,
  alpha: number,
): void {
  const minX = clampInt(Math.floor(Math.min(a.x, b.x, c.x)), 0, width - 1)
  const maxX = clampInt(Math.ceil(Math.max(a.x, b.x, c.x)), 0, width - 1)
  const minY = clampInt(Math.floor(Math.min(a.y, b.y, c.y)), 0, height - 1)
  const maxY = clampInt(Math.ceil(Math.max(a.y, b.y, c.y)), 0, height - 1)
  const area = edge(a.x, a.y, b.x, b.y, c.x, c.y)
  if (Math.abs(area) < 1e-6) return
  const shade = triangleLight(a, b, c)

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5
      const py = y + 0.5
      const w0 = edge(b.x, b.y, c.x, c.y, px, py) / area
      const w1 = edge(c.x, c.y, a.x, a.y, px, py) / area
      const w2 = edge(a.x, a.y, b.x, b.y, px, py) / area
      if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue
      const depth = a.depth * w0 + b.depth * w1 + c.depth * w2 - 0.01
      const color = blendTriangleColor(a.color, b.color, c.color, w0, w1, w2, alpha * shade)
      splatPixel(pixels, zBuffer, width, height, x, y, depth, color, 0)
    }
  }
}

function triangleLight(a: RasterPoint, b: RasterPoint, c: RasterPoint): number {
  const ux = b.x - a.x
  const uy = b.y - a.y
  const uz = (b.depth - a.depth) * 16
  const vx = c.x - a.x
  const vy = c.y - a.y
  const vz = (c.depth - a.depth) * 16
  const nx = uy * vz - uz * vy
  const ny = uz * vx - ux * vz
  const nz = ux * vy - uy * vx
  const len = Math.hypot(nx, ny, nz)
  if (len <= 1e-6) return 0.82

  const lightX = -0.30
  const lightY = -0.55
  const lightZ = 0.78
  const dot = Math.abs((nx * lightX + ny * lightY + nz * lightZ) / len)
  return 0.68 + Math.min(1, dot) * 0.32
}

function edge(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (cx - ax) * (by - ay) - (cy - ay) * (bx - ax)
}

function blendTriangleColor(
  a: RgbaBytes,
  b: RgbaBytes,
  c: RgbaBytes,
  w0: number,
  w1: number,
  w2: number,
  alpha: number,
): RgbaBytes {
  return {
    r: clampByte((a.r * w0 + b.r * w1 + c.r * w2) * alpha),
    g: clampByte((a.g * w0 + b.g * w1 + c.g * w2) * alpha),
    b: clampByte((a.b * w0 + b.b * w1 + c.b * w2) * alpha),
    a: 255,
  }
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)))
}

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1
}

function splatPixel(
  pixels: Uint8Array,
  zBuffer: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
  depth: number,
  color: RgbaBytes,
  radius: number,
): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const px = x + dx
      const py = y + dy
      if (px < 0 || py < 0 || px >= width || py >= height) continue
      const idx = py * width + px
      if (depth < zBuffer[idx]!) continue
      zBuffer[idx] = depth
      writePixel(pixels, idx, color)
    }
  }
}

function drawPixelLine(
  pixels: Uint8Array,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: RgbaBytes,
): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = Math.round(x0 * (1 - t) + x1 * t)
    const y = Math.round(y0 * (1 - t) + y1 * t)
    if (x < 0 || y < 0 || x >= width || y >= height) continue
    writePixel(pixels, y * width + x, color)
  }
}

function fillPixels(pixels: Uint8Array, color: import("@opentui/core").RGBA): void {
  const c = rgbaBytes(color)
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = c.r
    pixels[i + 1] = c.g
    pixels[i + 2] = c.b
    pixels[i + 3] = c.a
  }
}

function writePixel(pixels: Uint8Array, pixelIndex: number, color: RgbaBytes): void {
  const i = pixelIndex * 4
  pixels[i] = color.r
  pixels[i + 1] = color.g
  pixels[i + 2] = color.b
  pixels[i + 3] = color.a
}

function interpolatePalette(palette: ReadonlyArray<import("@opentui/core").RGBA>, n: number): RgbaBytes {
  if (palette.length <= 0) return { r: 255, g: 255, b: 255, a: 255 }
  if (palette.length === 1) return rgbaBytes(palette[0]!)
  const scaled = Math.min(1, Math.max(0, n)) * (palette.length - 1)
  const lo = Math.floor(scaled)
  const hi = Math.min(palette.length - 1, lo + 1)
  return mixColor(rgbaBytes(palette[lo]!), rgbaBytes(palette[hi]!), scaled - lo, 1)
}

function mixColor(a: RgbaBytes, b: RgbaBytes, t: number, alpha: number): RgbaBytes {
  const nt = Math.min(1, Math.max(0, t))
  return {
    r: Math.round(a.r * (1 - nt) + b.r * nt),
    g: Math.round(a.g * (1 - nt) + b.g * nt),
    b: Math.round(a.b * (1 - nt) + b.b * nt),
    a: Math.round(255 * Math.min(1, Math.max(0, alpha))),
  }
}

function scaleColor(color: RgbaBytes, factor: number): RgbaBytes {
  return {
    r: Math.round(color.r * factor),
    g: Math.round(color.g * factor),
    b: Math.round(color.b * factor),
    a: color.a,
  }
}

function rgbaBytes(color: import("@opentui/core").RGBA): RgbaBytes {
  return {
    r: Math.round(color.r * 255),
    g: Math.round(color.g * 255),
    b: Math.round(color.b * 255),
    a: Math.round((color.a ?? 1) * 255),
  }
}

function deriveExpiries(quotes: ReadonlyArray<OptionQuote>, xAxis: IvolXAxis): OptionExpiry[] {
  return uniqueExpiries(quotes.map(quote => quote.expiry)).sort((a, b) => {
    const ax = xValueForExpiry(a, xAxis)
    const bx = xValueForExpiry(b, xAxis)
    if (Number.isFinite(ax) && Number.isFinite(bx) && ax !== bx) return ax - bx
    return String(a).localeCompare(String(b))
  })
}

function deriveYValues(
  quotes: ReadonlyArray<OptionQuote>,
  options: IvolSurfaceOptions & { yAxis: IvolYAxis, yPrecision: number },
): number[] {
  const out: number[] = []
  for (const quote of quotes) {
    if (options.optionType !== undefined && options.optionType !== null && quote.type !== options.optionType)
      continue
    const value = transformedYValue(quote, options.yAxis, options.referencePrice)
    if (value !== null) out.push(value)
  }
  const values = uniqueFiniteRounded(out, options.yPrecision)
  values.sort((a, b) => a - b)
  if ((options.yOrder ?? "descending") === "descending") values.reverse()
  return values
}

function transformedYValue(
  quote: OptionQuote,
  yAxis: IvolYAxis,
  referencePrice: IvolReferencePrice | undefined,
): number | null {
  switch (yAxis) {
    case "strike":
      return finiteValue(quote.strike)
    case "delta":
      return finiteValue(quote.delta)
    case "moneyness": {
      const ref = referenceForExpiry(quote.expiry, referencePrice)
      if (ref === null || ref <= 0) return null
      return finiteValue(quote.strike / ref)
    }
    case "logMoneyness": {
      const ref = referenceForExpiry(quote.expiry, referencePrice)
      if (ref === null || ref <= 0 || quote.strike <= 0) return null
      return finiteValue(Math.log(quote.strike / ref))
    }
  }
}

function referenceForExpiry(expiry: OptionExpiry, referencePrice: IvolReferencePrice | undefined): number | null {
  if (referencePrice === undefined) return 1
  if (typeof referencePrice === "number") return finiteValue(referencePrice)
  if (typeof referencePrice === "function") return finiteValue(referencePrice(expiry))
  if (referencePrice instanceof Map) return finiteValue(referencePrice.get(expiryKey(expiry)))
  const record = referencePrice as Readonly<Record<string, number>>
  return finiteValue(record[expiryKey(expiry)] ?? record[String(expiry)])
}

function xValueForExpiry(expiry: OptionExpiry, xAxis: IvolXAxis): number {
  if (xAxis === "dte") {
    if (typeof expiry === "number") return expiry
    const parsed = Number(expiry)
    return Number.isFinite(parsed) ? parsed : Number.NaN
  }
  if (typeof expiry === "number") return expiry
  const ts = Date.parse(expiry)
  return Number.isFinite(ts) ? ts : Number.NaN
}

function uniqueExpiries(values: ReadonlyArray<OptionExpiry>): OptionExpiry[] {
  const seen = new Set<string>()
  const out: OptionExpiry[] = []
  for (const value of values) {
    const key = expiryKey(value)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(value)
  }
  return out
}

function uniqueFiniteRounded(values: ReadonlyArray<number>, precision: number): number[] {
  const seen = new Set<string>()
  const out: number[] = []
  for (const value of values) {
    if (!Number.isFinite(value)) continue
    const rounded = roundTo(value, precision)
    const key = roundedKey(rounded, precision)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(rounded)
  }
  return out
}

function finiteValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function defaultYPrecision(yAxis: IvolYAxis): number {
  switch (yAxis) {
    case "strike": return 8
    case "delta": return 2
    case "moneyness": return 3
    case "logMoneyness": return 3
  }
}

function roundTo(value: number, precision: number): number {
  const scale = 10 ** precision
  return Math.round(value * scale) / scale
}

function roundedKey(value: number, precision: number): string {
  return value.toFixed(precision)
}

function normalize(value: number, min: number, max: number): number {
  if (!(max > min)) return 0.5
  return Math.min(1, Math.max(0, (value - min) / (max - min)))
}

function paletteIndex(n: number, length: number): number {
  if (length <= 1) return 0
  return Math.min(length - 1, Math.max(0, Math.round(n * (length - 1))))
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.floor(value)))
}

function expiryKey(value: OptionExpiry): string {
  return `${typeof value}:${value}`
}
