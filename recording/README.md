# Demo Recording Pipeline

GIFs in `docs/media/` are produced by
[VHS](https://github.com/charmbracelet/vhs) from declarative `.tape` files in
this directory.

The default recording is intentionally synthetic-only. It runs `bun run demo`
with the built-in deterministic stream and drives a few representative
hotkeys, so README media can be refreshed without Deribit credentials, network
access, or private market-data dependencies.

## Run

```sh
brew install vhs          # one-time

bun run record            # all tapes -> docs/media/*.gif
bun run record:demo       # just the main README demo
```

## Conventions

- Keep tapes synthetic unless a future docs page explicitly needs live data.
- Use stable output paths under `docs/media/`.
- Keep the first viewport dense enough to show candles, depth, tape, and the
  footer controls.
- Prefer representative hotkeys over long recordings: one TPS bump, one chart
  mode change, one depth mode/group change, and one theme change are enough for
  the README.
