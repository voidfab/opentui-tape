import { afterAll, describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  bookPathForTickPath,
  findLatestRecordingSession,
  formatNoRecordingSessionsMessage,
  listRecordingSessions,
  manifestPathForTickPath,
  packageFlatRecordingSession,
  ReplayInputError,
  recordingPathsForSessionDir,
  recordingReviewMetadataFromEnv,
  resolveReplayTarget,
  tsIndexPathForTickPath,
  validateReplayTicks,
  validateReplayBookSnapshots,
  writeRecordingManifest,
} from "../demos/replay-files.ts"

const tmpRoot = mkdtempSync(join(tmpdir(), "opentui-replay-files-"))
afterAll(() => {
  try { rmSync(tmpRoot, { recursive: true, force: true }) } catch { /* ignore */ }
})

describe("replay file targeting", () => {
  test("derives sibling artefact paths from a tick JSONL path", () => {
    const tickPath = "screenshots/tape-DEMO.jsonl"
    expect(bookPathForTickPath(tickPath)).toBe("screenshots/tape-DEMO.book.jsonl")
    expect(tsIndexPathForTickPath(tickPath)).toBe("screenshots/tape-DEMO.jsonl.tsidx")
    expect(manifestPathForTickPath(tickPath)).toBe("screenshots/tape-DEMO.tape.json")
  })

  test("derives packaged session recording paths", () => {
    const paths = recordingPathsForSessionDir("screenshots/tape-DEMO")
    expect(paths).toEqual({
      sessionDir: "screenshots/tape-DEMO",
      manifestPath: "screenshots/tape-DEMO/recording.tape.json",
      tickPath: "screenshots/tape-DEMO/recording.jsonl",
      bookPath: "screenshots/tape-DEMO/recording.book.jsonl",
      tsIndexPath: "screenshots/tape-DEMO/recording.jsonl.tsidx",
      previewPath: "screenshots/tape-DEMO/preview.png",
    })
  })

  test("explains empty roots that contain only replay sidecars", () => {
    const dir = join(tmpRoot, "sidecars-only")
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, "recording.book.jsonl"), "{\"ts\":1,\"asks\":[],\"bids\":[]}\n")

    expect(formatNoRecordingSessionsMessage(dir)).toContain("Found sidecar file recording.book.jsonl")
    expect(formatNoRecordingSessionsMessage(dir)).toContain("recording.tape.json")
  })

  test("explains incomplete session directories with raw ticks", () => {
    const dir = join(tmpRoot, "missing-manifest")
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, "recording.jsonl"), "{\"symbol\":\"DEMO\",\"ts\":1,\"price\":100}\n")

    expect(formatNoRecordingSessionsMessage(dir)).toContain("recording.jsonl without recording.tape.json")
    expect(formatNoRecordingSessionsMessage(dir)).toContain("pass the tick JSONL directly")
  })

  test("rejects order-book sidecars with a tick/manifest hint", () => {
    expect(() => resolveReplayTarget("screenshots/tape-DEMO.book.jsonl"))
      .toThrow(ReplayInputError)
    expect(() => resolveReplayTarget("screenshots/tape-DEMO.book.jsonl"))
      .toThrow(/order-book sidecar/)
  })

  test("rejects timestamp index sidecars with the tick path hint", () => {
    expect(() => resolveReplayTarget("screenshots/tape-DEMO.jsonl.tsidx"))
      .toThrow(/timestamp-index sidecar/)
    expect(() => resolveReplayTarget("screenshots/tape-DEMO.jsonl.tsidx"))
      .toThrow(/screenshots\/tape-DEMO\.jsonl/)
  })

  test("resolves a recording manifest to its tick/book/index files", () => {
    const tickPath = join(tmpRoot, "tape-DEMO.jsonl")
    const manifestPath = manifestPathForTickPath(tickPath)
    writeRecordingManifest(manifestPath, {
      createdAt: "2026-05-07T00:00:00.000Z",
      tickPath,
      bookPath: bookPathForTickPath(tickPath),
      tsIndexPath: tsIndexPathForTickPath(tickPath),
      symbol: "DEMO",
    })

    expect(resolveReplayTarget(manifestPath)).toEqual({
      tickPath,
      manifestPath,
      bookPath: bookPathForTickPath(tickPath),
      tsIndexPath: tsIndexPathForTickPath(tickPath),
    })
  })

  test("resolves a recording session directory to its manifest", () => {
    const sessionDir = join(tmpRoot, "tape-session")
    mkdirSync(sessionDir, { recursive: true })
    const paths = recordingPathsForSessionDir(sessionDir)
    writeRecordingManifest(paths.manifestPath, {
      createdAt: "2026-05-07T00:00:00.000Z",
      tickPath: paths.tickPath,
      bookPath: paths.bookPath,
      tsIndexPath: paths.tsIndexPath,
      symbol: "DEMO",
    })

    expect(resolveReplayTarget(sessionDir)).toEqual({
      tickPath: paths.tickPath,
      manifestPath: paths.manifestPath,
      bookPath: paths.bookPath,
      tsIndexPath: paths.tsIndexPath,
    })
  })

  test("resolves relative manifest paths from the manifest directory", () => {
    const sessionDir = join(tmpRoot, "portable-session")
    mkdirSync(sessionDir, { recursive: true })
    const paths = recordingPathsForSessionDir(sessionDir)
    writeRecordingManifest(paths.manifestPath, {
      createdAt: "2026-05-07T00:00:00.000Z",
      tickPath: "recording.jsonl",
      bookPath: "recording.book.jsonl",
      tsIndexPath: "recording.jsonl.tsidx",
      previewPath: "preview.png",
      symbol: "DEMO",
    })

    expect(resolveReplayTarget(paths.manifestPath)).toEqual({
      tickPath: paths.tickPath,
      manifestPath: paths.manifestPath,
      bookPath: paths.bookPath,
      tsIndexPath: paths.tsIndexPath,
      previewPath: paths.previewPath,
    })
  })

  test("finds the newest recording session under a screenshots root", () => {
    const latestRoot = join(tmpRoot, "latest-root")
    const oldSession = join(latestRoot, "tape-old")
    const newSession = join(latestRoot, "tape-new")
    mkdirSync(oldSession, { recursive: true })
    mkdirSync(newSession, { recursive: true })

    const oldPaths = recordingPathsForSessionDir(oldSession)
    const newPaths = recordingPathsForSessionDir(newSession)
    writeRecordingManifest(oldPaths.manifestPath, {
      createdAt: "2026-05-07T00:00:00.000Z",
      tickPath: "recording.jsonl",
    })
    writeRecordingManifest(newPaths.manifestPath, {
      createdAt: "2026-05-07T00:01:00.000Z",
      tickPath: "recording.jsonl",
    })

    utimesSync(oldPaths.manifestPath, new Date("2026-05-07T00:00:00.000Z"), new Date("2026-05-07T00:00:00.000Z"))
    utimesSync(newPaths.manifestPath, new Date("2026-05-07T00:01:00.000Z"), new Date("2026-05-07T00:01:00.000Z"))

    expect(findLatestRecordingSession(latestRoot)).toBe(newSession)
  })

  test("lists recording sessions newest-first with manifest metadata", () => {
    const listRoot = join(tmpRoot, "list-root")
    const oldSession = join(listRoot, "tape-old")
    const newSession = join(listRoot, "tape-new")
    mkdirSync(oldSession, { recursive: true })
    mkdirSync(newSession, { recursive: true })

    const oldPaths = recordingPathsForSessionDir(oldSession)
    const newPaths = recordingPathsForSessionDir(newSession)
    writeRecordingManifest(oldPaths.manifestPath, {
      createdAt: "2026-05-07T00:00:00.000Z",
      tickPath: "recording.jsonl",
      symbol: "OLD",
    })
    writeRecordingManifest(newPaths.manifestPath, {
      createdAt: "2026-05-07T00:01:00.000Z",
      endedAt: "2026-05-07T00:01:07.000Z",
      tickPath: "recording.jsonl",
      previewPath: "preview.png",
      tickCount: 700,
      bookCount: 7,
      symbol: "NEW",
      source: "deribit",
      instrumentId: "BTC-PERPETUAL",
      currency: "BTC",
    })
    writePngHeader(newPaths.previewPath, 640, 480)
    utimesSync(oldPaths.manifestPath, new Date("2026-05-07T00:00:00.000Z"), new Date("2026-05-07T00:00:00.000Z"))
    utimesSync(newPaths.manifestPath, new Date("2026-05-07T00:01:00.000Z"), new Date("2026-05-07T00:01:00.000Z"))

    expect(listRecordingSessions(listRoot).map(session => ({
      sessionDir: session.sessionDir,
      symbol: session.symbol,
      tickPath: session.tickPath,
      previewPath: session.previewPath,
      previewWidth: session.previewWidth,
      previewHeight: session.previewHeight,
      tickCount: session.tickCount,
      bookCount: session.bookCount,
      endedAt: session.endedAt,
      source: session.source,
      instrumentId: session.instrumentId,
      currency: session.currency,
    }))).toEqual([
      {
        sessionDir: newSession,
        symbol: "NEW",
        tickPath: newPaths.tickPath,
        previewPath: newPaths.previewPath,
        previewWidth: 640,
        previewHeight: 480,
        tickCount: 700,
        bookCount: 7,
        endedAt: "2026-05-07T00:01:07.000Z",
        source: "deribit",
        instrumentId: "BTC-PERPETUAL",
        currency: "BTC",
      },
      {
        sessionDir: oldSession,
        symbol: "OLD",
        tickPath: oldPaths.tickPath,
        previewPath: undefined,
        previewWidth: undefined,
        previewHeight: undefined,
        tickCount: undefined,
        bookCount: undefined,
        endedAt: undefined,
        source: undefined,
        instrumentId: undefined,
        currency: undefined,
      },
    ])
  })

  test("packages flat recording artefacts into a portable session directory", () => {
    const flatRoot = join(tmpRoot, "flat-pack")
    mkdirSync(flatRoot, { recursive: true })
    const tickPath = join(flatRoot, "tape-FLAT.jsonl")
    const bookPath = bookPathForTickPath(tickPath)
    const tsIndexPath = tsIndexPathForTickPath(tickPath)
    const manifestPath = manifestPathForTickPath(tickPath)
    writeFileSync(tickPath, "{\"symbol\":\"DEMO\",\"ts\":1,\"price\":100}\n")
    writeFileSync(bookPath, "{\"ts\":1,\"asks\":[],\"bids\":[]}\n")
    writeFileSync(tsIndexPath, "{\"version\":1}\n")
    writeRecordingManifest(manifestPath, {
      createdAt: "2026-05-07T00:00:00.000Z",
      endedAt: "2026-05-07T00:00:03.000Z",
      tickPath,
      bookPath,
      tsIndexPath,
      tickCount: 1,
      bookCount: 1,
      symbol: "DEMO",
      source: "synthetic",
      instrumentId: "DEMO",
    })

    const packed = packageFlatRecordingSession(manifestPath)
    expect(packed.sessionDir).toBe(join(flatRoot, "tape-FLAT"))
    expect(existsSync(packed.tickPath)).toBe(true)
    expect(existsSync(packed.bookPath!)).toBe(true)
    expect(existsSync(packed.tsIndexPath!)).toBe(true)
    expect(JSON.parse(readFileSync(packed.manifestPath, "utf8"))).toEqual({
      kind: "opentui-tape-recording",
      version: 1,
      createdAt: "2026-05-07T00:00:00.000Z",
      endedAt: "2026-05-07T00:00:03.000Z",
      tickPath: "recording.jsonl",
      bookPath: "recording.book.jsonl",
      tsIndexPath: "recording.jsonl.tsidx",
      tickCount: 1,
      bookCount: 1,
      symbol: "DEMO",
      source: "synthetic",
      instrumentId: "DEMO",
    })
  })

  test("refuses to overwrite an existing packaged session unless forced", () => {
    const flatRoot = join(tmpRoot, "flat-pack-collision")
    mkdirSync(flatRoot, { recursive: true })
    const tickPath = join(flatRoot, "tape-FLAT.jsonl")
    const tickLine = "{\"symbol\":\"DEMO\",\"ts\":1,\"price\":100}\n"
    writeFileSync(tickPath, tickLine)

    const first = packageFlatRecordingSession(tickPath)
    writeFileSync(first.tickPath, "stale packaged data\n")

    expect(() => packageFlatRecordingSession(tickPath)).toThrow(/session already exists/)
    expect(readFileSync(first.tickPath, "utf8")).toBe("stale packaged data\n")

    const overwritten = packageFlatRecordingSession(tickPath, { overwrite: true })
    expect(overwritten.sessionDir).toBe(first.sessionDir)
    expect(readFileSync(overwritten.tickPath, "utf8")).toBe(tickLine)
  })

  test("move mode removes flat artefacts after a successful package", () => {
    const flatRoot = join(tmpRoot, "flat-pack-move")
    mkdirSync(flatRoot, { recursive: true })
    const tickPath = join(flatRoot, "tape-MOVE.jsonl")
    const bookPath = bookPathForTickPath(tickPath)
    const tsIndexPath = tsIndexPathForTickPath(tickPath)
    const manifestPath = manifestPathForTickPath(tickPath)
    writeFileSync(tickPath, "{\"symbol\":\"DEMO\",\"ts\":1,\"price\":100}\n")
    writeFileSync(bookPath, "{\"ts\":1,\"asks\":[],\"bids\":[]}\n")
    writeFileSync(tsIndexPath, "{\"version\":1}\n")
    writeRecordingManifest(manifestPath, {
      createdAt: "2026-05-07T00:00:00.000Z",
      tickPath,
      bookPath,
      tsIndexPath,
    })

    const packed = packageFlatRecordingSession(manifestPath, { move: true })
    expect(existsSync(packed.tickPath)).toBe(true)
    expect(existsSync(packed.bookPath!)).toBe(true)
    expect(existsSync(packed.tsIndexPath!)).toBe(true)
    expect(existsSync(tickPath)).toBe(false)
    expect(existsSync(bookPath)).toBe(false)
    expect(existsSync(tsIndexPath)).toBe(false)
    expect(existsSync(manifestPath)).toBe(false)
  })

  test("packages into a custom output directory while preserving the source stem", () => {
    const flatRoot = join(tmpRoot, "flat-pack-out")
    const outRoot = join(tmpRoot, "packaged-out")
    mkdirSync(flatRoot, { recursive: true })
    const tickPath = join(flatRoot, "tape-OUT.jsonl")
    writeFileSync(tickPath, "{\"symbol\":\"DEMO\",\"ts\":1,\"price\":100}\n")

    const packed = packageFlatRecordingSession(tickPath, { outputDir: outRoot })
    expect(packed.sessionDir).toBe(join(outRoot, "tape-OUT"))
    expect(existsSync(packed.tickPath)).toBe(true)
    expect(existsSync(tickPath)).toBe(true)
  })

  test("packages review notes and tags into the session manifest", () => {
    const flatRoot = join(tmpRoot, "flat-pack-notes")
    mkdirSync(flatRoot, { recursive: true })
    const tickPath = join(flatRoot, "tape-NOTES.jsonl")
    writeFileSync(tickPath, "{\"symbol\":\"DEMO\",\"ts\":1,\"price\":100}\n")

    const packed = packageFlatRecordingSession(tickPath, {
      notes: "watch the close",
      tags: [" review ", "breakout", "review", ""],
    })
    expect(JSON.parse(readFileSync(packed.manifestPath, "utf8"))).toMatchObject({
      notes: "watch the close",
      tags: ["review", "breakout"],
    })
    expect(listRecordingSessions(flatRoot)[0]).toMatchObject({
      notes: "watch the close",
      tags: ["review", "breakout"],
    })
  })

  test("reads recording review metadata from env", () => {
    expect(recordingReviewMetadataFromEnv({
      TAPE_RECORD_NOTE: " watch the first pullback ",
      TAPE_RECORD_TAGS: "review, breakout, review, ,open",
    })).toEqual({
      notes: "watch the first pullback",
      tags: ["review", "breakout", "open"],
    })

    expect(recordingReviewMetadataFromEnv({
      TAPE_RECORD_NOTE: " ",
      TAPE_RECORD_TAGS: ",",
    })).toEqual({})
  })

  test("packages and lists preview dimensions from manifest metadata", () => {
    const flatRoot = join(tmpRoot, "flat-pack-preview-meta")
    mkdirSync(flatRoot, { recursive: true })
    const tickPath = join(flatRoot, "tape-PREVIEW.jsonl")
    const manifestPath = manifestPathForTickPath(tickPath)
    const previewPath = join(flatRoot, "tape-PREVIEW.png")
    writeFileSync(tickPath, "{\"symbol\":\"DEMO\",\"ts\":1,\"price\":100}\n")
    writePngHeader(previewPath, 320, 240)
    writeRecordingManifest(manifestPath, {
      createdAt: "2026-05-07T00:00:00.000Z",
      tickPath,
      previewPath,
      symbol: "DEMO",
    })

    const packed = packageFlatRecordingSession(manifestPath)
    expect(JSON.parse(readFileSync(packed.manifestPath, "utf8"))).toMatchObject({
      previewPath: "preview.png",
      previewWidth: 320,
      previewHeight: 240,
    })

    const listed = listRecordingSessions(flatRoot)[0]!
    expect(listed.previewWidth).toBe(320)
    expect(listed.previewHeight).toBe(240)
  })

  test("rejects directories without a recording manifest", () => {
    const sessionDir = join(tmpRoot, "not-a-recording")
    mkdirSync(sessionDir, { recursive: true })

    expect(() => resolveReplayTarget(sessionDir)).toThrow(/does not contain recording\.tape\.json/)
  })

  test("validates replay ticks before OpenTUI starts", () => {
    expect(() => validateReplayTicks([
      { symbol: "DEMO", ts: 1, price: 100 },
      { symbol: "DEMO", ts: 2, price: 101, size: 3, side: "ask" },
    ], "ok.jsonl")).not.toThrow()

    expect(() => validateReplayTicks([
      { ts: 1, asks: [], bids: [] },
    ], "bad.book.jsonl")).toThrow(/does not look like tick JSONL/)
  })

  test("validates replay book snapshots before OpenTUI starts", () => {
    expect(() => validateReplayBookSnapshots([
      {
        ts: 1,
        symbol: "DEMO",
        asks: [{ price: 100.05, size: 12, side: "ask" }],
        bids: [{ price: 99.95, size: 10, side: "bid" }],
      },
    ], "ok.book.jsonl")).not.toThrow()

    expect(() => validateReplayBookSnapshots([
      { ts: 1, asks: [{ price: 99, size: 1, side: "bid" }], bids: [] },
    ], "bad.book.jsonl")).toThrow(/does not look like order-book JSONL/)
  })
})

function writePngHeader(path: string, width: number, height: number): void {
  const bytes = Buffer.alloc(24)
  bytes.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], 0)
  bytes.writeUInt32BE(13, 8)
  bytes.write("IHDR", 12, "ascii")
  bytes.writeUInt32BE(width, 16)
  bytes.writeUInt32BE(height, 20)
  writeFileSync(path, bytes)
}
