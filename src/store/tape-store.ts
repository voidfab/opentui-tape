import { appendFile, rename, writeFile, stat, mkdir, open as openFile, unlink } from "node:fs/promises"
import { existsSync } from "node:fs"
import { dirname } from "node:path"
import type { FileHandle } from "node:fs/promises"
import type { Tick } from "../types.ts"
import { encodeTicksJsonl, readTicksJsonl } from "../replay/jsonl.ts"

/**
 * Configuration for opening a `TapeStore`. All fields are optional; the
 * defaults are tuned for a single-process producer recording a few-kHz
 * tick stream into a local file.
 */
export interface TapeStoreOptions {
  /**
   * Maximum number of ticks to retain on disk. Trim is NOT continuous —
   * it runs on `close()` and on explicit `trim()` calls. v0 deliberately
   * keeps the hot path append-only; trimming requires a full rewrite,
   * so frequent trim during high-rate ingest costs more than it saves.
   */
  readonly maxCount?: number
  /**
   * Auto-flush cadence in milliseconds. Buffered writes are flushed at
   * least this often even if the buffer hasn't filled. Default 250 ms.
   * Set to 0 to disable timed flushing entirely (callers must drive
   * flushes manually via `flush()` or by hitting `flushThreshold`).
   */
  readonly flushIntervalMs?: number
  /**
   * Buffered-tick count that forces an immediate flush. Default 1 000.
   * Tune up for higher throughput at the cost of larger crash windows.
   */
  readonly flushThreshold?: number
  /**
   * If true, create parent directories on open. Default true. Set to
   * false to fail fast on a typo'd path.
   */
  readonly createDirs?: boolean
  /**
   * Acquire an exclusive sidecar lock while the store is open. Default
   * true. Set false only when an external coordinator already guarantees
   * single-writer access.
   */
  readonly lock?: boolean
  /** Optional lockfile path. Defaults to `${path}.lock`. */
  readonly lockPath?: string
  /**
   * Optional stale-lock recovery threshold in milliseconds. When set,
   * `open()` may remove an existing lockfile whose mtime is older than
   * this age before retrying acquisition. Default disabled.
   */
  readonly lockStaleMs?: number
  /**
   * Maintain a sidecar timestamp index for seek-backed `iter({ fromTs })`.
   * Default true. Set false for fixtures where the extra sidecar is not
   * useful.
   */
  readonly tsIndex?: boolean
  /** Optional timestamp-index path. Defaults to `${path}.tsidx`. */
  readonly tsIndexPath?: string
}

export interface TapeStoreTsIndexEntry {
  readonly ts: number
  readonly offset: number
}

/**
 * Append-only durable tape store backed by a JSONL file.
 *
 * Designed as the persistence layer for `opentui-tape`-driven recording
 * sessions: open the store, push every incoming tick, close on shutdown,
 * replay later through `iter()` (or `loadTicksJsonl(path)` for the
 * eager case).
 *
 * Concurrency model — one writer per tape. `open()` acquires a sidecar
 * lockfile by default; a second writer pointed at the same path fails
 * fast instead of interleaving JSONL writes. Multiple readers are fine
 * (they just open the file fresh on each `iter`); a reader and a
 * concurrently-writing producer is also fine because writes are
 * append-only and JSONL line-boundaries are sync points.
 *
 * Crash semantics: writes are buffered up to `flushThreshold` ticks (or
 * `flushIntervalMs` time) before hitting the disk via `fs.appendFile`.
 * A crash between flushes loses the buffered window. Callers that need
 * stricter durability should set `flushThreshold = 1` (every write
 * flushes) at a substantial throughput cost, or `flushIntervalMs = 0`
 * combined with explicit `await store.flush()` after each tick.
 */
export class TapeStore {
  private readonly path: string
  private readonly lockPath: string | null
  private readonly lockHandle: FileHandle | null
  private readonly tsIndexPath: string | null
  private readonly maxCount: number | undefined
  private readonly flushIntervalMs: number
  private readonly flushThreshold: number

  private buffer: Tick[]
  private timer: ReturnType<typeof setTimeout> | null
  private inflight: Promise<void> | null
  private closed: boolean

  private constructor(path: string, options: TapeStoreOptions, lock: AcquiredLock | null) {
    this.path = path
    this.lockPath = lock?.path ?? null
    this.lockHandle = lock?.handle ?? null
    this.tsIndexPath = options.tsIndex === false ? null : options.tsIndexPath ?? `${path}.tsidx`
    this.maxCount = options.maxCount
    this.flushIntervalMs = options.flushIntervalMs ?? 250
    this.flushThreshold = Math.max(1, options.flushThreshold ?? 1000)
    this.buffer = []
    this.timer = null
    this.inflight = null
    this.closed = false
  }

  /**
   * Open or create a store at `path`. The file is touched on open so
   * subsequent `iter()` / `count()` calls work even before the first
   * write. Parent directories are created by default.
   */
  static async open(path: string, options: TapeStoreOptions = {}): Promise<TapeStore> {
    if ((options.createDirs ?? true) && !existsSync(dirname(path))) {
      await mkdir(dirname(path), { recursive: true })
    }
    const lock = options.lock === false
      ? null
      : await acquireLock(options.lockPath ?? `${path}.lock`, path, options.lockStaleMs)
    try {
      if (!existsSync(path)) {
        await writeFile(path, "")
      }
      if (options.tsIndex !== false && !existsSync(options.tsIndexPath ?? `${path}.tsidx`)) {
        await writeFile(options.tsIndexPath ?? `${path}.tsidx`, "")
      }
      return new TapeStore(path, options, lock)
    } catch (err) {
      await releaseLock(lock)
      throw err
    }
  }

  /** The on-disk path. Read-only. */
  getPath(): string {
    return this.path
  }

  /** The timestamp-index sidecar path, or null when disabled. */
  getTsIndexPath(): string | null {
    return this.tsIndexPath
  }

  /**
   * Append a single tick to the in-memory buffer. Triggers a flush when
   * the buffer reaches `flushThreshold` or schedules one for
   * `flushIntervalMs` from now. Returns immediately — the tick is not
   * yet on disk. Await `flush()` if you need durability.
   */
  write(tick: Tick): void {
    this.assertOpen()
    this.buffer.push(tick)
    if (this.buffer.length >= this.flushThreshold) {
      void this.flush()
    } else {
      this.scheduleFlush()
    }
  }

  /**
   * Append many ticks. Equivalent to a `write` loop but slightly cheaper
   * (one schedule check at the end). The buffer is still subject to
   * `flushThreshold` mid-iteration.
   */
  writeMany(ticks: Iterable<Tick>): void {
    this.assertOpen()
    for (const tick of ticks) {
      this.buffer.push(tick)
      if (this.buffer.length >= this.flushThreshold) {
        void this.flush()
      }
    }
    if (this.buffer.length > 0) this.scheduleFlush()
  }

  /**
   * Force a flush. Resolves once the current buffer is on disk.
   * Coalesces with any in-flight flush — concurrent callers all see
   * the same write through to completion without duplicating it.
   */
  async flush(): Promise<void> {
    for (;;) {
      if (this.inflight) {
        // Wait for whichever flush currently owns the file append, then
        // loop: another waiter may have started the next append before
        // this caller resumed.
        await this.inflight
        continue
      }
      if (this.buffer.length === 0) return
      if (this.timer !== null) {
        clearTimeout(this.timer)
        this.timer = null
      }

      const pending = this.buffer
      this.buffer = []

      this.inflight = (async () => {
        try {
          const baseOffset = await currentFileSize(this.path)
          const data = encodeTicksJsonl(pending)
          const indexData = this.tsIndexPath === null ? "" : encodeTsIndexJsonl(pending, baseOffset)
          try {
            await appendFile(this.path, data)
          } catch (err) {
            // Restore the buffered ticks so callers can retry. Order is
            // preserved: failed batch goes back at the front, ahead of
            // anything written during our await.
            this.buffer = pending.concat(this.buffer)
            throw err
          }
          await appendIndexBestEffort(this.tsIndexPath, indexData)
        } finally {
          this.inflight = null
        }
      })()
      await this.inflight
    }
  }

  /**
   * Rebuild the sidecar timestamp index from the current on-disk tape.
   * Usually automatic on flush/trim; exposed for recovery after deleting
   * a sidecar or importing a legacy JSONL fixture.
   */
  async rebuildTsIndex(): Promise<{ entries: number, path: string | null }> {
    this.assertOpen()
    if (this.tsIndexPath === null) return { entries: 0, path: null }
    await this.flush()

    const { entries, data } = await buildTsIndexFromFile(this.path)
    await writeFile(this.tsIndexPath, data)
    return { entries, path: this.tsIndexPath }
  }

  /**
   * Rewrites the timestamp-index sidecar from the canonical JSONL tape.
   * Useful after importer bugs, interrupted appends, or manual edits leave
   * duplicate/invalid/stale index rows behind.
   */
  async compactTsIndex(): Promise<{ entries: number, path: string | null, bytesBefore: number, bytesAfter: number }> {
    this.assertOpen()
    if (this.tsIndexPath === null) return { entries: 0, path: null, bytesBefore: 0, bytesAfter: 0 }
    await this.flush()

    const bytesBefore = await currentFileSize(this.tsIndexPath)
    const { entries, data } = await buildTsIndexFromFile(this.path)
    await writeFile(this.tsIndexPath, data)
    return {
      entries,
      path: this.tsIndexPath,
      bytesBefore,
      bytesAfter: Buffer.byteLength(data),
    }
  }

  /**
   * Trim the on-disk file to the last `maxCount` ticks. If `maxCount`
   * is omitted, falls back to the value passed to `open()`. Atomic-ish:
   * writes a temp file, then renames. A crash mid-trim leaves the
   * original file intact (rename is atomic on most filesystems).
   */
  async trim(maxCount?: number): Promise<{ kept: number, dropped: number }> {
    this.assertOpen()
    const cap = maxCount ?? this.maxCount
    if (cap === undefined || cap < 0) return { kept: 0, dropped: 0 }
    await this.flush()

    const all: Tick[] = []
    for await (const tick of readTicksJsonl(this.path)) all.push(tick)
    if (all.length <= cap) return { kept: all.length, dropped: 0 }

    const kept = all.slice(all.length - cap)
    const dropped = all.length - kept.length
    const tmp = `${this.path}.trim.${process.pid}.tmp`
    await writeFile(tmp, encodeTicksJsonl(kept))
    await rename(tmp, this.path)
    await this.rebuildTsIndex()
    return { kept: kept.length, dropped }
  }

  /**
   * Flush, cancel any pending timer, and mark the store closed. Further
   * writes throw. Idempotent: calling close twice is a no-op.
   */
  async close(): Promise<void> {
    if (this.closed) return
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    await this.flush()
    if (this.maxCount !== undefined) await this.trim()
    await releaseLock(this.lockPath === null || this.lockHandle === null
      ? null
      : { path: this.lockPath, handle: this.lockHandle })
    this.closed = true
  }

  /** Total tick count on disk + currently-buffered. */
  async count(): Promise<number> {
    this.assertOpen()
    await this.awaitInflight()
    let n = this.buffer.length
    for await (const _ of readTicksJsonl(this.path)) n++
    return n
  }

  /**
   * Async iterator over every tick on disk plus anything currently
   * buffered. Buffered ticks are yielded last — they're newest, and
   * the contract is "ordered by ts ascending given a single producer".
   *
   * Optional `fromTs` / `toTs` filter inclusively by `tick.ts`. Filter
   * is evaluated per-tick so it doesn't accelerate reads — for huge
   * files, future versions can index by ts to skip ahead.
   */
  async *iter(opts: { fromTs?: number, toTs?: number } = {}): AsyncGenerator<Tick, void, undefined> {
    this.assertOpen()
    await this.awaitInflight()
    const { fromTs, toTs } = opts
    const offset = await this.seekOffset(fromTs)
    for await (const tick of readTicksJsonl(this.path, { offset })) {
      if (fromTs !== undefined && tick.ts < fromTs) continue
      if (toTs   !== undefined && tick.ts > toTs)   continue
      yield tick
    }
    for (const tick of this.buffer) {
      if (fromTs !== undefined && tick.ts < fromTs) continue
      if (toTs   !== undefined && tick.ts > toTs)   continue
      yield tick
    }
  }

  /** Bytes occupied on disk (excludes buffered ticks). */
  async fileSize(): Promise<number> {
    this.assertOpen()
    try {
      const s = await stat(this.path)
      return s.size
    } catch {
      return 0
    }
  }

  private async seekOffset(fromTs: number | undefined): Promise<number> {
    if (fromTs === undefined || this.tsIndexPath === null || !Number.isFinite(fromTs)) return 0
    const entries = await readTsIndex(this.tsIndexPath)
    if (entries.length === 0) return 0
    return offsetForTs(entries, fromTs)
  }

  private scheduleFlush(): void {
    if (this.timer !== null) return
    if (this.flushIntervalMs <= 0) return
    this.timer = setTimeout(() => {
      this.timer = null
      void this.flush()
    }, this.flushIntervalMs)
    // Don't keep the event loop alive solely for the flush timer —
    // otherwise a long-running script that's done writing would hang.
    if (typeof (this.timer as { unref?: () => void }).unref === "function") {
      (this.timer as { unref: () => void }).unref()
    }
  }

  private assertOpen(): void {
    if (this.closed) throw new Error(`TapeStore at ${this.path} is closed`)
  }

  private async awaitInflight(): Promise<void> {
    while (this.inflight !== null) await this.inflight
  }
}

interface AcquiredLock {
  readonly path: string
  readonly handle: FileHandle
}

async function acquireLock(lockPath: string, tapePath: string, staleMs?: number): Promise<AcquiredLock> {
  let recovered = false
  for (;;) {
    try {
      const handle = await openFile(lockPath, "wx")
      await handle.writeFile(JSON.stringify({
        path: tapePath,
        pid: process.pid,
        createdAt: new Date().toISOString(),
      }) + "\n")
      return { path: lockPath, handle }
    } catch (err) {
      if (!isAlreadyExistsError(err)) throw err
      if (!recovered && await removeStaleLock(lockPath, staleMs)) {
        recovered = true
        continue
      }
      throw new Error(`TapeStore lock already held for ${tapePath}: ${lockPath}`)
    }
  }
}

async function removeStaleLock(lockPath: string, staleMs: number | undefined): Promise<boolean> {
  if (staleMs === undefined || !Number.isFinite(staleMs) || staleMs < 0) return false
  let ageMs: number
  try {
    ageMs = Date.now() - (await stat(lockPath)).mtimeMs
  } catch {
    return true
  }
  if (ageMs < staleMs) return false
  try {
    await unlink(lockPath)
    return true
  } catch {
    return false
  }
}

async function releaseLock(lock: AcquiredLock | null): Promise<void> {
  if (lock === null) return
  await lock.handle.close()
  try {
    await unlink(lock.path)
  } catch {
    // Closing should remain idempotent if an external cleanup already
    // removed the lockfile after we released the descriptor.
  }
}

function encodeTsIndexJsonl(ticks: ReadonlyArray<Tick>, baseOffset: number): string {
  const lines: string[] = []
  let offset = baseOffset
  for (const tick of ticks) {
    const encoded = JSON.stringify(tick) + "\n"
    if (Number.isFinite(tick.ts)) {
      lines.push(JSON.stringify({ ts: tick.ts, offset }))
    }
    offset += Buffer.byteLength(encoded)
  }
  return lines.length === 0 ? "" : lines.join("\n") + "\n"
}

async function appendIndexBestEffort(path: string | null, data: string): Promise<void> {
  if (path === null || data.length === 0) return
  try {
    await appendFile(path, data)
  } catch {
    try { await unlink(path) } catch { /* ignore */ }
  }
}

async function buildTsIndexFromFile(path: string): Promise<{ entries: number, data: string }> {
  const text = await Bun.file(path).text()
  const lines: string[] = []
  let entries = 0
  let offset = 0
  let start = 0

  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) !== 0x0A) continue
    if (i > start) {
      const line = text.slice(start, i)
      const tick = JSON.parse(line) as Tick
      if (Number.isFinite(tick.ts)) {
        lines.push(JSON.stringify({ ts: tick.ts, offset }))
        entries++
      }
      offset += Buffer.byteLength(line + "\n")
    } else {
      offset += 1
    }
    start = i + 1
  }

  if (start < text.length) {
    const line = text.slice(start)
    const tick = JSON.parse(line) as Tick
    if (Number.isFinite(tick.ts)) {
      lines.push(JSON.stringify({ ts: tick.ts, offset }))
      entries++
    }
  }

  return { entries, data: lines.length === 0 ? "" : lines.join("\n") + "\n" }
}

async function readTsIndex(path: string): Promise<TapeStoreTsIndexEntry[]> {
  try {
    const text = await Bun.file(path).text()
    if (text.length === 0) return []
    const entries: TapeStoreTsIndexEntry[] = []
    for (const line of text.split("\n")) {
      if (line.length === 0) continue
      const parsed = JSON.parse(line) as Partial<TapeStoreTsIndexEntry>
      if (typeof parsed.ts !== "number" || !Number.isFinite(parsed.ts)) continue
      if (typeof parsed.offset !== "number" || !Number.isFinite(parsed.offset) || parsed.offset < 0) continue
      entries.push({ ts: parsed.ts, offset: Math.floor(parsed.offset) })
    }
    return entries
  } catch {
    return []
  }
}

function offsetForTs(entries: ReadonlyArray<TapeStoreTsIndexEntry>, fromTs: number): number {
  let lo = 0
  let hi = entries.length
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (entries[mid]!.ts < fromTs) lo = mid + 1
    else hi = mid
  }
  if (lo >= entries.length) return entries[entries.length - 1]!.offset
  return entries[lo]!.offset
}

async function currentFileSize(path: string): Promise<number> {
  try {
    return (await stat(path)).size
  } catch {
    return 0
  }
}

function isAlreadyExistsError(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err &&
    (err as { code?: unknown }).code === "EEXIST"
}
