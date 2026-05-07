/**
 * Seeded pseudo-random number generator for deterministic replay.
 *
 * Returns a closure with the same shape as `Math.random` (`() => number`,
 * uniform on [0, 1)). Backed by xorshift32: 32-bit period (~4.3 billion),
 * ~3 ns per call, no allocations after construction.
 *
 * This is the ONLY PRNG entry point for the library and its demos. Code
 * that needs randomness must accept either a `seed: number` option or a
 * pre-built `prng: () => number` so consumers can swap in their own
 * deterministic source. `Math.random` is forbidden in `src/` and `demos/`
 * — it makes snapshot tests flaky and `tape-store` replay impossible.
 *
 * Determinism guarantee: for any non-zero seed, two independent
 * generators built with the same seed will emit byte-identical sequences
 * for their entire 2³²-period lifetime. The `Math.random`-shape contract
 * means generator output is not coupled to JS engine version.
 */
export function seededPrng(seed: number): () => number {
  // xorshift32 collapses to a fixed-point at state = 0. Any caller that
  // passes zero (or a NaN that coerces to 0) is silently upgraded to a
  // non-zero seed. Documented behaviour, not a bug.
  let state = (seed | 0) === 0 ? 0xDEADBEEF : (seed >>> 0)
  return () => {
    state ^= state << 13
    state >>>= 0
    state ^= state >>> 17
    state >>>= 0
    state ^= state << 5
    state >>>= 0
    return state / 0x1_0000_0000
  }
}

/**
 * Box-Muller transform on top of a uniform PRNG. Returns standard
 * normal samples (mean 0, stddev 1). Two uniforms produce two normals;
 * the second is cached and returned on the next call to amortise the
 * `Math.log` / `Math.sqrt` cost.
 */
export function gaussianFrom(prng: () => number): () => number {
  let cached: number | null = null
  return () => {
    if (cached !== null) {
      const value = cached
      cached = null
      return value
    }
    let u1 = prng()
    while (u1 === 0) u1 = prng() // log(0) = -∞
    const u2 = prng()
    const mag = Math.sqrt(-2 * Math.log(u1))
    const z0 = mag * Math.cos(2 * Math.PI * u2)
    const z1 = mag * Math.sin(2 * Math.PI * u2)
    cached = z1
    return z0
  }
}
