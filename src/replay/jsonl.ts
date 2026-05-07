import type { Tick } from "../types.ts"

/**
 * One-tick-per-line JSON encoding for tick streams.
 *
 * Format: each line is `JSON.stringify(tick)` followed by `"\n"`. Trailing
 * newline on the last line is included so concatenation of two files is
 * a valid file. Empty input writes an empty file (zero bytes), not a
 * single empty line.
 *
 * The format is intentionally identical to common newline-delimited JSON
 * (NDJSON / JSONL) so off-the-shelf tools (`jq`, `awk`, `head`, `wc -l`)
 * can inspect fixtures without library help.
 *
 * Use cases:
 *   - Persisting seeded synthetic streams for long-horizon golden tests
 *     (write once with a known seed; replay from the file thereafter so
 *     tests are insulated from PRNG algorithm changes).
 *   - Capturing live tick streams in development for offline replay.
 *   - Stepping stone toward the full `tape-store` ring buffer (DESIGN
 *     §8): the read/write contract here will become tape-store's
 *     persistence layer once size / age trimming and concurrent-writer
 *     coordination ship.
 *
 * Numeric precision: `JSON.stringify` round-trips IEEE 754 doubles
 * losslessly via `Number.prototype.toString`, so a tick written and
 * read produces field-identical output (verified by the round-trip
 * tests).
 */

/**
 * Encode `source` to JSONL and write to `path`. Buffers in memory then
 * flushes once — fine for fixtures up to a few hundred MB. For larger
 * streams use a streaming writer (planned in tape-store).
 *
 * Returns the count of ticks written and the total byte length of the
 * resulting file (post-encoding).
 */
export async function writeTicksJsonl(
  path: string,
  source: Iterable<Tick> | AsyncIterable<Tick>,
): Promise<{ count: number, bytes: number }> {
  const lines: string[] = []
  for await (const tick of toAsync(source)) {
    lines.push(JSON.stringify(tick))
  }
  const data = lines.length === 0 ? "" : lines.join("\n") + "\n"
  await Bun.write(path, data)
  return { count: lines.length, bytes: data.length }
}

/**
 * Encode `source` to a JSONL string. Pure — useful for tests that want
 * to assert on the encoding without touching the filesystem, and as the
 * primitive that `writeTicksJsonl` and any future streaming writer
 * share.
 */
export function encodeTicksJsonl(source: Iterable<Tick>): string {
  const lines: string[] = []
  for (const tick of source) lines.push(JSON.stringify(tick))
  return lines.length === 0 ? "" : lines.join("\n") + "\n"
}

/**
 * Decode a JSONL string into an iterable of ticks. Skips empty lines
 * (including the trailing newline after the last record). Throws
 * `SyntaxError` on malformed lines — the file format is canonical and
 * silent corruption would surface much later as bad chart geometry.
 */
export function* decodeTicksJsonl(data: string): Generator<Tick, void, undefined> {
  if (data.length === 0) return
  let start = 0
  for (let i = 0; i < data.length; i++) {
    if (data.charCodeAt(i) !== 0x0A /* \n */) continue
    if (i > start) {
      yield JSON.parse(data.slice(start, i)) as Tick
    }
    start = i + 1
  }
  // Tolerate a final line without a trailing newline.
  if (start < data.length) {
    yield JSON.parse(data.slice(start)) as Tick
  }
}

/**
 * Stream ticks from a JSONL file. Reads the file in full first (Bun's
 * `Bun.file(path).text()`); for fixtures this is the right trade-off
 * (one syscall, no chunk-boundary line-splitting). Streaming variants
 * for huge files belong in `tape-store`.
 */
export interface ReadTicksJsonlOptions {
  /** Byte offset to start reading from. Must point at a line boundary. */
  readonly offset?: number
}

export async function* readTicksJsonl(
  path: string,
  options: ReadTicksJsonlOptions = {},
): AsyncGenerator<Tick, void, undefined> {
  const offset = Math.max(0, Math.floor(options.offset ?? 0))
  const file = Bun.file(path)
  const text = offset === 0 ? await file.text() : await file.slice(offset).text()
  yield* decodeTicksJsonl(text)
}

/**
 * Eagerly load every tick from a JSONL file into an array.
 * Convenience wrapper around `readTicksJsonl` for tests that need
 * indexable access.
 */
export async function loadTicksJsonl(path: string): Promise<Tick[]> {
  const out: Tick[] = []
  for await (const tick of readTicksJsonl(path)) out.push(tick)
  return out
}

async function* toAsync<T>(
  source: Iterable<T> | AsyncIterable<T>,
): AsyncGenerator<T, void, undefined> {
  // Detect async vs sync without relying on duck-typing both branches —
  // an Iterable<T> can have a Symbol.asyncIterator from a Promise-of-T
  // adapter and vice versa, so resolve the canonical iterator first.
  const asyncIter = (source as AsyncIterable<T>)[Symbol.asyncIterator]
  if (typeof asyncIter === "function") {
    for await (const item of source as AsyncIterable<T>) yield item
    return
  }
  for (const item of source as Iterable<T>) yield item
}
