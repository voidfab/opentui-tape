# Deribit Fixture Review Loop

This workflow uses `tape-sources` to fetch a bounded public Deribit option-chain
sample, then uses `opentui-tape` to review the same artifact in IV and options
demos.

The fixture file is the package boundary. `opentui-tape` should not import
`tape-sources` adapter code or know about Deribit clients.

## Create A Fixture

From the workspace root:

```bash
cd /Users/dk/Developer/+ghq/github.com/aestheta/tape-sources

bun run fixture:deribit \
  --currency=BTC \
  --catalog-limit=64 \
  --strike-count=6 \
  --out=/tmp/theta-deribit-bootstrap.json \
  --timeout-ms=20000
```

The output is a theta bootstrap fixture with a bounded option chain:

- `source`: venue/currency/instrument summary.
- `optionChain`: normalized quotes plus spot/reference metadata.
- `diagnostics`: source status events captured while building the fixture.

## Review IV Surface

From `opentui-tape`:

```bash
cd /Users/dk/Developer/+ghq/github.com/aestheta/opentui-tape

bun run d:ivol \
  --quotes=/tmp/theta-deribit-bootstrap.json \
  --mode=raster \
  --y-axis=strike \
  --raster-cell=native \
  --theme=vol
```

Useful controls:

- `c`: cycle camera.
- `x`: cycle raster cell mode.
- `y`: cycle y-axis.
- `t`: cycle theme.
- `l`: toggle colour legend.
- `s`: save a screenshot.
- `q`: quit.

## Generate IV Review PNGs

Use the same fixture with the raster snapshot script when you want stable PNGs
for camera/cell-mode review:

```bash
TAPE_IVOL_QUOTES=/tmp/theta-deribit-bootstrap.json \
TAPE_IVOL_SNAPSHOT_DIR=screenshots/ivol-deribit-review \
TAPE_IVOL_CAMERAS=all \
TAPE_IVOL_RASTER_MESH=false \
TAPE_IVOL_RASTER_CONTOURS=false \
bun run snap:ivol
```

The script writes one PNG per camera/cell mode plus
`manifest.ivol-raster.json`. The manifest records whether the data came from a
fixture path or the synthetic generator.

## Review Options Chain

```bash
bun run d:options \
  --quotes=/tmp/theta-deribit-bootstrap.json \
  --metric=iv \
  --theme=surface
```

Useful controls:

- `m`: cycle IV / OI / bid / ask / theoretical premium.
- `v`: cycle heatmap theme.
- `[` / `]`: adjust heatmap sensitivity.
- `h` / `l`: move expiry.
- `k` / `j`: move strike.
- `s`: save a screenshot.
- `q`: quit.

## Generate Options Review PNG

```bash
TAPE_OPTIONS_QUOTES=/tmp/theta-deribit-bootstrap.json \
TAPE_OPTIONS_SNAPSHOT_DIR=screenshots/options-deribit-review \
TAPE_OPTIONS_METRIC=iv \
TAPE_OPTIONS_THEME=surface \
bun run snap:options
```

Optional selectors:

- `TAPE_OPTIONS_EXPIRY=<expiry>` chooses a specific expiry.
- `TAPE_OPTIONS_STRIKE=<strike>` chooses a specific strike.
- `TAPE_OPTIONS_SENSITIVITY=<n>` narrows or widens the heatmap domain.

## Generate The Review Bundle

To refresh source diagnostics, IV raster, and options PNGs together:

```bash
TAPE_REVIEW_QUOTES=/tmp/theta-deribit-bootstrap.json \
TAPE_REVIEW_SNAPSHOT_DIR=screenshots/deribit-review \
bun run snap:review
```

Set `TAPE_REVIEW_IVOL_CAMERAS=all` when camera comparison is the focus.

## Current Policy

- Do not commit live Deribit fixtures by default. They are public market data,
  but still time-varying and noisy for source control.
- Prefer `/tmp` fixtures for local review.
- If a committed sample becomes useful, make it tiny, sanitized, and explicitly
  labeled as a static visual/test fixture.
- Keep network tests in `tape-sources`; keep render/replay tests in
  `opentui-tape`.

See [Fixture And Review Artifact Policy](fixture-policy.md).
