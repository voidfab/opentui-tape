/**
 * Unit tests for the pattern classifier.
 *
 * The catalog under test is the one documented in `docs/patterns.md`.
 * Fixtures use the same OHLC values as the visual snapshot suites so a
 * silhouette change automatically surfaces here too.
 */

import { test, expect, describe } from "bun:test"
import { classify, type PatternMatch } from "../src/patterns/index.ts"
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
  test("bullish engulfing: bear bar followed by larger bull bar engulfing the body", () => {
    const a = bar(100.5, 100.7, 100.0, 100.1)         // small bear body 100.1..100.5
    const b = bar(100.0, 101.2, 99.9,  101.0)         // bull body 100.0..101.0 engulfs A
    const m = classify([a, b])
    expect(has(m, "bullish-engulfing")).toBeDefined()
    expect(has(m, "bullish-engulfing")!.bullish).toBe(true)
  })

  test("bearish engulfing: bull bar followed by larger bear bar engulfing the body", () => {
    const a = bar(100.1, 100.7, 100.0, 100.5)         // small bull body 100.1..100.5
    const b = bar(101.0, 101.2, 99.8,  99.9)          // bear body 99.9..101.0 engulfs A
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
  test("bullish harami: long bear followed by small bull inside the bear body", () => {
    const a = bar(102, 102.2, 99.5, 99.8)             // long bear body 99.8..102
    const b = bar(100.4, 100.7, 100.2, 100.6)         // small bull body 100.4..100.6
    const m = classify([a, b])
    expect(has(m, "bullish-harami")).toBeDefined()
    expect(has(m, "bullish-harami")!.bullish).toBe(true)
  })

  test("bearish harami: long bull followed by small bear inside the bull body", () => {
    const a = bar(99.8, 102.2, 99.5, 102)             // long bull body 99.8..102
    const b = bar(100.7, 100.8, 100.4, 100.5)         // small bear body 100.5..100.7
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
  test("three white soldiers: three large bulls with stair-stepped closes", () => {
    const a = bar(100.0, 101.0, 99.95, 100.95)
    const b = bar(100.5, 101.6, 100.45, 101.55)
    const c = bar(101.1, 102.2, 101.05, 102.15)
    const m = classify([a, b, c])
    expect(has(m, "three-white-soldiers")).toBeDefined()
    expect(has(m, "three-white-soldiers")!.bullish).toBe(true)
  })

  test("three black crows: three large bears with stair-stepped closes", () => {
    const a = bar(102.0, 102.05, 101.0, 101.05)
    const b = bar(101.5, 101.55, 100.4, 100.45)
    const c = bar(100.9, 100.95, 99.7, 99.75)
    const m = classify([a, b, c])
    expect(has(m, "three-black-crows")).toBeDefined()
    expect(has(m, "three-black-crows")!.bullish).toBe(false)
  })

  test("two bulls and a bear is NOT three white soldiers", () => {
    const a = bar(100, 101, 99.95, 100.9)
    const b = bar(100.5, 101.5, 100.4, 101.4)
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
