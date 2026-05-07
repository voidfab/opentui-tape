import { existsSync, readFileSync, writeFileSync } from "node:fs"

export const RECORDING_MANIFEST_KIND = "opentui-tape-recording"
export const RECORDING_MANIFEST_VERSION = 1

export interface RecordingManifest {
  readonly kind: typeof RECORDING_MANIFEST_KIND
  readonly version: typeof RECORDING_MANIFEST_VERSION
  readonly createdAt: string
  readonly tickPath: string
  readonly bookPath?: string
  readonly tsIndexPath?: string
  readonly symbol?: string
}

export interface ReplayTarget {
  readonly tickPath: string
  readonly manifestPath?: string
  readonly bookPath?: string
  readonly tsIndexPath?: string
}

export class ReplayInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ReplayInputError"
  }
}

export function manifestPathForTickPath(tickPath: string): string {
  return tickPath.endsWith(".jsonl")
    ? tickPath.slice(0, -".jsonl".length) + ".tape.json"
    : `${tickPath}.tape.json`
}

export function bookPathForTickPath(tickPath: string): string {
  return tickPath.endsWith(".jsonl")
    ? tickPath.slice(0, -".jsonl".length) + ".book.jsonl"
    : `${tickPath}.book.jsonl`
}

export function tsIndexPathForTickPath(tickPath: string): string {
  return `${tickPath}.tsidx`
}

export function writeRecordingManifest(
  path: string,
  manifest: Omit<RecordingManifest, "kind" | "version">,
): void {
  writeFileSync(path, JSON.stringify({
    kind: RECORDING_MANIFEST_KIND,
    version: RECORDING_MANIFEST_VERSION,
    ...manifest,
  }, null, 2) + "\n")
}

export function resolveReplayTarget(path: string): ReplayTarget {
  if (path.endsWith(".jsonl.tsidx")) {
    const tickPath = path.slice(0, -".tsidx".length)
    throw new ReplayInputError(
      `replay: ${path} is a timestamp-index sidecar, not a replay tape.\n` +
      `       Use the tick JSONL instead: ${tickPath}`,
    )
  }

  if (path.endsWith(".book.jsonl")) {
    const tickPath = path.slice(0, -".book.jsonl".length) + ".jsonl"
    const manifestPath = manifestPathForTickPath(tickPath)
    throw new ReplayInputError(
      `replay: ${path} is an order-book sidecar, not a tick tape.\n` +
      `       Use ${existsSync(manifestPath) ? "the manifest" : "the tick JSONL"}: ` +
      `${existsSync(manifestPath) ? manifestPath : tickPath}`,
    )
  }

  if (path.endsWith(".tape.json")) {
    return readReplayManifest(path)
  }

  const bookPath = siblingIfPresent(bookPathForTickPath(path))
  const tsIndexPath = siblingIfPresent(tsIndexPathForTickPath(path))
  return {
    tickPath: path,
    ...(bookPath !== undefined ? { bookPath } : {}),
    ...(tsIndexPath !== undefined ? { tsIndexPath } : {}),
  }
}

export function validateReplayTicks(ticks: ReadonlyArray<unknown>, path: string): void {
  for (let i = 0; i < ticks.length; i++) {
    const tick = ticks[i]
    if (!isReplayTick(tick)) {
      throw new ReplayInputError(
        `replay: ${path} does not look like tick JSONL.\n` +
        `       Record ${i + 1} must have symbol:string, ts:number, and price:number.\n` +
        `       If this is a sidecar file, use the .tape.json manifest or the main .jsonl tape.`,
      )
    }
  }
}

function readReplayManifest(path: string): ReplayTarget {
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"))
  } catch (err) {
    throw new ReplayInputError(`replay: could not read manifest ${path}: ${String(err)}`)
  }

  if (!isRecordingManifest(parsed)) {
    throw new ReplayInputError(`replay: ${path} is not an opentui-tape recording manifest`)
  }

  return {
    tickPath: parsed.tickPath,
    manifestPath: path,
    ...(parsed.bookPath !== undefined ? { bookPath: parsed.bookPath } : {}),
    ...(parsed.tsIndexPath !== undefined ? { tsIndexPath: parsed.tsIndexPath } : {}),
  }
}

function siblingIfPresent(path: string): string | undefined {
  return existsSync(path) ? path : undefined
}

function isRecordingManifest(value: unknown): value is RecordingManifest {
  if (typeof value !== "object" || value === null) return false
  const m = value as Partial<RecordingManifest>
  return m.kind === RECORDING_MANIFEST_KIND &&
    m.version === RECORDING_MANIFEST_VERSION &&
    typeof m.createdAt === "string" &&
    typeof m.tickPath === "string" &&
    (m.bookPath === undefined || typeof m.bookPath === "string") &&
    (m.tsIndexPath === undefined || typeof m.tsIndexPath === "string") &&
    (m.symbol === undefined || typeof m.symbol === "string")
}

function isReplayTick(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false
  const tick = value as { symbol?: unknown, ts?: unknown, price?: unknown, size?: unknown, side?: unknown }
  return typeof tick.symbol === "string" &&
    typeof tick.ts === "number" &&
    Number.isFinite(tick.ts) &&
    typeof tick.price === "number" &&
    Number.isFinite(tick.price) &&
    (tick.size === undefined || (typeof tick.size === "number" && Number.isFinite(tick.size))) &&
    (tick.side === undefined || tick.side === "bid" || tick.side === "ask" || tick.side === "trade")
}
