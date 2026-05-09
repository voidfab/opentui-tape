# Exchange Adapter Phase

Working plan for the transition from terminal rendering refinements into live
derivatives-market connectivity. Deribit is the first exchange target, but the
shape must stay exchange-neutral enough that another venue can be added without
rewriting the demos or renderables.

## Breakpoint

Move into this phase once the current refinement batch has:

- Replay picker UX no longer encourages accidental bad launches.
- IV raster camera review produces screenshots plus machine-readable fit data.
- The remaining IV polish work is tracked as rendering quality, not API shape.

That is the point where `opentui-tape` can stop chasing only local synthetic
fixtures and start proving the data-source boundary with one real venue.

## Package Boundary

Keep `opentui-tape` focused on renderables, pure transforms, and local demo
fixtures. Exchange connectivity should live in a companion package, likely:

- `tape-sources/core` for shared adapter contracts and normalization helpers.
- `tape-sources/deribit` for the first concrete adapter.
- Later `tape-sources/<venue>` packages for additional exchanges.

The demos can depend on the companion package during development, but source
interfaces should be framed so production users can bring their own adapter.

## First Interfaces

Start with small streaming contracts rather than one giant exchange client.

```ts
export interface ExchangeAdapter {
  readonly id: string
  readonly label: string
  instruments(query?: InstrumentQuery): AsyncIterable<InstrumentInfo>
  trades(subscription: TradeSubscription): AsyncIterable<TradeEvent>
  books(subscription: BookSubscription): AsyncIterable<BookEvent>
  optionChain(query: OptionChainQuery): Promise<OptionChainSnapshot>
}
```

Normalize into the types the renderables already understand:

- Trades become `Tick` plus venue metadata.
- Book snapshots/deltas become `OrderBookSnapshot` style data.
- Option chains become `OptionQuote[]` with explicit product/expiry/strike/type.
- Venue-specific fields stay in `meta` rather than contaminating core models.

## Deribit First Slice

Deribit should initially prove four flows:

1. Instrument catalog for option, future, and perpetual discovery.
2. Live trades for a selected instrument, feeding `TradeTape` and candles.
3. Live order book snapshots/deltas, feeding depth and book replay recording.
4. Option-chain snapshot for a selected underlying/expiry set, feeding
   `OptionChain` and `IvolSurfaceChart`.

Authentication can be deferred until a private-data use case appears. Public
market data is enough to validate the architecture.

## Runtime Shape

Adapters should expose cancellable async iterables and own reconnect/backoff
internally. Consumers should not need to know whether a venue uses WebSocket,
HTTP polling, or a hybrid.

Recommended mechanics:

- `AbortSignal` on every subscription query.
- Heartbeat/reconnect policy as adapter options.
- Sequence/nonce fields preserved in metadata for book-gap detection.
- Clock source injected for deterministic tests.
- Rate-limit and retry events emitted as diagnostics, not thrown mid-stream
  unless the stream is no longer usable.

## Demo Integration

Add a new interface layer before touching the existing desk heavily:

- `demos/source-deribit.ts` for a focused live source smoke demo.
- Then `demos/desk.ts --source=synthetic|replay|deribit` once the source is
  stable enough.
- Keep recording output in the same packaged session layout so Deribit streams
  can be replayed by the current replay demo.

## Tests

Each adapter package should have:

- Pure mapper tests from venue payloads to normalized models.
- Deterministic stream tests using fixture frames and an injected clock.
- Book-sequence tests for snapshot + delta application.
- Smoke tests disabled by default for live venue access.

`opentui-tape` should only need contract-level fixture tests, not network tests.

## Open Questions

- Whether `tape-store` should own book-stream persistence before Deribit lands.
- How much venue metadata belongs in normalized events versus sidecar maps.
- Whether option-chain snapshots should include greeks as first-class fields
  or stay as optional metadata until a second venue confirms the shape.
- Whether the first plugin interface should be a data-source plugin, a render
  plugin, or both.
