import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions } from "@opentui/core"
import type { DepthLevel } from "../types.ts"
import {
  depthLadderCells,
  transformDepthLevels,
  type DepthTheme,
  type DepthViewMode,
} from "../cell-math/depth.ts"
import { drawShapeCells } from "../draw.ts"
import { DEPTH } from "../charsets/index.ts"
import { defaultDepthTheme } from "../themes/index.ts"

export interface DepthLadderOptions extends RenderableOptions<DepthLadderRenderable> {
  /** Initial level set; oldest order in array determines top-to-bottom. */
  levels?: ReadonlyArray<DepthLevel>
  /**
   * Maximum size used to scale bar lengths. If omitted, defaults to the
   * largest size in the current level set; auto-recomputed on each
   * `setLevels` call.
   */
  maxSize?: number
  /** Depth transform mode. Default "level". */
  viewMode?: DepthViewMode
  /** Optional price bucket size; pass null/omit for raw levels. */
  priceGroup?: number | null
  theme?: Partial<DepthTheme>
}

/**
 * One column of horizontal bars — one bar per price level. Bid levels
 * use the bid colour, ask levels the ask colour. Bar length is
 * proportional to size relative to `maxSize` (auto-derived if not given).
 *
 * Use one DepthLadder per side for a classic split bid/ask layout, or one
 * combined for a unified depth view.
 */
export class DepthLadderRenderable extends Renderable {
  private levels: DepthLevel[]
  private explicitMax: number | null
  private viewMode: DepthViewMode
  private priceGroup: number | null
  private theme: DepthTheme

  constructor(ctx: RenderContext, options: DepthLadderOptions) {
    super(ctx, options)
    this.levels = options.levels ? [...options.levels] : []
    this.explicitMax = options.maxSize ?? null
    this.viewMode = options.viewMode ?? "level"
    this.priceGroup = options.priceGroup ?? null
    this.theme = {
      ...defaultDepthTheme(),
      ...(options.theme ?? {}),
    }
  }

  setLevels(levels: ReadonlyArray<DepthLevel>): void {
    this.levels = [...levels]
    this.requestRender()
  }

  setMaxSize(maxSize: number | null): void {
    this.explicitMax = maxSize
    this.requestRender()
  }

  setViewMode(mode: DepthViewMode): void {
    this.viewMode = mode
    this.requestRender()
  }

  setPriceGroup(priceGroup: number | null): void {
    this.priceGroup = priceGroup
    this.requestRender()
  }

  /** Merge partial theme overrides into the current theme. */
  setTheme(partial: Partial<DepthTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer, _deltaTime: number): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)

    if (this.levels.length === 0) return

    const levels = transformDepthLevels(this.levels, {
      mode: this.viewMode,
      priceGroup: this.priceGroup,
    })
    const maxSize = this.explicitMax ?? deriveMax(levels)
    if (maxSize <= 0) return

    drawShapeCells(
      buffer,
      depthLadderCells(levels, maxSize, { x: this.x, y: this.y, width, height }, this.theme),
      DEPTH,
    )
  }
}

function deriveMax(levels: ReadonlyArray<DepthLevel>): number {
  let m = 0
  for (const l of levels) {
    if (Number.isFinite(l.size) && l.size > m) m = l.size
  }
  return m
}

export { DepthLadderRenderable as DepthLadder }
