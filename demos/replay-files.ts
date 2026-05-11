import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync, type Dirent } from "node:fs"
import { basename, dirname, isAbsolute, join, resolve } from "node:path"
import type { OrderBookSnapshot } from "../src/index.ts"

export const RECORDING_MANIFEST_KIND = "opentui-tape-recording"
export const RECORDING_MANIFEST_VERSION = 1

export interface RecordingManifest {
  readonly kind: typeof RECORDING_MANIFEST_KIND
  readonly version: typeof RECORDING_MANIFEST_VERSION
  readonly createdAt: string
  readonly endedAt?: string
  readonly tickPath: string
  readonly bookPath?: string
  readonly tsIndexPath?: string
  readonly previewPath?: string
  readonly previewWidth?: number
  readonly previewHeight?: number
  readonly tickCount?: number
  readonly bookCount?: number
  readonly symbol?: string
  readonly source?: string
  readonly instrumentId?: string
  readonly currency?: string
  readonly notes?: string
  readonly tags?: readonly string[]
}

export interface ReplayTarget {
  readonly tickPath: string
  readonly manifestPath?: string
  readonly bookPath?: string
  readonly tsIndexPath?: string
  readonly previewPath?: string
}

export interface RecordingSessionPaths {
  readonly sessionDir: string
  readonly manifestPath: string
  readonly tickPath: string
  readonly bookPath: string
  readonly tsIndexPath: string
  readonly previewPath: string
}

export interface RecordingSessionInfo extends ReplayTarget {
  readonly sessionDir: string
  readonly manifestPath: string
  readonly createdAt: string
  readonly endedAt?: string
  readonly mtimeMs: number
  readonly previewWidth?: number
  readonly previewHeight?: number
  readonly tickCount?: number
  readonly bookCount?: number
  readonly symbol?: string
  readonly source?: string
  readonly instrumentId?: string
  readonly currency?: string
  readonly notes?: string
  readonly tags?: readonly string[]
}

export interface PackagedRecordingSession {
  readonly sessionDir: string
  readonly manifestPath: string
  readonly tickPath: string
  readonly bookPath?: string
  readonly tsIndexPath?: string
  readonly previewPath?: string
}

export interface PackageFlatRecordingOptions {
  readonly sessionDir?: string
  readonly outputDir?: string
  readonly overwrite?: boolean
  readonly move?: boolean
  readonly notes?: string
  readonly tags?: readonly string[]
}

export interface RecordingReviewMetadata {
  readonly notes?: string
  readonly tags?: readonly string[]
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

export function recordingPathsForSessionDir(sessionDir: string): RecordingSessionPaths {
  const tickPath = join(sessionDir, "recording.jsonl")
  return {
    sessionDir,
    manifestPath: join(sessionDir, "recording.tape.json"),
    tickPath,
    bookPath: bookPathForTickPath(tickPath),
    tsIndexPath: tsIndexPathForTickPath(tickPath),
    previewPath: join(sessionDir, "preview.png"),
  }
}

export function findLatestRecordingSession(rootDir: string): string | null {
  return listRecordingSessions(rootDir)[0]?.sessionDir ?? null
}

export function listRecordingSessions(rootDir: string): RecordingSessionInfo[] {
  const rootSession = recordingSessionInfo(rootDir)
  if (rootSession !== null) return [rootSession]

  const sessions: RecordingSessionInfo[] = []
  let entries: Dirent[]
  try {
    entries = readdirSync(rootDir, { withFileTypes: true })
  } catch {
    return sessions
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const path = join(rootDir, entry.name)
    const session = recordingSessionInfo(path)
    if (session !== null) sessions.push(session)
  }

  sessions.sort((a, b) => b.mtimeMs - a.mtimeMs || b.sessionDir.localeCompare(a.sessionDir))
  return sessions
}

export function formatNoRecordingSessionsMessage(rootDir: string): string {
  const hint = replayDirectoryHint(rootDir)
  return `replay: no recording sessions found under ${rootDir}\n` +
    `       ${hint ?? "Record one from desk.ts with c, or pass a session directory / manifest / tick JSONL path."}\n`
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

export function recordingReviewMetadataFromEnv(
  env: Record<string, string | undefined> = process.env,
): RecordingReviewMetadata {
  const notes = env["TAPE_RECORD_NOTE"]?.trim()
  const tags = normalizeTags((env["TAPE_RECORD_TAGS"] ?? "").split(","))
  return {
    ...(notes !== undefined && notes.length > 0 ? { notes } : {}),
    ...(tags.length > 0 ? { tags } : {}),
  }
}

export function packageFlatRecordingSession(
  path: string,
  options: PackageFlatRecordingOptions = {},
): PackagedRecordingSession {
  if (isDirectory(path)) {
    throw new ReplayInputError(`pack: ${path} is already a directory. Use --list or --latest to inspect sessions.`)
  }

  const source = resolveReplayTarget(path)
  if (!existsSync(source.tickPath)) {
    throw new ReplayInputError(`pack: tick JSONL not found: ${source.tickPath}`)
  }

  const sessionDir = options.sessionDir ??
    (options.outputDir === undefined
      ? defaultSessionDirForPath(path)
      : join(options.outputDir, defaultSessionNameForPath(path)))
  const paths = recordingPathsForSessionDir(sessionDir)
  if (existsSync(paths.sessionDir) && options.overwrite !== true) {
    throw new ReplayInputError(
      `pack: session already exists: ${paths.sessionDir}\n` +
      "      Pass --force to overwrite packaged recording files.",
    )
  }

  mkdirSync(paths.sessionDir, { recursive: true })
  copyFileSync(source.tickPath, paths.tickPath)

  const hasBook = source.bookPath !== undefined && existsSync(source.bookPath)
  const hasIndex = source.tsIndexPath !== undefined && existsSync(source.tsIndexPath)
  const hasPreview = source.previewPath !== undefined && existsSync(source.previewPath)
  if (hasBook) copyFileSync(source.bookPath!, paths.bookPath)
  if (hasIndex) copyFileSync(source.tsIndexPath!, paths.tsIndexPath)
  if (hasPreview) copyFileSync(source.previewPath!, paths.previewPath)

  const oldManifest = source.manifestPath === undefined ? null : safeReadRecordingManifest(source.manifestPath)
  const notes = options.notes ?? oldManifest?.notes
  const tags = options.tags ?? oldManifest?.tags
  const normalizedTags = tags === undefined ? [] : normalizeTags(tags)
  const sourcePreviewDims = hasPreview ? pngDimensions(source.previewPath!) : null
  const previewWidth = oldManifest?.previewWidth ?? sourcePreviewDims?.width
  const previewHeight = oldManifest?.previewHeight ?? sourcePreviewDims?.height
  writeRecordingManifest(paths.manifestPath, {
    createdAt: oldManifest?.createdAt ?? new Date().toISOString(),
    ...(oldManifest?.endedAt !== undefined ? { endedAt: oldManifest.endedAt } : {}),
    tickPath: "recording.jsonl",
    ...(hasBook ? { bookPath: "recording.book.jsonl" } : {}),
    ...(hasIndex ? { tsIndexPath: "recording.jsonl.tsidx" } : {}),
    ...(hasPreview ? { previewPath: "preview.png" } : {}),
    ...(previewWidth !== undefined ? { previewWidth } : {}),
    ...(previewHeight !== undefined ? { previewHeight } : {}),
    ...(oldManifest?.tickCount !== undefined ? { tickCount: oldManifest.tickCount } : {}),
    ...(oldManifest?.bookCount !== undefined ? { bookCount: oldManifest.bookCount } : {}),
    ...(oldManifest?.symbol !== undefined ? { symbol: oldManifest.symbol } : {}),
    ...(oldManifest?.source !== undefined ? { source: oldManifest.source } : {}),
    ...(oldManifest?.instrumentId !== undefined ? { instrumentId: oldManifest.instrumentId } : {}),
    ...(oldManifest?.currency !== undefined ? { currency: oldManifest.currency } : {}),
    ...(notes !== undefined && notes.trim().length > 0 ? { notes: notes.trim() } : {}),
    ...(normalizedTags.length > 0 ? { tags: normalizedTags } : {}),
  })

  if (options.move === true) {
    unlinkIfDistinct(source.tickPath, paths.tickPath)
    if (hasBook) unlinkIfDistinct(source.bookPath!, paths.bookPath)
    if (hasIndex) unlinkIfDistinct(source.tsIndexPath!, paths.tsIndexPath)
    if (hasPreview) unlinkIfDistinct(source.previewPath!, paths.previewPath)
    if (source.manifestPath !== undefined) unlinkIfDistinct(source.manifestPath, paths.manifestPath)
  }

  return {
    sessionDir: paths.sessionDir,
    manifestPath: paths.manifestPath,
    tickPath: paths.tickPath,
    ...(hasBook ? { bookPath: paths.bookPath } : {}),
    ...(hasIndex ? { tsIndexPath: paths.tsIndexPath } : {}),
    ...(hasPreview ? { previewPath: paths.previewPath } : {}),
  }
}

function unlinkIfDistinct(sourcePath: string, packagedPath: string): void {
  if (resolve(sourcePath) === resolve(packagedPath)) return
  try { unlinkSync(sourcePath) } catch { /* ignore missing sidecars */ }
}

export function resolveReplayTarget(path: string): ReplayTarget {
  if (isDirectory(path)) {
    const manifestPath = recordingPathsForSessionDir(path).manifestPath
    if (!existsSync(manifestPath)) {
      throw new ReplayInputError(
        `replay: ${path} is a directory, but it does not contain recording.tape.json.\n` +
        `       Use a recording session directory, .tape.json manifest, or tick JSONL tape.`,
      )
    }
    return readReplayManifest(manifestPath)
  }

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

export function validateReplayBookSnapshots(snapshots: ReadonlyArray<unknown>, path: string): void {
  for (let i = 0; i < snapshots.length; i++) {
    const snapshot = snapshots[i]
    if (!isReplayBookSnapshot(snapshot)) {
      throw new ReplayInputError(
        `replay: ${path} does not look like order-book JSONL.\n` +
        `       Record ${i + 1} must have ts:number plus asks[] and bids[] depth levels.`,
      )
    }
  }
}

function readReplayManifest(path: string): ReplayTarget {
  const parsed = readRecordingManifest(path)
  return {
    tickPath: resolveManifestPath(path, parsed.tickPath),
    manifestPath: path,
    ...(parsed.bookPath !== undefined ? { bookPath: resolveManifestPath(path, parsed.bookPath) } : {}),
    ...(parsed.tsIndexPath !== undefined ? { tsIndexPath: resolveManifestPath(path, parsed.tsIndexPath) } : {}),
    ...(parsed.previewPath !== undefined ? { previewPath: resolveManifestPath(path, parsed.previewPath) } : {}),
  }
}

function readRecordingManifest(path: string): RecordingManifest {
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"))
  } catch (err) {
    throw new ReplayInputError(`replay: could not read manifest ${path}: ${String(err)}`)
  }

  if (!isRecordingManifest(parsed)) {
    throw new ReplayInputError(`replay: ${path} is not an opentui-tape recording manifest`)
  }

  return parsed
}

function safeReadRecordingManifest(path: string): RecordingManifest | null {
  try {
    return readRecordingManifest(path)
  } catch {
    return null
  }
}

function defaultSessionDirForPath(path: string): string {
  return join(dirname(tickPathForDefaultSession(path)), defaultSessionNameForPath(path))
}

function defaultSessionNameForPath(path: string): string {
  const file = basename(tickPathForDefaultSession(path))
  return file.endsWith(".jsonl") ? file.slice(0, -".jsonl".length) : file
}

function tickPathForDefaultSession(path: string): string {
  const tickPath = path.endsWith(".tape.json")
    ? path.slice(0, -".tape.json".length) + ".jsonl"
    : path
  return tickPath
}

function recordingSessionInfo(sessionDir: string): RecordingSessionInfo | null {
  const manifestPath = recordingPathsForSessionDir(sessionDir).manifestPath
  if (!existsSync(manifestPath)) return null

  let manifest: RecordingManifest
  try {
    manifest = readRecordingManifest(manifestPath)
  } catch {
    return null
  }

  const target = readReplayManifest(manifestPath)
  const previewDims = target.previewPath === undefined ? null : pngDimensions(target.previewPath)
  const manifestPreviewDims =
    manifest.previewWidth !== undefined && manifest.previewHeight !== undefined
      ? { width: manifest.previewWidth, height: manifest.previewHeight }
      : null
  const effectivePreviewDims = manifestPreviewDims ?? previewDims
  return {
    sessionDir,
    manifestPath,
    tickPath: target.tickPath,
    createdAt: manifest.createdAt,
    mtimeMs: mtimeFor(manifestPath) ?? mtimeFor(sessionDir) ?? 0,
    ...(target.bookPath !== undefined ? { bookPath: target.bookPath } : {}),
    ...(target.tsIndexPath !== undefined ? { tsIndexPath: target.tsIndexPath } : {}),
    ...(target.previewPath !== undefined ? { previewPath: target.previewPath } : {}),
    ...(effectivePreviewDims !== null ? { previewWidth: effectivePreviewDims.width, previewHeight: effectivePreviewDims.height } : {}),
    ...(manifest.endedAt !== undefined ? { endedAt: manifest.endedAt } : {}),
    ...(manifest.tickCount !== undefined ? { tickCount: manifest.tickCount } : {}),
    ...(manifest.bookCount !== undefined ? { bookCount: manifest.bookCount } : {}),
    ...(manifest.symbol !== undefined ? { symbol: manifest.symbol } : {}),
    ...(manifest.source !== undefined ? { source: manifest.source } : {}),
    ...(manifest.instrumentId !== undefined ? { instrumentId: manifest.instrumentId } : {}),
    ...(manifest.currency !== undefined ? { currency: manifest.currency } : {}),
    ...(manifest.notes !== undefined ? { notes: manifest.notes } : {}),
    ...(manifest.tags !== undefined ? { tags: manifest.tags } : {}),
  }
}

function pngDimensions(path: string): { width: number, height: number } | null {
  let bytes: Buffer
  try {
    bytes = readFileSync(path)
  } catch {
    return null
  }
  if (bytes.length < 24) return null
  if (
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4E ||
    bytes[3] !== 0x47 ||
    bytes[4] !== 0x0D ||
    bytes[5] !== 0x0A ||
    bytes[6] !== 0x1A ||
    bytes[7] !== 0x0A
  ) return null
  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)
  return width > 0 && height > 0 ? { width, height } : null
}

function resolveManifestPath(manifestPath: string, value: string): string {
  if (isAbsolute(value)) return value
  if (existsSync(value)) return value
  return join(dirname(manifestPath), value)
}

function siblingIfPresent(path: string): string | undefined {
  return existsSync(path) ? path : undefined
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

function replayDirectoryHint(rootDir: string): string | null {
  let entries: Dirent[]
  try {
    entries = readdirSync(rootDir, { withFileTypes: true })
  } catch {
    return null
  }

  const names = entries.map(entry => entry.name)
  if (names.includes("recording.jsonl") && !names.includes("recording.tape.json")) {
    return "Found recording.jsonl without recording.tape.json; pass the tick JSONL directly or finalize/package the session directory."
  }

  const sidecars = names.filter(name => name.endsWith(".book.jsonl") || name.endsWith(".jsonl.tsidx"))
  if (sidecars.length > 0) {
    const example = sidecars[0]!
    return `Found sidecar file ${example}; pass recording.tape.json, the session directory, or the main tick JSONL instead.`
  }

  if (names.some(name => name.endsWith(".jsonl")) || names.some(name => name.endsWith(".tape.json"))) {
    return "Found loose replay files; pass a specific tick JSONL or .tape.json path, or package them into a session directory."
  }

  return null
}

function mtimeFor(path: string): number | null {
  try {
    return statSync(path).mtimeMs
  } catch {
    return null
  }
}

function isRecordingManifest(value: unknown): value is RecordingManifest {
  if (typeof value !== "object" || value === null) return false
  const m = value as Partial<RecordingManifest>
  return m.kind === RECORDING_MANIFEST_KIND &&
    m.version === RECORDING_MANIFEST_VERSION &&
    typeof m.createdAt === "string" &&
    (m.endedAt === undefined || typeof m.endedAt === "string") &&
    typeof m.tickPath === "string" &&
    (m.bookPath === undefined || typeof m.bookPath === "string") &&
    (m.tsIndexPath === undefined || typeof m.tsIndexPath === "string") &&
    (m.previewPath === undefined || typeof m.previewPath === "string") &&
    (m.previewWidth === undefined || isPositiveInteger(m.previewWidth)) &&
    (m.previewHeight === undefined || isPositiveInteger(m.previewHeight)) &&
    (m.tickCount === undefined || isNonNegativeInteger(m.tickCount)) &&
    (m.bookCount === undefined || isNonNegativeInteger(m.bookCount)) &&
    (m.symbol === undefined || typeof m.symbol === "string") &&
    (m.source === undefined || typeof m.source === "string") &&
    (m.instrumentId === undefined || typeof m.instrumentId === "string") &&
    (m.currency === undefined || typeof m.currency === "string") &&
    (m.notes === undefined || typeof m.notes === "string") &&
    (m.tags === undefined || (Array.isArray(m.tags) && m.tags.every(tag => typeof tag === "string")))
}

function normalizeTags(tags: readonly string[]): string[] {
  const out: string[] = []
  for (const rawTag of tags) {
    const tag = rawTag.trim()
    if (tag.length === 0 || out.includes(tag)) continue
    out.push(tag)
  }
  return out
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0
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

function isReplayBookSnapshot(value: unknown): value is OrderBookSnapshot {
  if (typeof value !== "object" || value === null) return false
  const snapshot = value as {
    ts?: unknown
    symbol?: unknown
    asks?: unknown
    bids?: unknown
  }
  return typeof snapshot.ts === "number" &&
    Number.isFinite(snapshot.ts) &&
    (snapshot.symbol === undefined || typeof snapshot.symbol === "string") &&
    Array.isArray(snapshot.asks) &&
    Array.isArray(snapshot.bids) &&
    snapshot.asks.every(level => isDepthLevel(level, "ask")) &&
    snapshot.bids.every(level => isDepthLevel(level, "bid"))
}

function isDepthLevel(value: unknown, side: "ask" | "bid"): boolean {
  if (typeof value !== "object" || value === null) return false
  const level = value as { price?: unknown, size?: unknown, side?: unknown }
  return typeof level.price === "number" &&
    Number.isFinite(level.price) &&
    typeof level.size === "number" &&
    Number.isFinite(level.size) &&
    level.size > 0 &&
    level.side === side
}
