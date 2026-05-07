/**
 * JSONL round-trip tests for the replay file format.
 *
 * Three layers exercised:
 *   1. `encodeTicksJsonl` / `decodeTicksJsonl` — pure string layer.
 *   2. `writeTicksJsonl` / `readTicksJsonl` — file-system layer using
 *      Bun.write / Bun.file. Each test allocates a unique tmp path so
 *      tests can run in parallel.
 *   3. Stream → file → render-equivalence: a seeded synthetic stream
 *      written to JSONL and read back must produce a byte-identical
 *      rendered frame to the in-memory stream of the same length.
 */

import { test, expect, describe, afterAll } from "bun:test"
import { mkdtempSync, rmSync, existsSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  encodeTicksJsonl, decodeTicksJsonl,
  writeTicksJsonl, readTicksJsonl, loadTicksJsonl,
  syntheticTicks, take, collect,
  Candle,
} from "../src/index.ts"
import type { Tick } from "../src/index.ts"
import { createTestRenderer } from "@opentui/core/testing"
import { BoxRenderable, RGBA } from "@opentui/core"

const tmpRoot = mkdtempSync(join(tmpdir(), "opentui-tape-jsonl-"))
afterAll(() => {
  // Best-effort cleanup. If the dir is busy or already gone, swallow —
  // the OS reclaims /tmp on its own schedule.
  try { rmSync(tmpRoot, { recursive: true, force: true }) } catch { /* ignore */ }
})

let counter = 0
function tmpPath(name: string): string {
  // Counter avoids accidental collisions when multiple tests in the
  // same describe block use the same logical name.
  counter++
  return join(tmpRoot, `${counter}-${name}.jsonl`)
}

describe("encodeTicksJsonl / decodeTicksJsonl — string layer", () => {
  test("empty input encodes to empty string and decodes to empty iterable", () => {
    expect(encodeTicksJsonl([])).toBe("")
    expect([...decodeTicksJsonl("")]).toEqual([])
  })

  test("single tick round-trips field-identically", () => {
    const tick: Tick = { symbol: "AAPL", ts: 12345, price: 132.456789, size: 7 }
    const text = encodeTicksJsonl([tick])
    expect(text.endsWith("\n")).toBe(true)
    const decoded = [...decodeTicksJsonl(text)]
    expect(decoded.length).toBe(1)
    expect(decoded[0]).toEqual(tick)
  })

  test("optional fields preserved when present, omitted when absent", () => {
    const ticks: Tick[] = [
      { symbol: "X", ts: 1, price: 100 },                        // size, side absent
      { symbol: "X", ts: 2, price: 100, size: 5 },               // size only
      { symbol: "X", ts: 3, price: 100, size: 5, side: "trade" }, // both
    ]
    const decoded = [...decodeTicksJsonl(encodeTicksJsonl(ticks))]
    expect(decoded).toEqual(ticks)
  })

  test("decoder tolerates missing trailing newline", () => {
    const text = '{"symbol":"X","ts":1,"price":100}'
    expect([...decodeTicksJsonl(text)]).toEqual([
      { symbol: "X", ts: 1, price: 100 },
    ])
  })

  test("decoder skips blank lines (e.g. concatenated files)", () => {
    const text = '{"symbol":"X","ts":1,"price":100}\n\n{"symbol":"X","ts":2,"price":101}\n'
    expect([...decodeTicksJsonl(text)]).toEqual([
      { symbol: "X", ts: 1, price: 100 },
      { symbol: "X", ts: 2, price: 101 },
    ])
  })

  test("decoder throws on malformed line — silent corruption is unacceptable", () => {
    expect(() => [...decodeTicksJsonl('{"symbol":"X" malformed\n')]).toThrow(SyntaxError)
  })

  test("encode preserves IEEE-754 precision across long streams", () => {
    const ticks = collect(syntheticTicks({ seed: 0xCAFE }), 1000)
    const decoded = [...decodeTicksJsonl(encodeTicksJsonl(ticks))]
    expect(decoded).toEqual(ticks)
  })
})

describe("writeTicksJsonl / readTicksJsonl — filesystem layer", () => {
  test("write returns count and byte length matching the file on disk", async () => {
    const path = tmpPath("counts")
    const ticks = collect(syntheticTicks({ seed: 1 }), 50)
    const result = await writeTicksJsonl(path, ticks)
    expect(result.count).toBe(50)
    expect(existsSync(path)).toBe(true)
    const onDisk = readFileSync(path, "utf8")
    expect(onDisk.length).toBe(result.bytes)
  })

  test("write + read round-trips a 1 000-tick seeded stream", async () => {
    const path = tmpPath("roundtrip-1k")
    const original = collect(syntheticTicks({ seed: 42, startTs: 0 }), 1_000)
    await writeTicksJsonl(path, original)
    const reloaded = await loadTicksJsonl(path)
    expect(reloaded).toEqual(original)
  })

  test("write accepts an async iterable", async () => {
    const path = tmpPath("async-source")
    async function* asyncTicks(): AsyncGenerator<Tick> {
      for (const tick of take(syntheticTicks({ seed: 9 }), 10)) yield tick
    }
    const { count } = await writeTicksJsonl(path, asyncTicks())
    expect(count).toBe(10)
    const reloaded = await loadTicksJsonl(path)
    expect(reloaded.length).toBe(10)
  })

  test("read yields ticks one-at-a-time without buffering the array", async () => {
    const path = tmpPath("streaming")
    await writeTicksJsonl(path, take(syntheticTicks({ seed: 5 }), 200))

    let n = 0
    for await (const _tick of readTicksJsonl(path)) {
      n++
      if (n === 50) break // generator must stop cleanly mid-stream
    }
    expect(n).toBe(50)
  })

  test("empty input produces a 0-byte file that reads back empty", async () => {
    const path = tmpPath("empty")
    const result = await writeTicksJsonl(path, [])
    expect(result.count).toBe(0)
    expect(result.bytes).toBe(0)
    expect(await loadTicksJsonl(path)).toEqual([])
  })
})

describe("Render equivalence — JSONL fixture vs in-memory stream", () => {
  /**
   * Golden-replay invariant: a seeded synthetic stream written to JSONL
   * and read back must produce a byte-identical Candle frame to the
   * in-memory original. This is the test that justifies fixtures —
   * if it fails, fixtures are no longer interchangeable with live
   * generators and any "load fixture, render, snapshot" pattern is
   * broken.
   */
  test("Candle frame from JSONL fixture matches in-memory stream", async () => {
    const SEED = 123_456
    const N = 2_000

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

    const inMemory = await renderFromTicks(
      collect(syntheticTicks({ seed: SEED, startTs: 0 }), N),
    )

    const path = tmpPath("render-equiv")
    await writeTicksJsonl(path, take(syntheticTicks({ seed: SEED, startTs: 0 }), N))
    const fromFixture = await renderFromTicks(await loadTicksJsonl(path))

    expect(fromFixture).toBe(inMemory)
  })
})
