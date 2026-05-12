import { describe, expect, test } from "bun:test"
import { readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import pkg from "../package.json" with { type: "json" }

const ROOT = new URL("..", import.meta.url).pathname

describe("README recording pipeline", () => {
  test("package scripts expose the synthetic demo recorder", () => {
    expect(pkg.scripts.record).toBe("bash recording/record-all.sh")
    expect(pkg.scripts["record:demo"]).toBe("vhs recording/demo.tape")
  })

  test("package scripts expose deterministic review snapshot helpers", () => {
    expect(pkg.scripts["snap:ivol"]).toBe("bun scripts/ivol-raster-snapshots.ts")
    expect(pkg.scripts["snap:options"]).toBe("bun scripts/options-snapshot.ts")
    expect(pkg.scripts["snap:source"]).toBe("bun scripts/source-diagnostics-snapshot.ts")
    expect(pkg.scripts["snap:review"]).toBe("bun scripts/review-snapshot-suite.ts")
  })

  test("demo tape records the default synthetic demo into docs media", () => {
    const tape = readFileSync(join(ROOT, "recording/demo.tape"), "utf8")

    expect(tape).toContain("Output docs/media/demo.gif")
    expect(tape).toContain('Type "bun run demo"')
    expect(tape).not.toContain("--source=deribit")
    expect(tape).not.toContain("DERIBIT_")
    expect(tape).toContain('Type "q"')
  })

  test("demo tape cycles through the chart modes before quitting", () => {
    const tape = readFileSync(join(ROOT, "recording/demo.tape"), "utf8")
    const modeKeyPresses = tape.match(/Type "m"/g) ?? []

    expect(modeKeyPresses.length).toBeGreaterThanOrEqual(6)
    expect(tape.indexOf('Type "m"')).toBeLessThan(tape.indexOf('Type "d"'))
  })

  test("record-all helper can target a single tape by stem", () => {
    const script = readFileSync(join(ROOT, "recording/record-all.sh"), "utf8")

    expect(script).toContain("recording/${stem}.tape")
    expect(script).toContain("vhs \"$tape\"")
    expect(script).toContain("mkdir -p docs/media")
  })

  test("fixture policy keeps generated review artefacts out of source control", () => {
    const gitignore = readFileSync(join(ROOT, ".gitignore"), "utf8")
    const policy = readFileSync(join(ROOT, "docs/fixture-policy.md"), "utf8")

    expect(gitignore).toContain("screenshots/*")
    expect(policy).toContain("Do not commit live Deribit fixture data by default")
    expect(policy).toContain("snap:ivol")
    expect(policy).toContain("snap:options")
    expect(policy).toContain("snap:source")
  })

  test("review snapshot suite wires the three review renderers", () => {
    const script = readFileSync(join(ROOT, "scripts/review-snapshot-suite.ts"), "utf8")

    expect(script).toContain("TAPE_REVIEW_QUOTES")
    expect(script).toContain("scripts/source-diagnostics-snapshot.ts")
    expect(script).toContain("scripts/ivol-raster-snapshots.ts")
    expect(script).toContain("scripts/options-snapshot.ts")
  })

  test("checked-in README demo GIF is present", () => {
    const size = statSync(join(ROOT, "docs/media/demo.gif")).size
    expect(size).toBeGreaterThan(100_000)
  })
})
