/**
 * Candle pattern classifier.
 *
 * Pure-function classification over a single OHLC bar or an array of
 * trailing bars. No side effects, no clock, no IO. Same input → same
 * output.
 *
 * `classify(bar)` returns single-bar matches for the given bar.
 * `classify(bars)` returns single-bar matches for the *trailing* bar
 *   plus multi-bar matches that consume the last 2..N bars.
 *
 * A bar can match multiple patterns at varying confidence (a long-legged
 * doji is also a doji with high confidence, and a spinning top with
 * weaker confidence). Callers receive every match above the per-pattern
 * floor and decide which to act on.
 *
 * Confidence is in `[0, 1]`:
 *   - 0 means "below detection floor — not returned at all".
 *   - Match floor varies per pattern but is typically ~0.5.
 *   - 1 means "textbook example".
 *
 * Bullish flag is `true` (bullish reversal/continuation), `false` (bearish),
 * or `null` (indecision — dojis, spinning tops without bias).
 *
 * The catalog is the one documented in `docs/patterns.md`. Patterns whose
 * silhouettes are identical and only differ by trend context (Hammer ≡
 * Hanging Man, Inverted Hammer ≡ Shooting Star) are distinguished here
 * by body colour: a bull body at the top with long lower wick is a
 * `hammer`; a bear body at the top with long lower wick is a `hanging-man`.
 * The classifier has no notion of preceding trend, so the trader still
 * applies the contextual interpretation.
 */

import type { OHLC } from "../types.ts"

// ─── Public types ────────────────────────────────────────────────────────────

/** A single named pattern hit on a bar (or trailing bar of a sequence). */
export interface PatternMatch {
  /** Canonical name, kebab-case. */
  readonly name: string
  /** Strength of the match in `[0, 1]`. */
  readonly confidence: number
  /** Bullish (`true`), bearish (`false`), or neutral (`null`). */
  readonly bullish: boolean | null
}

/**
 * One bar position in a series along with every pattern that matched
 * with the trailing bar at that index. The `index` is the absolute
 * position in the input array (0-based). Returned by `classifyAll`.
 */
export interface IndexedMatches {
  readonly index: number
  readonly matches: PatternMatch[]
}

/**
 * Tunable thresholds. Defaults are tuned for equities/indices at
 * everyday volatility — crypto and FX traders may want to override.
 * All ratios are dimensionless; they apply to a bar's `high - low`
 * range or to per-bar comparisons within a sequence.
 */
export interface ClassifyOptions {
  /**
   * Body height / bar range below which the body is considered "small".
   * Used by hammer / shooting star / spinning top / harami body-2.
   * Default 0.30.
   */
  readonly smallBodyRatio?: number
  /**
   * Body height / bar range below which the body is essentially a doji
   * (open ≈ close). Used by the doji family. Default 0.05.
   */
  readonly dojiBodyRatio?: number
  /**
   * Body height / bar range above which the body is considered "large"
   * (used as a positive precondition for marubozu, soldiers, crows,
   * engulfing aggressor, morning/evening star outer bars).
   * Default 0.60.
   */
  readonly largeBodyRatio?: number
  /**
   * Body height / bar range above which the bar is a "marubozu"
   * (essentially no wicks). Default 0.95.
   */
  readonly marubozuBodyRatio?: number
  /**
   * Wick length expressed as a multiple of the body height for the wick
   * to count as "long". Used by hammer / shooting-star / long-legged
   * doji. Default 2.0.
   */
  readonly longWickRatio?: number
  /**
   * Maximum |upper wick - lower wick| / range below which two wicks are
   * considered "balanced" (doji and spinning-top requirement).
   * Default 0.20.
   */
  readonly wickSymmetryRatio?: number
  /**
   * Maximum |A.high - B.high| / max(A.range, B.range) for the highs (or
   * lows) of two adjacent bars to count as "matching" (tweezer top /
   * tweezer bottom). Default 0.10.
   */
  readonly tweezerTolerance?: number
}

const DEFAULTS = {
  smallBodyRatio:    0.30,
  dojiBodyRatio:     0.05,
  largeBodyRatio:    0.60,
  marubozuBodyRatio: 0.95,
  longWickRatio:     2.00,
  wickSymmetryRatio: 0.20,
  tweezerTolerance:  0.10,
} as const

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Classify one bar or a trailing sequence of bars. Returns every pattern
 * that matched above its floor, ordered by descending confidence.
 *
 * For a sequence input, the returned matches include:
 *   - Single-bar matches for the *last* bar in the sequence.
 *   - Multi-bar matches that consume the last 2..N bars.
 *
 * Older single-bar matches (for bars before the last) are intentionally
 * not returned — call `classify(bars[i])` to inspect a specific bar.
 */
export function classify(
  input: OHLC | ReadonlyArray<OHLC>,
  options?: ClassifyOptions,
): PatternMatch[] {
  const opts = { ...DEFAULTS, ...options }
  const bars = Array.isArray(input) ? input : [input]
  if (bars.length === 0) return []

  const last = bars[bars.length - 1]!
  if (!isFiniteBar(last)) return []

  const out: PatternMatch[] = []

  // Single-bar matches always run on the trailing bar.
  pushSingleBarMatches(last, opts, out)

  // Multi-bar matches require enough trailing context.
  if (bars.length >= 2) pushTwoBarMatches(bars, opts, out)
  if (bars.length >= 3) pushThreeBarMatches(bars, opts, out)

  out.sort((a, b) => b.confidence - a.confidence)
  return out
}

/**
 * Walk the bar series and run `classify` for every position, returning
 * every hit with the absolute index of its trailing bar.
 *
 * Each `IndexedMatches` entry's `matches` array is what
 * `classify(bars.slice(0, index + 1))` would produce — the trailing-bar
 * window ending at `index`. Positions with no matches are omitted.
 *
 * Use cases:
 *   - Backfilling a chart with markers for every named pattern.
 *   - Statistics: count occurrences of each pattern over a price history.
 *   - Annotation overlays (see `PatternAnnotated` renderable).
 *
 * Cost is O(n) where each classification is O(1) — the trailing-bar
 * window is at most 3 bars deep, so the total work scales linearly with
 * the input size.
 */
export function classifyAll(
  bars: ReadonlyArray<OHLC>,
  options?: ClassifyOptions,
): IndexedMatches[] {
  const out: IndexedMatches[] = []
  for (let i = 0; i < bars.length; i++) {
    const window = bars.slice(0, i + 1)
    const matches = classify(window, options)
    if (matches.length > 0) {
      out.push({ index: i, matches })
    }
  }
  return out
}

// ─── Bar metrics ─────────────────────────────────────────────────────────────

interface Metrics {
  readonly range: number       // high - low (≥ 0)
  readonly body: number        // |close - open| (≥ 0)
  readonly bodyTop: number     // max(open, close)
  readonly bodyBot: number     // min(open, close)
  readonly upperWick: number   // high - bodyTop (≥ 0)
  readonly lowerWick: number   // bodyBot - low  (≥ 0)
  readonly bullish: boolean | null  // close>open / close<open / open==close
  readonly bodyRatio: number   // body / range, 0 if range is 0
  readonly upperWickRatio: number   // upperWick / range
  readonly lowerWickRatio: number   // lowerWick / range
}

function metricsOf(bar: OHLC): Metrics {
  const range = bar.high - bar.low
  const body = Math.abs(bar.close - bar.open)
  const bodyTop = Math.max(bar.open, bar.close)
  const bodyBot = Math.min(bar.open, bar.close)
  const upperWick = bar.high - bodyTop
  const lowerWick = bodyBot - bar.low
  const bullish: boolean | null =
    bar.close > bar.open ? true :
    bar.close < bar.open ? false : null
  const safeRange = range > 0 ? range : 1
  return {
    range, body, bodyTop, bodyBot, upperWick, lowerWick, bullish,
    bodyRatio:      range > 0 ? body / safeRange      : 0,
    upperWickRatio: range > 0 ? upperWick / safeRange : 0,
    lowerWickRatio: range > 0 ? lowerWick / safeRange : 0,
  }
}

function isFiniteBar(bar: OHLC): boolean {
  return Number.isFinite(bar.open)
    && Number.isFinite(bar.high)
    && Number.isFinite(bar.low)
    && Number.isFinite(bar.close)
}

// ─── Confidence helpers ──────────────────────────────────────────────────────

/**
 * Soft scoring helper: returns 0 below `lo`, 1 at or above `hi`, and a
 * smooth ramp between. Used to map "how far past a threshold is this
 * value" to a confidence in `[0, 1]`.
 */
function ramp(value: number, lo: number, hi: number): number {
  if (!(hi > lo)) return value >= hi ? 1 : 0
  if (value <= lo) return 0
  if (value >= hi) return 1
  return (value - lo) / (hi - lo)
}

/** Combine multiple sub-confidences as a min — weakest link wins. */
function combine(...scores: number[]): number {
  let m = 1
  for (const s of scores) if (s < m) m = s
  return m
}

// ─── Single-bar classifiers ──────────────────────────────────────────────────

type Opts = Required<ClassifyOptions>

function pushSingleBarMatches(bar: OHLC, opts: Opts, out: PatternMatch[]): void {
  const m = metricsOf(bar)
  // Degenerate bar (high == low). Treat as a flat doji with low confidence.
  if (m.range === 0) {
    out.push({ name: "doji", confidence: 0.5, bullish: null })
    return
  }

  const isDojiBody = m.bodyRatio <= opts.dojiBodyRatio
  const isSmallBody = m.bodyRatio <= opts.smallBodyRatio
  const isLargeBody = m.bodyRatio >= opts.largeBodyRatio

  // ── Doji family ──
  if (isDojiBody) {
    const upperHalf = m.upperWickRatio
    const lowerHalf = m.lowerWickRatio
    const wickAsymmetry = Math.abs(upperHalf - lowerHalf)

    // Gravestone: body sits at LOW (lower wick ≈ 0), long upper wick.
    if (lowerHalf < 0.05 && upperHalf > 0.5) {
      out.push({
        name: "gravestone-doji",
        confidence: combine(
          ramp(upperHalf, 0.5, 0.95),
          ramp(0.05 - lowerHalf, 0, 0.05),
        ),
        bullish: false,
      })
    }
    // Dragonfly: body sits at HIGH (upper wick ≈ 0), long lower wick.
    else if (upperHalf < 0.05 && lowerHalf > 0.5) {
      out.push({
        name: "dragonfly-doji",
        confidence: combine(
          ramp(lowerHalf, 0.5, 0.95),
          ramp(0.05 - upperHalf, 0, 0.05),
        ),
        bullish: true,
      })
    }
    // Long-legged: both wicks substantial.
    else if (upperHalf > 0.3 && lowerHalf > 0.3 && wickAsymmetry < opts.wickSymmetryRatio) {
      out.push({
        name: "long-legged-doji",
        confidence: combine(
          ramp(Math.min(upperHalf, lowerHalf), 0.3, 0.45),
          ramp(opts.wickSymmetryRatio - wickAsymmetry, 0, opts.wickSymmetryRatio),
        ),
        bullish: null,
      })
      // Long-legged is also a doji, but with stronger meaning.
      out.push({ name: "doji", confidence: 0.7, bullish: null })
    }
    // Plain doji.
    else {
      out.push({
        name: "doji",
        confidence: ramp(opts.dojiBodyRatio - m.bodyRatio, 0, opts.dojiBodyRatio),
        bullish: null,
      })
    }
    return
  }

  // ── Marubozu (no-wick large body) ──
  if (m.bodyRatio >= opts.marubozuBodyRatio) {
    const conf = ramp(m.bodyRatio, opts.marubozuBodyRatio, 1)
    if (m.bullish === true) out.push({ name: "bullish-marubozu", confidence: conf, bullish: true })
    if (m.bullish === false) out.push({ name: "bearish-marubozu", confidence: conf, bullish: false })
    return
  }

  // ── Hammer / Hanging Man / Inverted Hammer / Shooting Star ──
  // Small body, one long wick, the other ≈ 0.
  if (isSmallBody) {
    const longLower = m.lowerWick >= opts.longWickRatio * Math.max(m.body, m.range * 0.05)
                   && m.upperWickRatio < 0.10
    const longUpper = m.upperWick >= opts.longWickRatio * Math.max(m.body, m.range * 0.05)
                   && m.lowerWickRatio < 0.10
    if (longLower) {
      const conf = combine(
        ramp(m.lowerWickRatio, 0.55, 0.80),
        ramp(opts.smallBodyRatio - m.bodyRatio, 0, opts.smallBodyRatio),
      )
      if (m.bullish === true || m.bullish === null) {
        out.push({ name: "hammer", confidence: conf, bullish: true })
      }
      if (m.bullish === false || m.bullish === null) {
        out.push({ name: "hanging-man", confidence: conf, bullish: false })
      }
      return
    }
    if (longUpper) {
      const conf = combine(
        ramp(m.upperWickRatio, 0.55, 0.80),
        ramp(opts.smallBodyRatio - m.bodyRatio, 0, opts.smallBodyRatio),
      )
      if (m.bullish === true || m.bullish === null) {
        out.push({ name: "inverted-hammer", confidence: conf, bullish: true })
      }
      if (m.bullish === false || m.bullish === null) {
        out.push({ name: "shooting-star", confidence: conf, bullish: false })
      }
      return
    }

    // ── Spinning top: small body, balanced wicks both sides ──
    const wickAsymmetry = Math.abs(m.upperWickRatio - m.lowerWickRatio)
    if (m.upperWickRatio > 0.20 && m.lowerWickRatio > 0.20
        && wickAsymmetry < opts.wickSymmetryRatio) {
      const conf = combine(
        ramp(Math.min(m.upperWickRatio, m.lowerWickRatio), 0.20, 0.40),
        ramp(opts.smallBodyRatio - m.bodyRatio, 0, opts.smallBodyRatio),
      )
      if (m.bullish === true)  out.push({ name: "bullish-spinning-top", confidence: conf, bullish: true })
      if (m.bullish === false) out.push({ name: "bearish-spinning-top", confidence: conf, bullish: false })
      return
    }
  }

  // No single-bar match — that's fine. Multi-bar classifiers may still match.
  if (isLargeBody) {
    // Promote large directional bars as low-confidence single-bar matches
    // so multi-bar classifiers' aggregator code can lean on them. We
    // *don't* push these — large bull/bear is the absence of a pattern,
    // not a pattern. But we keep this branch as a deliberate hook.
  }
}

// ─── Two-bar classifiers ─────────────────────────────────────────────────────

function pushTwoBarMatches(bars: ReadonlyArray<OHLC>, opts: Opts, out: PatternMatch[]): void {
  const a = bars[bars.length - 2]
  const b = bars[bars.length - 1]
  if (a === undefined || b === undefined || !isFiniteBar(a) || !isFiniteBar(b)) return

  const ma = metricsOf(a)
  const mb = metricsOf(b)

  // ── Engulfing ──
  // bar A: directional bar; bar B: opposite direction whose body fully
  // contains A's body. Confidence weighted by how much B's body extends
  // beyond A's body and by how meaningful A's body was to begin with.
  if (ma.body > 0 && mb.body > 0) {
    const engulfsBody = mb.bodyTop >= ma.bodyTop && mb.bodyBot <= ma.bodyBot
    if (engulfsBody && ma.bullish !== null && mb.bullish !== null && ma.bullish !== mb.bullish) {
      const overhang = (mb.body - ma.body) / Math.max(mb.body, 1e-9)
      const conf = combine(
        ramp(ma.bodyRatio, 0.20, 0.50),
        ramp(mb.bodyRatio, 0.40, 0.80),
        ramp(overhang, 0, 0.30),
      )
      if (mb.bullish === true) out.push({ name: "bullish-engulfing", confidence: conf, bullish: true })
      else                     out.push({ name: "bearish-engulfing", confidence: conf, bullish: false })
    }
  }

  // ── Harami ──
  // bar A: long directional; bar B: body fully INSIDE A's body and at
  // most half the size of A's body. The "small body" criterion is
  // RELATIVE to bar A — a body that is small in absolute terms (low
  // bodyRatio against its own range) is not the harami contract; the
  // contract is a body that is dominated by A's body.
  if (ma.body > 0 && mb.body >= 0) {
    const insideBody = mb.bodyTop <= ma.bodyTop && mb.bodyBot >= ma.bodyBot
    const aLarge = ma.bodyRatio >= opts.largeBodyRatio
    const bRelativeSize = mb.body / Math.max(ma.body, 1e-9)
    const bSmallRelative = bRelativeSize <= 0.5
    if (insideBody && aLarge && bSmallRelative && ma.bullish !== null) {
      const tightness = 1 - bRelativeSize
      const conf = combine(
        ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(tightness, 0.5, 0.85),
      )
      // Harami direction is named for the *reversal* implied — bullish-harami
      // appears after a bear leg (A is bear), bearish-harami after a bull leg.
      if (ma.bullish === false) out.push({ name: "bullish-harami", confidence: conf, bullish: true })
      else                      out.push({ name: "bearish-harami", confidence: conf, bullish: false })
    }
  }

  // ── Piercing Line ──
  // A: long bear. B: bull, opens below A.low (gap), closes above A's body
  // midpoint but BELOW A.open. Bullish reversal.
  if (ma.bullish === false && mb.bullish === true
      && ma.bodyRatio >= opts.largeBodyRatio) {
    const aMid = (ma.bodyTop + ma.bodyBot) / 2
    const opensBelow = b.open < a.low
    const closesAboveMid = b.close > aMid && b.close < a.open
    if (opensBelow && closesAboveMid) {
      const penetration = (b.close - aMid) / Math.max(ma.body / 2, 1e-9)
      const conf = combine(
        ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(mb.bodyRatio, 0.40, 0.80),
        ramp(penetration, 0, 0.80),
      )
      out.push({ name: "piercing-line", confidence: conf, bullish: true })
    }
  }

  // ── Dark Cloud Cover ──
  // A: long bull. B: bear, opens above A.high (gap), closes below A's body
  // midpoint but ABOVE A.open. Bearish reversal.
  if (ma.bullish === true && mb.bullish === false
      && ma.bodyRatio >= opts.largeBodyRatio) {
    const aMid = (ma.bodyTop + ma.bodyBot) / 2
    const opensAbove = b.open > a.high
    const closesBelowMid = b.close < aMid && b.close > a.open
    if (opensAbove && closesBelowMid) {
      const penetration = (aMid - b.close) / Math.max(ma.body / 2, 1e-9)
      const conf = combine(
        ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(mb.bodyRatio, 0.40, 0.80),
        ramp(penetration, 0, 0.80),
      )
      out.push({ name: "dark-cloud-cover", confidence: conf, bullish: false })
    }
  }

  // ── Kicker (gap-reversal) ──
  // The strongest 2-bar reversal: bar B opens with a complete gap on the
  // SAME SIDE that it advances. A bear bar A followed by a bull bar B
  // whose open is at or above A.open is a bullish kicker — sentiment
  // flipped instantly with no overlap on the gap side. Mirror for bearish.
  if (ma.body > 0 && mb.body > 0
      && ma.bodyRatio >= opts.largeBodyRatio
      && mb.bodyRatio >= opts.largeBodyRatio
      && ma.bullish !== null && mb.bullish !== null
      && ma.bullish !== mb.bullish) {
    if (mb.bullish === true && b.open >= a.open) {
      const gapStrength = (b.open - a.open) / Math.max(ma.range, 1e-9)
      const conf = combine(
        ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(mb.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(gapStrength, 0, 0.30),
      )
      out.push({ name: "bullish-kicker", confidence: conf, bullish: true })
    }
    if (mb.bullish === false && b.open <= a.open) {
      const gapStrength = (a.open - b.open) / Math.max(ma.range, 1e-9)
      const conf = combine(
        ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(mb.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(gapStrength, 0, 0.30),
      )
      out.push({ name: "bearish-kicker", confidence: conf, bullish: false })
    }
  }

  // ── Tweezer Top / Tweezer Bottom ──
  // Two adjacent bars whose highs (top) or lows (bottom) are essentially
  // equal — typically with opposite bodies — signalling support/
  // resistance exhaustion at that level. Tweezer is context-free in shape:
  // it's the matching extreme that defines it.
  const maxRange = Math.max(ma.range, mb.range, 1e-9)
  const highsMatch = Math.abs(a.high - b.high) / maxRange <= opts.tweezerTolerance
  const lowsMatch  = Math.abs(a.low  - b.low ) / maxRange <= opts.tweezerTolerance
  if (highsMatch && ma.body > 0 && mb.body > 0
      && ma.bullish !== null && mb.bullish !== null
      && ma.bullish !== mb.bullish) {
    // Tweezer Top: bull A then bear B (reversal at highs).
    if (ma.bullish === true && mb.bullish === false) {
      const tightness = 1 - (Math.abs(a.high - b.high) / maxRange) / opts.tweezerTolerance
      const conf = combine(
        ramp(ma.bodyRatio, 0.30, 0.80),
        ramp(mb.bodyRatio, 0.30, 0.80),
        ramp(tightness, 0.5, 1),
      )
      out.push({ name: "tweezer-top", confidence: conf, bullish: false })
    }
  }
  if (lowsMatch && ma.body > 0 && mb.body > 0
      && ma.bullish !== null && mb.bullish !== null
      && ma.bullish !== mb.bullish) {
    // Tweezer Bottom: bear A then bull B (reversal at lows).
    if (ma.bullish === false && mb.bullish === true) {
      const tightness = 1 - (Math.abs(a.low - b.low) / maxRange) / opts.tweezerTolerance
      const conf = combine(
        ramp(ma.bodyRatio, 0.30, 0.80),
        ramp(mb.bodyRatio, 0.30, 0.80),
        ramp(tightness, 0.5, 1),
      )
      out.push({ name: "tweezer-bottom", confidence: conf, bullish: true })
    }
  }
}

// ─── Three-bar classifiers ───────────────────────────────────────────────────

function pushThreeBarMatches(bars: ReadonlyArray<OHLC>, opts: Opts, out: PatternMatch[]): void {
  const a = bars[bars.length - 3]
  const b = bars[bars.length - 2]
  const c = bars[bars.length - 1]
  if (a === undefined || b === undefined || c === undefined) return
  if (!isFiniteBar(a) || !isFiniteBar(b) || !isFiniteBar(c)) return

  const ma = metricsOf(a)
  const mb = metricsOf(b)
  const mc = metricsOf(c)

  // ── Three White Soldiers ──
  // Three consecutive long bull bars, each closing higher than the last,
  // each opening within the previous bar's body (or near it), small upper
  // wicks. Bullish continuation/reversal.
  const allBull = ma.bullish === true && mb.bullish === true && mc.bullish === true
  const allLargeBull = allBull
    && ma.bodyRatio >= opts.largeBodyRatio
    && mb.bodyRatio >= opts.largeBodyRatio
    && mc.bodyRatio >= opts.largeBodyRatio
  if (allLargeBull) {
    const stairCloses = c.close > b.close && b.close > a.close
    const opensInsidePrior =
      b.open > ma.bodyBot && b.open <= ma.bodyTop &&
      c.open > mb.bodyBot && c.open <= mb.bodyTop
    const smallUpperWicks = ma.upperWickRatio < 0.20 && mb.upperWickRatio < 0.20 && mc.upperWickRatio < 0.20
    if (stairCloses && opensInsidePrior && smallUpperWicks) {
      const conf = combine(
        ramp(Math.min(ma.bodyRatio, mb.bodyRatio, mc.bodyRatio), opts.largeBodyRatio, 0.95),
        ramp(0.20 - Math.max(ma.upperWickRatio, mb.upperWickRatio, mc.upperWickRatio), 0, 0.20),
      )
      out.push({ name: "three-white-soldiers", confidence: conf, bullish: true })
    }
  }

  // ── Three Black Crows ──
  // Mirror image.
  const allBear = ma.bullish === false && mb.bullish === false && mc.bullish === false
  const allLargeBear = allBear
    && ma.bodyRatio >= opts.largeBodyRatio
    && mb.bodyRatio >= opts.largeBodyRatio
    && mc.bodyRatio >= opts.largeBodyRatio
  if (allLargeBear) {
    const stairCloses = c.close < b.close && b.close < a.close
    const opensInsidePrior =
      b.open < ma.bodyTop && b.open >= ma.bodyBot &&
      c.open < mb.bodyTop && c.open >= mb.bodyBot
    const smallLowerWicks = ma.lowerWickRatio < 0.20 && mb.lowerWickRatio < 0.20 && mc.lowerWickRatio < 0.20
    if (stairCloses && opensInsidePrior && smallLowerWicks) {
      const conf = combine(
        ramp(Math.min(ma.bodyRatio, mb.bodyRatio, mc.bodyRatio), opts.largeBodyRatio, 0.95),
        ramp(0.20 - Math.max(ma.lowerWickRatio, mb.lowerWickRatio, mc.lowerWickRatio), 0, 0.20),
      )
      out.push({ name: "three-black-crows", confidence: conf, bullish: false })
    }
  }

  // ── Morning Star ──
  // A: long bear. B: small body (the "star") gapping below A's close. C:
  // long bull that closes well into A's body. The star's body is small
  // RELATIVE to the outer bars (≤ half the smaller of A and C). Bullish
  // reversal.
  const starOuterMin = Math.min(ma.body, mc.body)
  if (ma.bullish === false && ma.bodyRatio >= opts.largeBodyRatio
      && mc.bullish === true && mc.bodyRatio >= opts.largeBodyRatio
      && mb.body <= starOuterMin * 0.5) {
    const starGapsDown = mb.bodyTop < a.close
    const aMid = (ma.bodyTop + ma.bodyBot) / 2
    const closesIntoA = c.close > aMid
    if (starGapsDown && closesIntoA) {
      const penetration = (c.close - aMid) / Math.max(ma.body / 2, 1e-9)
      const starSmallness = 1 - (mb.body / Math.max(starOuterMin, 1e-9))
      const conf = combine(
        ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(mc.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(starSmallness, 0.5, 0.90),
        ramp(penetration, 0, 0.90),
      )
      out.push({ name: "morning-star", confidence: conf, bullish: true })
    }
  }

  // ── Evening Star ──
  // A: long bull. B: small body gapping above A's close. C: long bear that
  // closes well into A's body. Bearish reversal.
  if (ma.bullish === true && ma.bodyRatio >= opts.largeBodyRatio
      && mc.bullish === false && mc.bodyRatio >= opts.largeBodyRatio
      && mb.body <= starOuterMin * 0.5) {
    const starGapsUp = mb.bodyBot > a.close
    const aMid = (ma.bodyTop + ma.bodyBot) / 2
    const closesIntoA = c.close < aMid
    if (starGapsUp && closesIntoA) {
      const penetration = (aMid - c.close) / Math.max(ma.body / 2, 1e-9)
      const starSmallness = 1 - (mb.body / Math.max(starOuterMin, 1e-9))
      const conf = combine(
        ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(mc.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(starSmallness, 0.5, 0.90),
        ramp(penetration, 0, 0.90),
      )
      out.push({ name: "evening-star", confidence: conf, bullish: false })
    }
  }

  // ── Morning Doji Star / Evening Doji Star ──
  // Variant of morning/evening star where the middle bar has a doji
  // body (open ≈ close). Emitted IN ADDITION to the morning/evening
  // star match — the doji-star variant is a stricter, higher-confidence
  // form. We re-run the gap-and-penetration tests so the criteria are
  // independent of the standard star match's pass/fail.
  const middleIsDoji = mb.bodyRatio <= opts.dojiBodyRatio
  if (middleIsDoji) {
    if (ma.bullish === false && ma.bodyRatio >= opts.largeBodyRatio
        && mc.bullish === true && mc.bodyRatio >= opts.largeBodyRatio) {
      const starGapsDown = mb.bodyTop <= a.close   // ≤, not <, since doji body is essentially a line
      const aMid = (ma.bodyTop + ma.bodyBot) / 2
      const closesIntoA = c.close > aMid
      if (starGapsDown && closesIntoA) {
        const penetration = (c.close - aMid) / Math.max(ma.body / 2, 1e-9)
        const conf = combine(
          ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
          ramp(mc.bodyRatio, opts.largeBodyRatio, 0.95),
          ramp(opts.dojiBodyRatio - mb.bodyRatio, 0, opts.dojiBodyRatio),
          ramp(penetration, 0, 0.90),
        )
        out.push({ name: "morning-doji-star", confidence: conf, bullish: true })
      }
    }
    if (ma.bullish === true && ma.bodyRatio >= opts.largeBodyRatio
        && mc.bullish === false && mc.bodyRatio >= opts.largeBodyRatio) {
      const starGapsUp = mb.bodyBot >= a.close
      const aMid = (ma.bodyTop + ma.bodyBot) / 2
      const closesIntoA = c.close < aMid
      if (starGapsUp && closesIntoA) {
        const penetration = (aMid - c.close) / Math.max(ma.body / 2, 1e-9)
        const conf = combine(
          ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
          ramp(mc.bodyRatio, opts.largeBodyRatio, 0.95),
          ramp(opts.dojiBodyRatio - mb.bodyRatio, 0, opts.dojiBodyRatio),
          ramp(penetration, 0, 0.90),
        )
        out.push({ name: "evening-doji-star", confidence: conf, bullish: false })
      }
    }
  }

  // ── Bullish / Bearish Abandoned Baby ──
  // Strictest of the doji-star family: the doji middle bar's *entire
  // range* (high to low, not just body) gaps below (bullish) or above
  // (bearish) BOTH neighbours' ranges. The doji is "abandoned" — no
  // wick touches the prior or following bar. Strong reversal.
  if (middleIsDoji) {
    if (ma.bullish === false && ma.bodyRatio >= opts.largeBodyRatio
        && mc.bullish === true && mc.bodyRatio >= opts.largeBodyRatio) {
      const fullGapDownFromA = b.high < a.low
      const fullGapUpToC     = b.high < c.low
      if (fullGapDownFromA && fullGapUpToC) {
        const gapADepth = (a.low - b.high) / Math.max(ma.range, 1e-9)
        const gapCDepth = (c.low - b.high) / Math.max(mc.range, 1e-9)
        const conf = combine(
          ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
          ramp(mc.bodyRatio, opts.largeBodyRatio, 0.95),
          ramp(opts.dojiBodyRatio - mb.bodyRatio, 0, opts.dojiBodyRatio),
          ramp(Math.min(gapADepth, gapCDepth), 0, 0.10),
        )
        out.push({ name: "bullish-abandoned-baby", confidence: conf, bullish: true })
      }
    }
    if (ma.bullish === true && ma.bodyRatio >= opts.largeBodyRatio
        && mc.bullish === false && mc.bodyRatio >= opts.largeBodyRatio) {
      const fullGapUpFromA = b.low > a.high
      const fullGapDownToC = b.low > c.high
      if (fullGapUpFromA && fullGapDownToC) {
        const gapADepth = (b.low - a.high) / Math.max(ma.range, 1e-9)
        const gapCDepth = (b.low - c.high) / Math.max(mc.range, 1e-9)
        const conf = combine(
          ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
          ramp(mc.bodyRatio, opts.largeBodyRatio, 0.95),
          ramp(opts.dojiBodyRatio - mb.bodyRatio, 0, opts.dojiBodyRatio),
          ramp(Math.min(gapADepth, gapCDepth), 0, 0.10),
        )
        out.push({ name: "bearish-abandoned-baby", confidence: conf, bullish: false })
      }
    }
  }

  // ── Three Inside Up / Down ──
  // Confirmed harami: bars 1+2 are a harami (bullish or bearish), and
  // bar 3 closes past bar 1's open in the harami's implied direction.
  // Three Inside Up = bullish-harami + bar 3 bull closing > A.open.
  // Three Inside Down = bearish-harami + bar 3 bear closing < A.open.
  const haramiInsideBody = mb.bodyTop <= ma.bodyTop && mb.bodyBot >= ma.bodyBot
  const haramiBSmall = mb.body <= ma.body * 0.5
  const haramiALarge = ma.bodyRatio >= opts.largeBodyRatio
  if (haramiInsideBody && haramiBSmall && haramiALarge) {
    if (ma.bullish === false && mc.bullish === true && c.close > a.open) {
      const conf = combine(
        ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(1 - mb.body / Math.max(ma.body, 1e-9), 0.5, 0.85),
        ramp(mc.bodyRatio, 0.40, 0.80),
        ramp((c.close - a.open) / Math.max(ma.range, 1e-9), 0, 0.20),
      )
      out.push({ name: "three-inside-up", confidence: conf, bullish: true })
    }
    if (ma.bullish === true && mc.bullish === false && c.close < a.open) {
      const conf = combine(
        ramp(ma.bodyRatio, opts.largeBodyRatio, 0.95),
        ramp(1 - mb.body / Math.max(ma.body, 1e-9), 0.5, 0.85),
        ramp(mc.bodyRatio, 0.40, 0.80),
        ramp((a.open - c.close) / Math.max(ma.range, 1e-9), 0, 0.20),
      )
      out.push({ name: "three-inside-down", confidence: conf, bullish: false })
    }
  }

  // ── Three Outside Up / Down ──
  // Confirmed engulfing: bars 1+2 are an engulfing, and bar 3 closes
  // further past bar 2's close in the engulfing's direction.
  // Three Outside Up = bullish-engulfing + bar 3 bull closing > B.close.
  // Three Outside Down = bearish-engulfing + bar 3 bear closing < B.close.
  const engulfsBody = mb.bodyTop >= ma.bodyTop && mb.bodyBot <= ma.bodyBot
  if (engulfsBody && ma.body > 0 && mb.body > 0
      && ma.bullish !== null && mb.bullish !== null && ma.bullish !== mb.bullish) {
    if (mb.bullish === true && mc.bullish === true && c.close > b.close) {
      const conf = combine(
        ramp(ma.bodyRatio, 0.20, 0.50),
        ramp(mb.bodyRatio, 0.40, 0.80),
        ramp(mc.bodyRatio, 0.40, 0.80),
        ramp((c.close - b.close) / Math.max(mb.range, 1e-9), 0, 0.20),
      )
      out.push({ name: "three-outside-up", confidence: conf, bullish: true })
    }
    if (mb.bullish === false && mc.bullish === false && c.close < b.close) {
      const conf = combine(
        ramp(ma.bodyRatio, 0.20, 0.50),
        ramp(mb.bodyRatio, 0.40, 0.80),
        ramp(mc.bodyRatio, 0.40, 0.80),
        ramp((b.close - c.close) / Math.max(mb.range, 1e-9), 0, 0.20),
      )
      out.push({ name: "three-outside-down", confidence: conf, bullish: false })
    }
  }
}
