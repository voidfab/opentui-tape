/**
 * Unit tests for the pattern classifier.
 *
 * The catalog under test is the one documented in `docs/patterns.md`.
 * Fixtures use the same OHLC values as the visual snapshot suites so a
 * silhouette change automatically surfaces here too.
 */

import { test, expect, describe } from "bun:test"
import { classify, classifyAll, type PatternMatch } from "../src/patterns/index.ts"
import type { OHLC } from "../src/types.ts"

const bar = (open: number, high: number, low: number, close: number, ts = 0): OHLC =>
  ({ ts, open, high, low, close })

const has = (matches: PatternMatch[], name: string): PatternMatch | undefined =>
  matches.find((m) => m.name === name)

const names = (matches: PatternMatch[]): string[] => matches.map((m) => m.name)

// ─── Single-bar classifications ──────────────────────────────────────────────

describe("Single-bar — Doji family", () => {
  test("doji: small body with modest wicks both sides", () => {
    const m = classify(bar(100, 100.5, 99.5, 100))
    expect(has(m, "doji")).toBeDefined()
    expect(has(m, "doji")!.bullish).toBeNull()
  })

  test("long-legged doji: open == close with very long wicks both sides", () => {
    const m = classify(bar(100, 101.5, 98.5, 100))
    expect(has(m, "long-legged-doji")).toBeDefined()
    expect(has(m, "long-legged-doji")!.bullish).toBeNull()
    expect(has(m, "long-legged-doji")!.confidence).toBeGreaterThan(0.5)
  })

  test("gravestone doji: body at low, long upper wick → bearish", () => {
    const m = classify(bar(99, 101.5, 99, 99))
    expect(has(m, "gravestone-doji")).toBeDefined()
    expect(has(m, "gravestone-doji")!.bullish).toBe(false)
  })

  test("dragonfly doji: body at high, long lower wick → bullish", () => {
    const m = classify(bar(101.5, 101.5, 99, 101.5))
    expect(has(m, "dragonfly-doji")).toBeDefined()
    expect(has(m, "dragonfly-doji")!.bullish).toBe(true)
  })
})

describe("Single-bar — Marubozu", () => {
  test("bullish marubozu: open == low, close == high", () => {
    const m = classify(bar(99, 101.5, 99, 101.5))
    expect(has(m, "bullish-marubozu")).toBeDefined()
    expect(has(m, "bullish-marubozu")!.bullish).toBe(true)
    expect(has(m, "bearish-marubozu")).toBeUndefined()
  })

  test("bearish marubozu: open == high, close == low", () => {
    const m = classify(bar(101.5, 101.5, 99, 99))
    expect(has(m, "bearish-marubozu")).toBeDefined()
    expect(has(m, "bearish-marubozu")!.bullish).toBe(false)
    expect(has(m, "bullish-marubozu")).toBeUndefined()
  })
})

describe("Single-bar — Hammer / Hanging-Man", () => {
  test("hammer: small bull body at top, long lower wick", () => {
    const m = classify(bar(100.8, 101, 98.5, 101))
    expect(has(m, "hammer")).toBeDefined()
    expect(has(m, "hammer")!.bullish).toBe(true)
    // Bear-named twin should not appear when body is bull-coloured.
    expect(has(m, "hanging-man")).toBeUndefined()
  })

  test("hanging-man: small bear body at top, long lower wick", () => {
    const m = classify(bar(100.9, 101, 98.5, 100.7))
    expect(has(m, "hanging-man")).toBeDefined()
    expect(has(m, "hanging-man")!.bullish).toBe(false)
    expect(has(m, "hammer")).toBeUndefined()
  })
})

describe("Single-bar — Inverted-Hammer / Shooting-Star", () => {
  test("inverted-hammer: small bull body at bottom, long upper wick", () => {
    const m = classify(bar(99, 101.5, 99, 99.2))
    expect(has(m, "inverted-hammer")).toBeDefined()
    expect(has(m, "inverted-hammer")!.bullish).toBe(true)
    expect(has(m, "shooting-star")).toBeUndefined()
  })

  test("shooting-star: small bear body at bottom, long upper wick", () => {
    const m = classify(bar(99.5, 101.5, 99.4, 99.4))
    // Body height is 0.1 / range 2.1 = ~0.05 — at the doji boundary. The
    // classifier treats this as a gravestone-doji shape (body sits at low
    // with long upper wick). That's an acceptable equivalence — but the
    // textbook shooting-star has a slightly larger body. Use an OHLC with
    // a clearer bear body.
    const m2 = classify(bar(99.7, 101.5, 99.4, 99.5))
    expect(has(m2, "shooting-star")).toBeDefined()
    expect(has(m2, "shooting-star")!.bullish).toBe(false)
    expect(has(m2, "inverted-hammer")).toBeUndefined()
    // The original bar is allowed to ALSO match gravestone-doji — that's
    // fine, the classifier returns multiple matches.
    expect(m.length).toBeGreaterThan(0)
  })
})

describe("Single-bar — Spinning Top", () => {
  test("bullish spinning-top: small bull body, balanced wicks", () => {
    const m = classify(bar(100, 101, 99, 100.2))
    expect(has(m, "bullish-spinning-top")).toBeDefined()
    expect(has(m, "bullish-spinning-top")!.bullish).toBe(true)
  })

  test("bearish spinning-top: small bear body, balanced wicks", () => {
    const m = classify(bar(100.2, 101, 99, 100))
    expect(has(m, "bearish-spinning-top")).toBeDefined()
    expect(has(m, "bearish-spinning-top")!.bullish).toBe(false)
  })
})

describe("Single-bar — sanity", () => {
  test("a large directional bar that is not marubozu produces no single-bar match", () => {
    // Body 75% of range, wicks 12.5% on each side → not marubozu, not
    // hammer / star (no long single wick), not spinning top (small body
    // required), not doji.
    const m = classify(bar(99.25, 101, 99, 100.75))
    expect(m.length).toBe(0)
  })

  test("non-finite inputs return no matches", () => {
    expect(classify(bar(NaN, 1, 1, 1))).toEqual([])
    expect(classify([])).toEqual([])
  })

  test("degenerate flat bar (high == low) classifies as doji", () => {
    const m = classify(bar(100, 100, 100, 100))
    expect(has(m, "doji")).toBeDefined()
  })

  test("matches are sorted by descending confidence", () => {
    const m = classify(bar(100, 101.5, 98.5, 100))
    const confs = m.map((x) => x.confidence)
    for (let i = 1; i < confs.length; i++) {
      expect(confs[i - 1]!).toBeGreaterThanOrEqual(confs[i]!)
    }
  })
})

// ─── Two-bar classifications ─────────────────────────────────────────────────

describe("Two-bar — Engulfing", () => {
  // Fixtures use liquid-market continuity: B.open == A.close. The
  // engulfing classifier accepts boundary-inclusive body containment.
  test("bullish engulfing: bear bar followed by larger bull bar engulfing the body (B.open == A.close)", () => {
    const a = bar(100.4, 100.5, 100.0, 100.0)         // small bear body 100..100.4
    const b = bar(100.0, 101.0, 100.0, 100.9)         // bull body 100..100.9 engulfs
    const m = classify([a, b])
    expect(has(m, "bullish-engulfing")).toBeDefined()
    expect(has(m, "bullish-engulfing")!.bullish).toBe(true)
  })

  test("bearish engulfing: bull bar followed by larger bear bar engulfing the body (B.open == A.close)", () => {
    const a = bar(100.0, 100.5, 100.0, 100.4)         // small bull body 100..100.4
    const b = bar(100.4, 100.4, 99.5, 99.6)           // bear body 99.6..100.4 engulfs
    const m = classify([a, b])
    expect(has(m, "bearish-engulfing")).toBeDefined()
    expect(has(m, "bearish-engulfing")!.bullish).toBe(false)
  })

  test("same-direction sequence does NOT engulf", () => {
    const a = bar(100, 100.5, 99.8, 100.4)            // bull
    const b = bar(99.5, 101.5, 99.4, 101.4)           // bull, larger
    const m = classify([a, b])
    expect(has(m, "bullish-engulfing")).toBeUndefined()
    expect(has(m, "bearish-engulfing")).toBeUndefined()
  })

  test("partial body overlap (not full engulf) does NOT match", () => {
    const a = bar(100.0, 100.6, 99.9, 100.5)          // bull body 100..100.5
    const b = bar(100.4, 100.5, 99.7, 99.8)           // bear body 99.8..100.4 — body bot is below A's bot but body top 100.4 < A's top 100.5
    const m = classify([a, b])
    expect(has(m, "bearish-engulfing")).toBeUndefined()
  })
})

describe("Two-bar — Harami", () => {
  // Fixtures use liquid-market continuity: B.open == A.close. B's
  // body sits at the boundary of A's body and extends inward.
  test("bullish harami: long bear followed by small bull inside the bear body (B.open == A.close)", () => {
    const a = bar(102, 102.2, 99.5, 99.8)             // long bear body 99.8..102
    const b = bar(99.8, 100.5, 99.7, 100.4)           // small bull body 99.8..100.4
    const m = classify([a, b])
    expect(has(m, "bullish-harami")).toBeDefined()
    expect(has(m, "bullish-harami")!.bullish).toBe(true)
  })

  test("bearish harami: long bull followed by small bear inside the bull body (B.open == A.close)", () => {
    const a = bar(99.8, 102.2, 99.5, 102)             // long bull body 99.8..102
    const b = bar(102, 102.1, 101.3, 101.4)           // small bear body 101.4..102
    const m = classify([a, b])
    expect(has(m, "bearish-harami")).toBeDefined()
    expect(has(m, "bearish-harami")!.bullish).toBe(false)
  })

  test("if second bar's body extends OUTSIDE the first's body it is not a harami", () => {
    const a = bar(102, 102.5, 100, 100.5)             // bear body 100.5..102
    const b = bar(101, 101.5, 99.5, 100)              // body 100..101 — sits below A's body bottom
    const m = classify([a, b])
    expect(has(m, "bullish-harami")).toBeUndefined()
  })
})

describe("Two-bar — Kicker", () => {
  test("bullish kicker: long bear, then long bull opening at or above A.open", () => {
    const a = bar(102, 102.1, 99, 99.1)             // long bear, body 99.1..102
    const b = bar(103, 104.1, 102.9, 104)           // long bull, opens 103 ≥ A.open 102 → gap up
    const m = classify([a, b])
    expect(has(m, "bullish-kicker")).toBeDefined()
    expect(has(m, "bullish-kicker")!.bullish).toBe(true)
  })

  test("bearish kicker: long bull, then long bear opening at or below A.open", () => {
    const a = bar(99, 102, 98.9, 102)               // long bull, body 99..102
    const b = bar(98, 98.1, 96.9, 97)               // long bear, opens 98 ≤ A.open 99 → gap down
    const m = classify([a, b])
    expect(has(m, "bearish-kicker")).toBeDefined()
    expect(has(m, "bearish-kicker")!.bullish).toBe(false)
  })

  test("kicker requires the gap on the advance side (no gap → no match)", () => {
    const a = bar(102, 102.2, 99, 99.5)
    const b = bar(99.5, 102, 99.4, 101.9)           // bull, but opens 99.5 < A.open 102 — overlap, not kicker
    const m = classify([a, b])
    expect(has(m, "bullish-kicker")).toBeUndefined()
  })
})

describe("Two-bar — Tweezer", () => {
  test("tweezer top: bull then bear, matching highs at top of range", () => {
    const a = bar(99, 102.0, 99, 101.8)             // bull, high 102
    const b = bar(101.8, 102.0, 100.5, 100.6)       // bear, high 102 — same high
    const m = classify([a, b])
    expect(has(m, "tweezer-top")).toBeDefined()
    expect(has(m, "tweezer-top")!.bullish).toBe(false)
  })

  test("tweezer bottom: bear then bull, matching lows at bottom of range", () => {
    const a = bar(101, 101.5, 99.0, 99.2)           // bear, low 99
    const b = bar(99.2, 100.5, 99.0, 100.4)         // bull, low 99 — same low
    const m = classify([a, b])
    expect(has(m, "tweezer-bottom")).toBeDefined()
    expect(has(m, "tweezer-bottom")!.bullish).toBe(true)
  })

  test("highs that don't match within tolerance are not a tweezer", () => {
    const a = bar(99, 102.0, 99, 101.8)
    const b = bar(101.8, 101.0, 100.5, 100.6)       // high 101.0 vs A.high 102.0 → 1.0 / 3.0 = 33% off
    const m = classify([a, b])
    expect(has(m, "tweezer-top")).toBeUndefined()
  })
})

describe("Two-bar — Piercing Line / Dark Cloud Cover", () => {
  test("piercing line: long bear, then bull opening below A.low and closing above A's body midpoint", () => {
    const a = bar(102, 102.2, 99.5, 99.8)             // long bear body 99.8..102, midpoint 100.9
    const b = bar(99.3, 101.5, 99.2, 101.2)           // bull, opens 99.3 (< 99.5), closes 101.2 (> 100.9, < 102)
    const m = classify([a, b])
    expect(has(m, "piercing-line")).toBeDefined()
    expect(has(m, "piercing-line")!.bullish).toBe(true)
  })

  test("dark cloud cover: long bull, then bear opening above A.high and closing below A's midpoint", () => {
    const a = bar(99.8, 102.2, 99.5, 102)             // long bull body 99.8..102, midpoint 100.9
    const b = bar(102.5, 102.7, 100.5, 100.6)         // bear, opens 102.5 (> 102.2), closes 100.6 (< 100.9, > 99.8)
    const m = classify([a, b])
    expect(has(m, "dark-cloud-cover")).toBeDefined()
    expect(has(m, "dark-cloud-cover")!.bullish).toBe(false)
  })

  test("piercing-line requires the gap-down: no gap → no match", () => {
    const a = bar(102, 102.2, 99.5, 99.8)
    const b = bar(99.9, 101.5, 99.7, 101.2)           // opens 99.9, NOT below A.low 99.5
    const m = classify([a, b])
    expect(has(m, "piercing-line")).toBeUndefined()
  })
})

// ─── Three-bar classifications ───────────────────────────────────────────────

describe("Three-bar — Soldiers / Crows", () => {
  // Fixtures use liquid-market continuity: each bar opens at the
  // previous bar's close.
  test("three white soldiers: three large bulls with stair-stepped closes (B.open == A.close, C.open == B.close)", () => {
    const a = bar(99.5,  100.55, 99.45, 100.5)
    const b = bar(100.5, 101.55, 100.45, 101.5)
    const c = bar(101.5, 102.55, 101.45, 102.5)
    const m = classify([a, b, c])
    expect(has(m, "three-white-soldiers")).toBeDefined()
    expect(has(m, "three-white-soldiers")!.bullish).toBe(true)
  })

  test("three black crows: three large bears with stair-stepped closes (B.open == A.close, C.open == B.close)", () => {
    const a = bar(100.5, 100.55, 99.45, 99.5)
    const b = bar(99.5,  99.55,  98.45, 98.5)
    const c = bar(98.5,  98.55,  97.45, 97.5)
    const m = classify([a, b, c])
    expect(has(m, "three-black-crows")).toBeDefined()
    expect(has(m, "three-black-crows")!.bullish).toBe(false)
  })

  test("two bulls and a bear is NOT three white soldiers", () => {
    const a = bar(99.5,  100.55, 99.45, 100.5)
    const b = bar(100.5, 101.55, 100.45, 101.5)
    const c = bar(101.5, 101.6, 100.5, 100.6)         // bear
    const m = classify([a, b, c])
    expect(has(m, "three-white-soldiers")).toBeUndefined()
  })
})

describe("Three-bar — Morning / Evening Star", () => {
  test("morning star: long bear, small star gapping down, long bull closing into bear body", () => {
    const a = bar(102.0, 102.2, 99.5, 99.7)           // long bear 99.7..102
    const b = bar(99.4, 99.6, 99.2, 99.5)             // small body, top 99.5 < A.close 99.7
    const c = bar(99.8, 101.5, 99.7, 101.3)           // long bull, close 101.3 > midpoint 100.85
    const m = classify([a, b, c])
    expect(has(m, "morning-star")).toBeDefined()
    expect(has(m, "morning-star")!.bullish).toBe(true)
  })

  test("evening star: long bull, small star gapping up, long bear closing into bull body", () => {
    const a = bar(99.7, 102.2, 99.5, 102.0)           // long bull 99.7..102
    const b = bar(102.4, 102.6, 102.3, 102.5)         // small body, bot 102.4 > A.close 102.0
    const c = bar(102.0, 102.1, 100.4, 100.5)         // long bear, close 100.5 < midpoint 100.85
    const m = classify([a, b, c])
    expect(has(m, "evening-star")).toBeDefined()
    expect(has(m, "evening-star")!.bullish).toBe(false)
  })

  test("morning-star requires star to gap below bar A's close", () => {
    const a = bar(102.0, 102.2, 99.5, 99.7)
    const b = bar(100.0, 100.2, 99.8, 100.0)          // body top 100.0, NOT below 99.7
    const c = bar(99.8, 101.5, 99.7, 101.3)
    const m = classify([a, b, c])
    expect(has(m, "morning-star")).toBeUndefined()
  })
})

describe("Three-bar — Doji-Star variants", () => {
  test("morning doji star: long bear, doji middle gapping down, long bull closing into bear body", () => {
    const a = bar(102, 102.2, 99.5, 99.7)           // long bear, close 99.7
    const b = bar(99.4, 99.5, 99.3, 99.4)           // doji body 99.4 (== open == close), gaps below A.close
    const c = bar(99.6, 101.6, 99.5, 101.4)         // long bull, closes 101.4 > A's midpoint 100.85
    const m = classify([a, b, c])
    expect(has(m, "morning-doji-star")).toBeDefined()
    expect(has(m, "morning-doji-star")!.bullish).toBe(true)
    // Standard morning-star also matches on the same fixture.
    expect(has(m, "morning-star")).toBeDefined()
  })

  test("evening doji star: long bull, doji middle gapping up, long bear closing into bull body", () => {
    const a = bar(99.5, 102.2, 99.3, 102)           // long bull, close 102
    const b = bar(102.5, 102.6, 102.4, 102.5)       // doji body 102.5 (==), gaps above A.close
    const c = bar(102.2, 102.3, 100.4, 100.5)       // long bear, closes 100.5 < A's midpoint 100.75
    const m = classify([a, b, c])
    expect(has(m, "evening-doji-star")).toBeDefined()
    expect(has(m, "evening-doji-star")!.bullish).toBe(false)
    expect(has(m, "evening-star")).toBeDefined()
  })

  test("morning star with a non-doji small middle does NOT match morning-doji-star", () => {
    const a = bar(102, 102.2, 99.5, 99.7)
    const b = bar(99.4, 99.6, 99.2, 99.5)           // body 0.1 / range 0.4 = 0.25 — small but not a doji
    const c = bar(99.8, 101.5, 99.7, 101.3)
    const m = classify([a, b, c])
    expect(has(m, "morning-star")).toBeDefined()
    expect(has(m, "morning-doji-star")).toBeUndefined()
  })
})

describe("Three-bar — Abandoned Baby", () => {
  test("bullish abandoned baby: long bear, doji whose ENTIRE range gaps below, long bull whose range gaps above doji", () => {
    const a = bar(102, 102.2, 99.3, 99.5)           // long bear, A.low = 99.3
    const b = bar(98.8, 99.0, 98.6, 98.8)           // doji, B.high = 99.0 < A.low 99.3 ✓
    const c = bar(99.5, 101.5, 99.4, 101.4)         // long bull, C.low = 99.4 > B.high 99.0 ✓
    const m = classify([a, b, c])
    expect(has(m, "bullish-abandoned-baby")).toBeDefined()
    expect(has(m, "bullish-abandoned-baby")!.bullish).toBe(true)
    // Morning-doji-star and morning-star also match (less-strict supersets).
    expect(has(m, "morning-doji-star")).toBeDefined()
  })

  test("bearish abandoned baby: long bull, doji range gaps above A AND C, long bear", () => {
    const a = bar(99.5, 102.2, 99.3, 102)           // long bull, A.high = 102.2
    const b = bar(102.5, 102.7, 102.4, 102.5)       // doji, B.low = 102.4 > A.high 102.2 ✓
    const c = bar(102, 102.2, 100.4, 100.5)         // long bear, C.high = 102.2, B.low = 102.4 > 102.2 ✓
    const m = classify([a, b, c])
    expect(has(m, "bearish-abandoned-baby")).toBeDefined()
    expect(has(m, "bearish-abandoned-baby")!.bullish).toBe(false)
  })

  test("morning doji star without full range gap is NOT abandoned baby", () => {
    // The doji's WICK overlaps A's range — body gaps but not the whole range.
    const a = bar(102, 102.2, 99.5, 99.7)
    const b = bar(99.4, 99.5, 99.3, 99.4)           // B.high 99.5 ≥ A.low 99.5 — wick touches
    const c = bar(99.6, 101.6, 99.5, 101.4)
    const m = classify([a, b, c])
    expect(has(m, "morning-doji-star")).toBeDefined()
    expect(has(m, "bullish-abandoned-baby")).toBeUndefined()
  })
})

describe("Three-bar — Three Inside Up / Down (confirmed harami)", () => {
  // Fixtures use liquid-market continuity: B.open == A.close, C.open == B.close.
  test("three inside up: bullish-harami + confirming bull bar (B.open == A.close, C.open == B.close)", () => {
    const a = bar(102,   102.2, 99.5,  99.8)        // long bear, A.open = 102
    const b = bar(99.8,  100.5, 99.7,  100.4)       // small bull inside
    const c = bar(100.4, 102.5, 100.3, 102.3)       // bull, close 102.3 > A.open 102
    const m = classify([a, b, c])
    expect(has(m, "three-inside-up")).toBeDefined()
    expect(has(m, "three-inside-up")!.bullish).toBe(true)
  })

  test("three inside down: bearish-harami + confirming bear bar (B.open == A.close, C.open == B.close)", () => {
    const a = bar(99.8,  102.2, 99.5,  102)         // long bull, A.open = 99.8
    const b = bar(102,   102.1, 101.3, 101.4)       // small bear inside
    const c = bar(101.4, 101.5, 99.5,  99.7)        // bear, close 99.7 < A.open 99.8
    const m = classify([a, b, c])
    expect(has(m, "three-inside-down")).toBeDefined()
    expect(has(m, "three-inside-down")!.bullish).toBe(false)
  })

  test("three-inside-up requires bar 3 to close ABOVE bar 1's open", () => {
    const a = bar(102,   102.2, 99.5,  99.8)
    const b = bar(99.8,  100.5, 99.7,  100.4)
    const c = bar(100.4, 101.5, 100.3, 101.0)       // bull, but close 101 < A.open 102
    const m = classify([a, b, c])
    expect(has(m, "three-inside-up")).toBeUndefined()
  })
})

describe("Three-bar — Three Outside Up / Down (confirmed engulfing)", () => {
  // Fixtures use liquid-market continuity: B.open == A.close, C.open == B.close.
  test("three outside up: bullish-engulfing + confirming bull bar (B.open == A.close, C.open == B.close)", () => {
    const a = bar(100.4, 100.5, 100,   100)         // small bear body 100..100.4
    const b = bar(100,   101.0, 100,   100.9)       // bull body 100..100.9 engulfs
    const c = bar(100.9, 101.5, 100.9, 101.4)       // bull, close 101.4 > B.close 100.9
    const m = classify([a, b, c])
    expect(has(m, "three-outside-up")).toBeDefined()
    expect(has(m, "three-outside-up")!.bullish).toBe(true)
  })

  test("three outside down: bearish-engulfing + confirming bear bar (B.open == A.close, C.open == B.close)", () => {
    const a = bar(100,   100.5, 100,  100.4)        // small bull body 100..100.4
    const b = bar(100.4, 100.4, 99.4, 99.5)         // bear body 99.5..100.4 engulfs
    const c = bar(99.5,  99.5,  98.6, 98.7)         // bear, close 98.7 < B.close 99.5
    const m = classify([a, b, c])
    expect(has(m, "three-outside-down")).toBeDefined()
    expect(has(m, "three-outside-down")!.bullish).toBe(false)
  })

  test("three-outside-up requires bar 3 to close ABOVE bar 2's close", () => {
    const a = bar(100.4, 100.5, 100,   100)
    const b = bar(100,   101.0, 100,   100.9)
    const c = bar(100.9, 101.0, 100.5, 100.8)       // bull, close 100.8 < B.close 100.9
    const m = classify([a, b, c])
    expect(has(m, "three-outside-up")).toBeUndefined()
  })
})

// ─── API surface / determinism ──────────────────────────────────────────────

describe("API surface", () => {
  test("classify(bar) is shorthand for classify([bar])", () => {
    const single = classify(bar(99, 101.5, 99, 99))
    const wrapped = classify([bar(99, 101.5, 99, 99)])
    expect(names(single)).toEqual(names(wrapped))
  })

  test("classify is pure: same input → same output", () => {
    const fixture = bar(100.8, 101, 98.5, 101)
    const a = classify(fixture)
    const b = classify(fixture)
    expect(a).toEqual(b)
  })

  test("classify does not mutate input arrays", () => {
    const bars: OHLC[] = [
      bar(102, 102.2, 99.5, 99.7),
      bar(99.4, 99.6, 99.2, 99.5),
      bar(99.8, 101.5, 99.7, 101.3),
    ]
    const before = JSON.stringify(bars)
    classify(bars)
    expect(JSON.stringify(bars)).toBe(before)
  })

  test("classifyAll: returns one entry per indexed hit, with index pointing at trailing bar", () => {
    // bars[0] = doji (single-bar match), bars[1..2] form a bullish engulfing,
    // bars[1..3] form three-outside-up. Each position with a match shows up.
    // Liquid-market continuity: each bar opens at the previous bar's close.
    const bars: OHLC[] = [
      bar(100, 100.5, 99.5, 100),                  // 0: doji
      bar(100.4, 100.5, 100, 100),                 // 1: small bear (B.open != A.close OK — A is doji)
      bar(100, 101.0, 100, 100.9),                 // 2: bull engulfing
      bar(100.9, 101.5, 100.9, 101.4),             // 3: bull confirming
    ]
    const all = classifyAll(bars)
    const indexes = all.map((e) => e.index)
    // Position 0: doji.
    expect(indexes).toContain(0)
    // Position 2: at minimum bullish-engulfing.
    expect(indexes).toContain(2)
    expect(all.find((e) => e.index === 2)!.matches.some((m) => m.name === "bullish-engulfing")).toBe(true)
    // Position 3: at minimum three-outside-up.
    expect(indexes).toContain(3)
    expect(all.find((e) => e.index === 3)!.matches.some((m) => m.name === "three-outside-up")).toBe(true)
  })

  test("classifyAll: empty input returns empty array", () => {
    expect(classifyAll([])).toEqual([])
  })

  test("classifyAll: positions with no match are omitted", () => {
    // Plain large directional bars: classifier returns no single-bar match,
    // and there's no multi-bar combination here either.
    const bars: OHLC[] = [
      bar(99.25, 101, 99, 100.75),                 // big bull, not marubozu, no pattern
    ]
    expect(classifyAll(bars)).toEqual([])
  })

  test("custom thresholds: relaxing tweezerTolerance surfaces near-matches", () => {
    // Tweezer Top fixture with highs that differ by 0.10 in a range of ~2.0
    // — that's 5% asymmetry, inside default 0.10 tolerance. Tighten the
    // tolerance and the match should drop.
    const a = bar(99, 102.10, 99, 101.8)
    const b = bar(101.8, 102.00, 100.5, 100.6)
    const lenient = classify([a, b], { tweezerTolerance: 0.10 })
    const strict  = classify([a, b], { tweezerTolerance: 0.02 })
    expect(has(lenient, "tweezer-top")).toBeDefined()
    expect(has(strict,  "tweezer-top")).toBeUndefined()
  })

  test("custom thresholds: relaxing smallBodyRatio surfaces patterns earlier", () => {
    // OHLC chosen so bodyRatio = 0.35 — between the default 0.30 cutoff
    // and a relaxed 0.40. Wicks balanced (upperRatio 0.35, lowerRatio
    // 0.30, asymmetry 0.05 < default wickSymmetryRatio 0.20). With
    // default thresholds the body is too large for a spinning top; with
    // smallBodyRatio bumped to 0.40 it slips through.
    const fixture = bar(99.6, 101, 99, 100.3)
    const defaultM = classify(fixture)
    const tunedM   = classify(fixture, { smallBodyRatio: 0.40 })
    expect(has(defaultM, "bullish-spinning-top")).toBeUndefined()
    expect(has(tunedM,   "bullish-spinning-top")).toBeDefined()
  })
})
