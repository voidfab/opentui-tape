import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import { ptr } from "bun:ffi"
import { CANDLE } from "../charsets/index.ts"
import { heatmapCells, type HeatmapCellsOptions, type HeatmapTheme } from "../cell-math/heatmap.ts"
import {
  buildIvolSurface,
  ivolSurfaceRasterPixels,
  ivolSurfaceIsoCells,
  type IvolReferencePrice,
  type IvolRasterCamera,
  type IvolSurface as IvolSurfaceModel,
  type IvolSurfaceRasterOptions,
  type IvolXAxis,
  type IvolYAxis,
} from "../cell-math/ivol-surface.ts"
import type { OptionExpiry, OptionQuote, OptionType, StrikeOrder } from "../cell-math/options.ts"
import {
  rgbaToTerminalCells,
  terminalRasterCellSize,
  type TerminalRasterMode,
} from "../cell-math/terminal-raster.ts"
import { drawShapeCells } from "../draw.ts"

export interface IvolSurfaceTheme extends HeatmapTheme {
  readonly header: RGBA
  readonly yLabel: RGBA
  readonly axis: RGBA
  readonly legend: RGBA
}

export type IvolSurfaceMode = "heatmap" | "isometric" | "raster"
export type IvolRasterCellMode = "native" | TerminalRasterMode

export function defaultIvolSurfaceTheme(): IvolSurfaceTheme {
  return {
    palette: [
      RGBA.fromValues(0.13, 0.21, 0.52, 1),
      RGBA.fromValues(0.03, 0.60, 0.66, 1),
      RGBA.fromValues(0.94, 0.63, 0.18, 1),
      RGBA.fromValues(0.95, 0.20, 0.28, 1),
    ],
    bg: RGBA.fromValues(0, 0, 0, 1),
    header: RGBA.fromValues(0.68, 0.72, 0.80, 1),
    yLabel: RGBA.fromValues(0.58, 0.62, 0.70, 1),
    axis: RGBA.fromValues(0.30, 0.32, 0.36, 1),
    legend: RGBA.fromValues(0.72, 0.76, 0.84, 1),
  }
}

export interface IvolSurfaceChartOptions extends RenderableOptions<IvolSurfaceRenderable> {
  quotes?: ReadonlyArray<OptionQuote>
  optionType?: OptionType | null
  yAxis?: IvolYAxis
  xAxis?: IvolXAxis
  referencePrice?: IvolReferencePrice
  expiries?: ReadonlyArray<OptionExpiry>
  yValues?: ReadonlyArray<number>
  yOrder?: StrikeOrder
  yPrecision?: number
  min?: number | null
  max?: number | null
  yLabelWidth?: number
  yLabelPrecision?: number
  showExpiryLabels?: boolean
  showYLabels?: boolean
  showLegend?: boolean
  showColorLegend?: boolean
  showRasterLabels?: boolean
  mode?: IvolSurfaceMode
  rasterCamera?: IvolRasterCamera
  rasterCellMode?: IvolRasterCellMode
  rasterMesh?: boolean
  rasterContours?: boolean
  rasterContourLevels?: number
  rasterContourAlpha?: number
  rasterViewportFit?: boolean
  theme?: Partial<IvolSurfaceTheme>
}

export class IvolSurfaceRenderable extends Renderable {
  private quotes: OptionQuote[]
  private optionType: OptionType | null
  private yAxis: IvolYAxis
  private xAxis: IvolXAxis
  private referencePrice: IvolReferencePrice | undefined
  private expiries: OptionExpiry[] | null
  private yValues: number[] | null
  private yOrder: StrikeOrder
  private yPrecision: number | undefined
  private min: number | null
  private max: number | null
  private yLabelWidth: number
  private yLabelPrecision: number
  private showExpiryLabels: boolean
  private showYLabels: boolean
  private showLegend: boolean
  private showColorLegend: boolean
  private showRasterLabels: boolean
  private mode: IvolSurfaceMode
  private rasterCamera: IvolRasterCamera
  private rasterCellMode: IvolRasterCellMode
  private rasterMesh: boolean
  private rasterContours: boolean
  private rasterContourLevels: number
  private rasterContourAlpha: number
  private rasterViewportFit: boolean
  private theme: IvolSurfaceTheme

  constructor(ctx: RenderContext, options: IvolSurfaceChartOptions) {
    super(ctx, options)
    this.quotes = options.quotes ? [...options.quotes] : []
    this.optionType = options.optionType ?? null
    this.yAxis = options.yAxis ?? "logMoneyness"
    this.xAxis = options.xAxis ?? "expiry"
    this.referencePrice = options.referencePrice
    this.expiries = options.expiries ? [...options.expiries] : null
    this.yValues = options.yValues ? [...options.yValues] : null
    this.yOrder = options.yOrder ?? "ascending"
    this.yPrecision = validInt(options.yPrecision) ? options.yPrecision : undefined
    this.min = validBound(options.min) ? options.min : null
    this.max = validBound(options.max) ? options.max : null
    this.yLabelWidth = Math.max(0, Math.floor(options.yLabelWidth ?? 7))
    this.yLabelPrecision = clampInt(options.yLabelPrecision ?? defaultLabelPrecision(this.yAxis), 0, 6)
    this.showExpiryLabels = options.showExpiryLabels ?? true
    this.showYLabels = options.showYLabels ?? true
    this.showLegend = options.showLegend ?? true
    this.showColorLegend = options.showColorLegend ?? false
    this.showRasterLabels = options.showRasterLabels ?? true
    this.mode = options.mode ?? "heatmap"
    this.rasterCamera = options.rasterCamera ?? "balanced"
    this.rasterCellMode = options.rasterCellMode ?? "native"
    this.rasterMesh = options.rasterMesh ?? true
    this.rasterContours = options.rasterContours ?? false
    this.rasterContourLevels = clampInt(options.rasterContourLevels ?? 5, 2, 16)
    this.rasterContourAlpha = clamp01(options.rasterContourAlpha ?? 0.58)
    this.rasterViewportFit = options.rasterViewportFit ?? false
    this.theme = { ...defaultIvolSurfaceTheme(), ...(options.theme ?? {}) }
  }

  setQuotes(quotes: ReadonlyArray<OptionQuote>): void {
    this.quotes = [...quotes]
    this.requestRender()
  }

  setOptionType(optionType: OptionType | null): void {
    this.optionType = optionType
    this.requestRender()
  }

  setYAxis(yAxis: IvolYAxis): void {
    this.yAxis = yAxis
    this.yLabelPrecision = defaultLabelPrecision(yAxis)
    this.requestRender()
  }

  setReferencePrice(referencePrice: IvolReferencePrice | undefined): void {
    this.referencePrice = referencePrice
    this.requestRender()
  }

  setDomain(min: number | null, max: number | null): void {
    this.min = validBound(min) ? min : null
    this.max = validBound(max) ? max : null
    this.requestRender()
  }

  setTheme(partial: Partial<IvolSurfaceTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  setMode(mode: IvolSurfaceMode): void {
    this.mode = mode
    this.requestRender()
  }

  setRasterCamera(camera: IvolRasterCamera): void {
    if (camera !== this.rasterCamera) {
      this.rasterCamera = camera
      this.requestRender()
    }
  }

  setRasterCellMode(mode: IvolRasterCellMode): void {
    if (mode !== this.rasterCellMode) {
      this.rasterCellMode = mode
      this.requestRender()
    }
  }

  setRasterMesh(show: boolean): void {
    if (show !== this.rasterMesh) {
      this.rasterMesh = show
      this.requestRender()
    }
  }

  setRasterContours(show: boolean): void {
    if (show !== this.rasterContours) {
      this.rasterContours = show
      this.requestRender()
    }
  }

  setRasterContourLevels(levels: number): void {
    const next = clampInt(levels, 2, 16)
    if (next !== this.rasterContourLevels) {
      this.rasterContourLevels = next
      this.requestRender()
    }
  }

  setRasterContourAlpha(alpha: number): void {
    const next = clamp01(alpha)
    if (next !== this.rasterContourAlpha) {
      this.rasterContourAlpha = next
      this.requestRender()
    }
  }

  setRasterViewportFit(show: boolean): void {
    if (show !== this.rasterViewportFit) {
      this.rasterViewportFit = show
      this.requestRender()
    }
  }

  setShowColorLegend(show: boolean): void {
    if (show !== this.showColorLegend) {
      this.showColorLegend = show
      this.requestRender()
    }
  }

  setShowRasterLabels(show: boolean): void {
    if (show !== this.showRasterLabels) {
      this.showRasterLabels = show
      this.requestRender()
    }
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)

    const surface = this.surface()
    if (surface.columns <= 0 || surface.rows <= 0) return

    const isHeatmap = this.mode === "heatmap"
    const headerHeight = isHeatmap && this.showExpiryLabels ? 1 : 0
    const legendHeight = this.showLegend ? 1 : 0
    const labelWidth = isHeatmap ? this.visibleYLabelWidth(width) : 0
    const availableRect = {
      x: this.x + labelWidth,
      y: this.y + headerHeight,
      width: width - labelWidth,
      height: height - headerHeight - legendHeight,
    }
    if (availableRect.width <= 0 || availableRect.height <= 0) return

    const colorLegendWidth = this.visibleColorLegendWidth(availableRect.width)
    const heatRect = {
      ...availableRect,
      width: availableRect.width - colorLegendWidth,
    }
    if (heatRect.width <= 0 || heatRect.height <= 0) return

    if (isHeatmap && this.showExpiryLabels) this.renderExpiryLabels(buffer, surface, heatRect.x, heatRect.width)
    if (isHeatmap && labelWidth > 0) this.renderYLabels(buffer, surface, labelWidth, heatRect.y, heatRect.height)

    const opts: HeatmapCellsOptions = {
      ...(this.min !== null ? { min: this.min } : {}),
      ...(this.max !== null ? { max: this.max } : {}),
    }
    if (this.mode === "raster") {
      this.renderRasterSurface(buffer, surface, heatRect, opts)
    } else {
      const cells = this.mode === "isometric"
        ? ivolSurfaceIsoCells(surface, heatRect, this.theme, {
          ...opts,
          sampleColumns: Math.max(30, surface.columns * 12),
          sampleRows: Math.max(16, surface.rows * 5),
        })
        : heatmapCells(surface.values, surface.columns, surface.rows, heatRect, this.theme, opts)
      drawShapeCells(buffer, cells, CANDLE)
      if (this.mode === "isometric") this.renderIsoFrame(buffer, heatRect)
    }
    if (colorLegendWidth > 0) {
      this.renderColorLegend(buffer, surface, heatRect.x + heatRect.width, heatRect.y, colorLegendWidth, heatRect.height)
    }

    if (this.showLegend) {
      this.renderLegend(buffer, surface, this.y + height - 1, width)
    }
  }

  private surface(): IvolSurfaceModel {
    return buildIvolSurface(this.quotes, {
      optionType: this.optionType,
      yAxis: this.yAxis,
      xAxis: this.xAxis,
      ...(this.referencePrice !== undefined ? { referencePrice: this.referencePrice } : {}),
      ...(this.expiries !== null ? { expiries: this.expiries } : {}),
      ...(this.yValues !== null ? { yValues: this.yValues } : {}),
      yOrder: this.yOrder,
      ...(this.yPrecision !== undefined ? { yPrecision: this.yPrecision } : {}),
    })
  }

  private visibleYLabelWidth(totalWidth: number): number {
    if (!this.showYLabels || this.yLabelWidth <= 0) return 0
    return Math.min(this.yLabelWidth + 1, Math.max(0, totalWidth - 1))
  }

  private visibleColorLegendWidth(totalWidth: number): number {
    if (!this.showColorLegend || totalWidth < 12) return 0
    return Math.min(6, Math.max(3, totalWidth - 1))
  }

  private renderExpiryLabels(
    buffer: OptimizedBuffer,
    surface: IvolSurfaceModel,
    heatX: number,
    heatWidth: number,
  ): void {
    for (let col = 0; col < surface.columns; col++) {
      const start = heatX + Math.floor((col * heatWidth) / surface.columns)
      const end = heatX + Math.floor(((col + 1) * heatWidth) / surface.columns)
      const width = end - start
      if (width <= 0) continue

      const text = fitText(formatExpiry(surface.expiries[col]!), width)
      const x = start + Math.max(0, Math.floor((width - text.length) / 2))
      buffer.drawText(text, x, this.y, this.theme.header, this.theme.bg)
    }
  }

  private renderYLabels(
    buffer: OptimizedBuffer,
    surface: IvolSurfaceModel,
    labelWidth: number,
    heatY: number,
    heatHeight: number,
  ): void {
    const textWidth = Math.max(0, labelWidth - 1)
    if (textWidth <= 0) return

    let lastSrcY = -1
    for (let y = 0; y < heatHeight; y++) {
      const srcY = Math.min(surface.rows - 1, Math.floor((y * surface.rows) / heatHeight))
      if (srcY === lastSrcY) continue
      lastSrcY = srcY
      const yValue = surface.yValues[srcY]
      if (yValue === undefined) continue

      const label = padLeft(fitText(formatYValue(yValue, this.yAxis, this.yLabelPrecision), textWidth), textWidth)
      buffer.drawText(label, this.x, heatY + y, this.theme.yLabel, this.theme.bg)
      buffer.drawText(" ", this.x + textWidth, heatY + y, this.theme.axis, this.theme.bg)
    }
  }

  private renderLegend(buffer: OptimizedBuffer, surface: IvolSurfaceModel, row: number, width: number): void {
    const min = this.min ?? surface.min
    const max = this.max ?? surface.max
    const domain = min === null || max === null
      ? "IV --"
      : `IV ${formatIv(min)}-${formatIv(max)}`
    const side = this.optionType === null ? "all" : this.optionType
    const mode = this.mode === "isometric" ? " · iso" : this.mode === "raster" ? " · raster" : ""
    const cellMode = this.mode === "raster" ? `/${this.rasterCellMode}` : ""
    const text = `${domain} · ${side} · y=${axisLabel(this.yAxis)}${mode}${cellMode}`
    buffer.drawText(fitText(text, width), this.x, row, this.theme.legend, this.theme.bg)
  }

  private renderRasterSurface(
    buffer: OptimizedBuffer,
    surface: IvolSurfaceModel,
    rect: { x: number, y: number, width: number, height: number },
    opts: HeatmapCellsOptions,
  ): void {
    const isNativeRaster = this.rasterCellMode === "native"
    const cellSize = isNativeRaster
      ? { width: 4, height: 8 }
      : terminalRasterCellSize(this.rasterCellMode as TerminalRasterMode)
    const pixelWidth = Math.max(1, rect.width * cellSize.width)
    const pixelHeight = Math.max(1, rect.height * cellSize.height)
    const rasterOpts: IvolSurfaceRasterOptions = {
      pixelWidth,
      pixelHeight,
      sampleColumns: isNativeRaster ? Math.max(120, pixelWidth) : Math.max(72, rect.width * 3),
      sampleRows: isNativeRaster ? Math.max(72, pixelHeight) : Math.max(44, rect.height * 4),
      camera: this.rasterCamera,
      mesh: this.rasterMesh,
      contours: this.rasterContours,
      contourLevels: this.rasterContourLevels,
      contourColor: this.theme.axis,
      contourAlpha: this.rasterContourAlpha,
      viewportFit: this.rasterViewportFit,
      ...(opts.min !== undefined ? { min: opts.min } : {}),
      ...(opts.max !== undefined ? { max: opts.max } : {}),
    }
    const pixels = ivolSurfaceRasterPixels(surface, this.theme, rasterOpts)
    if (isNativeRaster) {
      buffer.drawSuperSampleBuffer(rect.x, rect.y, ptr(pixels), pixels.byteLength, "rgba8unorm", pixelWidth * 4)
    } else {
      const terminalMode = this.rasterCellMode as TerminalRasterMode
      for (const cell of rgbaToTerminalCells(pixels, pixelWidth, pixelHeight, {
        mode: terminalMode,
        originX: rect.x,
        originY: rect.y,
        background: this.theme.bg,
      })) {
        buffer.drawText(cell.char, cell.x, cell.y, cell.fg, cell.bg)
      }
    }
    if (this.showRasterLabels) this.renderRasterLabels(buffer, rect)
  }

  private renderColorLegend(
    buffer: OptimizedBuffer,
    surface: IvolSurfaceModel,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    if (width <= 0 || height <= 0) return
    const palette = this.theme.palette.length > 0 ? this.theme.palette : [this.theme.bg]
    const min = this.min ?? surface.min
    const max = this.max ?? surface.max

    for (let row = 0; row < height; row++) {
      const n = height <= 1 ? 1 : 1 - row / (height - 1)
      const fg = palette[paletteIndex(n, palette.length)]!
      buffer.drawText("█", x, y + row, fg, this.theme.bg)
    }

    if (width < 4 || min === null || max === null) return
    buffer.drawText(fitText(formatIv(max), width - 2), x + 2, y, this.theme.legend, this.theme.bg)
    if (height > 1) {
      buffer.drawText(fitText(formatIv(min), width - 2), x + 2, y + height - 1, this.theme.legend, this.theme.bg)
    }
  }

  private renderIsoFrame(
    buffer: OptimizedBuffer,
    rect: { x: number, y: number, width: number, height: number },
  ): void {
    if (rect.width < 8 || rect.height < 5) return
    const origin = isoFramePoint(rect, 0.18, 0.88)
    const xEnd = isoFramePoint(rect, 0.86, 0.72)
    const yEnd = isoFramePoint(rect, 0.43, 0.30)
    const zEnd = isoFramePoint(rect, 0.18, 0.18)

    drawLine(buffer, origin, xEnd, "─", this.theme.axis, this.theme.bg)
    drawLine(buffer, origin, yEnd, "╱", this.theme.axis, this.theme.bg)
    drawLine(buffer, origin, zEnd, "│", this.theme.axis, this.theme.bg)

    for (let i = 1; i <= 4; i++) {
      const t = i / 5
      const a = lerpPoint(origin, xEnd, t)
      const b = lerpPoint(yEnd, isoFramePoint(rect, 0.90, 0.14), t)
      drawLine(buffer, a, b, "·", this.theme.axis, this.theme.bg)
    }
    for (let i = 1; i <= 4; i++) {
      const t = i / 5
      const a = lerpPoint(origin, yEnd, t)
      const b = lerpPoint(xEnd, isoFramePoint(rect, 0.90, 0.14), t)
      drawLine(buffer, a, b, "·", this.theme.axis, this.theme.bg)
    }

    buffer.drawText("term", xEnd.x - 3, Math.min(rect.y + rect.height - 1, xEnd.y + 1), this.theme.header, this.theme.bg)
    buffer.drawText("skew", Math.max(rect.x, yEnd.x - 2), Math.max(rect.y, yEnd.y - 1), this.theme.header, this.theme.bg)
    buffer.drawText("IV", Math.min(rect.x + rect.width - 2, zEnd.x + 1), zEnd.y, this.theme.header, this.theme.bg)
  }

  private renderRasterLabels(
    buffer: OptimizedBuffer,
    rect: { x: number, y: number, width: number, height: number },
  ): void {
    if (rect.width < 14 || rect.height < 6) return
    const labels = rasterLabelPoints(rect, this.rasterCamera)
    drawLabel(buffer, "IV", labels.iv, rect, this.theme.header, this.theme.bg)
    drawLabel(buffer, "skew", labels.skew, rect, this.theme.header, this.theme.bg)
    drawLabel(buffer, "term", labels.term, rect, this.theme.header, this.theme.bg)
  }
}

interface Point {
  x: number
  y: number
}

function isoFramePoint(
  rect: { x: number, y: number, width: number, height: number },
  nx: number,
  ny: number,
): Point {
  return {
    x: rect.x + Math.max(0, Math.min(rect.width - 1, Math.round(nx * (rect.width - 1)))),
    y: rect.y + Math.max(0, Math.min(rect.height - 1, Math.round(ny * (rect.height - 1)))),
  }
}

function rasterLabelPoints(
  rect: { x: number, y: number, width: number, height: number },
  camera: IvolRasterCamera,
): { iv: Point, skew: Point, term: Point } {
  switch (camera) {
    case "front":
      return {
        iv: rectPoint(rect, 0.14, 0.12),
        skew: rectPoint(rect, 0.40, 0.22),
        term: rectPoint(rect, 0.72, 0.42),
      }
    case "steep":
      return {
        iv: rectPoint(rect, 0.12, 0.16),
        skew: rectPoint(rect, 0.42, 0.24),
        term: rectPoint(rect, 0.70, 0.48),
      }
    case "balanced":
      return {
        iv: rectPoint(rect, 0.16, 0.16),
        skew: rectPoint(rect, 0.43, 0.24),
        term: rectPoint(rect, 0.70, 0.46),
      }
  }
}

function rectPoint(
  rect: { x: number, y: number, width: number, height: number },
  nx: number,
  ny: number,
): Point {
  return {
    x: rect.x + clampInt(Math.round(nx * (rect.width - 1)), 0, rect.width - 1),
    y: rect.y + clampInt(Math.round(ny * (rect.height - 1)), 0, rect.height - 1),
  }
}

function drawLabel(
  buffer: OptimizedBuffer,
  text: string,
  point: Point,
  rect: { x: number, y: number, width: number, height: number },
  fg: RGBA,
  bg: RGBA,
): void {
  const x = clampInt(point.x, rect.x, rect.x + Math.max(0, rect.width - text.length))
  const y = clampInt(point.y, rect.y, rect.y + rect.height - 1)
  buffer.drawText(fitText(text, rect.x + rect.width - x), x, y, fg, bg)
}

function lerpPoint(a: Point, b: Point, t: number): Point {
  return {
    x: Math.round(a.x * (1 - t) + b.x * t),
    y: Math.round(a.y * (1 - t) + b.y * t),
  }
}

function drawLine(
  buffer: OptimizedBuffer,
  a: Point,
  b: Point,
  glyph: string,
  fg: RGBA,
  bg: RGBA,
): void {
  let x0 = a.x
  let y0 = a.y
  const x1 = b.x
  const y1 = b.y
  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy

  while (true) {
    buffer.drawText(glyph, x0, y0, fg, bg)
    if (x0 === x1 && y0 === y1) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x0 += sx
    }
    if (e2 <= dx) {
      err += dx
      y0 += sy
    }
  }
}

function validBound(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function validInt(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.floor(value)))
}

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1
}

function paletteIndex(n: number, length: number): number {
  if (length <= 1) return 0
  return Math.min(length - 1, Math.max(0, Math.round(n * (length - 1))))
}

function fitText(text: string, width: number): string {
  if (width <= 0) return ""
  return text.length <= width ? text : text.slice(0, width)
}

function padLeft(text: string, width: number): string {
  return text.length >= width ? text : `${" ".repeat(width - text.length)}${text}`
}

function formatExpiry(expiry: OptionExpiry): string {
  if (typeof expiry === "number") return String(expiry)
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(expiry)
  return match ? `${match[2]}/${match[3]}` : expiry
}

function formatYValue(value: number, yAxis: IvolYAxis, precision: number): string {
  switch (yAxis) {
    case "strike": return value.toFixed(precision)
    case "moneyness": return `${value.toFixed(precision)}x`
    case "logMoneyness": return value.toFixed(precision)
    case "delta": return value.toFixed(precision)
  }
}

function defaultLabelPrecision(yAxis: IvolYAxis): number {
  switch (yAxis) {
    case "strike": return 0
    case "moneyness": return 2
    case "logMoneyness": return 2
    case "delta": return 2
  }
}

function axisLabel(yAxis: IvolYAxis): string {
  switch (yAxis) {
    case "strike": return "strike"
    case "moneyness": return "K/F"
    case "logMoneyness": return "ln(K/F)"
    case "delta": return "delta"
  }
}

function formatIv(value: number): string {
  return `${(value * 100).toFixed(0)}%`
}

export { IvolSurfaceRenderable as IvolSurfaceChart }
