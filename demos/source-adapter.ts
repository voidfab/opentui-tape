import type { OrderBookSnapshot, Tick } from "../src/index.ts"

export interface DemoSourceTradeEvent {
  readonly type: "trade"
  readonly venueId?: string
  readonly instrumentId: string
  readonly symbol?: string
  readonly ts: number
  readonly price: number
  readonly size: number
  readonly side?: "buy" | "sell" | "unknown"
}

export interface DemoSourceBookLevel {
  readonly price: number
  readonly size: number
}

export interface DemoSourceBookEvent {
  readonly type: "book-snapshot" | "book-delta"
  readonly venueId?: string
  readonly instrumentId: string
  readonly symbol?: string
  readonly ts: number
  readonly bids: ReadonlyArray<DemoSourceBookLevel>
  readonly asks: ReadonlyArray<DemoSourceBookLevel>
}

export interface DemoSourceAdapter {
  trades(subscription: {
    readonly instrumentId: string
    readonly signal?: AbortSignal
  }): AsyncIterable<DemoSourceTradeEvent>
  books(subscription: {
    readonly instrumentId: string
    readonly depth?: number
    readonly signal?: AbortSignal
  }): AsyncIterable<DemoSourceBookEvent>
}

export interface DemoSourceSampleOptions {
  readonly instrumentId: string
  readonly tradeLimit: number
  readonly bookLimit: number
  readonly depth?: number
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
}

export interface DemoSourceSample {
  readonly ticks: ReadonlyArray<Tick>
  readonly books: ReadonlyArray<OrderBookSnapshot>
}

export interface DemoSourceLiveOptions {
  readonly instrumentId: string
  readonly depth?: number
  readonly signal?: AbortSignal
  readonly onTick: (tick: Tick) => void
  readonly onBook: (book: OrderBookSnapshot) => void
  readonly onError?: (err: unknown, stream: "trades" | "books") => void
}

export interface DemoSourceLiveSession {
  readonly signal: AbortSignal
  readonly done: Promise<void>
  close(): void
}

export function sourceTradeToTick(event: DemoSourceTradeEvent): Tick {
  return {
    symbol: event.symbol ?? event.instrumentId,
    ts: event.ts,
    price: event.price,
    size: event.size,
    side: sourceTradeSideToTickSide(event.side),
  }
}

export function sourceBookToOrderBookSnapshot(event: DemoSourceBookEvent): OrderBookSnapshot {
  return {
    ts: event.ts,
    symbol: event.symbol ?? event.instrumentId,
    bids: event.bids
      .filter(isFiniteLevel)
      .map(level => ({ ...level, side: "bid" as const }))
      .sort((a, b) => b.price - a.price),
    asks: event.asks
      .filter(isFiniteLevel)
      .map(level => ({ ...level, side: "ask" as const }))
      .sort((a, b) => b.price - a.price),
  }
}

export function startSourceLive(
  adapter: DemoSourceAdapter,
  options: DemoSourceLiveOptions,
): DemoSourceLiveSession {
  const controller = new AbortController()
  const cleanupExternalAbort = forwardAbort(options.signal, controller)
  const trades = pumpSourceTrades(adapter, options, controller.signal)
  const books = pumpSourceBooks(adapter, options, controller.signal)
  const done = Promise.allSettled([trades, books]).then(() => {
    cleanupExternalAbort()
  })
  return {
    signal: controller.signal,
    done,
    close() {
      controller.abort()
    },
  }
}

export async function collectSourceTicks(
  adapter: DemoSourceAdapter,
  instrumentId: string,
  limit: number,
  signal?: AbortSignal,
): Promise<Tick[]> {
  if (limit <= 0) return []
  const out: Tick[] = []
  try {
    for await (const event of adapter.trades(withDefined({ instrumentId, signal }) as { readonly instrumentId: string, readonly signal?: AbortSignal })) {
      out.push(sourceTradeToTick(event))
      if (out.length >= limit) break
    }
  } catch (err) {
    if (!isAbortError(err, signal)) throw err
  }
  return out
}

export async function collectSourceBooks(
  adapter: DemoSourceAdapter,
  instrumentId: string,
  limit: number,
  signal?: AbortSignal,
): Promise<OrderBookSnapshot[]> {
  if (limit <= 0) return []
  const out: OrderBookSnapshot[] = []
  try {
    for await (const event of adapter.books(withDefined({ instrumentId, signal }) as { readonly instrumentId: string, readonly signal?: AbortSignal })) {
      out.push(sourceBookToOrderBookSnapshot(event))
      if (out.length >= limit) break
    }
  } catch (err) {
    if (!isAbortError(err, signal)) throw err
  }
  return out
}

export async function collectSourceSample(
  adapter: DemoSourceAdapter,
  options: DemoSourceSampleOptions,
): Promise<DemoSourceSample> {
  const controller = new AbortController()
  const cleanupExternalAbort = forwardAbort(options.signal, controller)
  const timer = options.timeoutMs === undefined
    ? null
    : setTimeout(() => controller.abort(), options.timeoutMs)
  try {
    const [ticks, books] = await Promise.all([
      collectSourceTicks(adapter, options.instrumentId, options.tradeLimit, controller.signal),
      collectSourceBooksWithDepth(adapter, options.instrumentId, options.bookLimit, options.depth, controller.signal),
    ])
    return { ticks, books }
  } finally {
    if (timer !== null) clearTimeout(timer)
    cleanupExternalAbort()
    controller.abort()
  }
}

async function collectSourceBooksWithDepth(
  adapter: DemoSourceAdapter,
  instrumentId: string,
  limit: number,
  depth: number | undefined,
  signal?: AbortSignal,
): Promise<OrderBookSnapshot[]> {
  if (limit <= 0) return []
  const out: OrderBookSnapshot[] = []
  try {
    for await (const event of adapter.books(withDefined({ instrumentId, depth, signal }) as { readonly instrumentId: string, readonly depth?: number, readonly signal?: AbortSignal })) {
      out.push(sourceBookToOrderBookSnapshot(event))
      if (out.length >= limit) break
    }
  } catch (err) {
    if (!isAbortError(err, signal)) throw err
  }
  return out
}

async function pumpSourceTrades(
  adapter: DemoSourceAdapter,
  options: DemoSourceLiveOptions,
  signal: AbortSignal,
): Promise<void> {
  try {
    for await (const event of adapter.trades({ instrumentId: options.instrumentId, signal })) {
      if (signal.aborted) break
      options.onTick(sourceTradeToTick(event))
    }
  } catch (err) {
    if (!isAbortError(err, signal)) options.onError?.(err, "trades")
  }
}

async function pumpSourceBooks(
  adapter: DemoSourceAdapter,
  options: DemoSourceLiveOptions,
  signal: AbortSignal,
): Promise<void> {
  try {
    for await (const event of adapter.books(withDefined({ instrumentId: options.instrumentId, depth: options.depth, signal }) as { readonly instrumentId: string, readonly depth?: number, readonly signal?: AbortSignal })) {
      if (signal.aborted) break
      options.onBook(sourceBookToOrderBookSnapshot(event))
    }
  } catch (err) {
    if (!isAbortError(err, signal)) options.onError?.(err, "books")
  }
}

function sourceTradeSideToTickSide(side: DemoSourceTradeEvent["side"]): NonNullable<Tick["side"]> {
  if (side === "buy") return "ask"
  if (side === "sell") return "bid"
  return "trade"
}

function isFiniteLevel(level: DemoSourceBookLevel): boolean {
  return Number.isFinite(level.price) && Number.isFinite(level.size)
}

function withDefined<T extends Record<string, unknown>>(value: T): T {
  for (const key of Object.keys(value)) {
    if (value[key] === undefined) delete value[key]
  }
  return value
}

function forwardAbort(signal: AbortSignal | undefined, controller: AbortController): () => void {
  if (signal === undefined) return () => {}
  if (signal.aborted) {
    controller.abort()
    return () => {}
  }
  const abort = () => controller.abort()
  signal.addEventListener("abort", abort, { once: true })
  return () => signal.removeEventListener("abort", abort)
}

function isAbortError(err: unknown, signal: AbortSignal | undefined): boolean {
  if (signal?.aborted !== true) return false
  if (err instanceof DOMException && err.name === "AbortError") return true
  return err instanceof Error && err.name === "AbortError"
}
