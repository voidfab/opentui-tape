import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { BoxRenderable, type BoxOptions, RGBA } from "@opentui/core"
import type { OHLC, Tick, Scale, CandleTheme } from "../types.ts"
import { CandleRenderable } from "./Candle.ts"
import { YAxisRenderable, type YAxisTheme } from "./YAxis.ts"
import { XAxisRenderable, type XAxisTheme } from "./XAxis.ts"
import { InfoBarRenderable, type InfoBarTheme } from "./InfoBar.ts"
import { VolumePaneRenderable } from "./VolumePane.ts"
import {
  PatternAnnotatedRenderable,
  type PatternAnnotatedTheme,
} from "./PatternAnnotated.ts"
import { defaultCandleTheme } from "../themes/index.ts"

export interface ChartTheme {
  /** Candle palette — drives candle, volume, and (by default) annotation colours. */
  readonly candle: CandleTheme
  /** Y-axis label/connector palette. Defaults derived from `candle`. */
  readonly yAxis?: Partial<YAxisTheme>
  /** X-axis label palette. Defaults derived from `candle`. */
  readonly xAxis?: Partial<XAxisTheme>
  /** InfoBar palette. Defaults derived from `candle`. */
  readonly infoBar?: Partial<InfoBarTheme>
  /** Pattern annotation palette. Defaults follow `candle.bull/bear/doji`. */
  readonly annotation?: Partial<PatternAnnotatedTheme>
}

export interface ChartOptions extends BoxOptions<ChartRenderable> {
  /** Symbol displayed at the left of the InfoBar. Required for the InfoBar to read sensibly. */
  symbol?: string
  /** Initial bar series. */
  bars?: ReadonlyArray<OHLC>
  /** Bar interval in ms — affects bar-roll, x-axis label format, and onTick aggregation. Default 60_000. */
  barInterval?: number
  /** Optional explicit price scale; pass `null` (default) for auto-scale from visible bars. */
  scale?: Scale | null
  /** Confidence floor for the PatternAnnotated overlay. Default 0.50. */
  confidenceFloor?: number

  /** Show the InfoBar at the top. Default true. */
  showInfoBar?: boolean
  /** Show the PatternAnnotated marker row above the candle. Default true. */
  showAnnotation?: boolean
  /** Show the Y-axis column to the left of the candle. Default true. */
  showYAxis?: boolean
  /** Show the X-axis row at the bottom of the chart column. Default true. */
  showXAxis?: boolean
  /** Show the column-aligned VolumePane below the candle. Default true. */
  showVolume?: boolean

  /** Width of the Y-axis column in cells. Default 9. */
  yAxisWidth?: number
  /** Height of the volume pane in cells. Default 4. */
  volumeHeight?: number
  /** Tick spacing on the Y-axis (rows between labels). Default 4. */
  yAxisTickSpacing?: number
  /** Y-axis decimal precision; "auto" picks by span. Default "auto". */
  yAxisPrecision?: number | "auto"
  /** Number of ticks across the X-axis. Default 5. */
  xAxisTickCount?: number
  /** X-axis label format / locale. */
  xAxisFormat?: "time" | "date" | "datetime" | ((ts: number, barInterval: number) => string)
  xAxisLocale?: string

  /** Theme bundle. Sub-renderable themes derive from `theme.candle` when not set explicitly. */
  theme?: Partial<ChartTheme>
}

/**
 * A composite candlestick chart that wires together the candle body,
 * Y-axis, X-axis, InfoBar, VolumePane, and PatternAnnotated overlay
 * with a single configuration. Uses flexbox internally to keep the
 * candle and its volume / x-axis sub-panes column-aligned with the
 * y-axis label column.
 *
 * Designed as a drop-in for "give me a chart" use cases. For ad-hoc
 * compositions (e.g. a candle paired with a depth ladder, or a chart
 * embedded in a multi-pane dashboard), instantiate the constituent
 * Renderables directly — Chart is just opinionated wiring on top.
 *
 * Resize-aware by default: sub-renderables use percentage-based widths
 * so the chart reflows when the parent rect changes.
 */
export class ChartRenderable extends BoxRenderable {
  // Sub-renderables — exposed so consumers can reach in for advanced
  // tweaks (e.g. setting a custom InfoBar summary) without the Chart
  // having to wrap every method.
  readonly candle: CandleRenderable
  readonly yAxis: YAxisRenderable | null
  readonly xAxis: XAxisRenderable | null
  readonly infoBar: InfoBarRenderable | null
  readonly volume: VolumePaneRenderable | null
  readonly annotation: PatternAnnotatedRenderable | null

  private symbol: string
  private theme: ChartTheme
  private bars: OHLC[]
  private barInterval: number

  constructor(ctx: RenderContext, options: ChartOptions) {
    // Strip Chart-specific options from the BoxRenderable super call so
    // TypeScript doesn't pick up the Chart-specialised hook signatures.
    const {
      symbol: _symbol,
      bars: _bars,
      barInterval: _barInterval,
      scale: _scale,
      confidenceFloor: _confidenceFloor,
      showInfoBar: _showInfoBar,
      showAnnotation: _showAnnotation,
      showYAxis: _showYAxis,
      showXAxis: _showXAxis,
      showVolume: _showVolume,
      yAxisWidth: _yAxisWidth,
      volumeHeight: _volumeHeight,
      yAxisTickSpacing: _yAxisTickSpacing,
      yAxisPrecision: _yAxisPrecision,
      xAxisTickCount: _xAxisTickCount,
      xAxisFormat: _xAxisFormat,
      xAxisLocale: _xAxisLocale,
      theme: _theme,
      ...boxOptions
    } = options
    super(ctx, {
      ...(boxOptions as BoxOptions<BoxRenderable>),
      flexDirection: "column",
      backgroundColor: options.backgroundColor ?? RGBA.fromValues(0, 0, 0, 1),
    })

    this.symbol = options.symbol ?? ""
    this.barInterval = options.barInterval ?? 60_000
    this.bars = options.bars ? [...options.bars] : []

    const baseTheme: CandleTheme = {
      ...defaultCandleTheme(),
      ...(options.theme?.candle ?? {}),
    }
    this.theme = {
      candle: baseTheme,
      ...(options.theme?.yAxis !== undefined ? { yAxis: options.theme.yAxis } : {}),
      ...(options.theme?.xAxis !== undefined ? { xAxis: options.theme.xAxis } : {}),
      ...(options.theme?.infoBar !== undefined ? { infoBar: options.theme.infoBar } : {}),
      ...(options.theme?.annotation !== undefined ? { annotation: options.theme.annotation } : {}),
    }

    const showInfoBar    = options.showInfoBar    ?? true
    const showAnnotation = options.showAnnotation ?? true
    const showYAxis      = options.showYAxis      ?? true
    const showXAxis      = options.showXAxis      ?? true
    const showVolume     = options.showVolume     ?? true

    const yAxisWidth     = Math.max(1, Math.floor(options.yAxisWidth    ?? 9))
    const volumeHeight   = Math.max(1, Math.floor(options.volumeHeight  ?? 4))

    // ─── InfoBar (top, full width) ─────────────────────────────────────────
    if (showInfoBar) {
      this.infoBar = new InfoBarRenderable(ctx, {
        width: "100%",
        height: 1,
        symbol: this.symbol,
        bars: this.bars,
        ...(this.theme.infoBar ? { theme: this.theme.infoBar } : {}),
      })
      this.add(this.infoBar)
    } else {
      this.infoBar = null
    }

    // ─── Content row (Y-axis column + chart column) ───────────────────────
    const contentRow = new BoxRenderable(ctx, {
      flexDirection: "row",
      width: "100%",
      flexGrow: 1,
      backgroundColor: baseTheme.bg,
    })
    this.add(contentRow)

    if (showYAxis) {
      const yAxisCol = new BoxRenderable(ctx, {
        flexDirection: "column",
        width: yAxisWidth,
        height: "100%",
        backgroundColor: baseTheme.bg,
      })
      contentRow.add(yAxisCol)

      // Spacer for the annotation row so y-axis aligns with the candle body.
      if (showAnnotation) {
        yAxisCol.add(new BoxRenderable(ctx, { width: "100%", height: 1, backgroundColor: baseTheme.bg }))
      }

      this.yAxis = new YAxisRenderable(ctx, {
        width: "100%",
        flexGrow: 1,
        ...(options.scale !== undefined && options.scale !== null ? { scale: options.scale } : {}),
        tickSpacing: options.yAxisTickSpacing ?? 4,
        precision: options.yAxisPrecision ?? "auto",
        labelWidth: yAxisWidth - 1,
        ...(this.theme.yAxis ? { theme: this.theme.yAxis } : {}),
      })
      yAxisCol.add(this.yAxis)

      // Spacers for the volume + x-axis rows below the candle.
      if (showVolume) {
        yAxisCol.add(new BoxRenderable(ctx, { width: "100%", height: volumeHeight, backgroundColor: baseTheme.bg }))
      }
      if (showXAxis) {
        yAxisCol.add(new BoxRenderable(ctx, { width: "100%", height: 1, backgroundColor: baseTheme.bg }))
      }
    } else {
      this.yAxis = null
    }

    const chartCol = new BoxRenderable(ctx, {
      flexDirection: "column",
      flexGrow: 1,
      height: "100%",
      backgroundColor: baseTheme.bg,
    })
    contentRow.add(chartCol)

    if (showAnnotation) {
      this.annotation = new PatternAnnotatedRenderable(ctx, {
        width: "100%",
        height: 1,
        bars: this.bars,
        confidenceFloor: options.confidenceFloor ?? 0.50,
        ...(this.theme.annotation ? { theme: this.theme.annotation } : {}),
      })
      chartCol.add(this.annotation)
    } else {
      this.annotation = null
    }

    this.candle = new CandleRenderable(ctx, {
      width: "100%",
      flexGrow: 1,
      bars: this.bars,
      barInterval: this.barInterval,
      theme: baseTheme,
      ...(options.scale !== undefined && options.scale !== null ? { scale: options.scale } : {}),
    })
    chartCol.add(this.candle)

    if (showVolume) {
      this.volume = new VolumePaneRenderable(ctx, {
        width: "100%",
        height: volumeHeight,
        bars: this.bars,
        theme: baseTheme,
      })
      chartCol.add(this.volume)
    } else {
      this.volume = null
    }

    if (showXAxis) {
      this.xAxis = new XAxisRenderable(ctx, {
        width: "100%",
        height: 1,
        bars: this.bars,
        barInterval: this.barInterval,
        tickCount: options.xAxisTickCount ?? 5,
        ...(options.xAxisFormat !== undefined ? { format: options.xAxisFormat } : {}),
        ...(options.xAxisLocale !== undefined ? { locale: options.xAxisLocale } : {}),
        ...(this.theme.xAxis ? { theme: this.theme.xAxis } : {}),
      })
      chartCol.add(this.xAxis)
    } else {
      this.xAxis = null
    }

    // Seed derived state once so the y-axis has a scale on its first
    // render. `setBars` / `onTick` re-fan-out on subsequent updates,
    // and `renderSelf` keeps the y-axis honest if the candle's
    // auto-scale shifts between frames.
    this.refreshDerivedFromCandle()
  }

  /** Replace the bar series across all sub-renderables. */
  setBars(bars: ReadonlyArray<OHLC>): void {
    this.bars = [...bars]
    this.candle.setBars(this.bars)
    this.refreshDerivedFromCandle()
  }

  /** Apply a tick to the candle and propagate the resulting bar state to peers. */
  onTick(tick: Tick): void {
    this.candle.onTick(tick)
    this.bars = this.candle.getBars().slice()
    this.refreshDerivedFromCandle()
  }

  /** Update the symbol shown in the InfoBar. */
  setSymbol(symbol: string): void {
    this.symbol = symbol
    this.infoBar?.setSymbol(symbol)
  }

  /** Update the bar interval on the candle and x-axis. */
  setBarInterval(barInterval: number): void {
    if (!Number.isFinite(barInterval) || barInterval <= 0) return
    this.barInterval = barInterval
    this.candle.setBarInterval(barInterval)
    this.xAxis?.setBarInterval(barInterval)
  }

  /** Pin or unpin the price scale. Pass `null` to revert to auto-scale. */
  setScale(scale: Scale | null): void {
    this.candle.setScale(scale)
    if (scale !== null) this.yAxis?.setScale(scale)
  }

  /** Adjust the pattern-annotation confidence floor. */
  setConfidenceFloor(floor: number): void {
    this.annotation?.setConfidenceFloor(floor)
  }

  /**
   * Apply a partial theme bundle. The candle palette is the source of
   * truth; sub-renderable themes are derived from it unless an override
   * is provided. Pass `theme: { candle: ... }` for the simple case.
   */
  setTheme(partial: Partial<ChartTheme>): void {
    const candleTheme: CandleTheme = { ...this.theme.candle, ...(partial.candle ?? {}) }
    this.theme = {
      candle: candleTheme,
      ...(partial.yAxis      !== undefined ? { yAxis: partial.yAxis }           : (this.theme.yAxis      ? { yAxis: this.theme.yAxis }           : {})),
      ...(partial.xAxis      !== undefined ? { xAxis: partial.xAxis }           : (this.theme.xAxis      ? { xAxis: this.theme.xAxis }           : {})),
      ...(partial.infoBar    !== undefined ? { infoBar: partial.infoBar }       : (this.theme.infoBar    ? { infoBar: this.theme.infoBar }       : {})),
      ...(partial.annotation !== undefined ? { annotation: partial.annotation } : (this.theme.annotation ? { annotation: this.theme.annotation } : {})),
    }

    this.candle.setTheme(candleTheme)
    this.volume?.setTheme(candleTheme)

    if (partial.yAxis ?? this.theme.yAxis) {
      this.yAxis?.setTheme(partial.yAxis ?? this.theme.yAxis ?? {})
    }
    if (partial.xAxis ?? this.theme.xAxis) {
      this.xAxis?.setTheme(partial.xAxis ?? this.theme.xAxis ?? {})
    }
    if (partial.infoBar ?? this.theme.infoBar) {
      this.infoBar?.setTheme(partial.infoBar ?? this.theme.infoBar ?? {})
    }
    if (partial.annotation ?? this.theme.annotation) {
      this.annotation?.setTheme(partial.annotation ?? this.theme.annotation ?? {})
    }
  }

  /**
   * Per-frame refresh of derived state. The Candle's auto-scale uses
   * its width to pick a visible window; that width is only known after
   * layout, so we sync the y-axis once per frame to keep tick prices
   * accurate as the candle's auto-scale shifts. Also handles the
   * autofit-on-resize case — a parent rect change reflows the candle
   * and the y-axis follows automatically.
   */
  protected override renderSelf(buffer: OptimizedBuffer): void {
    super.renderSelf(buffer)
    if (this.yAxis !== null) {
      const scale = this.candle.getScale()
      if (scale !== null) this.yAxis.setScale(scale)
    }
  }

  // ─── Internals ───────────────────────────────────────────────────────────

  /**
   * After candle state changes (`setBars` / `onTick`), fan out the
   * fresh bar series and effective scale to all peer renderables so
   * they stay frame-coherent.
   */
  private refreshDerivedFromCandle(): void {
    this.infoBar?.setBars(this.bars)
    this.annotation?.setBars(this.bars)
    this.xAxis?.setBars(this.bars)
    this.volume?.setBars(this.bars)
    const scale = this.candle.getScale()
    if (scale !== null) this.yAxis?.setScale(scale)
  }
}

export { ChartRenderable as Chart }
