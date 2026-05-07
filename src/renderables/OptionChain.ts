import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import { CANDLE } from "../charsets/index.ts"
import { drawShapeCells } from "../draw.ts"
import { heatmapCells, type HeatmapCellsOptions, type HeatmapTheme } from "../cell-math/heatmap.ts"
import {
  buildOptionChainSurface,
  type OptionExpiry,
  type OptionMetric,
  type OptionQuote,
  type OptionSurface,
  type OptionType,
  type StrikeOrder,
} from "../cell-math/options.ts"

export interface OptionChainTheme extends HeatmapTheme {
  /** Expiry header label colour. */
  readonly header: RGBA
  /** Strike label colour. */
  readonly strike: RGBA
  /** Faint axis/gap colour for empty chrome cells. */
  readonly axis: RGBA
}

export function defaultOptionChainTheme(): OptionChainTheme {
  return {
    palette: [
      RGBA.fromValues(0.16, 0.30, 0.82, 1),
      RGBA.fromValues(0.08, 0.70, 0.78, 1),
      RGBA.fromValues(0.92, 0.76, 0.18, 1),
      RGBA.fromValues(0.94, 0.22, 0.30, 1),
    ],
    bg: RGBA.fromValues(0, 0, 0, 1),
    header: RGBA.fromValues(0.72, 0.72, 0.72, 1),
    strike: RGBA.fromValues(0.62, 0.62, 0.62, 1),
    axis: RGBA.fromValues(0.30, 0.30, 0.30, 1),
  }
}

export interface OptionChainOptions extends RenderableOptions<OptionChainRenderable> {
  /** Option quotes to project into the surface. */
  quotes?: ReadonlyArray<OptionQuote>
  /** Heatmap metric. Default "iv". */
  metric?: OptionMetric
  /** Optional contract-side filter. Pass null/omit to aggregate both sides. */
  optionType?: OptionType | null
  /** Explicit expiry columns. If omitted, derived from quotes. */
  expiries?: ReadonlyArray<OptionExpiry>
  /** Explicit strike rows. If omitted, derived from quotes. */
  strikes?: ReadonlyArray<number>
  /** Row order for auto-derived strikes. Default "descending". */
  strikeOrder?: StrikeOrder
  /** Explicit lower bound. If null/omitted, derived from visible values. */
  min?: number | null
  /** Explicit upper bound. If null/omitted, derived from visible values. */
  max?: number | null
  /** Decimals shown in strike labels. Default 0. */
  strikePrecision?: number
  /** Width allocated to strike labels before the heat surface. Default 7. */
  strikeLabelWidth?: number
  /** Show the top expiry header row. Default true. */
  showExpiryLabels?: boolean
  /** Show left strike labels. Default true. */
  showStrikeLabels?: boolean
  /** Palette and label colours. */
  theme?: Partial<OptionChainTheme>
}

/**
 * Shell option-chain surface: strike rows, expiry columns, and an IV/OI
 * heatmap. It intentionally stays a thin labelled layer over `heatmapCells`
 * so future Greeks, cursor, and call/put split panels can reuse the same
 * grid projection.
 */
export class OptionChainRenderable extends Renderable {
  private quotes: OptionQuote[]
  private metric: OptionMetric
  private optionType: OptionType | null
  private expiries: OptionExpiry[] | null
  private strikes: number[] | null
  private strikeOrder: StrikeOrder
  private min: number | null
  private max: number | null
  private strikePrecision: number
  private strikeLabelWidth: number
  private showExpiryLabels: boolean
  private showStrikeLabels: boolean
  private theme: OptionChainTheme

  constructor(ctx: RenderContext, options: OptionChainOptions) {
    super(ctx, options)
    this.quotes = options.quotes ? [...options.quotes] : []
    this.metric = options.metric ?? "iv"
    this.optionType = options.optionType ?? null
    this.expiries = options.expiries ? [...options.expiries] : null
    this.strikes = options.strikes ? [...options.strikes] : null
    this.strikeOrder = options.strikeOrder ?? "descending"
    this.min = validBound(options.min) ? options.min : null
    this.max = validBound(options.max) ? options.max : null
    this.strikePrecision = clampInt(options.strikePrecision ?? 0, 0, 8)
    this.strikeLabelWidth = Math.max(0, Math.floor(options.strikeLabelWidth ?? 7))
    this.showExpiryLabels = options.showExpiryLabels ?? true
    this.showStrikeLabels = options.showStrikeLabels ?? true
    this.theme = { ...defaultOptionChainTheme(), ...(options.theme ?? {}) }
  }

  setQuotes(quotes: ReadonlyArray<OptionQuote>): void {
    this.quotes = [...quotes]
    this.requestRender()
  }

  setMetric(metric: OptionMetric): void {
    this.metric = metric
    this.requestRender()
  }

  setOptionType(optionType: OptionType | null): void {
    this.optionType = optionType
    this.requestRender()
  }

  setAxes(expiries: ReadonlyArray<OptionExpiry> | null, strikes: ReadonlyArray<number> | null): void {
    this.expiries = expiries ? [...expiries] : null
    this.strikes = strikes ? [...strikes] : null
    this.requestRender()
  }

  setDomain(min: number | null, max: number | null): void {
    this.min = validBound(min) ? min : null
    this.max = validBound(max) ? max : null
    this.requestRender()
  }

  setTheme(partial: Partial<OptionChainTheme>): void {
    this.theme = { ...this.theme, ...partial }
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
    const labelWidth = this.visibleStrikeLabelWidth(width)
    const heatRect = {
      x: this.x + labelWidth,
      y: this.y + headerHeight,
      width: width - labelWidth,
      height: height - headerHeight,
    }
    if (heatRect.width <= 0 || heatRect.height <= 0) return

    if (this.showExpiryLabels) this.renderExpiryLabels(buffer, surface, heatRect.x, heatRect.width)
    if (labelWidth > 0) this.renderStrikeLabels(buffer, surface, labelWidth, heatRect.y, heatRect.height)

    const opts: HeatmapCellsOptions = {
      ...(this.min !== null ? { min: this.min } : {}),
      ...(this.max !== null ? { max: this.max } : {}),
    }
    drawShapeCells(
      buffer,
      heatmapCells(
        surface.values,
        surface.columns,
        surface.rows,
        heatRect,
        this.theme,
        opts,
      ),
      CANDLE,
    )
  }

  private surface(): OptionSurface {
    return buildOptionChainSurface(this.quotes, {
      metric: this.metric,
      optionType: this.optionType,
      ...(this.expiries !== null ? { expiries: this.expiries } : {}),
      ...(this.strikes !== null ? { strikes: this.strikes } : {}),
      strikeOrder: this.strikeOrder,
    })
  }

  private visibleStrikeLabelWidth(totalWidth: number): number {
    if (!this.showStrikeLabels || this.strikeLabelWidth <= 0) return 0
    return Math.min(this.strikeLabelWidth + 1, Math.max(0, totalWidth - 1))
  }

  private renderExpiryLabels(
    buffer: OptimizedBuffer,
    surface: OptionSurface,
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

  private renderStrikeLabels(
    buffer: OptimizedBuffer,
    surface: OptionSurface,
    labelWidth: number,
    heatY: number,
    heatHeight: number,
  ): void {
    const textWidth = Math.max(0, labelWidth - 1)
    if (textWidth <= 0) return

    for (let y = 0; y < heatHeight; y++) {
      const srcY = Math.min(surface.rows - 1, Math.floor((y * surface.rows) / heatHeight))
      const strike = surface.strikes[srcY]
      if (strike === undefined) continue

      const label = padLeft(fitText(strike.toFixed(this.strikePrecision), textWidth), textWidth)
      buffer.drawText(label, this.x, heatY + y, this.theme.strike, this.theme.bg)
      buffer.drawText(" ", this.x + textWidth, heatY + y, this.theme.axis, this.theme.bg)
    }
  }
}

function validBound(value: number | null | undefined): value is number {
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

export { OptionChainRenderable as OptionChain }
