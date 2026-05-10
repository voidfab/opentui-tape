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

export async function collectSourceTicks(
  adapter: DemoSourceAdapter,
  instrumentId: string,
  limit: number,
  signal?: AbortSignal,
): Promise<Tick[]> {
  const out: Tick[] = []
  for await (const event of adapter.trades(withDefined({ instrumentId, signal }) as { readonly instrumentId: string, readonly signal?: AbortSignal })) {
    out.push(sourceTradeToTick(event))
    if (out.length >= limit) break
  }
  return out
}

export async function collectSourceBooks(
  adapter: DemoSourceAdapter,
  instrumentId: string,
  limit: number,
  signal?: AbortSignal,
): Promise<OrderBookSnapshot[]> {
  const out: OrderBookSnapshot[] = []
  for await (const event of adapter.books(withDefined({ instrumentId, signal }) as { readonly instrumentId: string, readonly signal?: AbortSignal })) {
    out.push(sourceBookToOrderBookSnapshot(event))
    if (out.length >= limit) break
  }
  return out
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
