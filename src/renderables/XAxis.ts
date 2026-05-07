import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import type { OHLC } from "../types.ts"
import { xAxisTicks, renderXAxisRow, type XAxisOptions } from "../cell-math/x-axis.ts"

export interface XAxisTheme {
  readonly label: RGBA
  readonly bg: RGBA
}

export function defaultXAxisTheme(): XAxisTheme {
  return {
    label: RGBA.fromValues(0.55, 0.55, 0.55, 1),
    bg:    RGBA.fromValues(0,    0,    0,    1),
  }
}

export interface XAxisRenderableOptions extends RenderableOptions<XAxisRenderable> {
  /** Bar series — share the same array (or a view) with the paired Candle. */
  bars?: ReadonlyArray<OHLC>
  /** Number of ticks to place across the width. Default 3. */
  tickCount?: number
  /** Bar interval in ms — affects label format and is passed to custom formatters. */
  barInterval?: number
  /** How to format timestamps. See `XAxisOptions.format`. */
  format?: XAxisOptions["format"]
  /** Locale for date/time formatting. */
  locale?: string
  /** Theme overrides. */
  theme?: Partial<XAxisTheme>
}

/**
 * A one-row x-axis with time / date labels. Sized to the same width
 * as the paired `Candle`; bars are right-anchored to match.
 *
 * The row is single-height by design — multi-row labels require a
 * different layout pass and are out of scope for this Renderable.
 * If a label collides with the right edge it shifts left to fit;
 * if it still does not fit, it is dropped silently.
 */
export class XAxisRenderable extends Renderable {
  private bars: OHLC[]
  private tickCount: number
  private barInterval: number
  private format: XAxisOptions["format"]
  private locale: string
  private theme: XAxisTheme

  constructor(ctx: RenderContext, options: XAxisRenderableOptions) {
    super(ctx, options)
    this.bars = options.bars ? [...options.bars] : []
    this.tickCount = Math.max(1, Math.floor(options.tickCount ?? 3))
    this.barInterval = options.barInterval ?? 60_000
    this.format = options.format
    this.locale = options.locale ?? "en-US"
    this.theme = { ...defaultXAxisTheme(), ...(options.theme ?? {}) }
  }

  /** Replace the bar series. */
  setBars(bars: ReadonlyArray<OHLC>): void {
    this.bars = [...bars]
    this.requestRender()
  }

  /** Update the bar interval (affects auto-format choice). */
  setBarInterval(barInterval: number): void {
    if (Number.isFinite(barInterval) && barInterval > 0) {
      this.barInterval = barInterval
      this.requestRender()
    }
  }

  /** Set the number of ticks. */
  setTickCount(count: number): void {
    if (Number.isFinite(count) && count >= 1) {
      this.tickCount = Math.floor(count)
      this.requestRender()
    }
  }

  /** Merge partial theme overrides. */
  setTheme(partial: Partial<XAxisTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)
    if (this.bars.length === 0) return

    const ticks = xAxisTicks(this.bars, width, {
      tickCount: this.tickCount,
      barInterval: this.barInterval,
      locale: this.locale,
      ...(this.format !== undefined ? { format: this.format } : {}),
    })
    const row = renderXAxisRow(ticks, width)
    buffer.drawText(row, this.x, this.y, this.theme.label, this.theme.bg)
  }
}

export { XAxisRenderable as XAxis }
