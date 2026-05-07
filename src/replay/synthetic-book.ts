import type { DepthLevel } from "../types.ts"
import { seededPrng } from "./prng.ts"

export interface SyntheticBookOptions {
  /** PRNG seed. Two evolvers built with the same seed produce the same
   *  book sequence given the same `next(mid)` call sequence. */
  readonly seed: number
  /** Levels per side. Default 5. */
  readonly depth?: number
  /** Approximate size at the level closest to mid. Default 35. */
  readonly peakSize?: number
  /** Exponential decay rate for size vs distance from mid. Default 0.45. */
  readonly decay?: number
  /** Per-tick additive jitter (uniform in ±noise/2). Default 4. */
  readonly noise?: number
  /** Mean-reversion strength toward the decay target each tick. Default 0.4. */
  readonly meanReversion?: number
  /** Tick size between adjacent price levels. Default 0.05. */
  readonly tickSize?: number
}

/**
 * Stateful book generator: each call to `next(mid)` evolves both sides
 * one step and returns the current `{ asks, bids }` snapshot ordered
 * highest-price-first per `OrderBook`'s contract.
 *
 * The state machine: each level i (0..depth-1) targets
 * `peakSize × exp(-decay × i)`. On every `next` call the level's size
 * mean-reverts toward that target by `meanReversion` and adds uniform
 * noise. The result is a book that "breathes" frame-to-frame instead
 * of being a static envelope, while staying anchored to a stable
 * shape — visually realistic, statistically reproducible.
 *
 * `getState()` exposes a frozen view of internal level sizes for
 * debugging or alternative serialisations; mutate via `next()` only.
 */
export interface SyntheticBookEvolver {
  next(mid: number): { asks: DepthLevel[], bids: DepthLevel[] }
  getState(): { asks: ReadonlyArray<number>, bids: ReadonlyArray<number> }
}

export function syntheticBookEvolver(opts: SyntheticBookOptions): SyntheticBookEvolver {
  const depth = opts.depth ?? 5
  const peakSize = opts.peakSize ?? 35
  const decay = opts.decay ?? 0.45
  const noise = opts.noise ?? 4
  const meanReversion = opts.meanReversion ?? 0.4
  const tickSize = opts.tickSize ?? 0.05
  const prng = seededPrng(opts.seed)

  const askSizes: number[] = new Array(depth).fill(peakSize)
  const bidSizes: number[] = new Array(depth).fill(peakSize)

  function evolve(side: number[]): void {
    for (let i = 0; i < side.length; i++) {
      const target = peakSize * Math.exp(-decay * i)
      const drift = (target - side[i]!) * meanReversion
      const jitter = (prng() - 0.5) * noise
      side[i] = Math.max(1, side[i]! + drift + jitter)
    }
  }

  return {
    next(mid: number) {
      evolve(askSizes)
      evolve(bidSizes)
      const asks: DepthLevel[] = []
      // Highest-price first → walk the level-distance index in reverse.
      for (let i = depth - 1; i >= 0; i--) {
        asks.push({
          price: mid + (i + 1) * tickSize,
          size: askSizes[i]!,
          side: "ask",
        })
      }
      const bids: DepthLevel[] = []
      for (let i = 0; i < depth; i++) {
        bids.push({
          price: mid - (i + 1) * tickSize,
          size: bidSizes[i]!,
          side: "bid",
        })
      }
      return { asks, bids }
    },
    getState() {
      return { asks: askSizes.slice(), bids: bidSizes.slice() }
    },
  }
}
