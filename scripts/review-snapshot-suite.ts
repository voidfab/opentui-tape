import { mkdirSync } from "node:fs"
import { join } from "node:path"

const QUOTES = process.env["TAPE_REVIEW_QUOTES"]?.trim() ?? ""
const OUT_DIR = process.env["TAPE_REVIEW_SNAPSHOT_DIR"] ?? "screenshots/deribit-review"

if (QUOTES.length === 0) {
  throw new Error("TAPE_REVIEW_QUOTES is required; pass a theta/Deribit bootstrap fixture or quote file")
}

mkdirSync(OUT_DIR, { recursive: true })

const jobs: Array<{ readonly name: string, readonly script: string, readonly env: Record<string, string> }> = [
  {
    name: "source",
    script: "scripts/source-diagnostics-snapshot.ts",
    env: { TAPE_SOURCE_SNAPSHOT_DIR: join(OUT_DIR, "source") },
  },
  {
    name: "ivol",
    script: "scripts/ivol-raster-snapshots.ts",
    env: {
      TAPE_IVOL_QUOTES: QUOTES,
      TAPE_IVOL_SNAPSHOT_DIR: join(OUT_DIR, "ivol"),
      TAPE_IVOL_CAMERAS: process.env["TAPE_REVIEW_IVOL_CAMERAS"] ?? "balanced",
    },
  },
  {
    name: "options",
    script: "scripts/options-snapshot.ts",
    env: {
      TAPE_OPTIONS_QUOTES: QUOTES,
      TAPE_OPTIONS_SNAPSHOT_DIR: join(OUT_DIR, "options"),
    },
  },
]

for (const job of jobs) {
  console.log(`\n# ${job.name}`)
  // Keep this suite file-oriented: tape-sources owns live exchange access;
  // opentui-tape only consumes the already-written fixture artifact.
  const result = Bun.spawnSync({
    cmd: [process.execPath, job.script],
    env: { ...process.env, ...job.env },
    stdout: "inherit",
    stderr: "inherit",
  })
  if (result.exitCode !== 0) {
    throw new Error(`${job.name} snapshot failed with exit ${result.exitCode}`)
  }
}

console.log(`\nreview snapshots: ${OUT_DIR}`)
