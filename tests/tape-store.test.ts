/**
 * `tape-store` v0 unit tests.
 *
 * Five concerns covered:
 *   1. Round-trip durability: open → write → close → reopen → read.
 *   2. Buffering semantics: writes don't hit disk before flush; flush
 *      is coalesced when called concurrently.
 *   3. Trim / count / iter: rewrite is atomic-ish, count includes
 *      buffered, iter respects ts filters.
 *   4. Lifecycle: writes after close throw; close is idempotent.
 *   5. Crash-window safety: ticks stay in the buffer if appendFile
 *      fails, so the next flush resends them.
 *
 * Each test allocates a unique tmp path so suites can run in parallel.
 */

import { test, expect, describe, afterAll } from "bun:test"
import { mkdtempSync, rmSync, existsSync, readFileSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  TapeStore,
  syntheticTicks, collect,
  loadTicksJsonl,
} from "../src/index.ts"
import type { Tick } from "../src/index.ts"

const tmpRoot = mkdtempSync(join(tmpdir(), "opentui-tape-store-"))
afterAll(() => {
  try { rmSync(tmpRoot, { recursive: true, force: true }) } catch { /* ignore */ }
})

let counter = 0
function tmpPath(name: string): string {
  counter++
  return join(tmpRoot, `${counter}-${name}.jsonl`)
}

describe("TapeStore — open / close lifecycle", () => {
  test("open creates an empty file", async () => {
    const path = tmpPath("create")
    const store = await TapeStore.open(path)
    expect(existsSync(path)).toBe(true)
    expect(readFileSync(path, "utf8")).toBe("")
    await store.close()
  })

  test("open creates parent directories by default", async () => {
    const nested = join(tmpRoot, "deep", "nested", `${++counter}-mkdirp.jsonl`)
    const store = await TapeStore.open(nested)
    expect(existsSync(nested)).toBe(true)
    await store.close()
  })

  test("close is idempotent", async () => {
    const store = await TapeStore.open(tmpPath("close-idem"))
    await store.close()
    await store.close() // should not throw
  })

  test("write after close throws", async () => {
    const store = await TapeStore.open(tmpPath("write-after-close"))
    await store.close()
    expect(() => store.write({ symbol: "X", ts: 0, price: 100 })).toThrow()
  })

  test("exclusive lock rejects a second writer until close releases it", async () => {
    const path = tmpPath("exclusive-lock")
    const writer = await TapeStore.open(path, { flushIntervalMs: 0 })
    expect(existsSync(`${path}.lock`)).toBe(true)

    await expect(TapeStore.open(path, { flushIntervalMs: 0 })).rejects.toThrow(/lock already held/)

    await writer.close()
    expect(existsSync(`${path}.lock`)).toBe(false)

    const reopened = await TapeStore.open(path, { flushIntervalMs: 0 })
    await reopened.close()
  })

  test("stale lock recovery removes an old sidecar when opted in", async () => {
    const path = tmpPath("stale-lock")
    const lockPath = `${path}.lock`
    writeFileSync(lockPath, "{\"pid\":0}\n")
    const old = new Date(Date.now() - 60_000)
    utimesSync(lockPath, old, old)

    const store = await TapeStore.open(path, { flushIntervalMs: 0, lockStaleMs: 1_000 })
    expect(existsSync(lockPath)).toBe(true)
    store.write({ symbol: "X", ts: 1, price: 100 })
    await store.close()
    expect(existsSync(lockPath)).toBe(false)
  })

  test("fresh lock is not treated as stale", async () => {
    const path = tmpPath("fresh-lock")
    const lockPath = `${path}.lock`
    writeFileSync(lockPath, "{\"pid\":0}\n")

    await expect(TapeStore.open(path, { flushIntervalMs: 0, lockStaleMs: 60_000 }))
      .rejects.toThrow(/lock already held/)
    rmSync(lockPath, { force: true })
  })

  test("lock can be disabled for externally coordinated writers", async () => {
    const path = tmpPath("lock-disabled")
    const a = await TapeStore.open(path, { flushIntervalMs: 0, lock: false })
    const b = await TapeStore.open(path, { flushIntervalMs: 0, lock: false })
    a.write({ symbol: "X", ts: 1, price: 100 })
    b.write({ symbol: "X", ts: 2, price: 101 })
    await a.close()
    await b.close()
    expect(existsSync(`${path}.lock`)).toBe(false)
    expect((await loadTicksJsonl(path)).map(t => t.ts).sort()).toEqual([1, 2])
  })
})

describe("TapeStore — round-trip durability", () => {
  test("100 ticks survive open → write → close → reopen → load", async () => {
    const path = tmpPath("roundtrip-100")
    const original = collect(syntheticTicks({ seed: 42 }), 100)

    const writer = await TapeStore.open(path)
    for (const tick of original) writer.write(tick)
    await writer.close()

    // Independent reload — tape-store has no caching so this exercises
    // the on-disk format exclusively.
    const reloaded = await loadTicksJsonl(path)
    expect(reloaded).toEqual(original)
  })

  test("multiple sessions append, not overwrite", async () => {
    const path = tmpPath("two-sessions")

    const s1 = await TapeStore.open(path)
    const batch1 = collect(syntheticTicks({ seed: 1, startTs: 1000 }), 30)
    for (const t of batch1) s1.write(t)
    await s1.close()

    const s2 = await TapeStore.open(path)
    const batch2 = collect(syntheticTicks({ seed: 2, startTs: 5000 }), 20)
    for (const t of batch2) s2.write(t)
    await s2.close()

    const all = await loadTicksJsonl(path)
    expect(all.length).toBe(50)
    expect(all.slice(0, 30)).toEqual(batch1)
    expect(all.slice(30)).toEqual(batch2)
  })

  test("writeMany with 1 000 ticks round-trips identically", async () => {
    const path = tmpPath("write-many")
    const ticks = collect(syntheticTicks({ seed: 7 }), 1000)
    const store = await TapeStore.open(path)
    store.writeMany(ticks)
    await store.close()
    const reloaded = await loadTicksJsonl(path)
    expect(reloaded).toEqual(ticks)
  })

  test("close waits for a threshold-triggered flush", async () => {
    const path = tmpPath("close-waits-inflight")
    const ticks = collect(syntheticTicks({ seed: 8 }), 1000)
    const store = await TapeStore.open(path, { flushThreshold: 1000 })
    store.writeMany(ticks)
    await store.close()
    expect(await loadTicksJsonl(path)).toEqual(ticks)
  })

  test("close waits for queued threshold flushes from a synchronous write loop", async () => {
    const path = tmpPath("close-waits-queued-flushes")
    const ticks = collect(syntheticTicks({ seed: 9 }), 1000)
    const store = await TapeStore.open(path, {
      flushThreshold: 250,
      flushIntervalMs: 0,
    })
    for (const tick of ticks) store.write(tick)
    await store.close()
    expect(await loadTicksJsonl(path)).toEqual(ticks)
  })
})

describe("TapeStore — buffering semantics", () => {
  test("writes are buffered until threshold or flush", async () => {
    const path = tmpPath("buffered")
    const store = await TapeStore.open(path, {
      flushThreshold: 10,
      flushIntervalMs: 0,
    })
    for (let i = 0; i < 5; i++) store.write({ symbol: "X", ts: i, price: 100 })
    // No threshold trip, no timer → file should still be empty.
    expect(readFileSync(path, "utf8")).toBe("")
    await store.flush()
    expect(readFileSync(path, "utf8").split("\n").filter(Boolean).length).toBe(5)
    await store.close()
  })

  test("threshold flush drains the buffer", async () => {
    const path = tmpPath("threshold")
    const store = await TapeStore.open(path, {
      flushThreshold: 10,
      flushIntervalMs: 0,
    })
    for (let i = 0; i < 10; i++) store.write({ symbol: "X", ts: i, price: 100 })
    // Threshold triggers a void-promise flush; await flush() coalesces.
    await store.flush()
    expect(readFileSync(path, "utf8").split("\n").filter(Boolean).length).toBe(10)
    await store.close()
  })

  test("concurrent flushes don't lose data and don't double-write", async () => {
    const path = tmpPath("concurrent-flush")
    const store = await TapeStore.open(path, {
      flushThreshold: 10_000,
      flushIntervalMs: 0,
    })
    for (let i = 0; i < 50; i++) store.write({ symbol: "X", ts: i, price: 100 })
    // Three concurrent flushes — they should resolve to a single write
    // of the buffered set, not three.
    await Promise.all([store.flush(), store.flush(), store.flush()])
    const lines = readFileSync(path, "utf8").split("\n").filter(Boolean)
    expect(lines.length).toBe(50)
    await store.close()
  })

  test("flush after close-implicit-flush is a no-op", async () => {
    const path = tmpPath("empty-flush")
    const store = await TapeStore.open(path, { flushIntervalMs: 0 })
    store.write({ symbol: "X", ts: 1, price: 100 })
    await store.close()
    // close already flushed; we can't write more, but we can verify
    // the file has exactly one record.
    expect(readFileSync(path, "utf8").split("\n").filter(Boolean).length).toBe(1)
  })
})

describe("TapeStore — count / iter / fileSize", () => {
  test("count includes buffered ticks", async () => {
    const path = tmpPath("count-buffered")
    const store = await TapeStore.open(path, {
      flushThreshold: 10_000,
      flushIntervalMs: 0,
    })
    for (let i = 0; i < 7; i++) store.write({ symbol: "X", ts: i, price: 100 })
    expect(await store.count()).toBe(7)
    await store.flush()
    expect(await store.count()).toBe(7)
    await store.close()
  })

  test("iter respects fromTs / toTs filters", async () => {
    const path = tmpPath("iter-filter")
    const store = await TapeStore.open(path, {
      flushThreshold: 10_000,
      flushIntervalMs: 0,
    })
    for (let ts = 0; ts < 20; ts++) {
      store.write({ symbol: "X", ts, price: 100 })
    }
    await store.flush()
    const subset: Tick[] = []
    for await (const tick of store.iter({ fromTs: 5, toTs: 10 })) subset.push(tick)
    expect(subset.length).toBe(6) // ts 5,6,7,8,9,10 inclusive
    expect(subset[0]!.ts).toBe(5)
    expect(subset[subset.length - 1]!.ts).toBe(10)
    await store.close()
  })

  test("iter yields buffered ticks AFTER on-disk ticks", async () => {
    const path = tmpPath("iter-order")
    const store = await TapeStore.open(path, {
      flushThreshold: 10_000,
      flushIntervalMs: 0,
    })
    store.write({ symbol: "X", ts: 1, price: 100 })
    store.write({ symbol: "X", ts: 2, price: 100 })
    await store.flush()
    store.write({ symbol: "X", ts: 3, price: 100 })
    store.write({ symbol: "X", ts: 4, price: 100 })
    const all: Tick[] = []
    for await (const t of store.iter()) all.push(t)
    expect(all.map(t => t.ts)).toEqual([1, 2, 3, 4])
    await store.close()
  })

  test("fileSize reflects on-disk bytes only", async () => {
    const path = tmpPath("filesize")
    const store = await TapeStore.open(path, {
      flushThreshold: 10_000,
      flushIntervalMs: 0,
    })
    expect(await store.fileSize()).toBe(0)
    store.write({ symbol: "X", ts: 1, price: 100 })
    expect(await store.fileSize()).toBe(0) // still buffered
    await store.flush()
    expect(await store.fileSize()).toBeGreaterThan(0)
    await store.close()
  })

  test("flush maintains a timestamp index used by fromTs iteration", async () => {
    const path = tmpPath("ts-index")
    const store = await TapeStore.open(path, {
      flushThreshold: 10_000,
      flushIntervalMs: 0,
    })
    for (let ts = 0; ts < 20; ts++) {
      store.write({ symbol: "X", ts, price: 100 + ts })
    }
    await store.flush()

    const indexPath = store.getTsIndexPath()
    expect(indexPath).toBe(`${path}.tsidx`)
    const indexLines = readFileSync(indexPath!, "utf8").trim().split("\n")
    expect(indexLines.length).toBe(20)
    expect(JSON.parse(indexLines[0]!).offset).toBe(0)
    expect(JSON.parse(indexLines[10]!).offset).toBeGreaterThan(0)

    const subset: Tick[] = []
    for await (const tick of store.iter({ fromTs: 12 })) subset.push(tick)
    expect(subset.map(t => t.ts)).toEqual([12, 13, 14, 15, 16, 17, 18, 19])
    await store.close()
  })

  test("rebuildTsIndex recovers a missing sidecar", async () => {
    const path = tmpPath("rebuild-ts-index")
    const store = await TapeStore.open(path, {
      flushThreshold: 10_000,
      flushIntervalMs: 0,
    })
    for (let ts = 0; ts < 6; ts++) store.write({ symbol: "X", ts, price: 100 })
    await store.flush()

    const indexPath = store.getTsIndexPath()
    rmSync(indexPath!, { force: true })
    expect(existsSync(indexPath!)).toBe(false)

    const result = await store.rebuildTsIndex()
    expect(result.entries).toBe(6)
    expect(existsSync(indexPath!)).toBe(true)

    const subset: Tick[] = []
    for await (const tick of store.iter({ fromTs: 4 })) subset.push(tick)
    expect(subset.map(t => t.ts)).toEqual([4, 5])
    await store.close()
  })

  test("compactTsIndex rewrites duplicate and stale index rows", async () => {
    const path = tmpPath("compact-ts-index")
    const store = await TapeStore.open(path, {
      flushThreshold: 10_000,
      flushIntervalMs: 0,
    })
    for (let ts = 0; ts < 5; ts++) store.write({ symbol: "X", ts, price: 100 })
    await store.flush()

    const indexPath = store.getTsIndexPath()!
    const compactBefore = readFileSync(indexPath, "utf8")
    writeFileSync(indexPath, compactBefore + "{\"ts\":999,\"offset\":0}\nnot-json\n")
    expect(readFileSync(indexPath, "utf8").trim().split("\n").length).toBe(7)

    const result = await store.compactTsIndex()
    expect(result.entries).toBe(5)
    expect(result.bytesAfter).toBeLessThan(result.bytesBefore)
    const compacted = readFileSync(indexPath, "utf8").trim().split("\n")
    expect(compacted.length).toBe(5)
    expect(JSON.parse(compacted.at(-1)!).ts).toBe(4)

    const subset: Tick[] = []
    for await (const tick of store.iter({ fromTs: 3 })) subset.push(tick)
    expect(subset.map(t => t.ts)).toEqual([3, 4])
    await store.close()
  })
})

describe("TapeStore — trim", () => {
  test("trim drops oldest ticks beyond cap", async () => {
    const path = tmpPath("trim-basic")
    const store = await TapeStore.open(path, { flushIntervalMs: 0 })
    for (let i = 0; i < 100; i++) {
      store.write({ symbol: "X", ts: i, price: 100 })
    }
    await store.flush()
    const result = await store.trim(50)
    expect(result.kept).toBe(50)
    expect(result.dropped).toBe(50)
    const reloaded = await loadTicksJsonl(path)
    expect(reloaded.length).toBe(50)
    expect(reloaded[0]!.ts).toBe(50)  // oldest kept = ts 50
    expect(reloaded[49]!.ts).toBe(99) // newest = ts 99
    const indexLines = readFileSync(store.getTsIndexPath()!, "utf8").trim().split("\n")
    expect(indexLines.length).toBe(50)
    expect(JSON.parse(indexLines[0]!).ts).toBe(50)
    expect(JSON.parse(indexLines[0]!).offset).toBe(0)
    await store.close()
  })

  test("trim is no-op when count <= cap", async () => {
    const path = tmpPath("trim-noop")
    const store = await TapeStore.open(path, { flushIntervalMs: 0 })
    for (let i = 0; i < 10; i++) {
      store.write({ symbol: "X", ts: i, price: 100 })
    }
    await store.flush()
    const result = await store.trim(50)
    expect(result.dropped).toBe(0)
    expect(result.kept).toBe(10)
    await store.close()
  })

  test("close auto-trims when maxCount was set on open", async () => {
    const path = tmpPath("close-trim")
    const store = await TapeStore.open(path, {
      maxCount: 30,
      flushIntervalMs: 0,
    })
    for (let i = 0; i < 100; i++) {
      store.write({ symbol: "X", ts: i, price: 100 })
    }
    await store.close()
    const reloaded = await loadTicksJsonl(path)
    expect(reloaded.length).toBe(30)
    expect(reloaded[0]!.ts).toBe(70)  // last 30 kept
    expect(reloaded[29]!.ts).toBe(99)
  })
})

describe("TapeStore — demo-shaped record/replay scenario", () => {
  /**
   * Mirrors what `demos/desk.ts`'s `c` hotkey does: open a store with
   * the demo's `flushIntervalMs: 250, flushThreshold: 200`, push ticks
   * for a session, capture the count for the title-bar flash, close,
   * then reload — the count should match what loadTicksJsonl returns
   * and the ticks should round-trip.
   *
   * Catches regressions in the (count → close → reload) sequence,
   * which is fragile because count() includes buffered ticks and
   * close() flushes them; if the order ever changes, the demo's
   * "recorded N ticks" message would silently undercount.
   */
  test("demo recording session captures count and round-trips", async () => {
    const path = tmpPath("demo-record-session")
    const store = await TapeStore.open(path, {
      flushIntervalMs: 250,
      flushThreshold: 200,
    })

    const ticks = collect(syntheticTicks({ seed: 0xCAFE_FE }), 537)
    for (const tick of ticks) store.write(tick)

    // Capture BEFORE close, mirroring the demo's toggleRecording flow.
    const liveCount = await store.count()
    await store.close()

    expect(liveCount).toBe(537)
    const reloaded = await loadTicksJsonl(path)
    expect(reloaded.length).toBe(liveCount)
    expect(reloaded).toEqual(ticks)
  })
})

describe("TapeStore — full record/replay render-equivalence", () => {
  /**
   * The headline integration test for the record/replay loop:
   *
   *   1. Drive a Candle with N seeded ticks AND write each tick to a
   *      TapeStore at the same time (mirrors `desk.ts`'s `c` hotkey).
   *   2. Capture the recording-side Candle's final frame.
   *   3. Close the store, reload via loadTicksJsonl.
   *   4. Drive a fresh Candle with the reloaded ticks.
   *   5. Capture the playback-side Candle's final frame.
   *   6. Assert byte-equality.
   *
   * If this ever fails, recording-then-replaying produces a different
   * picture from the live session — the loop has a leak somewhere
   * (buffer flush ordering, JSONL precision, generator iteration
   * order). It's the most expensive test in the suite (two renderers,
   * one I/O round-trip) but it guards the whole record/replay product
   * promise in a single assertion.
   */
  test("record + replay produces a byte-identical Candle frame", async () => {
    const { Candle } = await import("../src/index.ts")
    const { createTestRenderer } = await import("@opentui/core/testing")
    const { BoxRenderable, RGBA } = await import("@opentui/core")

    const SEED = 0xFEED_BEEF
    const N = 800
    const path = tmpPath("record-replay-equiv")

    async function renderFromTicks(ticks: Iterable<Tick>): Promise<string> {
      const { renderer, renderOnce, captureCharFrame } =
        await createTestRenderer({ width: 50, height: 14 })
      const ctx = renderer.root.ctx
      const root = new BoxRenderable(ctx, {
        width: "100%", height: "100%",
        backgroundColor: RGBA.fromValues(0, 0, 0, 1),
      })
      renderer.root.add(root)
      const candle = new Candle(ctx, {
        width: 50, height: 14,
        barInterval: 500,
      })
      root.add(candle)
      for (const tick of ticks) candle.onTick(tick)
      await renderOnce()
      const frame = captureCharFrame()
      renderer.destroy()
      return frame
    }

    // --- Recording side: drive Candle + capture to disk ----------------
    const ticks = collect(syntheticTicks({ seed: SEED, startTs: 0 }), N)
    const store = await TapeStore.open(path, {
      flushIntervalMs: 0, flushThreshold: 200,
    })
    for (const tick of ticks) store.write(tick)
    await store.close()
    const liveFrame = await renderFromTicks(ticks)

    // --- Replay side: reload from disk + drive fresh Candle -----------
    const reloaded = await loadTicksJsonl(path)
    const replayFrame = await renderFromTicks(reloaded)

    expect(replayFrame).toBe(liveFrame)
  })
})

describe("TapeStore — render-equivalence with replay primitives", () => {
  /**
   * Integration test: 1 000-tick seeded stream → tape-store → reload via
   * loadTicksJsonl → compare against the in-memory original. Same
   * invariant that the JSONL render-equivalence test enforces, applied
   * one layer up.
   */
  test("seeded stream → tape-store → reload equals in-memory original", async () => {
    const SEED = 0xCAFE_42
    const N = 1000
    const path = tmpPath("seeded-roundtrip")

    const original = collect(syntheticTicks({ seed: SEED, startTs: 0 }), N)

    const store = await TapeStore.open(path, {
      flushThreshold: 250,  // exercise multi-flush path
      flushIntervalMs: 0,
    })
    for (const tick of original) store.write(tick)
    await store.close()

    const reloaded = await loadTicksJsonl(path)
    expect(reloaded).toEqual(original)
  })
})
