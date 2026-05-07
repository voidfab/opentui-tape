import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import type { OHLC } from "../types.ts"
import { classifyAll, type ClassifyOptions, type IndexedMatches, type PatternMatch } from "../patterns/index.ts"

/**
 * Marker glyph + colour for one direction of pattern bias.
 *
 * `glyph` is a single character drawn at the column of the matched bar.
 * `fg` is the foreground colour for the glyph; `bg` is the cell bg.
 */
export interface PatternMarker {
  readonly glyph: string
  readonly fg: RGBA
  readonly bg: RGBA
}

export interface PatternAnnotatedTheme {
  readonly bullish: PatternMarker
  readonly bearish: PatternMarker
  readonly neutral: PatternMarker
  /** Cell bg for columns with no annotation. */
  readonly bg: RGBA
}

/** Default theme: ▲ green / ▼ red / ◆ grey on a black background. */
export function defaultPatternAnnotatedTheme(): PatternAnnotatedTheme {
  const bg = RGBA.fromValues(0, 0, 0, 1)
  return {
    bullish: { glyph: "▲", fg: RGBA.fromValues(0.40, 0.85, 0.55, 1), bg },
    bearish: { glyph: "▼", fg: RGBA.fromValues(0.95, 0.35, 0.40, 1), bg },
    neutral: { glyph: "◆", fg: RGBA.fromValues(0.65, 0.65, 0.65, 1), bg },
    bg,
  }
}

export interface PatternAnnotatedOptions
  extends RenderableOptions<PatternAnnotatedRenderable> {
  /** Bar series to classify — should be the SAME series used by the paired Candle. */
  bars?: ReadonlyArray<OHLC>
  /**
   * Minimum confidence for a bar's top match to render an annotation.
   * Below this, the column stays empty. Default 0.50.
   */
  confidenceFloor?: number
  /** Overrides for `classify` thresholds. */
  classifyOptions?: ClassifyOptions
  /** Theme overrides. */
  theme?: Partial<PatternAnnotatedTheme>
}

/**
 * A thin overlay Renderable that pairs with `Candle`. For each bar
 * column whose trailing-bar `classify(...)` produces a match above
 * `confidenceFloor`, the corresponding column in this row renders the
 * matching bias glyph (▲ / ▼ / ◆ by default).
 *
 * Layout: place this above (or below) a `Candle` in the same flex
 * column with matching `width`. The candle right-anchors bars at the
 * rightmost columns of its rect; this renderer uses the SAME
 * right-anchor so glyphs land directly above their bars.
 *
 * The renderable holds its own copy of the bars — call `setBars` to
 * update both this renderer and the paired candle on each tick. The
 * trailing bar of the input is at the rightmost column, matching how
 * `Candle` lays out its bars.
 */
export class PatternAnnotatedRenderable extends Renderable {
  private bars: OHLC[]
  private confidenceFloor: number
  private classifyOptions: ClassifyOptions
  private theme: PatternAnnotatedTheme
  /**
   * Cached `classifyAll` result keyed by a hash of the bar series, so
   * we don't re-classify on every render when only the layout changed.
   */
  private cachedHits: IndexedMatches[] = []
  private cachedBarsLen: number = -1
  private cachedTailHash: number = 0

  constructor(ctx: RenderContext, options: PatternAnnotatedOptions) {
    super(ctx, options)
    this.bars = options.bars ? [...options.bars] : []
    this.confidenceFloor = options.confidenceFloor ?? 0.50
    this.classifyOptions = options.classifyOptions ?? {}
    this.theme = {
      ...defaultPatternAnnotatedTheme(),
      ...(options.theme ?? {}),
    }
  }

  /** Replace the bar series and request a redraw. */
  setBars(bars: ReadonlyArray<OHLC>): void {
    this.bars = [...bars]
    this.invalidateCache()
    this.requestRender()
  }

  /** Adjust the minimum confidence required to draw an annotation. */
  setConfidenceFloor(floor: number): void {
    if (Number.isFinite(floor)) {
      this.confidenceFloor = Math.max(0, Math.min(1, floor))
      this.requestRender()
    }
  }

  /** Merge partial theme overrides. */
  setTheme(partial: Partial<PatternAnnotatedTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  /** Read-only snapshot of the matches for the current bars (debug / external use). */
  getMatches(): ReadonlyArray<IndexedMatches> {
    this.refreshCache()
    return this.cachedHits
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)
    if (this.bars.length === 0) return

    this.refreshCache()
    if (this.cachedHits.length === 0) return

    // Match Candle's right-anchor layout: visible bars sit at the
    // rightmost columns. Older bars scroll off the left.
    const visible = Math.min(this.bars.length, width)
    const startBar = this.bars.length - visible
    const drawRow = this.y  // single-row default; if height > 1, we draw on row 0

    for (const hit of this.cachedHits) {
      const colIdx = hit.index - startBar
      if (colIdx < 0 || colIdx >= visible) continue
      const top = topMatch(hit.matches, this.confidenceFloor)
      if (top === null) continue
      const marker = markerFor(this.theme, top.bullish)
      buffer.drawText(
        marker.glyph,
        this.x + (width - visible) + colIdx,
        drawRow,
        marker.fg,
        marker.bg,
      )
    }
  }

  // ── Cache management ─────────────────────────────────────────────────────

  private invalidateCache(): void {
    this.cachedBarsLen = -1
  }

  /**
   * Re-run `classifyAll` only when the input series has changed shape.
   * The hash combines length and the trailing-bar OHLC values — enough
   * to detect both bar-roll (length changed) and last-bar mutation
   * (trailing OHLC changed via `Candle.onTick`). Earlier bars are
   * effectively immutable in normal streaming flows.
   */
  private refreshCache(): void {
    const len = this.bars.length
    const tail = len > 0 ? this.bars[len - 1]! : null
    const tailHash = tail
      ? ((tail.open * 1e6) | 0) ^ ((tail.high * 1e6) | 0)
        ^ ((tail.low * 1e6) | 0) ^ ((tail.close * 1e6) | 0)
      : 0
    if (len === this.cachedBarsLen && tailHash === this.cachedTailHash) return
    this.cachedBarsLen = len
    this.cachedTailHash = tailHash
    this.cachedHits = classifyAll(this.bars, this.classifyOptions)
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function topMatch(matches: PatternMatch[], floor: number): PatternMatch | null {
  if (matches.length === 0) return null
  const top = matches[0]!  // matches are sorted by descending confidence
  return top.confidence >= floor ? top : null
}

function markerFor(theme: PatternAnnotatedTheme, bullish: boolean | null): PatternMarker {
  if (bullish === true) return theme.bullish
  if (bullish === false) return theme.bearish
  return theme.neutral
}

export { PatternAnnotatedRenderable as PatternAnnotated }
