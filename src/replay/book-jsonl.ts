import type { OrderBookSnapshot } from "../types.ts"
import { appendFile } from "node:fs/promises"

export async function writeBookSnapshotsJsonl(
  path: string,
  source: Iterable<OrderBookSnapshot> | AsyncIterable<OrderBookSnapshot>,
): Promise<{ count: number, bytes: number }> {
  const data = await encodeBookSnapshotsFromAny(source)
  await Bun.write(path, data.text)
  return { count: data.count, bytes: data.text.length }
}

export async function appendBookSnapshotsJsonl(
  path: string,
  source: Iterable<OrderBookSnapshot> | AsyncIterable<OrderBookSnapshot>,
): Promise<{ count: number, bytes: number }> {
  const data = await encodeBookSnapshotsFromAny(source)
  if (data.text.length > 0) await appendFile(path, data.text)
  return { count: data.count, bytes: data.text.length }
}

export function encodeBookSnapshotsJsonl(source: Iterable<OrderBookSnapshot>): string {
  const lines: string[] = []
  for (const snapshot of source) lines.push(JSON.stringify(snapshot))
  return lines.length === 0 ? "" : lines.join("\n") + "\n"
}

export function* decodeBookSnapshotsJsonl(data: string): Generator<OrderBookSnapshot, void, undefined> {
  if (data.length === 0) return
  let start = 0
  for (let i = 0; i < data.length; i++) {
    if (data.charCodeAt(i) !== 0x0A) continue
    if (i > start) yield JSON.parse(data.slice(start, i)) as OrderBookSnapshot
    start = i + 1
  }
  if (start < data.length) yield JSON.parse(data.slice(start)) as OrderBookSnapshot
}

export async function* readBookSnapshotsJsonl(
  path: string,
): AsyncGenerator<OrderBookSnapshot, void, undefined> {
  yield* decodeBookSnapshotsJsonl(await Bun.file(path).text())
}

export async function loadBookSnapshotsJsonl(path: string): Promise<OrderBookSnapshot[]> {
  const out: OrderBookSnapshot[] = []
  for await (const snapshot of readBookSnapshotsJsonl(path)) out.push(snapshot)
  return out
}

async function encodeBookSnapshotsFromAny(
  source: Iterable<OrderBookSnapshot> | AsyncIterable<OrderBookSnapshot>,
): Promise<{ text: string, count: number }> {
  const lines: string[] = []
  for await (const snapshot of toAsync(source)) lines.push(JSON.stringify(snapshot))
  return {
    text: lines.length === 0 ? "" : lines.join("\n") + "\n",
    count: lines.length,
  }
}

async function* toAsync<T>(
  source: Iterable<T> | AsyncIterable<T>,
): AsyncGenerator<T, void, undefined> {
  const asyncIter = (source as AsyncIterable<T>)[Symbol.asyncIterator]
  if (typeof asyncIter === "function") {
    for await (const item of source as AsyncIterable<T>) yield item
    return
  }
  for (const item of source as Iterable<T>) yield item
}
