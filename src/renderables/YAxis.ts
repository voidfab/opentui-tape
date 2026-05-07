import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import type { Scale } from "../types.ts"
import { yAxisTicks, type YAxisOptions } from "../cell-math/y-axis.ts"

export interface YAxisTheme {
  readonly label: RGBA
  readonly axis: RGBA
  readonly bg: RGBA
}

export function defaultYAxisTheme(): YAxisTheme {
  return {
    label: RGBA.fromValues(0.75, 0.75, 0.75, 1),
    axis:  RGBA.fromValues(0.55, 0.55, 0.55, 1),
    bg:    RGBA.fromValues(0,    0,    0,    1),
  }
}

export interface YAxisRenderableOptions extends RenderableOptions<YAxisRenderable> {
  /** Price scale to label. Required; usually shared with the paired Candle. */
  scale?: Scale
  /** Tick spacing (rows between labelled ticks). Default 4. */
  tickSpacing?: number
  /** Decimal precision: explicit number, or `"auto"` to pick by span. Default `"auto"`. */
  precision?: number | "auto"
  /** Width reserved for the right-aligned label, in cells. Default 8. */
  labelWidth?: number
  /** Whether to draw the connector line on the right edge. Default true. */
  drawAxis?: boolean
  /** Theme overrides. */
  theme?: Partial<YAxisTheme>
}

/**
 * A right-aligned, label-only y-axis with a thin connector line on the
 * right edge. Designed to sit immediately to the left of a `Candle` of
 * matching height; share the same `Scale` to keep tick prices honest.
 *
 * Layout:
 *
 *   [ label ][ │ ]
 *
 * `width` covers the full label area + the 1-cell connector. Default
 * `labelWidth=8`, so a 9-wide rect renders the connector at column
 * `width-1`.
 *
 * Pure presentation — caller is responsible for keeping the `scale`
 * in sync with the candle. A composite `Chart` Renderable will own
 * that wiring once it lands; until then, drive it by hand from the
 * demo or the consumer's render loop.
 */
export class YAxisRenderable extends Renderable {
  private currentScale: Scale | null
  private tickSpacing: number
  private precision: number | "auto"
  private labelWidth: number
  private drawAxis: boolean
  private theme: YAxisTheme

  constructor(ctx: RenderContext, options: YAxisRenderableOptions) {
    super(ctx, options)
    this.currentScale = options.scale ?? null
    this.tickSpacing = Math.max(1, Math.floor(options.tickSpacing ?? 4))
    this.precision = options.precision ?? "auto"
    this.labelWidth = Math.max(0, Math.floor(options.labelWidth ?? 8))
    this.drawAxis = options.drawAxis ?? true
    this.theme = { ...defaultYAxisTheme(), ...(options.theme ?? {}) }
  }

  /** Update the price scale and request a redraw. */
  setScale(scale: Scale | null): void {
    this.currentScale = scale
    this.requestRender()
  }

  /** Update the tick spacing (rows between labels). */
  setTickSpacing(spacing: number): void {
    if (Number.isFinite(spacing) && spacing >= 1) {
      this.tickSpacing = Math.floor(spacing)
      this.requestRender()
    }
  }

  /** Merge partial theme overrides. */
  setTheme(partial: Partial<YAxisTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)
    if (this.currentScale === null) return

    const reservedForAxis = this.drawAxis ? 1 : 0
    const labelWidth = Math.max(0, Math.min(this.labelWidth, width - reservedForAxis))

    if (this.drawAxis) {
      const axisCol = this.x + width - 1
      for (let row = 0; row < height; row++) {
        buffer.drawText("│", axisCol, this.y + row, this.theme.axis, this.theme.bg)
      }
    }

    if (labelWidth <= 0) return

    const opts: YAxisOptions = {
      spacing: this.tickSpacing,
      precision: this.precision,
      width: labelWidth,
      includeBottom: true,
    }
    const ticks = yAxisTicks(this.currentScale, height, opts)
    for (const tick of ticks) {
      if (tick.row < 0 || tick.row >= height) continue
      const text = tick.label.length > labelWidth ? tick.label.slice(-labelWidth) : tick.label
      buffer.drawText(text, this.x, this.y + tick.row, this.theme.label, this.theme.bg)
    }
  }
}

export { YAxisRenderable as YAxis }
