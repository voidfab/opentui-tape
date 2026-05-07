import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import { CANDLE } from "../charsets/index.ts"
import { drawShapeCells } from "../draw.ts"
import {
  heatmapCells,
  type HeatmapCellsOptions,
  type HeatmapTheme,
} from "../cell-math/heatmap.ts"

export function defaultHeatmapTheme(): HeatmapTheme {
  return {
    palette: [
      RGBA.fromValues(0.20, 0.35, 0.95, 1),
      RGBA.fromValues(0.10, 0.75, 0.85, 1),
      RGBA.fromValues(0.95, 0.80, 0.20, 1),
      RGBA.fromValues(0.95, 0.25, 0.30, 1),
    ],
    bg: RGBA.fromValues(0, 0, 0, 1),
  }
}

export interface HeatmapOptions extends RenderableOptions<HeatmapRenderable> {
  /** Flat row-major grid values. */
  values?: ReadonlyArray<number>
  /** Number of source-grid columns. */
  columns: number
  /** Number of source-grid rows. */
  rows: number
  /** Explicit lower bound. If null/omitted, derived from finite values. */
  min?: number | null
  /** Explicit upper bound. If null/omitted, derived from finite values. */
  max?: number | null
  /** Palette / background overrides. */
  theme?: Partial<HeatmapTheme>
}

/**
 * Generic palette-driven heatmap for numeric grids: correlation matrices,
 * option-chain surfaces, volatility buckets, or any dense scalar field.
 */
export class HeatmapRenderable extends Renderable {
  private values: number[]
  private columns: number
  private rows: number
  private min: number | null
  private max: number | null
  private theme: HeatmapTheme

  constructor(ctx: RenderContext, options: HeatmapOptions) {
    super(ctx, options)
    this.values = options.values ? [...options.values] : []
    this.columns = Math.max(0, Math.floor(options.columns))
    this.rows = Math.max(0, Math.floor(options.rows))
    this.min = validBound(options.min) ? options.min : null
    this.max = validBound(options.max) ? options.max : null
    this.theme = { ...defaultHeatmapTheme(), ...(options.theme ?? {}) }
  }

  setGrid(values: ReadonlyArray<number>, columns = this.columns, rows = this.rows): void {
    this.values = [...values]
    this.columns = Math.max(0, Math.floor(columns))
    this.rows = Math.max(0, Math.floor(rows))
    this.requestRender()
  }

  setDomain(min: number | null, max: number | null): void {
    this.min = validBound(min) ? min : null
    this.max = validBound(max) ? max : null
    this.requestRender()
  }

  setTheme(partial: Partial<HeatmapTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)
    if (this.values.length === 0 || this.columns <= 0 || this.rows <= 0) return

    const opts: HeatmapCellsOptions = {
      ...(this.min !== null ? { min: this.min } : {}),
      ...(this.max !== null ? { max: this.max } : {}),
    }
    drawShapeCells(
      buffer,
      heatmapCells(
        this.values,
        this.columns,
        this.rows,
        { x: this.x, y: this.y, width, height },
        this.theme,
        opts,
      ),
      CANDLE,
    )
  }
}

function validBound(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

export { HeatmapRenderable as Heatmap }
