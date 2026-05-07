import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import type { PerfMonitor } from "../perf/index.ts"

export interface PerfHudTheme {
  /** Label text colour. */
  readonly label: RGBA
  /** Numeric value colour when within budget. */
  readonly value: RGBA
  /** Warning colour when frame rate dips below `warnFps`. */
  readonly warn: RGBA
  /** Cell background. */
  readonly bg: RGBA
}

export function defaultPerfHudTheme(): PerfHudTheme {
  return {
    label: RGBA.fromValues(0.50, 0.50, 0.50, 1),
    value: RGBA.fromValues(0.85, 0.85, 0.85, 1),
    warn:  RGBA.fromValues(0.95, 0.55, 0.30, 1),
    bg:    RGBA.fromValues(0,    0,    0,    1),
  }
}

export interface PerfHudOptions extends RenderableOptions<PerfHudRenderable> {
  /** Monitor that exposes `ticksPerSecond()` and `framesPerSecond()`. */
  monitor: PerfMonitor
  /** FPS at or below which the FPS field flips to the warn colour. Default 30. */
  warnFps?: number
  /** Show the TPS field. Default true. */
  showTps?: boolean
  /** Show the FPS field. Default true. */
  showFps?: boolean
  /** Theme overrides. */
  theme?: Partial<PerfHudTheme>
}

/**
 * One-row HUD displaying the current ticks-per-second and frames-per-
 * second from a `PerfMonitor`. Renders as
 *
 *     TPS  1234   FPS  60.0
 *
 * The FPS field is auto-recorded: every call to `renderSelf` increments
 * the monitor's frame counter, so just including a `PerfHud` in the
 * tree gives you accurate render-rate stats without any extra wiring.
 * Callers MUST drive `monitor.recordTick()` themselves on each tick
 * consumption — the HUD is render-side and has no view of the input
 * stream.
 *
 * Numeric formatting:
 *   - TPS: integer (rates above 1 kHz appear as `1.2k`)
 *   - FPS: 1 decimal (60.0 vs 59.4 reads cleanly at a glance)
 */
export class PerfHudRenderable extends Renderable {
  private readonly monitor: PerfMonitor
  private warnFps: number
  private showTps: boolean
  private showFps: boolean
  private theme: PerfHudTheme

  constructor(ctx: RenderContext, options: PerfHudOptions) {
    super(ctx, options)
    this.monitor = options.monitor
    this.warnFps = options.warnFps ?? 30
    this.showTps = options.showTps ?? true
    this.showFps = options.showFps ?? true
    this.theme = { ...defaultPerfHudTheme(), ...(options.theme ?? {}) }
  }

  setTheme(partial: Partial<PerfHudTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  setWarnFps(warnFps: number): void {
    if (!Number.isFinite(warnFps) || warnFps <= 0) return
    this.warnFps = warnFps
    this.requestRender()
  }

  /**
   * Force a redraw even when the underlying values may not have
   * changed. Useful from the demo's tick loop so the HUD updates
   * smoothly while the monitor is recording — without this, the
   * Renderable wouldn't re-render until something else asked it to.
   */
  poke(): void {
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    // Self-record this frame on the way in. Render-rate is "calls to
    // this method", which is what the user actually perceives.
    this.monitor.recordFrame()

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)

    const tps = this.showTps ? this.monitor.ticksPerSecond() : null
    const fps = this.showFps ? this.monitor.framesPerSecond() : null

    let col = this.x
    const right = this.x + width

    if (tps !== null) {
      col = drawSegment(buffer, col, this.y, right, "TPS ", this.theme.label, this.theme.bg)
      col = drawSegment(buffer, col, this.y, right, formatTps(tps), this.theme.value, this.theme.bg)
    }

    if (tps !== null && fps !== null && col < right) {
      col = drawSegment(buffer, col, this.y, right, "  ", this.theme.bg, this.theme.bg)
    }

    if (fps !== null) {
      col = drawSegment(buffer, col, this.y, right, "FPS ", this.theme.label, this.theme.bg)
      const tone = fps > 0 && fps < this.warnFps ? this.theme.warn : this.theme.value
      col = drawSegment(buffer, col, this.y, right, formatFps(fps), tone, this.theme.bg)
    }
  }
}

function drawSegment(
  buffer: OptimizedBuffer, col: number, y: number, right: number,
  text: string, fg: RGBA, bg: RGBA,
): number {
  if (col >= right) return col
  const remaining = right - col
  const truncated = text.length > remaining ? text.slice(0, remaining) : text
  buffer.drawText(truncated, col, y, fg, bg)
  return col + truncated.length
}

function formatTps(rate: number): string {
  if (!Number.isFinite(rate)) return "—"
  if (rate >= 100_000) return (rate / 1000).toFixed(0) + "k"
  if (rate >= 10_000)  return (rate / 1000).toFixed(1) + "k"
  if (rate >= 1_000)   return (rate / 1000).toFixed(2) + "k"
  return rate.toFixed(0)
}

function formatFps(rate: number): string {
  if (!Number.isFinite(rate)) return "—"
  return rate.toFixed(1)
}

export { PerfHudRenderable as PerfHud }
