import { afterAll, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const ROOT = new URL("../..", import.meta.url).pathname
const tmpRoot = mkdtempSync(join(tmpdir(), "opentui-replay-cli-"))

afterAll(() => {
  rmSync(tmpRoot, { recursive: true, force: true })
})

describe("replay CLI guardrails", () => {
  test("rejects order-book sidecars before OpenTUI starts", async () => {
    const path = join(tmpRoot, "tape-DEMO.book.jsonl")
    writeFileSync(path, `{"ts":1,"bids":[],"asks":[]}\n`)

    const result = await runReplay(path)

    expect(result.exitCode).toBe(2)
    expect(result.stderr).toContain("order-book sidecar")
    expect(result.stderr).toContain("Use")
    expect(result.stdout).not.toContain("\x1b[?1049h")
    expect(result.stdout).not.toContain("q quit")
    expect(result.stdout).not.toContain("tape ·")
  }, 10_000)

  test("rejects timestamp-index sidecars before OpenTUI starts", async () => {
    const path = join(tmpRoot, "tape-DEMO.jsonl.tsidx")
    writeFileSync(path, "")

    const result = await runReplay(path)

    expect(result.exitCode).toBe(2)
    expect(result.stderr).toContain("timestamp-index sidecar")
    expect(result.stderr).toContain("Use the tick JSONL instead")
    expect(result.stdout).not.toContain("\x1b[?1049h")
    expect(result.stdout).not.toContain("q quit")
    expect(result.stdout).not.toContain("tape ·")
  }, 10_000)

  test("lists sidecar-only roots with actionable manifest/session guidance", async () => {
    const root = join(tmpRoot, "sidecar-list")
    mkdirSync(root, { recursive: true })
    writeFileSync(join(root, "recording.book.jsonl"), `{"ts":1,"bids":[],"asks":[]}\n`)

    const result = await runReplayList(root)

    expect(result.exitCode).toBe(2)
    expect(result.stderr).toContain("Found sidecar file recording.book.jsonl")
    expect(result.stderr).toContain("recording.tape.json")
    expect(result.stderr).toContain("session directory")
    expect(result.stdout).not.toContain("\x1b[?1049h")
  }, 10_000)
})

async function runReplay(path: string): Promise<{
  exitCode: number
  stdout: string
  stderr: string
}> {
  const proc = Bun.spawn(["bun", "demos/replay.ts", path], {
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
    env: cleanEnv(),
  })
  const timeout = setTimeout(() => proc.kill(), 5_000)
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  clearTimeout(timeout)
  return { exitCode, stdout, stderr }
}

async function runReplayList(recordingRoot: string): Promise<{
  exitCode: number
  stdout: string
  stderr: string
}> {
  const proc = Bun.spawn(["bun", "demos/replay.ts", "--list"], {
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...cleanEnv(), TAPE_SCREENSHOT_DIR: recordingRoot },
  })
  const timeout = setTimeout(() => proc.kill(), 5_000)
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
  return env
}
