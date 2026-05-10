import { afterAll, afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { launchTerminal, terminalSnapshot, type Session } from "@aestheta/tui-test"
import {
  recordingPathsForSessionDir,
  writeRecordingManifest,
} from "../../demos/replay-files.ts"

const ROOT = new URL("../..", import.meta.url).pathname
const tmpRoot = mkdtempSync(join(tmpdir(), "opentui-replay-picker-"))
const sessions: Session[] = []

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close()
  }
})

afterAll(() => {
  rmSync(tmpRoot, { recursive: true, force: true })
})

describe("replay picker PTY", () => {
  test("searches and confirms a packaged recording", async () => {
    const root = join(tmpRoot, "search")
    createRecordingSession(root, "alpha", { notes: "quiet open", tags: ["baseline"] })
    createRecordingSession(root, "beta", { notes: "needle breakout", tags: ["review"] })

    const session = await launchReplayPicker(root)
    await session.getByText("pick recording").expectVisible()
    await session.getByText("alpha", { strict: false }).expectVisible()
    await session.getByText("beta", { strict: false }).expectVisible()

    await session.type("/needle")
    await session.press("enter")
    await session.getByText("search=needle").expectVisible()
    await session.getByText("beta", { strict: false }).expectVisible()

    await session.press("enter")
    await session.getByText("tape · REPLAY").expectVisible()
    await session.getByText("recording.tape.json").expectVisible()

    const snapshot = terminalSnapshot(session, { box: true })
    expect(snapshot).toContain("tape · REPLAY")
    expect(snapshot).toContain("MAX")
  }, 15_000)

  test("pages and moves the selected recording", async () => {
    const root = join(tmpRoot, "paging")
    for (let i = 1; i <= 12; i++) {
      createRecordingSession(root, `nav-${i.toString().padStart(2, "0")}`, {
        notes: `navigation fixture ${i}`,
        tags: ["nav"],
      })
    }

    const session = await launchReplayPicker(root)
    await session.getByText("pick recording").expectVisible()
    await session.getByText("> 1.", { strict: false }).expectVisible()

    await session.type("d")
    await session.press("enter")
    await session.getByText("> 11.", { strict: false }).expectVisible()

    await session.type("k")
    await session.press("enter")
    await session.getByText("> 10.", { strict: false }).expectVisible()

    await session.type("q")
    await session.press("enter")
    const exitInfo = await waitForExit(session, 5_000)
    expect(exitInfo.exitCode).toBe(0)
  }, 15_000)
})

async function launchReplayPicker(recordingRoot: string): Promise<Session> {
  const session = await launchTerminal({
    command: "bun",
    args: ["demos/replay.ts", "--pick", "--fast"],
    cwd: ROOT,
    cols: 160,
    rows: 34,
    waitForDataTimeout: 10_000,
    env: {
      ...process.env,
      TAPE_SCREENSHOT_DIR: recordingRoot,
      NO_COLOR: "1",
      FORCE_COLOR: undefined,
    },
  })
  sessions.push(session)
  return session
}

function createRecordingSession(
  root: string,
  name: string,
  metadata: { readonly notes: string, readonly tags: readonly string[] },
): void {
  const paths = recordingPathsForSessionDir(join(root, name))
  mkdirSync(paths.sessionDir, { recursive: true })
  writeFileSync(paths.tickPath, [
    JSON.stringify({ symbol: "DEMO", ts: 1_000, price: 100, size: 1, side: "trade" }),
    JSON.stringify({ symbol: "DEMO", ts: 1_500, price: 101, size: 2, side: "ask" }),
  ].join("\n") + "\n")
  writeRecordingManifest(paths.manifestPath, {
    createdAt: "2026-05-10T00:00:00.000Z",
    endedAt: "2026-05-10T00:00:01.500Z",
    tickPath: "recording.jsonl",
    tickCount: 2,
    symbol: "DEMO",
    notes: metadata.notes,
    tags: metadata.tags,
  })
}

function waitForExit(session: Session, timeoutMs: number): Promise<{ exitCode: number, signal: number }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timed out waiting for replay picker exit")), timeoutMs)
    session.onExit((info) => {
      clearTimeout(timer)
      resolve(info)
    })
  })
}
