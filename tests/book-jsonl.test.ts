import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, existsSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  appendBookSnapshotsJsonl,
  decodeBookSnapshotsJsonl,
  encodeBookSnapshotsJsonl,
  loadBookSnapshotsJsonl,
  readBookSnapshotsJsonl,
  syntheticBookEvolver,
  writeBookSnapshotsJsonl,
} from "../src/index.ts"
import type { OrderBookSnapshot } from "../src/index.ts"

const tmpRoot = mkdtempSync(join(tmpdir(), "opentui-book-jsonl-"))
afterAll(() => {
  try { rmSync(tmpRoot, { recursive: true, force: true }) } catch { /* ignore */ }
})

let counter = 0
function tmpPath(name: string): string {
  counter++
  return join(tmpRoot, `${counter}-${name}.jsonl`)
}

function snapshots(count: number): OrderBookSnapshot[] {
  const evolver = syntheticBookEvolver({ seed: 0xB00C, depth: 4 })
  const out: OrderBookSnapshot[] = []
  for (let i = 0; i < count; i++) {
    out.push({
      ts: i * 100,
      symbol: "DEMO",
      ...evolver.next(100 + i * 0.01),
    })
  }
  return out
}

describe("book snapshot JSONL", () => {
  test("encode/decode preserves depth levels field-identically", () => {
    const original = snapshots(3)
    const encoded = encodeBookSnapshotsJsonl(original)
    expect(encoded.endsWith("\n")).toBe(true)
    expect([...decodeBookSnapshotsJsonl(encoded)]).toEqual(original)
  })

  test("decoder tolerates a missing final newline", () => {
    const snapshot = snapshots(1)[0]!
    expect([...decodeBookSnapshotsJsonl(JSON.stringify(snapshot))]).toEqual([snapshot])
  })

  test("write/read round-trips through the filesystem", async () => {
    const path = tmpPath("write-read")
    const original = snapshots(8)
    const result = await writeBookSnapshotsJsonl(path, original)
    expect(result.count).toBe(8)
    expect(result.bytes).toBe(readFileSync(path, "utf8").length)
    expect(await loadBookSnapshotsJsonl(path)).toEqual(original)
  })

  test("append adds later snapshots without overwriting", async () => {
    const path = tmpPath("append")
    const first = snapshots(2)
    const second = snapshots(3).map(snapshot => ({ ...snapshot, ts: snapshot.ts + 1000 }))

    await writeBookSnapshotsJsonl(path, first)
    await appendBookSnapshotsJsonl(path, second)

    expect(existsSync(path)).toBe(true)
    expect(await loadBookSnapshotsJsonl(path)).toEqual([...first, ...second])
  })

  test("readBookSnapshotsJsonl can stop mid-stream", async () => {
    const path = tmpPath("stream")
    await writeBookSnapshotsJsonl(path, snapshots(10))

    const seen: OrderBookSnapshot[] = []
    for await (const snapshot of readBookSnapshotsJsonl(path)) {
      seen.push(snapshot)
      if (seen.length === 4) break
    }
    expect(seen.map(snapshot => snapshot.ts)).toEqual([0, 100, 200, 300])
  })
})
