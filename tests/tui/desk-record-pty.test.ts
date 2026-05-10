import { afterAll, afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { launchTerminal, type Session } from "@aestheta/tui-test"
import type { RecordingManifest } from "../../demos/replay-files.ts"

const ROOT = new URL("../..", import.meta.url).pathname
const tmpRoot = mkdtempSync(join(tmpdir(), "opentui-desk-record-"))
const sessions: Session[] = []

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close()
  }
})

afterAll(() => {
  rmSync(tmpRoot, { recursive: true, force: true })
})

describe("desk recording PTY", () => {
  test("quitting while recording finalizes the manifest", async () => {
    const session = await launchDesk()
    await session.getByText("tape · DEMO", { strict: false }).expectVisible()

    await session.press("c")
    await waitForRecordingDir()
    await new Promise(resolve => setTimeout(resolve, 900))
    await session.press("q")

    const exitInfo = await waitForExit(session, 5_000)
    expect(exitInfo.exitCode).toBe(0)

    const manifest = readOnlyManifest()
    expect(manifest.endedAt).toBeString()
    expect(manifest.tickCount).toBeGreaterThan(0)
    expect(manifest.bookCount).toBeGreaterThan(0)
    expect(manifest.previewPath).toBe("preview.png")
    expect(manifest.previewWidth).toBeGreaterThan(0)
    expect(manifest.previewHeight).toBeGreaterThan(0)
    expect(manifest.source).toBe("synthetic")
    expect(manifest.instrumentId).toBe("DEMO")
    expect(manifest.tags).toContain("source:synthetic")
    expect(manifest.tags).toContain("instrument:DEMO")
  }, 15_000)
})

async function launchDesk(): Promise<Session> {
  const session = await launchTerminal({
    command: "bun",
    args: ["demos/desk.ts"],
    cwd: ROOT,
    cols: 160,
    rows: 34,
    waitForDataTimeout: 10_000,
    env: {
      ...process.env,
      TAPE_SCREENSHOT_DIR: tmpRoot,
      NO_COLOR: "1",
      FORCE_COLOR: undefined,
    },
  })
  sessions.push(session)
  return session
}

function readOnlyManifest(): RecordingManifest {
  const manifestPath = currentManifestPath()
  return JSON.parse(readFileSync(manifestPath, "utf8")) as RecordingManifest
}

async function waitForRecordingDir(): Promise<void> {
  const deadline = Date.now() + 5_000
  while (Date.now() < deadline) {
    if (recordingDirs().length === 1) return
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  throw new Error("timed out waiting for desk recording directory")
}

function currentManifestPath(): string {
  const entries = recordingDirs()
  expect(entries).toHaveLength(1)
  return join(tmpRoot, entries[0]!, "recording.tape.json")
}

function recordingDirs(): string[] {
  const entries = readdirSync(tmpRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
  return entries
}

function waitForExit(session: Session, timeoutMs: number): Promise<{ exitCode: number, signal: number }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timed out waiting for desk exit")), timeoutMs)
    session.onExit((info) => {
      clearTimeout(timer)
      resolve(info)
    })
  })
}
