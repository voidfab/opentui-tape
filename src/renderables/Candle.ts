import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions } from "@opentui/core"
import type { OHLC, Scale, Tick, CandleTheme } from "../types.ts"
import { candleCells, type CandleStyle } from "../cell-math/candle.ts"
import { autoScale } from "../cell-math/scale.ts"
import { drawShapeCells } from "../draw.ts"
import { CANDLE, CANDLE_BOX } from "../charsets/index.ts"
import { defaultCandleTheme } from "../themes/index.ts"

export interface CandleOptions extends RenderableOptions<CandleRenderable> {
  /** Initial bar series, oldest first. */
  bars?: ReadonlyArray<OHLC>
  /** Y-axis scale. If omitted, derived from bars and auto-fit on each update. */
  scale?: Scale
  /** Bar width in milliseconds — used by `onTick` to decide bar-roll. */
  barInterval?: number
  /** Theme overrides. */
  theme?: Partial<CandleTheme>
  /**
   * Visual style. `"block"` (default) uses solid block characters
   * (`█▀▄│`) — strong contrast, heavier visual weight. `"box"` uses
   * heavy/light box-drawing characters (`┃╻╹╽╿│╷╵`) for a lighter,
   * more line-like presentation matching `cli-candlestick-chart` and
   * `py-candlestick-chart`. `"bar"` uses one-column OHLC stems with
   * left/right ticks (`┤│├┼`).
   */
  style?: CandleStyle
}

/**
 * A streaming candlestick chart.
 *
 * Bars are right-anchored: the most recent bar sits at the right edge of
 * the renderable. Older bars scroll off the left.
 *
 * Sub-cell precision: high/low/open/close are mapped to fractional rows so
 * a candle whose body ends partway through a cell renders an eighth-block
 * rather than rounding to whole cells.
 */
export class CandleRenderable extends Renderable {
  private bars: OHLC[]
  private explicitScale: Scale | null
  private theme: CandleTheme
  private barInterval: number
  private style: CandleStyle

  constructor(ctx: RenderContext, options: CandleOptions) {
    super(ctx, options)
    this.bars = options.bars ? [...options.bars] : []
    this.explicitScale = options.scale ?? null
    this.barInterval = options.barInterval ?? 60_000
    this.style = options.style ?? "block"
    this.theme = {
      ...defaultCandleTheme(),
      ...(options.theme ?? {}),
    }
  }

  /** Switch between block and box rendering at runtime. */
  setStyle(style: CandleStyle): void {
    if (style !== this.style) {
      this.style = style
      this.requestRender()
    }
  }

  getStyle(): CandleStyle {
    return this.style
  }

  /**
   * Replace the entire bar series and request a redraw.
   * Use this for backfill / scale changes; for live ticks call `onTick`.
   */
  setBars(bars: ReadonlyArray<OHLC>): void {
    this.bars = [...bars]
    this.requestRender()
  }

  /** Override the y-axis scale; pass `null` to revert to auto-scale. */
  setScale(scale: Scale | null): void {
    this.explicitScale = scale
    this.requestRender()
  }

  /** Merge partial theme overrides into the current theme. */
  setTheme(partial: Partial<CandleTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  /**
   * Read-only snapshot of the current bar series, oldest first.
   * Returned as a defensive copy so callers can safely store / iterate
   * without observing later mutations from `onTick` / `setBars`.
   * Use with `classify()` from `opentui-tape/patterns` for live pattern
   * detection without re-implementing the bar-aggregation in user code.
   */
  getBars(): ReadonlyArray<OHLC> {
    return this.bars.slice()
  }

  /**
   * The price scale currently used for rendering — either the explicit
   * scale set via `setScale()` / constructor option, or the auto-scale
   * derived from the visible bars on the most recent render.
   *
   * Returns `null` if no bars are present and no explicit scale is set.
   * Useful for paired Renderables (Y-axis, volume pane) that need to
   * stay aligned with the candle's row mapping.
   */
  getScale(): Scale | null {
    if (this.explicitScale !== null) return this.explicitScale
    if (this.bars.length === 0) return null
    const visible = this.bars.slice(-Math.max(1, this.width))
    return autoScale(flattenPrices(visible))
  }

  /** Reset the bar-roll interval (used by `onTick` to bucket new bars). */
  setBarInterval(barInterval: number): void {
    if (Number.isFinite(barInterval) && barInterval > 0) {
      this.barInterval = barInterval
    }
  }

  /**
   * Apply a single tick to the trailing bar (mutates close/high/low) or
   * roll a new bar if `tick.ts` falls outside the trailing bar's interval.
   *
   * Designed for hot-path use: minimal allocation, only requests a render
   * when the visible OHLC values actually change.
   */
  onTick(tick: Tick): void {
    if (!Number.isFinite(tick.price)) return
    const last = this.bars[this.bars.length - 1]
    const bucketStart = Math.floor(tick.ts / this.barInterval) * this.barInterval
    const tickSize = (tick.size !== undefined && Number.isFinite(tick.size) && tick.size >= 0)
      ? tick.size
      : 0

    if (last === undefined || bucketStart > last.ts) {
      this.bars.push({
        ts: bucketStart,
        open: tick.price,
        high: tick.price,
        low: tick.price,
        close: tick.price,
        ...(tickSize > 0 ? { volume: tickSize } : {}),
      })
      this.requestRender()
      return
    }

    // No price change AND no incoming size → nothing to accumulate;
    // skip the render request to keep the hot path quiet.
    const priceUnchanged = tick.price === last.close
      && tick.price <= last.high
      && tick.price >= last.low
    if (priceUnchanged && tickSize === 0) return

    const accumulatedVolume = (last.volume ?? 0) + tickSize
    const updated: OHLC = {
      ts: last.ts,
      open: last.open,
      high: tick.price > last.high ? tick.price : last.high,
      low:  tick.price < last.low  ? tick.price : last.low,
      close: tick.price,
      ...(accumulatedVolume > 0 ? { volume: accumulatedVolume } : {}),
    }
    this.bars[this.bars.length - 1] = updated
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer, _deltaTime: number): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    // Clear our rect first so stale glyphs from a previous frame don't
    // leak through — most visible when the y-axis scale shifts as a new
    // local high or low arrives and old wicks would otherwise persist.
    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)

    if (this.bars.length === 0) return

    const visible = this.bars.slice(-width)
    const scale = this.explicitScale ?? autoScale(flattenPrices(visible))

    drawShapeCells(
      buffer,
      candleCells(
        visible, scale,
        { x: this.x, y: this.y, width, height },
        this.theme,
        { style: this.style },
      ),
      this.style === "box" ? CANDLE_BOX : CANDLE,
    )
  }
}

function flattenPrices(bars: ReadonlyArray<OHLC>): number[] {
  const out: number[] = []
  for (const b of bars) {
    out.push(b.high, b.low)
  }
  return out
}

export { CandleRenderable as Candle }
