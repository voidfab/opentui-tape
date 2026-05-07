import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions } from "@opentui/core"
import type { OHLC, CandleTheme } from "../types.ts"
import { volumePaneCells, type VolumePaneOptions } from "../cell-math/volume-pane.ts"
import { drawShapeCells } from "../draw.ts"
import { CANDLE } from "../charsets/index.ts"
import { defaultCandleTheme } from "../themes/index.ts"

export interface VolumePaneRenderableOptions extends RenderableOptions<VolumePaneRenderable> {
  /** Bar series — share the same array (or trailing window) with the paired Candle. */
  bars?: ReadonlyArray<OHLC>
  /**
   * Explicit max volume for the y-axis. Pass `null` (or omit) to derive
   * it from the visible bars on every frame.
   */
  maxVolume?: number | null
  /** Render zero-volume bars as a 1-cell stub at the bottom row. Default false. */
  zeroAsStub?: boolean
  /** Theme override — defaults to `defaultCandleTheme()` so bull/bear/doji align with a paired Candle. */
  theme?: Partial<CandleTheme>
}

/**
 * A column-aligned volume pane: one bar per OHLC entry, right-anchored
 * to match the paired `Candle`. Bar height represents volume scaled to
 * `maxVolume` (auto-derived from visible bars if not set). Bar color
 * follows the candle's bull/bear/doji palette based on the sign of
 * `close - open`.
 *
 * Designed to replace a generic `Sparkline` for volume display when
 * column alignment with the candle matters — pattern recognition,
 * volume-confirmation analysis, etc. For un-aligned smoothing-over-time
 * use cases, prefer `Sparkline`.
 */
export class VolumePaneRenderable extends Renderable {
  private bars: OHLC[]
  private explicitMax: number | null
  private zeroAsStub: boolean
  private theme: CandleTheme

  constructor(ctx: RenderContext, options: VolumePaneRenderableOptions) {
    super(ctx, options)
    this.bars = options.bars ? [...options.bars] : []
    this.explicitMax = options.maxVolume ?? null
    this.zeroAsStub = options.zeroAsStub ?? false
    this.theme = { ...defaultCandleTheme(), ...(options.theme ?? {}) }
  }

  /** Replace the bar series. */
  setBars(bars: ReadonlyArray<OHLC>): void {
    this.bars = [...bars]
    this.requestRender()
  }

  /** Set explicit max volume, or `null` to revert to auto. */
  setMaxVolume(max: number | null): void {
    this.explicitMax = max !== null && Number.isFinite(max) && max > 0 ? max : null
    this.requestRender()
  }

  /** Toggle the zero-as-stub rendering option. */
  setZeroAsStub(value: boolean): void {
    this.zeroAsStub = value
    this.requestRender()
  }

  /** Merge partial theme overrides. */
  setTheme(partial: Partial<CandleTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)
    if (this.bars.length === 0) return

    const opts: VolumePaneOptions = {
      zeroAsStub: this.zeroAsStub,
      ...(this.explicitMax !== null ? { maxVolume: this.explicitMax } : {}),
    }
    drawShapeCells(
      buffer,
      volumePaneCells(this.bars, { x: this.x, y: this.y, width, height }, this.theme, opts),
      CANDLE,
    )
  }
}

export { VolumePaneRenderable as VolumePane }
