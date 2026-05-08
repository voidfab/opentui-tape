import { describe, expect, test } from "bun:test"
import {
  formatRecordingSessionLine,
  formatRecordingSessionThumbnail,
} from "../demos/replay-list.ts"
import type { RecordingSessionInfo } from "../demos/replay-files.ts"

function session(overrides: Partial<RecordingSessionInfo> = {}): RecordingSessionInfo {
  return {
    sessionDir: "screenshots/tape-DEMO",
    manifestPath: "screenshots/tape-DEMO/recording.tape.json",
    tickPath: "screenshots/tape-DEMO/recording.jsonl",
    createdAt: "2026-05-07T00:00:00.000Z",
    mtimeMs: 1,
    ...overrides,
  }
}

describe("replay list formatting", () => {
  test("formats the compact session row with counts, duration, and preview dimensions", () => {
    expect(formatRecordingSessionLine(2, session({
      symbol: "DEMO",
      endedAt: "2026-05-07T00:01:05.000Z",
      tickCount: 1200,
      bookCount: 12,
      tags: ["review", "breakout"],
      previewPath: "screenshots/tape-DEMO/preview.png",
      previewWidth: 640,
      previewHeight: 480,
    }))).toBe(
      "2. screenshots/tape-DEMO DEMO 2026-05-07T00:00:00.000Z · 1m05s · 1200 ticks · 12 books · #review #breakout preview=screenshots/tape-DEMO/preview.png 640x480",
    )
  })

  test("renders a compact wide thumbnail tile when preview metadata exists", () => {
    expect(formatRecordingSessionThumbnail(session({
      previewPath: "screenshots/tape-DEMO/preview.png",
      previewWidth: 960,
      previewHeight: 540,
      notes: "late-session breakout",
    }))).toBe([
      "   preview: 960x540 screenshots/tape-DEMO/preview.png",
      "   ████████",
      "   ████████",
      "   ████████",
      "   note: late-session breakout",
    ].join("\n"))
  })

  test("renders a stable empty preview row when a session has no preview", () => {
    expect(formatRecordingSessionThumbnail(session())).toBe("   preview: none")
  })
})
