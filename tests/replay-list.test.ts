import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PNG } from "pngjs"
import {
  filterRecordingSessions,
  formatRecordingPickerWindow,
  formatRecordingSessionLine,
  formatRecordingSessionThumbnail,
  moveRecordingPickerIndex,
  parseRecordingPickerAction,
  parseRecordingPickInput,
  pickRecordingSession,
  renderPngAnsiThumbnail,
} from "../demos/replay-list.ts"
import type { RecordingSessionInfo } from "../demos/replay-files.ts"

const tmpRoot = mkdtempSync(join(tmpdir(), "opentui-replay-list-"))
afterAll(() => {
  try { rmSync(tmpRoot, { recursive: true, force: true }) } catch { /* ignore */ }
})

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

  test("formats and searches source metadata when present", () => {
    const row = formatRecordingSessionLine(1, session({
      symbol: "BTC",
      source: "deribit",
      instrumentId: "BTC-PERPETUAL",
      currency: "BTC",
    }))
    expect(row).toContain("BTC deribit:BTC-PERPETUAL")

    const sessions = [
      session({ sessionDir: "screenshots/a", symbol: "DEMO", source: "synthetic", instrumentId: "DEMO" }),
      session({ sessionDir: "screenshots/b", symbol: "BTC", source: "deribit", instrumentId: "BTC-PERPETUAL" }),
    ]
    expect(filterRecordingSessions(sessions, { query: "deribit" }).map(item => item.sessionDir))
      .toEqual(["screenshots/b"])
    expect(filterRecordingSessions(sessions, { query: "BTC-PERPETUAL" }).map(item => item.sessionDir))
      .toEqual(["screenshots/b"])
  })

  test("renders a compact ANSI thumbnail when preview PNG exists", () => {
    const previewPath = join(tmpRoot, "preview.png")
    writePreviewPng(previewPath)

    const formatted = formatRecordingSessionThumbnail(session({
      previewPath,
      previewWidth: 960,
      previewHeight: 540,
      notes: "late-session breakout",
    }), { mode: "ansi" })

    expect(formatted).toContain("preview: 960x540")
    expect(formatted).toContain("\x1b[38;2;")
    expect(formatted).toContain("▀")
    expect(formatted).toContain("note: late-session breakout")
  })

  test("renders text-safe preview metadata by default", () => {
    const formatted = formatRecordingSessionThumbnail(session({
      previewPath: "screenshots/tape-DEMO/preview.png",
      previewWidth: 960,
      previewHeight: 540,
      notes: "late-session breakout",
    }))

    expect(formatted).toBe([
      "   preview: 960x540 screenshots/tape-DEMO/preview.png",
      "   note: late-session breakout",
    ].join("\n"))
  })

  test("renders a stable empty preview row when a session has no preview", () => {
    expect(formatRecordingSessionThumbnail(session())).toBe("   preview: none")
  })

  test("can render a PNG directly to ANSI half-block rows", () => {
    const previewPath = join(tmpRoot, "direct-preview.png")
    writePreviewPng(previewPath)

    const thumb = renderPngAnsiThumbnail(previewPath, { columns: 2, rows: 1 })
    expect(thumb).toBe("\x1b[38;2;255;0;0m\x1b[48;2;0;0;255m▀\x1b[38;2;0;255;0m\x1b[48;2;255;255;0m▀\x1b[0m")
  })

  test("filters sessions by tags and free-text query", () => {
    const sessions = [
      session({ sessionDir: "screenshots/a", symbol: "DEMO", tags: ["breakout"], notes: "watch close" }),
      session({ sessionDir: "screenshots/b", symbol: "TEST", tags: ["mean-revert"], notes: "slow tape" }),
      session({ sessionDir: "screenshots/c", symbol: "DEMO", tags: ["breakout", "review"], notes: "opening drive" }),
    ]

    expect(filterRecordingSessions(sessions, { tags: ["breakout"], query: "drive" }).map(item => item.sessionDir))
      .toEqual(["screenshots/c"])
    expect(filterRecordingSessions(sessions, { tags: ["review"] }).map(item => item.sessionDir))
      .toEqual(["screenshots/c"])
    expect(filterRecordingSessions(sessions, { query: "test" }).map(item => item.sessionDir))
      .toEqual(["screenshots/b"])
  })

  test("picks a recording session by one-based filtered list index", () => {
    const sessions = [
      session({ sessionDir: "screenshots/a" }),
      session({ sessionDir: "screenshots/b" }),
    ]

    expect(pickRecordingSession(sessions, 1)?.sessionDir).toBe("screenshots/a")
    expect(pickRecordingSession(sessions, 2)?.sessionDir).toBe("screenshots/b")
    expect(pickRecordingSession(sessions, 0)).toBeNull()
    expect(pickRecordingSession(sessions, 3)).toBeNull()
    expect(pickRecordingSession(sessions, 1.5)).toBeNull()
  })

  test("parses interactive picker input as a one-based index", () => {
    expect(parseRecordingPickInput("2\n")).toBe(2)
    expect(parseRecordingPickInput(" 10 ")).toBe(10)
    expect(parseRecordingPickInput("0")).toBeNull()
    expect(parseRecordingPickInput("1.5")).toBeNull()
    expect(parseRecordingPickInput("nope")).toBeNull()
  })

  test("parses picker navigation commands", () => {
    expect(parseRecordingPickerAction("\n")).toEqual({ kind: "confirm" })
    expect(parseRecordingPickerAction("j")).toEqual({ kind: "move", delta: 1 })
    expect(parseRecordingPickerAction("down")).toEqual({ kind: "move", delta: 1 })
    expect(parseRecordingPickerAction("k")).toEqual({ kind: "move", delta: -1 })
    expect(parseRecordingPickerAction("previous")).toEqual({ kind: "move", delta: -1 })
    expect(parseRecordingPickerAction("d")).toEqual({ kind: "page", delta: 1 })
    expect(parseRecordingPickerAction("pageup")).toEqual({ kind: "page", delta: -1 })
    expect(parseRecordingPickerAction("g")).toEqual({ kind: "first" })
    expect(parseRecordingPickerAction("G")).toEqual({ kind: "last" })
    expect(parseRecordingPickerAction("/breakout")).toEqual({ kind: "search", query: "breakout" })
    expect(parseRecordingPickerAction("s mean revert")).toEqual({ kind: "search", query: "mean revert" })
    expect(parseRecordingPickerAction("clear")).toEqual({ kind: "search", query: null })
    expect(parseRecordingPickerAction("3")).toEqual({ kind: "pick", index: 3 })
    expect(parseRecordingPickerAction("q")).toEqual({ kind: "quit" })
    expect(parseRecordingPickerAction("wat")).toEqual({ kind: "invalid" })
  })

  test("moves picker selection with wrapping", () => {
    expect(moveRecordingPickerIndex(1, 1, 3)).toBe(2)
    expect(moveRecordingPickerIndex(3, 1, 3)).toBe(1)
    expect(moveRecordingPickerIndex(1, -1, 3)).toBe(3)
    expect(moveRecordingPickerIndex(99, 1, 0)).toBe(1)
  })

  test("formats a windowed picker with a visible selected row", () => {
    const sessions = Array.from({ length: 5 }, (_, i) => session({ sessionDir: `screenshots/${i + 1}` }))

    expect(formatRecordingPickerWindow(sessions, 4, { limit: 3 })).toBe([
      "  3. screenshots/3 2026-05-07T00:00:00.000Z",
      "> 4. screenshots/4 2026-05-07T00:00:00.000Z",
      "  5. screenshots/5 2026-05-07T00:00:00.000Z",
    ].join("\n"))
  })
})

function writePreviewPng(path: string): void {
  const png = new PNG({ width: 2, height: 2 })
  setPixel(png, 0, 0, 255, 0, 0)
  setPixel(png, 1, 0, 0, 255, 0)
  setPixel(png, 0, 1, 0, 0, 255)
  setPixel(png, 1, 1, 255, 255, 0)
  writeFileSync(path, PNG.sync.write(png))
}

function setPixel(png: PNG, x: number, y: number, r: number, g: number, b: number): void {
  const idx = (y * png.width + x) * 4
  png.data[idx] = r
  png.data[idx + 1] = g
  png.data[idx + 2] = b
  png.data[idx + 3] = 255
}
