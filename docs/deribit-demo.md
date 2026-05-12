# Deribit Demo Readiness

This is the current operator note for running `opentui-tape` against live
Deribit public market data.

## Status

Ready for local review with public Deribit data.

Fresh smoke on 2026-05-11:

- Command exited `0`.
- Instrument: `BTC-PERPETUAL`.
- Recording package included ticks, books, timestamp index, manifest, and PNG
  preview.
- Manifest counts from the 5s smoke: `tickCount=6`, `bookCount=14`.
- Stderr was empty when `FORCE_COLOR` was unset.

Authentication is not required for the current public trade/book demo path.
The `DERIBIT_CLIENT_ID` and `DERIBIT_CLIENT_SECRET` values in `tape-sources/.env`
are for the later private/authenticated adapter phase.

## Live Desk

```bash
bun run demos/desk.ts \
  --source=deribit \
  --instrument=BTC-PERPETUAL \
  --source-timeout-ms=10000
```

Useful hotkeys while reviewing:

- `c`: start/stop recording.
- `m`: cycle chart mode.
- `d`: cycle depth mode.
- `g`: cycle depth price grouping.
- `q`: quit.

The Deribit footer status should show live source health, tick/book counts, age,
and stale/error state when relevant.

For deterministic review PNGs of those footer states:

```bash
bun run snap:source
```

## Non-Interactive Smoke

Use this when you want to prove the live path records and finalizes without
manual keypresses:

```bash
tmp=/tmp/opentui-deribit-smoke
rm -rf "$tmp"
mkdir -p "$tmp"

env -u FORCE_COLOR \
  TAPE_SCREENSHOT_DIR="$tmp" \
  TAPE_ERROR_LOG="$tmp/error.log" \
  NO_COLOR=1 \
  bun run demos/desk.ts \
    --source=deribit \
    --instrument=BTC-PERPETUAL \
    --source-timeout-ms=10000 \
    --record-smoke-ms=5000

find "$tmp" -maxdepth 2 -type f | sort
cat "$tmp"/*/recording.tape.json
```

## Replay The Result

```bash
TAPE_SCREENSHOT_DIR=/tmp/opentui-deribit-smoke bun run demos/replay.ts --latest --fast
```

Or pass the package directory explicitly:

```bash
bun run demos/replay.ts /tmp/opentui-deribit-smoke/tape-C0FFEE-... --fast
```

Use the session directory or `recording.tape.json`. Do not pass
`recording.book.jsonl` or `recording.jsonl.tsidx`; those are sidecars and the
CLI exits early with a targeted hint.

## Options / IV Fixture Review

For bounded Deribit option-chain review, generate a bootstrap fixture in
`tape-sources`, then open the same JSON file in `d:ivol` or `d:options`.

See [Deribit Fixture Review Loop](deribit-fixture-review.md).

## Known Limits

- Public trades can be quiet over very short windows. A 5s smoke is enough to
  prove the path, but a longer review window is better for candle/trade-tape
  feel.
- The demo imports the local `tape-sources/packages/deribit` source directly.
  This is acceptable for the current workspace phase; the theta app should
  later consume a packaged adapter boundary.
