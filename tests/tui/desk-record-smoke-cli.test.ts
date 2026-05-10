import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { RecordingManifest } from "../../demos/replay-files.ts"

const ROOT = new URL("../..", import.meta.url).pathname
const tmpRoot = mkdtempSync(join(tmpdir(), "opentui-desk-record-smoke-"))

afterAll(() => {
  rmSync(tmpRoot, { recursive: true, force: true })
})

describe("desk record smoke CLI", () => {
  test("records and exits without manual key input", async () => {
    const result = await runDeskRecordSmoke()

    expect(result.exitCode).toBe(0)
    expect(result.stderr).not.toContain("uncaughtException")
    expect(result.stderr).not.toContain("unhandledRejection")

    const manifest = readOnlyManifest()
    expect(manifest.endedAt).toBeString()
    expect(manifest.tickCount).toBeGreaterThan(0)
    expect(manifest.bookCount).toBeGreaterThan(0)
    expect(manifest.source).toBe("synthetic")
    expect(manifest.instrumentId).toBe("DEMO")
  }, 15_000)
})

async function runDeskRecordSmoke(): Promise<{ exitCode: number, stderr: string }> {
  const proc = Bun.spawn(["bun", "demos/desk.ts", "--record-smoke-ms=800"], {
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
    env: cleanEnv(),
  })
  const timeout = setTimeout(() => proc.kill(), 10_000)
  const [stderr, exitCode] = await Promise.all([
    new Response(proc.stderr).text(),
    proc.exited,
    new Response(proc.stdout).arrayBuffer(),
  ]).then(([stderr, exitCode]) => [stderr, exitCode] as const)
  clearTimeout(timeout)
  return { exitCode, stderr }
}

function readOnlyManifest(): RecordingManifest {
  const entries = readdirSync(tmpRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
  expect(entries).toHaveLength(1)
  return JSON.parse(readFileSync(join(tmpRoot, entries[0]!, "recording.tape.json"), "utf8")) as RecordingManifest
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
