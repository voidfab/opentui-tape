import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions } from "@opentui/core"
import type { Scale, SparkTheme } from "../types.ts"
import { autoScale } from "../cell-math/scale.ts"
import { lineCells } from "../cell-math/line.ts"
import { drawShapeCells } from "../draw.ts"
import { SPARK } from "../charsets/index.ts"
import { defaultSparkTheme } from "../themes/index.ts"

export interface LineChartOptions extends RenderableOptions<LineChartRenderable> {
  data?: ReadonlyArray<number>
  scale?: Scale
  theme?: Partial<SparkTheme>
}

export class LineChartRenderable extends Renderable {
  private data: number[]
  private explicitScale: Scale | null
  private theme: SparkTheme

  constructor(ctx: RenderContext, options: LineChartOptions) {
    super(ctx, options)
    this.data = options.data ? [...options.data] : []
    this.explicitScale = options.scale ?? null
    this.theme = { ...defaultSparkTheme(), ...(options.theme ?? {}) }
  }

  setData(data: ReadonlyArray<number>): void {
    this.data = [...data]
    this.requestRender()
  }

  setScale(scale: Scale | null): void {
    this.explicitScale = scale
    this.requestRender()
  }

  setTheme(partial: Partial<SparkTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  getScale(): Scale | null {
    if (this.explicitScale !== null) return this.explicitScale
    const visible = this.data.slice(-Math.max(1, this.width)).filter(Number.isFinite)
    return visible.length === 0 ? null : autoScale(visible)
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return
    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)
    if (this.data.length === 0) return

    const visible = this.data.slice(-width)
    const scale = this.explicitScale ?? autoScale(visible)
    drawShapeCells(
      buffer,
      lineCells(visible, scale, { x: this.x, y: this.y, width, height }, this.theme),
      SPARK,
    )
  }
}

export { LineChartRenderable as LineChart }
