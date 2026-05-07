import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions } from "@opentui/core"
import type { Scale, SparkTheme } from "../types.ts"
import { sparkCells } from "../cell-math/spark.ts"
import { autoScale } from "../cell-math/scale.ts"
import { drawShapeCells } from "../draw.ts"
import { SPARK } from "../charsets/index.ts"
import { defaultSparkTheme } from "../themes/index.ts"

export interface SparklineOptions extends RenderableOptions<SparklineRenderable> {
  data?: ReadonlyArray<number>
  scale?: Scale
  theme?: Partial<SparkTheme>
}

/**
 * A streaming sparkline. One column per data point, eighth-block fill from
 * the bottom of the rect to the data value. Right-anchored.
 */
export class SparklineRenderable extends Renderable {
  private data: number[]
  private explicitScale: Scale | null
  private theme: SparkTheme

  constructor(ctx: RenderContext, options: SparklineOptions) {
    super(ctx, options)
    this.data = options.data ? [...options.data] : []
    this.explicitScale = options.scale ?? null
    this.theme = {
      ...defaultSparkTheme(),
      ...(options.theme ?? {}),
    }
  }

  setData(data: ReadonlyArray<number>): void {
    this.data = [...data]
    this.requestRender()
  }

  /** Merge partial theme overrides into the current theme. */
  setTheme(partial: Partial<SparkTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  /** Append one value to the series, dropping the oldest if at capacity. */
  push(value: number, capacity?: number): void {
    if (!Number.isFinite(value)) return
    this.data.push(value)
    if (capacity !== undefined && this.data.length > capacity) {
      this.data.shift()
    }
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer, _deltaTime: number): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)

    if (this.data.length === 0) return

    const visible = this.data.slice(-width)
    const scale = this.explicitScale ?? autoScale(visible)

    drawShapeCells(
      buffer,
      sparkCells(visible, scale, { x: this.x, y: this.y, width, height }, this.theme),
      SPARK,
    )
  }
}

export { SparklineRenderable as Sparkline }
