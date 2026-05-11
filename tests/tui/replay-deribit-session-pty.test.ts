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
const tmpRoot = mkdtempSync(join(tmpdir(), "opentui-replay-deribit-"))
const sessions: Session[] = []

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close()
  }
})

afterAll(() => {
  rmSync(tmpRoot, { recursive: true, force: true })
})

describe("Deribit recording replay flow", () => {
  test("replays a packaged Deribit tick/book session directory", async () => {
    const paths = createDeribitRecordingSession(join(tmpRoot, "btc-perp-review"))
    const session = await launchTerminal({
      command: "bun",
      args: ["demos/replay.ts", paths.sessionDir, "--fast"],
      cwd: ROOT,
      cols: 160,
      rows: 34,
      waitForDataTimeout: 10_000,
      env: cleanEnv(),
    })
    sessions.push(session)

    await session.getByText("tape · REPLAY").expectVisible()
    await session.getByText("recording.tape.json").expectVisible()
    await session.getByText("books=stream:", { strict: false }).expectVisible()
    await session.getByText("BTC-PERPETUAL", { strict: false }).expectVisible()

    const snapshot = terminalSnapshot(session, { box: true })
    expect(snapshot).toContain("tape · REPLAY")
    expect(snapshot).toContain("books=stream:")

    const exitInfo = await requestQuitAndWait(session, 5_000)
    expect(exitInfo.exitCode).toBe(0)
  }, 15_000)

  test("rejects Deribit book/index sidecars before starting the TUI renderer", async () => {
    const paths = createDeribitRecordingSession(join(tmpRoot, "sidecar-guard"))

    const bookResult = await runReplayCli(paths.bookPath)
    expect(bookResult.exitCode).toBe(2)
    expect(bookResult.stdout).toBe("")
    expect(bookResult.stderr).toContain("is an order-book sidecar")
    expect(bookResult.stderr).toContain("recording.tape.json")

    const indexResult = await runReplayCli(paths.tsIndexPath)
    expect(indexResult.exitCode).toBe(2)
    expect(indexResult.stdout).toBe("")
    expect(indexResult.stderr).toContain("is a timestamp-index sidecar")
    expect(indexResult.stderr).toContain("recording.jsonl")
  }, 10_000)
})

function createDeribitRecordingSession(sessionDir: string): ReturnType<typeof recordingPathsForSessionDir> {
  const paths = recordingPathsForSessionDir(sessionDir)
  mkdirSync(paths.sessionDir, { recursive: true })
  writeFileSync(paths.tickPath, [
    JSON.stringify({ symbol: "BTC-PERPETUAL", ts: 1_000, price: 100_000, size: 1.2, side: "trade" }),
    JSON.stringify({ symbol: "BTC-PERPETUAL", ts: 1_250, price: 100_050, size: 0.4, side: "ask" }),
    JSON.stringify({ symbol: "BTC-PERPETUAL", ts: 1_500, price: 99_980, size: 0.8, side: "bid" }),
  ].join("\n") + "\n")
  writeFileSync(paths.bookPath, [
    bookLine(900, 100_025),
    bookLine(1_300, 100_060),
    bookLine(1_550, 100_000),
  ].join("\n") + "\n")
  writeFileSync(paths.tsIndexPath, "1000 0\n1250 80\n1500 160\n")
  writeRecordingManifest(paths.manifestPath, {
    createdAt: "2026-05-10T00:00:00.000Z",
    endedAt: "2026-05-10T00:00:01.500Z",
    tickPath: "recording.jsonl",
    bookPath: "recording.book.jsonl",
    tsIndexPath: "recording.jsonl.tsidx",
    tickCount: 3,
    bookCount: 3,
    symbol: "BTC-PERPETUAL",
    source: "deribit",
    instrumentId: "BTC-PERPETUAL",
    currency: "BTC",
    notes: "fixture Deribit package",
    tags: ["source:deribit", "instrument:BTC-PERPETUAL", "review"],
  })
  return paths
}

function bookLine(ts: number, mid: number): string {
  return JSON.stringify({
    symbol: "BTC-PERPETUAL",
    ts,
    asks: [
      { side: "ask", price: mid + 5, size: 1.5 },
      { side: "ask", price: mid + 10, size: 2.5 },
      { side: "ask", price: mid + 20, size: 3.5 },
    ],
    bids: [
      { side: "bid", price: mid - 5, size: 1.4 },
      { side: "bid", price: mid - 10, size: 2.4 },
      { side: "bid", price: mid - 20, size: 3.4 },
    ],
  })
}

async function runReplayCli(path: string): Promise<{ exitCode: number, stdout: string, stderr: string }> {
  const proc = Bun.spawn(["bun", "demos/replay.ts", path, "--fast"], {
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
    env: cleanEnv(),
  })
  const timeout = setTimeout(() => proc.kill(), 8_000)
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  clearTimeout(timeout)
  return { exitCode, stdout, stderr }
}

function cleanEnv(): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined || key === "FORCE_COLOR") continue
    env[key] = value
  }
  env.NO_COLOR = "1"
  env.TAPE_SCREENSHOT_DIR = tmpRoot
  return env
}

function waitForExit(session: Session, timeoutMs: number): Promise<{ exitCode: number, signal: number }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timed out waiting for replay exit")), timeoutMs)
    session.onExit((info) => {
      clearTimeout(timer)
      resolve(info)
    })
  })
}

async function requestQuitAndWait(session: Session, timeoutMs: number): Promise<{ exitCode: number, signal: number }> {
  const exit = waitForExit(session, timeoutMs)
  try {
    await session.type("q")
  } catch (err) {
    if (!(err instanceof Error) || !err.message.includes("PTY process has exited")) throw err
  }
  return exit
}
