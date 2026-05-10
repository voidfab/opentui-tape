import { describe, expect, test } from "bun:test"
import {
  finalRecordingManifest,
  initialRecordingManifest,
  recordingSourceMetadata,
  recordingTags,
} from "../demos/recording-manifest.ts"
import type { DemoSourceArgs } from "../demos/source-controls.ts"

const synthetic: DemoSourceArgs = {
  source: "synthetic",
  instrumentId: "BTC-PERPETUAL",
  currency: "BTC",
  depth: 10,
  timeoutMs: 10_000,
}

const deribit: DemoSourceArgs = {
  source: "deribit",
  instrumentId: "ETH-PERPETUAL",
  currency: "ETH",
  depth: 20,
  timeoutMs: 5_000,
}

describe("recording manifest helpers", () => {
  test("normalizes synthetic metadata to DEMO", () => {
    expect(recordingSourceMetadata(synthetic)).toEqual({
      source: "synthetic",
      instrumentId: "DEMO",
    })
    expect(recordingTags(synthetic, ["review", "source:synthetic"])).toEqual([
      "source:synthetic",
      "instrument:DEMO",
      "review",
    ])
  })

  test("preserves Deribit source, instrument, and currency", () => {
    expect(recordingSourceMetadata(deribit)).toEqual({
      source: "deribit",
      instrumentId: "ETH-PERPETUAL",
      currency: "ETH",
    })
    expect(initialRecordingManifest({
      sourceArgs: deribit,
      createdAt: "2026-05-10T00:00:00.000Z",
      reviewMeta: { notes: "live smoke", tags: ["review"] },
    })).toMatchObject({
      createdAt: "2026-05-10T00:00:00.000Z",
      tickPath: "recording.jsonl",
      bookPath: "recording.book.jsonl",
      source: "deribit",
      instrumentId: "ETH-PERPETUAL",
      currency: "ETH",
      symbol: "ETH-PERPETUAL",
      notes: "live smoke",
      tags: ["source:deribit", "instrument:ETH-PERPETUAL", "review"],
    })
  })

  test("final manifest carries counts and preview dimensions", () => {
    expect(finalRecordingManifest({
      sourceArgs: deribit,
      createdAt: "2026-05-10T00:00:00.000Z",
      endedAt: "2026-05-10T00:00:03.000Z",
      tickCount: 12,
      bookCount: 4,
      preview: { width: 1200, height: 560 },
    })).toMatchObject({
      endedAt: "2026-05-10T00:00:03.000Z",
      previewWidth: 1200,
      previewHeight: 560,
      tickCount: 12,
      bookCount: 4,
      source: "deribit",
      instrumentId: "ETH-PERPETUAL",
      currency: "ETH",
    })
  })
})
