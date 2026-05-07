/**
 * Sliding-window event-rate counter.
 *
 * Records discrete events (ticks consumed, frames rendered) and reports
 * their rate over a configurable window. Backed by bounded timestamp
 * arrays with amortised-cheap inserts and O(k) query where k is the
 * count of events still inside the window. For typical use (<= 10 kHz
 * events, <= 5 s window) the per-call cost is well under a microsecond.
 *
 * Two counters per instance: `tick` and `frame`. They're independent
 * sliding windows over the same wall clock so a fast tick stream
 * decoupled from render rate (e.g. when the renderer coalesces) shows
 * up correctly: TPS reflects the synthetic / replay stream, FPS
 * reflects what the user actually sees.
 *
 * `now` is injected so tests can drive a deterministic clock.
 */
export interface PerfMonitorOptions {
  /** Window length in ms. Rates are computed over the most recent
   *  `windowMs` of events. Default 1 000. */
  readonly windowMs?: number
  /**
   * Maximum events retained per counter. Once exceeded, the oldest
   * timestamp is evicted regardless of age — bounds the memory cost
   * for runaway event sources. Default 4 096.
   */
  readonly maxEvents?: number
  /** Clock injection point. Default `Date.now`. */
  readonly now?: () => number
}

export class PerfMonitor {
  private readonly windowMs: number
  private readonly maxEvents: number
  private readonly now: () => number

  private readonly ticks: number[]
  private readonly frames: number[]

  constructor(options: PerfMonitorOptions = {}) {
    this.windowMs = Math.max(1, options.windowMs ?? 1000)
    this.maxEvents = Math.max(1, options.maxEvents ?? 4096)
    this.now = options.now ?? Date.now
    this.ticks = []
    this.frames = []
  }

  /** Record one tick consumption (typically called by a stream consumer). */
  recordTick(): void {
    this.append(this.ticks)
  }

  /** Record one frame render (typically called from inside `renderSelf`). */
  recordFrame(): void {
    this.append(this.frames)
  }

  /** Ticks per second over the current window. */
  ticksPerSecond(): number {
    return this.rate(this.ticks)
  }

  /** Frames per second over the current window. */
  framesPerSecond(): number {
    return this.rate(this.frames)
  }

  /** Total events still inside the window. Useful for debugging. */
  windowCount(): { ticks: number, frames: number } {
    this.evict(this.ticks)
    this.evict(this.frames)
    return { ticks: this.ticks.length, frames: this.frames.length }
  }

  /** Drop all stored timestamps. Counters resume at zero. */
  reset(): void {
    this.ticks.length = 0
    this.frames.length = 0
  }

  private append(buf: number[]): void {
    const t = this.now()
    if (buf.length >= this.maxEvents) buf.shift()
    buf.push(t)
  }

  /**
   * Evict timestamps older than `now - windowMs`. Walk-and-splice is fine
   * here because eviction happens at the head of the buffer (timestamps
   * are appended in monotonic order), so the slice cost is one block
   * move per query.
   */
  private evict(buf: number[]): void {
    if (buf.length === 0) return
    const cutoff = this.now() - this.windowMs
    let i = 0
    while (i < buf.length && buf[i]! < cutoff) i++
    if (i > 0) buf.splice(0, i)
  }

  private rate(buf: number[]): number {
    this.evict(buf)
    if (buf.length === 0) return 0
    return (buf.length * 1000) / this.windowMs
  }
}
