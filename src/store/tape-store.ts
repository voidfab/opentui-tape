import { appendFile, rename, writeFile, stat, mkdir } from "node:fs/promises"
import { existsSync } from "node:fs"
import { dirname } from "node:path"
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
}

/**
 * Append-only durable tape store backed by a JSONL file.
 *
 * Designed as the persistence layer for `opentui-tape`-driven recording
 * sessions: open the store, push every incoming tick, close on shutdown,
 * replay later through `iter()` (or `loadTicksJsonl(path)` for the
 * eager case).
 *
 * Concurrency model — v0 is **single-writer**. Two `TapeStore` instances
 * pointing at the same path will interleave writes and corrupt the file.
 * v1 will add a lockfile-based exclusion. Multiple readers are fine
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
  private readonly maxCount: number | undefined
  private readonly flushIntervalMs: number
  private readonly flushThreshold: number

  private buffer: Tick[]
  private timer: ReturnType<typeof setTimeout> | null
  private inflight: Promise<void> | null
  private closed: boolean

  private constructor(path: string, options: TapeStoreOptions) {
    this.path = path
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
    if (!existsSync(path)) {
      await writeFile(path, "")
    }
    return new TapeStore(path, options)
  }

  /** The on-disk path. Read-only. */
  getPath(): string {
    return this.path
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
    if (this.inflight) {
      // Wait for the running flush, then check whether new data
      // accumulated and re-flush if so. The loop terminates because
      // `write` is the only data source and tests assume the caller
      // stops writing before their final await.
      await this.inflight
      if (this.buffer.length === 0) return
    }
    if (this.buffer.length === 0) return
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }

    const pending = this.buffer
    this.buffer = []
    const data = encodeTicksJsonl(pending)

    this.inflight = (async () => {
      try {
        await appendFile(this.path, data)
      } catch (err) {
        // Restore the buffered ticks so callers can retry. Order is
        // preserved: failed batch goes back at the front, ahead of
        // anything written during our await.
        this.buffer = pending.concat(this.buffer)
        throw err
      } finally {
        this.inflight = null
      }
    })()
    await this.inflight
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
    if (this.buffer.length > 0) await this.flush()
    if (this.maxCount !== undefined) await this.trim()
    this.closed = true
  }

  /** Total tick count on disk + currently-buffered. */
  async count(): Promise<number> {
    this.assertOpen()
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
    const { fromTs, toTs } = opts
    for await (const tick of readTicksJsonl(this.path)) {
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
}
