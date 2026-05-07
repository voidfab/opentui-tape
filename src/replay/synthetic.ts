import type { Tick } from "../types.ts"
import { seededPrng, gaussianFrom } from "./prng.ts"

/**
 * Configuration for `syntheticTicks`. Most consumers only set `seed` and
 * accept the defaults; longer / more volatile streams override the
 * remaining fields.
 */
export interface SyntheticTicksOptions {
  /** PRNG seed. Same seed → byte-identical stream. Required. */
  readonly seed: number
  /** Symbol attached to each emitted tick. Default `"DEMO"`. */
  readonly symbol?: string
  /** Timestamp (ms) of the first tick. Default `0` so tests aren't
   *  coupled to wall-clock time. */
  readonly startTs?: number
  /** Wall-clock spacing between ticks (ms). Default `50`. */
  readonly tickIntervalMs?: number
  /** Initial price. Default `100`. */
  readonly startPrice?: number
  /** Per-tick price stddev (in price units). Default `0.04`. */
  readonly volatility?: number
  /** Per-tick mean price drift (in price units). Default `0`. */
  readonly drift?: number
  /** Minimum size attached to each tick. Default `1`. */
  readonly minSize?: number
  /** Maximum size attached to each tick (exclusive). Default `10`. */
  readonly maxSize?: number
}

/**
 * Infinite tick generator, deterministic for a given seed.
 *
 * The price walk is additive Gaussian: `p[t+1] = p[t] + drift + N(0, σ)`.
 * Not strictly geometric — for short horizons (a few thousand ticks) the
 * additive form is visually indistinguishable and avoids the need for
 * log-space arithmetic. Sizes are uniform integers in `[minSize, maxSize)`.
 *
 * Bounded consumption: pair with `take(gen, n)` for tests, or destructure
 * with a `for...of` + `break`. The generator never throws on infinite
 * iteration; callers MUST limit themselves.
 */
export function* syntheticTicks(opts: SyntheticTicksOptions): Generator<Tick, void, undefined> {
  const symbol = opts.symbol ?? "DEMO"
  const tickIntervalMs = opts.tickIntervalMs ?? 50
  const volatility = opts.volatility ?? 0.04
  const drift = opts.drift ?? 0
  const minSize = opts.minSize ?? 1
  const maxSize = opts.maxSize ?? 10

  const prng = seededPrng(opts.seed)
  const gauss = gaussianFrom(prng)

  let price = opts.startPrice ?? 100
  let ts = opts.startTs ?? 0

  while (true) {
    price += drift + gauss() * volatility
    ts += tickIntervalMs
    const size = minSize + Math.floor(prng() * (maxSize - minSize))
    yield { symbol, ts, price, size }
  }
}

/**
 * Bounded prefix of an iterable. Streams element-by-element so callers
 * can compare two long replays without buffering both into memory.
 *
 * Emits up to `count` items. If the source ends early, returns whatever
 * was produced (no padding, no error).
 */
export function* take<T>(source: Iterable<T>, count: number): Generator<T, void, undefined> {
  if (!Number.isFinite(count) || count <= 0) return
  let n = 0
  for (const item of source) {
    if (n >= count) return
    yield item
    n++
  }
}

/**
 * Eagerly collect the first `count` items from an iterable into an
 * array. Convenience wrapper around `take` for tests that DO need the
 * full buffered array (e.g. comparing two arrays element-wise).
 */
export function collect<T>(source: Iterable<T>, count: number): T[] {
  const out: T[] = []
  for (const item of take(source, count)) out.push(item)
  return out
}
