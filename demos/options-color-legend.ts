import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import type { OptionMetric } from "../src/index.ts"
import type { OptionHeatmapTheme, OptionMetricDomain } from "./options-metrics.ts"
import { formatOptionColorLegend, formatOptionMetricValue, optionLegendPalette } from "./options-metrics.ts"

export interface OptionColorLegendOptions extends RenderableOptions<OptionColorLegendRenderable> {
  metric: OptionMetric
  domain: OptionMetricDomain
  heatmapTheme?: OptionHeatmapTheme
  swatches?: number
  fg?: RGBA
  bg?: RGBA
}

export class OptionColorLegendRenderable extends Renderable {
  private metric: OptionMetric
  private domain: OptionMetricDomain
  private heatmapTheme: OptionHeatmapTheme
  private swatches: number
  private fg: RGBA
  private bg: RGBA

  constructor(ctx: RenderContext, options: OptionColorLegendOptions) {
    super(ctx, options)
    this.metric = options.metric
    this.domain = options.domain
    this.heatmapTheme = options.heatmapTheme ?? "surface"
    this.swatches = Math.max(2, Math.floor(options.swatches ?? 16))
    this.fg = options.fg ?? RGBA.fromValues(0.62, 0.68, 0.74, 1)
    this.bg = options.bg ?? RGBA.fromValues(0, 0, 0, 1)
  }

  setLegend(metric: OptionMetric, domain: OptionMetricDomain, heatmapTheme: OptionHeatmapTheme): void {
    this.metric = metric
    this.domain = domain
    this.heatmapTheme = heatmapTheme
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    if (width <= 0 || this.height <= 0) return
    buffer.fillRect(this.x, this.y, width, this.height, this.bg)

    const min = formatOptionMetricValue(this.metric, this.domain.min)
    const max = formatOptionMetricValue(this.metric, this.domain.max)
    const palette = optionLegendPalette(this.metric, this.heatmapTheme, this.swatches)
    const rampStart = Math.min(width - 1, this.x + min.length + 1)
    const maxStart = Math.min(this.x + width - max.length, rampStart + palette.length + 1)
    buffer.drawText(min.slice(0, width), this.x, this.y, this.fg, this.bg)
    for (let i = 0; i < palette.length && rampStart + i < maxStart - 1; i++) {
      buffer.drawText("█", rampStart + i, this.y, palette[i]!, this.bg)
    }
    if (maxStart > this.x) buffer.drawText(max, maxStart, this.y, this.fg, this.bg)
  }
}

export function formatOptionColorLegendFallback(
  metric: OptionMetric,
  domain: OptionMetricDomain,
  steps = 12,
): string {
  return formatOptionColorLegend(metric, domain, steps)
}
