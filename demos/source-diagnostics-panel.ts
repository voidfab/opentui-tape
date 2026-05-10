import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import type { DemoSourceHealth, DemoSourceSummary } from "./source-diagnostics.ts"

export interface SourceDiagnosticsPanelTheme {
  readonly label: RGBA
  readonly idle: RGBA
  readonly warming: RGBA
  readonly ok: RGBA
  readonly stale: RGBA
  readonly error: RGBA
  readonly stopped: RGBA
  readonly bg: RGBA
}

export interface SourceDiagnosticsPanelOptions extends RenderableOptions<SourceDiagnosticsPanelRenderable> {
  summary: DemoSourceSummary
  theme?: Partial<SourceDiagnosticsPanelTheme>
}

export class SourceDiagnosticsPanelRenderable extends Renderable {
  private summary: DemoSourceSummary
  private theme: SourceDiagnosticsPanelTheme

  constructor(ctx: RenderContext, options: SourceDiagnosticsPanelOptions) {
    super(ctx, options)
    this.summary = options.summary
    this.theme = { ...defaultSourceDiagnosticsPanelTheme(), ...(options.theme ?? {}) }
  }

  setSummary(summary: DemoSourceSummary): void {
    this.summary = summary
    this.requestRender()
  }

  setTheme(partial: Partial<SourceDiagnosticsPanelTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)
    const healthFg = this.healthColor(this.summary.health)
    const rowText = this.summary.rows
      .map(row => formatSummaryRow(row.label, row.value))
      .join(" ")

    let col = this.x
    const right = this.x + width
    col = drawText(buffer, col, this.y, right, "src ", this.theme.label, this.theme.bg)
    col = drawText(buffer, col, this.y, right, `${this.summary.title}`, healthFg, this.theme.bg)
    if (rowText.length > 0) {
      col = drawText(buffer, col, this.y, right, " · ", this.theme.label, this.theme.bg)
      drawText(buffer, col, this.y, right, rowText, this.theme.label, this.theme.bg)
    }

    if (height > 1 && this.summary.details !== null) {
      drawText(buffer, this.x, this.y + 1, right, this.summary.details, this.healthColor("error"), this.theme.bg)
    }
  }

  private healthColor(health: DemoSourceHealth): RGBA {
    switch (health) {
      case "idle": return this.theme.idle
      case "warming": return this.theme.warming
      case "ok": return this.theme.ok
      case "stale": return this.theme.stale
      case "error": return this.theme.error
      case "stopped": return this.theme.stopped
    }
  }
}

export function defaultSourceDiagnosticsPanelTheme(): SourceDiagnosticsPanelTheme {
  return {
    label: RGBA.fromValues(0.55, 0.55, 0.55, 1),
    idle: RGBA.fromValues(0.55, 0.55, 0.55, 1),
    warming: RGBA.fromValues(0.90, 0.70, 0.35, 1),
    ok: RGBA.fromValues(0.35, 0.85, 0.55, 1),
    stale: RGBA.fromValues(0.95, 0.60, 0.30, 1),
    error: RGBA.fromValues(0.95, 0.35, 0.40, 1),
    stopped: RGBA.fromValues(0.65, 0.65, 0.65, 1),
    bg: RGBA.fromValues(0, 0, 0, 1),
  }
}

function drawText(
  buffer: OptimizedBuffer,
  x: number,
  y: number,
  right: number,
  text: string,
  fg: RGBA,
  bg: RGBA,
): number {
  if (x >= right) return x
  const clipped = text.slice(0, Math.max(0, right - x))
  if (clipped.length > 0) buffer.drawText(clipped, x, y, fg, bg)
  return x + clipped.length
}

function formatSummaryRow(label: string, value: string): string {
  if (label === "ticks") return `t ${value}`
  if (label === "books") return `b ${value}`
  if (label === "errors") return `err ${value.replace(" (", "/").replace(")", "")}`
  return `${label} ${value}`
}
