import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import type { Scale } from "../types.ts"
import { priceToRow, validateScale } from "../cell-math/scale.ts"

export interface LivePriceLineTheme {
  readonly line: RGBA
  readonly label: RGBA
  readonly labelBg: RGBA
  readonly bg: RGBA
}

export function defaultLivePriceLineTheme(): LivePriceLineTheme {
  return {
    line: RGBA.fromValues(0.35, 0.85, 0.78, 1),
    label: RGBA.fromValues(1, 1, 1, 1),
    labelBg: RGBA.fromValues(0.25, 0.65, 0.58, 1),
    bg: RGBA.fromValues(0, 0, 0, 1),
  }
}

export interface LivePriceLineOptions extends RenderableOptions<LivePriceLineRenderable> {
  price?: number | null
  scale?: Scale | null
  pricePrecision?: number
  showLabel?: boolean
  lineGlyph?: string
  dashEvery?: number
  clamp?: boolean
  theme?: Partial<LivePriceLineTheme>
}

/**
 * Overlay layer for the current/live price. Draws a dotted horizontal
 * guide at the price row and, when space allows, a right-edge label.
 *
 * The renderable intentionally does not clear its rectangle; it is meant
 * to sit above a chart in z-order and only ink the guide/label cells.
 */
export class LivePriceLineRenderable extends Renderable {
  private price: number | null
  private scale: Scale | null
  private pricePrecision: number
  private showLabel: boolean
  private lineGlyph: string
  private dashEvery: number
  private clamp: boolean
  private theme: LivePriceLineTheme

  constructor(ctx: RenderContext, options: LivePriceLineOptions) {
    super(ctx, options)
    this.price = options.price ?? null
    this.scale = options.scale ?? null
    this.pricePrecision = clampInt(options.pricePrecision ?? 2, 0, 8)
    this.showLabel = options.showLabel ?? true
    this.lineGlyph = firstGlyph(options.lineGlyph ?? "·")
    this.dashEvery = Math.max(1, Math.floor(options.dashEvery ?? 2))
    this.clamp = options.clamp ?? true
    this.theme = { ...defaultLivePriceLineTheme(), ...(options.theme ?? {}) }
  }

  setPrice(price: number | null): void {
    this.price = price
    this.requestRender()
  }

  setScale(scale: Scale | null): void {
    this.scale = scale
    this.requestRender()
  }

  setMarker(price: number | null, scale: Scale | null): void {
    this.price = price
    this.scale = scale
    this.requestRender()
  }

  setTheme(partial: Partial<LivePriceLineTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  setPricePrecision(pricePrecision: number): void {
    this.pricePrecision = clampInt(pricePrecision, 0, 8)
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return
    if (this.price === null || this.scale === null || !Number.isFinite(this.price)) return

    try {
      validateScale(this.scale)
    } catch {
      return
    }

    const rawRow = priceToRow(this.price, this.scale, Math.max(0, height - 1))
    if (!this.clamp && (rawRow < 0 || rawRow > height - 1)) return
    const row = clampInt(Math.round(rawRow), 0, height - 1)
    const y = this.y + row

    const label = ` ${this.price.toFixed(this.pricePrecision)} `
    const labelStart = this.showLabel && label.length <= width
      ? width - label.length
      : width

    for (let col = 0; col < labelStart; col++) {
      if (col % this.dashEvery !== 0) continue
      buffer.drawText(this.lineGlyph, this.x + col, y, this.theme.line, this.theme.bg)
    }

    if (labelStart < width) {
      buffer.drawText(label, this.x + labelStart, y, this.theme.label, this.theme.labelBg)
    }
  }
}

function firstGlyph(value: string): string {
  return [...value][0] ?? "·"
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  const n = Math.floor(value)
  return n < min ? min : n > max ? max : n
}

export { LivePriceLineRenderable as LivePriceLine }
