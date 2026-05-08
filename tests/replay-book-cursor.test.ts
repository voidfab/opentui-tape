import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ReplayBookCursor } from "../demos/replay-book-cursor.ts"
import { ReplayInputError } from "../demos/replay-files.ts"
import { syntheticBookEvolver, writeBookSnapshotsJsonl } from "../src/index.ts"
import type { OrderBookSnapshot } from "../src/index.ts"

const tmpRoot = mkdtempSync(join(tmpdir(), "opentui-replay-book-cursor-"))
afterAll(() => {
  try { rmSync(tmpRoot, { recursive: true, force: true }) } catch { /* ignore */ }
})

let counter = 0
function tmpPath(name: string): string {
  counter++
  return join(tmpRoot, `${counter}-${name}.jsonl`)
}

function snapshots(count: number): OrderBookSnapshot[] {
  const evolver = syntheticBookEvolver({ seed: 0xB00C, depth: 3 })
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

describe("ReplayBookCursor", () => {
  test("prefetches one snapshot instead of loading the full stream", async () => {
    const path = tmpPath("prefetch")
    await writeBookSnapshotsJsonl(path, snapshots(10))

    const cursor = await ReplayBookCursor.open(path)
    expect(cursor.getReadCount()).toBe(1)

    const first = await cursor.advanceTo(50)
    expect(first?.ts).toBe(0)
    expect(cursor.getReadCount()).toBe(2)
  })

  test("advances to the latest snapshot at or before a tick timestamp", async () => {
    const path = tmpPath("advance")
    await writeBookSnapshotsJsonl(path, snapshots(5))

    const cursor = await ReplayBookCursor.open(path)
    expect(await cursor.advanceTo(-1)).toBeNull()
    expect((await cursor.advanceTo(0))?.ts).toBe(0)
    expect((await cursor.advanceTo(250))?.ts).toBe(200)
    expect((await cursor.advanceTo(999))?.ts).toBe(400)
    expect(cursor.getReadCount()).toBe(5)
  })

  test("reports validation failures with stream record numbers", async () => {
    const path = tmpPath("invalid")
    await Bun.write(path, [
      JSON.stringify(snapshots(1)[0]!),
      JSON.stringify({ ts: 100, symbol: "DEMO", asks: [] }),
      "",
    ].join("\n"))

    const cursor = await ReplayBookCursor.open(path)
    try {
      await cursor.advanceTo(100)
      throw new Error("expected cursor.advanceTo to reject")
    } catch (err) {
      expect(err).toBeInstanceOf(ReplayInputError)
      expect(String(err instanceof Error ? err.message : err)).toContain("Record 2")
    }
  })
})
