import type { OptimizedBuffer, RenderContext } from "@opentui/core"
import { Renderable, type RenderableOptions, RGBA } from "@opentui/core"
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

export interface OrderBookTheme extends DepthTheme {
  /** Price label colour for bid rows. */
  readonly bidPrice: RGBA
  /** Price label colour for ask rows. */
  readonly askPrice: RGBA
  /** Size label colour. */
  readonly size: RGBA
  /** Spread/mid separator line colour. */
  readonly separator: RGBA
  /** Crossed-book warning separator colour. */
  readonly crossed: RGBA
}

export function defaultOrderBookTheme(): OrderBookTheme {
  return {
    ...defaultDepthTheme(),
    bidPrice:  RGBA.fromValues(0.40, 0.85, 0.55, 1),
    askPrice:  RGBA.fromValues(0.95, 0.35, 0.40, 1),
    size:      RGBA.fromValues(0.75, 0.75, 0.75, 1),
    separator: RGBA.fromValues(0.45, 0.45, 0.45, 1),
    crossed:   RGBA.fromValues(1.00, 0.75, 0.25, 1),
  }
}

/** Snapshot of one side of an order book — must be sorted price-descending. */
export interface OrderBookSide {
  readonly asks: ReadonlyArray<DepthLevel>
  readonly bids: ReadonlyArray<DepthLevel>
}

export interface OrderBookQuote {
  readonly bestAsk: number | null
  readonly bestBid: number | null
  readonly spread: number | null
  readonly mid: number | null
  readonly crossed: boolean
}

export interface OrderBookOptions extends RenderableOptions<OrderBookRenderable> {
  /** Asks, sorted highest-price first. Best ask is the last entry. */
  asks?: ReadonlyArray<DepthLevel>
  /** Bids, sorted highest-price first. Best bid is the first entry. */
  bids?: ReadonlyArray<DepthLevel>
  /** Max size for bar scaling. If omitted, auto-derived from both sides. */
  maxSize?: number
  /** Depth transform mode. Default "level". */
  viewMode?: DepthViewMode
  /** Optional price bucket size; pass null/omit for raw levels. */
  priceGroup?: number | null
  /** Decimals for price labels. Default 2. */
  pricePrecision?: number
  /** Show the spread/mid separator row between asks and bids. Default true. */
  showSpread?: boolean
  /** Show price labels left of each bar. Default true. */
  showPriceLabels?: boolean
  /** Show size labels right of each bar. Default true. */
  showSizeLabels?: boolean
  /** Theme overrides. */
  theme?: Partial<OrderBookTheme>
}

/**
 * Stacked L2 order book — asks above, bids below, optional spread row in
 * the middle. Each row shows `[price] [bar] [size]` with bars rendered
 * by the same `depthLadderCells` primitive that powers `DepthLadder`.
 *
 * Asks are rendered in input order top-down: pass them sorted with the
 * highest price first so the best ask (lowest of the asks) sits at the
 * bottom of the asks section, closest to the spread separator. Bids are
 * also sorted highest-first so the best bid sits directly under the
 * spread separator.
 *
 *     ┌─────────────────────────────────────┐
 *     │ 100.05  ▎              4   ← top of asks (highest)
 *     │ 100.04  ▌              8
 *     │ 100.03  ▊             16   ← best ask
 *     │ ─── spread 0.01 (mid 100.025) ───
 *     │ 100.02  ▊             14   ← best bid
 *     │ 100.01  ▌             10
 *     │ 100.00  ▎              6   ← bottom of bids (lowest)
 *     └─────────────────────────────────────┘
 *
 * No padding is added between sections beyond the optional spread row;
 * if `showSpread = false`, asks and bids meet directly at the midpoint.
 */
export class OrderBookRenderable extends Renderable {
  private asks: DepthLevel[]
  private bids: DepthLevel[]
  private explicitMax: number | null
  private viewMode: DepthViewMode
  private priceGroup: number | null
  private pricePrecision: number
  private showSpread: boolean
  private showPriceLabels: boolean
  private showSizeLabels: boolean
  private theme: OrderBookTheme

  constructor(ctx: RenderContext, options: OrderBookOptions) {
    super(ctx, options)
    this.asks = normalizeBookSide(options.asks ?? [], "ask")
    this.bids = normalizeBookSide(options.bids ?? [], "bid")
    this.explicitMax = options.maxSize ?? null
    this.viewMode = options.viewMode ?? "level"
    this.priceGroup = options.priceGroup ?? null
    this.pricePrecision = clampInt(options.pricePrecision ?? 2, 0, 8)
    this.showSpread = options.showSpread ?? true
    this.showPriceLabels = options.showPriceLabels ?? true
    this.showSizeLabels = options.showSizeLabels ?? true
    this.theme = { ...defaultOrderBookTheme(), ...(options.theme ?? {}) }
  }

  /** Replace the full book in one call. */
  setBook(side: OrderBookSide): void {
    this.asks = normalizeBookSide(side.asks, "ask")
    this.bids = normalizeBookSide(side.bids, "bid")
    this.requestRender()
  }

  setAsks(asks: ReadonlyArray<DepthLevel>): void {
    this.asks = normalizeBookSide(asks, "ask")
    this.requestRender()
  }

  setBids(bids: ReadonlyArray<DepthLevel>): void {
    this.bids = normalizeBookSide(bids, "bid")
    this.requestRender()
  }

  /** Override max bar scale; pass `null` to auto-derive. */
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

  /** Merge partial theme overrides. */
  setTheme(partial: Partial<OrderBookTheme>): void {
    this.theme = { ...this.theme, ...partial }
    this.requestRender()
  }

  /**
   * Best ask price (lowest sell). `null` if no asks present.
   */
  getBestAsk(): number | null {
    return this.asks.length === 0 ? null : this.asks[this.asks.length - 1]!.price
  }

  /** Best bid price (highest buy). `null` if no bids. */
  getBestBid(): number | null {
    return this.bids.length === 0 ? null : this.bids[0]!.price
  }

  /** Spread = bestAsk − bestBid; `null` if either side is empty. */
  getSpread(): number | null {
    const a = this.getBestAsk()
    const b = this.getBestBid()
    if (a === null || b === null) return null
    return a - b
  }

  /** `true` when best bid is above best ask. */
  isCrossed(): boolean {
    const spread = this.getSpread()
    return spread !== null && spread < 0
  }

  /** Current top-of-book quote, including crossed-book status. */
  getQuote(): OrderBookQuote {
    const bestAsk = this.getBestAsk()
    const bestBid = this.getBestBid()
    const spread = bestAsk === null || bestBid === null ? null : bestAsk - bestBid
    const mid = bestAsk === null || bestBid === null ? null : (bestAsk + bestBid) / 2
    return {
      bestAsk,
      bestBid,
      spread,
      mid,
      crossed: spread !== null && spread < 0,
    }
  }

  protected override renderSelf(buffer: OptimizedBuffer): void {
    const width = this.width
    const height = this.height
    if (width <= 0 || height <= 0) return

    buffer.fillRect(this.x, this.y, width, height, this.theme.bg)

    const layout = computeLayout(height, this.showSpread)
    const asks = transformDepthLevels(this.asks, {
      mode: this.viewMode,
      priceGroup: this.priceGroup,
    })
    const bids = transformDepthLevels(this.bids, {
      mode: this.viewMode,
      priceGroup: this.priceGroup,
    })
    const maxTransformedSize = maxAbsSize(asks, bids)
    const labels = computeLabelWidths(
      this.pricePrecision,
      this.showPriceLabels,
      this.showSizeLabels,
      maxTransformedSize,
    )

    const barX = this.x + labels.priceWidth + (labels.priceWidth > 0 ? 1 : 0)
    const sizeX = this.x + width - labels.sizeWidth
    const barWidth = Math.max(0, sizeX - (labels.sizeWidth > 0 ? 1 : 0) - barX)

    const maxSize = this.explicitMax ?? maxTransformedSize

    // ── Asks section (top → bottom = highest → best) ────────────────────
    if (layout.asksRows > 0 && asks.length > 0) {
      const visibleAsks = sliceBottom(asks, layout.asksRows)
      this.renderSide(
        buffer,
        visibleAsks,
        /*rowOffset*/ 0 + (layout.asksRows - visibleAsks.length),
        maxSize,
        this.theme.askFg,
        this.theme.askPrice,
        barX, barWidth, sizeX,
        labels,
      )
    }

    // ── Spread separator ────────────────────────────────────────────────
    if (layout.spreadRow !== null) {
      this.renderSpread(buffer, layout.spreadRow, width)
    }

    // ── Bids section (top → bottom = best → lowest) ─────────────────────
    if (layout.bidsRows > 0 && bids.length > 0) {
      const visibleBids = bids.slice(0, layout.bidsRows)
      this.renderSide(
        buffer,
        visibleBids,
        layout.bidsStartRow,
        maxSize,
        this.theme.bidFg,
        this.theme.bidPrice,
        barX, barWidth, sizeX,
        labels,
      )
    }
  }

  private renderSide(
    buffer: OptimizedBuffer,
    levels: ReadonlyArray<DepthLevel>,
    rowOffset: number,
    maxSize: number,
    barColor: RGBA,
    priceColor: RGBA,
    barX: number,
    barWidth: number,
    sizeX: number,
    labels: LabelWidths,
  ): void {
    // Bars: build a one-side theme so depthLadderCells uses the right
    // colour regardless of the level's own `side` field. This makes the
    // composite resilient to caller mistakes (e.g. an ask passed with
    // side="bid" still renders with the ask colour).
    const sideTheme: DepthTheme = {
      bidFg: barColor,
      askFg: barColor,
      bg: this.theme.bg,
    }
    if (barWidth > 0 && Number.isFinite(maxSize) && maxSize > 0) {
      drawShapeCells(
        buffer,
        depthLadderCells(
          levels,
          maxSize,
          { x: barX, y: this.y + rowOffset, width: barWidth, height: levels.length },
          sideTheme,
        ),
        DEPTH,
      )
    }

    // Labels: drawn after bars so they don't get overwritten by partial
    // cell ops. Both label columns use buffer.drawText for crisp glyphs.
    for (let i = 0; i < levels.length; i++) {
      const level = levels[i]
      if (level === undefined) continue
      const row = this.y + rowOffset + i
      if (this.showPriceLabels && labels.priceWidth > 0) {
        const text = padLeft(fmtPrice(level.price, this.pricePrecision), labels.priceWidth)
        buffer.drawText(text, this.x, row, priceColor, this.theme.bg)
      }
      if (this.showSizeLabels && labels.sizeWidth > 0) {
        const text = padLeft(fmtSize(level.size), labels.sizeWidth)
        buffer.drawText(text, sizeX, row, this.theme.size, this.theme.bg)
      }
    }
  }

  private renderSpread(buffer: OptimizedBuffer, row: number, width: number): void {
    const y = this.y + row
    // Build a centred "─── spread N.NN (mid M.MM) ───" line. Falls back
    // to a plain rule when bestAsk/bestBid aren't available, or when the
    // width is too narrow to fit the label with at least one rule cell
    // on each side.
    const quote = this.getQuote()
    let label = ""
    const fg = quote.crossed ? this.theme.crossed : this.theme.separator
    if (quote.spread !== null && quote.mid !== null) {
      label = quote.crossed
        ? ` crossed ${fmtPrice(Math.abs(quote.spread), this.pricePrecision)} (bid>ask) `
        : ` spread ${fmtPrice(quote.spread, this.pricePrecision)} (mid ${fmtPrice(quote.mid, this.pricePrecision)}) `
    }
    if (label.length + 2 > width) label = ""

    const totalRule = Math.max(0, width - label.length)
    const leftRule  = Math.floor(totalRule / 2)
    const rightRule = totalRule - leftRule

    let col = this.x
    for (let i = 0; i < leftRule; i++) {
      buffer.drawText("─", col++, y, fg, this.theme.bg)
    }
    if (label.length > 0) {
      buffer.drawText(label, col, y, fg, this.theme.bg)
      col += label.length
    }
    for (let i = 0; i < rightRule; i++) {
      buffer.drawText("─", col++, y, fg, this.theme.bg)
    }
  }
}

interface LayoutResult {
  asksRows: number
  bidsRows: number
  spreadRow: number | null
  bidsStartRow: number
}

function computeLayout(height: number, showSpread: boolean): LayoutResult {
  if (height <= 0) {
    return { asksRows: 0, bidsRows: 0, spreadRow: null, bidsStartRow: 0 }
  }
  if (!showSpread || height < 3) {
    const asksRows = Math.floor(height / 2)
    const bidsRows = height - asksRows
    return { asksRows, bidsRows, spreadRow: null, bidsStartRow: asksRows }
  }
  const inner = height - 1
  const asksRows = Math.floor(inner / 2)
  const bidsRows = inner - asksRows
  return {
    asksRows,
    bidsRows,
    spreadRow: asksRows,
    bidsStartRow: asksRows + 1,
  }
}

interface LabelWidths {
  priceWidth: number
  sizeWidth: number
}

function computeLabelWidths(
  precision: number,
  showPrice: boolean,
  showSize: boolean,
  maxSize: number,
): LabelWidths {
  // Price width is derived from precision: NNN.NN at precision 2 = 7 cells
  // (six digits including decimal + one for sign safety). Sized for typical
  // equities; consumers rendering crypto microcent prices should adjust by
  // raising the precision option.
  const priceWidth = showPrice ? Math.max(5, 4 + precision) : 0
  const sizeWidth  = showSize  ? Math.max(4, fmtSize(maxSize).length) : 0
  return { priceWidth, sizeWidth }
}

function maxAbsSize(asks: ReadonlyArray<DepthLevel>, bids: ReadonlyArray<DepthLevel>): number {
  let m = 0
  for (const l of asks) if (Number.isFinite(l.size) && l.size > m) m = l.size
  for (const l of bids) if (Number.isFinite(l.size) && l.size > m) m = l.size
  return m
}

/**
 * Take the last `count` entries — used for the asks section, which
 * shows the BEST ask at the bottom (closest to spread). With more asks
 * than rows, drop the highest entries first.
 */
function sliceBottom<T>(arr: ReadonlyArray<T>, count: number): T[] {
  if (arr.length <= count) return [...arr]
  return arr.slice(arr.length - count)
}

function fmtPrice(value: number, precision: number): string {
  if (!Number.isFinite(value)) return "—"
  return value.toFixed(precision)
}

function fmtSize(value: number): string {
  if (!Number.isFinite(value)) return "—"
  if (value >= 1e9)  return (value / 1e9).toFixed(1) + "B"
  if (value >= 1e6)  return (value / 1e6).toFixed(1) + "M"
  if (value >= 1e4)  return (value / 1e3).toFixed(1) + "K"
  if (Number.isInteger(value)) return String(value)
  return value.toFixed(2)
}

function padLeft(text: string, width: number): string {
  if (text.length >= width) return text
  return " ".repeat(width - text.length) + text
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  const n = Math.floor(value)
  return n < min ? min : n > max ? max : n
}

function normalizeBookSide(levels: ReadonlyArray<DepthLevel>, side: DepthLevel["side"]): DepthLevel[] {
  return levels
    .filter(level =>
      level.side === side &&
      Number.isFinite(level.price) &&
      Number.isFinite(level.size) &&
      level.size > 0
    )
    .map(level => ({ ...level }))
    .sort((a, b) => b.price - a.price)
}

export { OrderBookRenderable as OrderBook }
