import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import { CANDLE } from "../charsets/index.ts"
import { heatmapCells, type HeatmapCellsOptions, type HeatmapTheme } from "../cell-math/heatmap.ts"
import {
  buildIvolSurface,
  ivolSurfaceIsoCells,
  type IvolReferencePrice,
  type IvolSurface as IvolSurfaceModel,
  type IvolXAxis,
  type IvolYAxis,
} from "../cell-math/ivol-surface.ts"
import type { OptionExpiry, OptionQuote, OptionType, StrikeOrder } from "../cell-math/options.ts"
import { drawShapeCells } from "../draw.ts"

export interface IvolSurfaceTheme extends HeatmapTheme {
  readonly header: RGBA
  readonly yLabel: RGBA
  readonly axis: RGBA
  readonly legend: RGBA
}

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
  mode?: "heatmap" | "isometric"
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
  private mode: "heatmap" | "isometric"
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
    this.mode = options.mode ?? "heatmap"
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

  setMode(mode: "heatmap" | "isometric"): void {
    this.mode = mode
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)

    const surface = this.surface()
    if (surface.columns <= 0 || surface.rows <= 0) return

    const headerHeight = this.showExpiryLabels ? 1 : 0
    const legendHeight = this.showLegend ? 1 : 0
    const labelWidth = this.visibleYLabelWidth(width)
    const heatRect = {
      x: this.x + labelWidth,
      y: this.y + headerHeight,
      width: width - labelWidth,
      height: height - headerHeight - legendHeight,
    }
    if (heatRect.width <= 0 || heatRect.height <= 0) return

    if (this.showExpiryLabels) this.renderExpiryLabels(buffer, surface, heatRect.x, heatRect.width)
    if (labelWidth > 0) this.renderYLabels(buffer, surface, labelWidth, heatRect.y, heatRect.height)

    const opts: HeatmapCellsOptions = {
      ...(this.min !== null ? { min: this.min } : {}),
      ...(this.max !== null ? { max: this.max } : {}),
    }
    const cells = this.mode === "isometric"
      ? ivolSurfaceIsoCells(surface, heatRect, this.theme, opts)
      : heatmapCells(surface.values, surface.columns, surface.rows, heatRect, this.theme, opts)
    drawShapeCells(buffer, cells, CANDLE)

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
    const mode = this.mode === "isometric" ? " · iso" : ""
    const text = `${domain} · ${side} · y=${axisLabel(this.yAxis)}${mode}`
    buffer.drawText(fitText(text, width), this.x, row, this.theme.legend, this.theme.bg)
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
