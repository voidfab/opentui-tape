import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
import type { OHLC } from "../types.ts"

export interface InfoBarTheme {
  /** Symbol / title text. */
  readonly symbol: RGBA
  /** Field label colour (e.g. "Last", "High"). */
  readonly label: RGBA
  /** Neutral value colour. */
  readonly value: RGBA
  /** Up-tick / bullish value colour. */
  readonly bull: RGBA
  /** Down-tick / bearish value colour. */
  readonly bear: RGBA
  /** Field separator colour. */
  readonly separator: RGBA
  /** Cell background. */
  readonly bg: RGBA
}

export function defaultInfoBarTheme(): InfoBarTheme {
  const bg = RGBA.fromValues(0, 0, 0, 1)
  return {
    symbol:    RGBA.fromValues(1.00, 1.00, 1.00, 1),
    label:     RGBA.fromValues(0.55, 0.55, 0.55, 1),
    value:     RGBA.fromValues(0.85, 0.85, 0.85, 1),
    bull:      RGBA.fromValues(0.40, 0.85, 0.55, 1),
    bear:      RGBA.fromValues(0.95, 0.35, 0.40, 1),
    separator: RGBA.fromValues(0.35, 0.35, 0.35, 1),
    bg,
  }
}

/**
 * Pre-computed summary stats for an InfoBar to render. Pure data — no
 * formatting choices baked in. Either pass `bars` to `InfoBar` and let it
 * derive the summary on each render, or compute one yourself and assign
 * it via `setSummary` for full control (e.g. to apply session-aware
 * highs/lows or session anchors).
 */
export interface InfoBarSummary {
  readonly symbol: string
  readonly last: number
  readonly high: number
  readonly low: number
  readonly open: number
  /** Absolute change vs `open` (or vs first bar's open in `fromBars`). */
  readonly change: number
  /** Percentage change vs `open`. NaN when `open === 0`. */
  readonly changePct: number
  /** Cumulative volume (or NaN if no bar carried volume). */
  readonly volume: number
}

/**
 * Compute a summary from a bar series. The summary's reference open is
 * the first bar's open; `last`, `high`, `low` aggregate the full series.
 * Volume is summed across bars that carry it; a series with no volume
 * returns `volume = NaN` (which renders as "—").
 */
export function summarizeBars(symbol: string, bars: ReadonlyArray<OHLC>): InfoBarSummary {
  if (bars.length === 0) {
    return { symbol, last: NaN, high: NaN, low: NaN, open: NaN, change: NaN, changePct: NaN, volume: NaN }
  }
  const first = bars[0]!
  const last = bars[bars.length - 1]!
  let high = first.high
  let low = first.low
  let volSum = 0
  let volSeen = false
  for (const b of bars) {
    if (b.high > high) high = b.high
    if (b.low < low) low = b.low
    if (typeof b.volume === "number" && Number.isFinite(b.volume)) {
      volSum += b.volume
      volSeen = true
    }
  }
  const open = first.open
  const change = last.close - open
  const changePct = open !== 0 ? (change / open) * 100 : NaN
  return {
    symbol,
    last: last.close,
    high,
    low,
    open,
    change,
    changePct,
    volume: volSeen ? volSum : NaN,
  }
}

export interface InfoBarOptions extends RenderableOptions<InfoBarRenderable> {
  /** Symbol displayed at the left of the bar. Required. */
  symbol?: string
  /** Bar series — InfoBar derives the summary from this on each render. */
  bars?: ReadonlyArray<OHLC>
  /** Pre-computed summary; takes precedence over `bars` if both are set. */
  summary?: InfoBarSummary
  /** Number of decimals to show for prices. Default 2. */
  pricePrecision?: number
  /** Show the volume field. Default true; auto-suppressed when volume is NaN. */
  showVolume?: boolean
  /** Theme overrides. */
  theme?: Partial<InfoBarTheme>
}

/**
 * A one-row info bar that summarises a candle's series:
 *
 *   AAPL  Last 132.05 ↑ +0.42 (+0.32%)  H 133.12  L 130.04  V 1.2M
 *
 * Last-price colour reflects sign of `change` (green up, red down,
 * grey flat). The arrow + change blob is colourised together; remaining
 * fields are neutral. Truncates from the right when the bar is narrower
 * than the formatted line; do not wrap.
 */
export class InfoBarRenderable extends Renderable {
  private symbol: string
  private bars: OHLC[]
  private overrideSummary: InfoBarSummary | null
  private pricePrecision: number
  private showVolume: boolean
  private theme: InfoBarTheme

  constructor(ctx: RenderContext, options: InfoBarOptions) {
    super(ctx, options)
    this.symbol = options.symbol ?? ""
    this.bars = options.bars ? [...options.bars] : []
    this.overrideSummary = options.summary ?? null
    this.pricePrecision = clampInt(options.pricePrecision ?? 2, 0, 8)
    this.showVolume = options.showVolume ?? true
    this.theme = { ...defaultInfoBarTheme(), ...(options.theme ?? {}) }
  }

  /** Replace the symbol shown at the left edge. */
  setSymbol(symbol: string): void {
    this.symbol = symbol
    this.requestRender()
  }

  /** Replace the bar series; the summary is recomputed on each render. */
  setBars(bars: ReadonlyArray<OHLC>): void {
    this.bars = [...bars]
    this.overrideSummary = null
    this.requestRender()
  }

  /** Provide a pre-computed summary; pass `null` to revert to bar-derived. */
  setSummary(summary: InfoBarSummary | null): void {
    this.overrideSummary = summary
    this.requestRender()
  }

  /** Set the price decimal precision. */
  setPricePrecision(precision: number): void {
    this.pricePrecision = clampInt(precision, 0, 8)
    this.requestRender()
  }

  /** Merge partial theme overrides. */
  setTheme(partial: Partial<InfoBarTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)

    const summary = this.overrideSummary ?? summarizeBars(this.symbol, this.bars)
    const segments = buildSegments(summary, this.pricePrecision, this.showVolume, this.theme)

    let col = this.x
    const right = this.x + width
    for (const seg of segments) {
      if (col >= right) break
      const remaining = right - col
      const text = seg.text.length > remaining ? seg.text.slice(0, remaining) : seg.text
      buffer.drawText(text, col, this.y, seg.fg, this.theme.bg)
      col += text.length
    }
  }
}

interface Segment {
  readonly text: string
  readonly fg: RGBA
}

function buildSegments(
  s: InfoBarSummary,
  precision: number,
  showVolume: boolean,
  theme: InfoBarTheme,
): Segment[] {
  const segs: Segment[] = []
  if (s.symbol.length > 0) {
    segs.push({ text: s.symbol, fg: theme.symbol })
    segs.push({ text: "  ", fg: theme.bg })
  }

  const lastTone = priceTone(s.change, theme)
  segs.push({ text: "Last ", fg: theme.label })
  segs.push({ text: fmtPrice(s.last, precision), fg: lastTone })

  if (Number.isFinite(s.change)) {
    const arrow = s.change > 0 ? "↑" : s.change < 0 ? "↓" : "·"
    segs.push({ text: " ", fg: theme.bg })
    segs.push({ text: arrow, fg: lastTone })
    segs.push({ text: " ", fg: theme.bg })
    segs.push({ text: signedFixed(s.change, precision), fg: lastTone })
    if (Number.isFinite(s.changePct)) {
      segs.push({ text: " (", fg: theme.separator })
      segs.push({ text: signedFixed(s.changePct, 2) + "%", fg: lastTone })
      segs.push({ text: ")", fg: theme.separator })
    }
  }

  pushFieldSep(segs, theme)
  segs.push({ text: "H ", fg: theme.label })
  segs.push({ text: fmtPrice(s.high, precision), fg: theme.value })

  pushFieldSep(segs, theme)
  segs.push({ text: "L ", fg: theme.label })
  segs.push({ text: fmtPrice(s.low, precision), fg: theme.value })

  if (showVolume && Number.isFinite(s.volume)) {
    pushFieldSep(segs, theme)
    segs.push({ text: "V ", fg: theme.label })
    segs.push({ text: fmtVolume(s.volume), fg: theme.value })
  }

  return segs
}

function pushFieldSep(segs: Segment[], theme: InfoBarTheme): void {
  segs.push({ text: "  ", fg: theme.bg })
}

function priceTone(change: number, theme: InfoBarTheme): RGBA {
  if (!Number.isFinite(change)) return theme.value
  if (change > 0) return theme.bull
  if (change < 0) return theme.bear
  return theme.value
}

function fmtPrice(value: number, precision: number): string {
  if (!Number.isFinite(value)) return "—"
  return value.toFixed(precision)
}

function signedFixed(value: number, precision: number): string {
  if (!Number.isFinite(value)) return "—"
  if (value === 0) return (0).toFixed(precision)
  const sign = value > 0 ? "+" : ""
  return sign + value.toFixed(precision)
}

/**
 * Compact volume formatting: 1234567 → "1.2M". Matches retail-charting
 * conventions; consumers needing exact figures can pre-compute the
 * summary and stamp `volume` directly with their preferred format.
 */
function fmtVolume(v: number): string {
  if (!Number.isFinite(v)) return "—"
  const abs = Math.abs(v)
  if (abs >= 1e9) return (v / 1e9).toFixed(1) + "B"
  if (abs >= 1e6) return (v / 1e6).toFixed(1) + "M"
  if (abs >= 1e3) return (v / 1e3).toFixed(1) + "K"
  return v.toFixed(0)
}

function clampInt(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo
  return Math.max(lo, Math.min(hi, Math.floor(n)))
}

export { InfoBarRenderable as InfoBar }
