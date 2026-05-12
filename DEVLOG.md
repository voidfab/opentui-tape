# opentui-tape — Dev Log

Informal running log alongside the formal CHANGELOG. Bullet points,
hurdles, future ideas, things to keep in mind.

<!--
  TOP-SECTION LIMITS (convention, not tooling):
    Next        ≤ 5 items, ≤ 80 chars each
    Recent      ≤ 5 items, ≤ 80 chars each
    Pinned tips ≤ 5 items, ≤ 120 chars each
  Trim ruthlessly. Detail belongs in dated checkpoints below.
-->

## Next (≤5)

1. Review generated Deribit/source/ivol/options PNGs in real terminal
2. Docs media: consider Deribit fixture based ivol/options screenshot
3. Future: app-side source picker/prototype
4. Future: IV contour presets if review wants named styles
5. Future: IV viewport-fit per-camera padding presets

## Recent (≤5)

- CP201: Handoff doc captures Deribit review state and next steps
- CP199: Review snapshot bundle runs source/ivol/options from one fixture
- CP198: Fixture/review artifact policy documented and tested
- CP197: Source diagnostics review PNG script added
- CP196: Options snapshot script renders quote fixtures to PNG

## Pinned tips (≤5)

- Cell-math generators reuse one mutable CellOp — copy before storing across yields.
- Run `bun test` AND `bun run typecheck` after every CP; `prepublishOnly` enforces both.
- Visual snapshots are canonical for geometry; regenerate with `bun test -u` after intentional changes.
- New rendering modes needing direct codepoints: set `CellOp.cp`, drawShapeCells bypasses the matcher.
- All synthetic / replay streams MUST be seedable — no `Math.random` in the library or demo.

---

## 2026-05-12 · Checkpoint 201 — Handoff package

**Trigger**

The Deribit review path now spans docs, demo loaders, snapshot scripts, and a
sibling `tape-sources` fixture generator. The next phase needs a single
handoff entrypoint so a future agent can resume without rediscovering the
package boundary.

**What landed**

- Added `docs/handoff-2026-05-12.md`.
- Captured current state, repo boundaries, regeneration commands, verification
  baseline, decision points, known risks, and a copyable post-compaction prompt.
- Added an inline boundary note to `scripts/review-snapshot-suite.ts`.
- Trimmed the DEVLOG header so app-side source picker/prototype remains visible.

**Verification**

- In `opentui-tape`: `bun test tests/recording-pipeline.test.ts`
  → 8 pass, 0 fail, 26 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.
- Handoff references checked with `rg` for `handoff-2026-05-12`,
  `TAPE_REVIEW_QUOTES`, and source-boundary notes.

## 2026-05-11 · Checkpoint 199 — Bundled Deribit review snapshots

**Trigger**

After adding separate source, IV, and options snapshot scripts, the review loop
still required multiple commands and repeated fixture paths.

**What landed**

- Added `scripts/review-snapshot-suite.ts`.
- Added `bun run snap:review`.
- The suite requires `TAPE_REVIEW_QUOTES=<path>` and runs:
  - `snap:source` into `<out>/source`
  - `snap:ivol` into `<out>/ivol`
  - `snap:options` into `<out>/options`
- Added package-script/test coverage and docs in the fixture review guide.

**Verification**

- In `opentui-tape`: `bun test tests/recording-pipeline.test.ts`
  → 8 pass, 0 fail, 26 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.
- In `opentui-tape`:
  `TAPE_REVIEW_QUOTES=/tmp/theta-deribit-bootstrap-default.json TAPE_REVIEW_SNAPSHOT_DIR=/tmp/opentui-review-suite bun run snap:review`
  → exit `0`; wrote source, IV, and options review artifacts.

## 2026-05-11 · Checkpoint 198 — Fixture and review artifact policy

**Trigger**

Deribit/bootstrap fixtures and generated review PNGs are useful, but committing
live exchange samples by accident would make reviews noisy and brittle.

**What landed**

- Added `docs/fixture-policy.md`.
- Clarified the difference between committed deterministic fixtures and local
  review artifacts.
- Linked the policy from `docs/deribit-fixture-review.md`.
- Added a test that keeps `screenshots/*` ignored and ensures the policy names
  the current `snap:*` review artifacts.

**Verification**

- In `opentui-tape`: `bun test tests/recording-pipeline.test.ts`
  → 7 pass, 0 fail, 21 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-11 · Checkpoint 197 — Source diagnostics review snapshots

**Trigger**

The Deribit source diagnostics panel needed a repeatable visual review path for
live/stale/error footer states. Waiting on live Deribit timing is too noisy for
basic panel review.

**What landed**

- Added `scripts/source-diagnostics-snapshot.ts`.
- Added `bun run snap:source`.
- The script writes live, stale, and error source diagnostics PNGs plus a small
  `manifest.source-diagnostics.json`.
- Added package-script coverage and a note in `docs/deribit-demo.md`.

**Verification**

- In `opentui-tape`: `bun test tests/recording-pipeline.test.ts`
  → 6 pass, 0 fail, 16 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.
- In `opentui-tape`:
  `TAPE_SOURCE_SNAPSHOT_DIR=/tmp/opentui-source-snap bun run snap:source`
  → exit `0`; wrote live/stale/error PNGs plus manifest.

## 2026-05-11 · Checkpoint 196 — Fixture-driven options review snapshots

**Trigger**

The IV raster review script can now render quote fixtures non-interactively, but
the split options chain still required opening the TUI and pressing `s`. Review
artifacts should be reproducible from the same fixture file.

**What landed**

- Added `scripts/options-snapshot.ts`.
- Added `bun run snap:options`.
- The script requires `TAPE_OPTIONS_QUOTES=<path>` and writes a PNG plus the
  existing `.options.json` screenshot manifest.
- The snapshot uses the same fixture loader as `d:ivol`/`d:options`, so theta
  bootstrap JSON, discovered-chain JSON, arrays, and JSONL rows stay compatible.
- Added fixture-review docs for `snap:options` and selector env vars.

**Verification**

- In `opentui-tape`: `bun run typecheck` → clean.
- In `opentui-tape`:
  `TAPE_OPTIONS_QUOTES=/tmp/theta-deribit-bootstrap-default.json TAPE_OPTIONS_SNAPSHOT_DIR=/tmp/opentui-options-fixture-snap bun run snap:options`
  → exit `0`; wrote a PNG plus `.options.json` manifest.
- Added package-script coverage in `tests/recording-pipeline.test.ts`.

## 2026-05-11 · Checkpoint 195 — Fixture-driven IV raster review snapshots

**Trigger**

The IV surface still needs visual refinement, and the useful review path should
not depend on hand-capturing a live terminal. The existing raster snapshot
script should be able to render the same Deribit/bootstrap fixture that `d:ivol`
uses.

**What landed**

- `scripts/ivol-raster-snapshots.ts` now accepts `TAPE_IVOL_QUOTES=<path>`.
- The script reuses the same quote-source loader as `d:ivol`, including theta
  bootstrap and discovered-chain JSON support.
- Snapshot subtitles and manifests now record the product label and quote
  source (`synthetic` or the fixture path).
- `docs/deribit-fixture-review.md` now includes a stable PNG generation command
  using `TAPE_IVOL_QUOTES` and `TAPE_IVOL_CAMERAS=all`.

**Verification**

- In `opentui-tape`: `bun run typecheck` → clean.
- In `opentui-tape`:
  `TAPE_IVOL_QUOTES=/tmp/theta-deribit-bootstrap-default.json TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-ivol-fixture-snap TAPE_IVOL_CAMERAS=balanced bun run snap:ivol`
  → exit `0`; wrote 5 raster PNGs plus `manifest.ivol-raster.json`.
- Manifest confirmed `quoteSource=/tmp/theta-deribit-bootstrap-default.json`,
  `productLabel=deribit BTC`, and no projection clipping for balanced/native.

## 2026-05-11 · Checkpoint 194 — Source diagnostics detect per-stream stale age

**Trigger**

The Deribit footer was checking source age from the newest event across trades
and books. That can hide a stalled book stream whenever trades continue to flow,
which is the wrong failure mode for live source review.

**What landed**

- Source diagnostics now compute displayed age/staleness from the oldest
  observed stream timestamp.
- A fresh trade no longer masks a stale book stream, and vice versa.
- Added a regression test covering divergent trade/book timestamps.

**Verification**

- In `opentui-tape`: `bun test tests/source-diagnostics.test.ts tests/source-diagnostics-panel.test.ts`
  → 11 pass, 0 fail, 16 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-11 · Checkpoint 193 — Deribit fixture review docs

**Trigger**

Now that both `d:ivol` and `d:options` can read theta bootstrap fixtures, the
cross-repo review loop needs to be easy to find without making
`opentui-tape` depend on `tape-sources`.

**What landed**

- Added `docs/deribit-fixture-review.md`.
- Documented the fixture boundary:
  `tape-sources` creates `/tmp/theta-deribit-bootstrap.json`; `opentui-tape`
  consumes it through `--quotes=...`.
- Added runnable commands for:
  - generating a bounded Deribit BTC option-chain fixture
  - reviewing the IV surface
  - reviewing the split calls/puts options chain
- Added a current policy note: do not commit live Deribit fixtures by default;
  use `/tmp` unless a tiny sanitized static fixture becomes useful.
- Linked the fixture workflow from `docs/deribit-demo.md`.

**Verification**

- Docs-only checkpoint; no code tests required.
- Reviewed commands against the currently verified CP191/CP192 smoke paths.

## 2026-05-11 · Checkpoint 192 — Options demo reads theta bootstrap fixtures

**Trigger**

CP191 made the IV surface demo understand the theta/Deribit bootstrap artifact.
The split calls/puts options demo should consume the same boundary artifact so
fixture review can compare chain tables and IV surface geometry from one file.

**What landed**

- `demos/options.ts` now accepts `--quotes=<file>` or a positional quote file.
- The demo reuses the IV quote-source loader, so theta bootstrap fixtures,
  discovered-chain JSON, JSON arrays, and JSONL rows all share one parsing path.
- Expiry and strike selectors are derived from the loaded quotes instead of the
  synthetic grid.
- The title includes fixture source metadata such as `deribit BTC`.
- Synthetic mode remains the default and uses its own grid constants.
- Screenshot manifests keep expiry as a stable string even when a fixture uses
  numeric expiry keys.

**Smoke**

- Ran:
  `timeout 2 bun run d:options --quotes=/tmp/theta-deribit-bootstrap-default.json --metric=iv --theme=surface`
- Result:
  - timed out as expected for a live TUI (`exit=124`)
  - no application error; stderr only showed Bun's command echo

**Verification**

- In `opentui-tape`: `bun test tests/options-metrics.test.ts tests/ivol-demo.test.ts`
  → 24 pass, 0 fail, 92 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-11 · Checkpoint 191 — IV demo reads theta bootstrap fixtures

**Trigger**

`tape-sources` can now produce a theta bootstrap fixture with bounded Deribit
option quotes. `opentui-tape` should be able to render that artifact without
importing `tape-sources` or making the render library venue-aware.

**What landed**

- Added `IvolQuoteSource` helpers in `demos/ivol-surface-demo.ts`.
- `--quotes=<file>` now accepts:
  - existing JSONL quote rows
  - existing JSON quote arrays
  - discovered chain JSON with `chain.quotes`
  - theta bootstrap fixture JSON with `optionChain.quotes`
- Deribit/theta fields are mapped into the existing demo quote shape:
  `expiryTs → expiry`, `optionType → type`, and `mark → theo`.
- The IV demo now uses fixture spot metadata (`source.referenceSpot`,
  `optionChain.spot`, or `chain.spot`) unless `--spot` is explicitly provided.
- Product labeling now shows fixture source metadata such as `deribit BTC`.
- Added tests for theta bootstrap and discovered-chain quote parsing while
  preserving JSONL compatibility.

**Smoke**

- Ran:
  `timeout 2 bun run d:ivol --quotes=/tmp/theta-deribit-bootstrap-default.json --mode=raster --y-axis=strike --raster-cell=native --theme=vol`
- Result:
  - timed out as expected for a live TUI (`exit=124`)
  - no application error; stderr only contained the existing FORCE_COLOR /
    NO_COLOR environment warning

**Verification**

- In `opentui-tape`: `bun test tests/ivol-demo.test.ts tests/ivol-surface.test.ts`
  → 28 pass, 0 fail, 197 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-11 · Checkpoint 190 — README GIF chart-mode showcase

**Trigger**

The first generated README GIF looked good but only briefly showed one mode
change. The demo should make it obvious that tape supports multiple chart
representations.

**What landed**

- Extended `recording/demo.tape` to cycle through the chart-mode key (`m`) six
  times before changing depth/group/theme.
- Added a recording-pipeline test that keeps the mode-cycle behavior from
  accidentally shrinking back to one keypress.
- Regenerated `docs/media/demo.gif` at `1000x620`; new artifact is ~5.5 MB.

**Verification**

- In `opentui-tape`: `bun test tests/recording-pipeline.test.ts`
  → 5 pass, 0 fail, 13 expect() calls.
- In `opentui-tape`: `bash recording/record-all.sh demo`
  → regenerated `docs/media/demo.gif`.
- In `opentui-tape`: `file docs/media/demo.gif`
  → `GIF image data, version 89a, 1000 x 620`.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-11 · Checkpoint 188 — README demo GIF recorder

**Trigger**

`opentui-aestheta` recently added a programmable VHS-based GIF recording
pipeline. `opentui-tape` already had `docs/media/demo.gif`, but no repeatable
workflow for refreshing it.

**What landed**

- Added `recording/demo.tape` for the default synthetic desk demo.
- Added `recording/record-all.sh` with the same stem-targeting workflow used by
  `opentui-aestheta`.
- Added `recording/README.md` documenting the synthetic-only docs-media rule and
  refresh commands.
- Added `bun run record` and `bun run record:demo`.
- Added tests to keep the README tape synthetic-only and pointed at
  `docs/media/demo.gif`.
- Regenerated `docs/media/demo.gif` through VHS at `1000x620`.

**Notes**

- This intentionally does not touch Deribit. README media should be refreshable
  without credentials, network access, or public-market timing variance.
- Future docs polish can add separate tapes for options/ivol if the README
  wants more than one hero GIF.

**Verification**

- In `opentui-tape`: `bun test tests/recording-pipeline.test.ts`
  → 4 pass, 0 fail, 11 expect() calls.
- In `opentui-tape`: `bash recording/record-all.sh demo`
  → regenerated `docs/media/demo.gif`.
- In `opentui-tape`: `file docs/media/demo.gif`
  → `GIF image data, version 89a, 1000 x 620`.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-11 · Checkpoint 189 — Replay empty-root sidecar guidance

**Trigger**

The direct sidecar path already exits cleanly, but `--list`/`--pick` still gave
generic "no sessions" guidance when the selected recordings root contained only
sidecars or an incomplete package. That can happen after a user browses into a
recording directory and points tooling at the wrong level.

**What landed**

- Added `formatNoRecordingSessionsMessage(...)` in `demos/replay-files.ts`.
- `demos/replay.ts --list`, `--latest`, and interactive `--pick` now reuse the
  same richer no-session guidance.
- Empty roots containing `recording.book.jsonl` or `recording.jsonl.tsidx` now
  explicitly say those are sidecars and point to `recording.tape.json`, the
  session directory, or the main tick JSONL.
- Incomplete session directories with `recording.jsonl` but no manifest now
  tell the user to pass the tick JSONL directly or finalize/package the session.

**Verification**

- In `opentui-tape`: `bun test tests/replay-files.test.ts tests/tui/replay-cli.test.ts`
  → 24 pass, 0 fail, 65 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 187 — Deribit demo readiness

**Trigger**

After CP185/CP186, the remaining question was whether the actual Deribit desk
path is ready for human demo/review against live data, not just fixture data.

**What landed**

- Added [docs/deribit-demo.md](docs/deribit-demo.md) with:
  - live desk command
  - non-interactive record-smoke command
  - replay command
  - sidecar warning
  - current limits and auth note
- Ran a fresh live Deribit record smoke:
  - `env -u FORCE_COLOR TAPE_SCREENSHOT_DIR=/tmp/opentui-deribit-demo-ready-... TAPE_ERROR_LOG=... NO_COLOR=1 bun run demos/desk.ts --source=deribit --instrument=BTC-PERPETUAL --source-timeout-ms=10000 --record-smoke-ms=5000`
  - exit `0`
  - empty stderr
  - package files: tick JSONL, book JSONL, ts index, preview PNG, manifest
  - manifest: `source=deribit`, `instrumentId=BTC-PERPETUAL`, `currency=BTC`,
    `tickCount=6`, `bookCount=14`, `previewWidth=640`, `previewHeight=384`

**Demo readiness**

- Ready for local review with public Deribit market data.
- Current path does not require credentials. The `.env` credentials in
  `tape-sources` become relevant when private/authenticated flows land.

**Verification**

- Manual live smoke as above → exit `0`, empty stderr, finalized Deribit
  package manifest with tick/book counts and preview metadata.

## 2026-05-10 · Checkpoint 186 — Deribit replay package fixture

**Trigger**

We need confidence that a live Deribit recording package is reviewable, and
that accidentally passing sidecar files (`recording.book.jsonl` or
`recording.jsonl.tsidx`) fails before terminal rendering starts.

**What landed**

- Added a PTY replay test that creates a Deribit-shaped recording session with:
  - `recording.jsonl` ticks for `BTC-PERPETUAL`
  - `recording.book.jsonl` order-book snapshots
  - `recording.jsonl.tsidx`
  - `recording.tape.json` carrying `source=deribit`, instrument, currency,
    counts, and review tags
- The test launches `demos/replay.ts <session-dir> --fast` through the TUI test
  harness and verifies the replay title, manifest tag, instrument text, and
  `books=stream:` badge.
- Added CLI assertions that book and timestamp-index sidecars exit with code
  `2`, empty stdout, and targeted stderr hints before renderer startup.

**Notes**

- The sidecar guard was already covered at the pure resolver layer. This adds
  the integration proof that the CLI path does not enter alternate-screen /
  renderer behavior for the same mistake.

**Verification**

- In `opentui-tape`: `bun test tests/tui/replay-deribit-session-pty.test.ts`
  → 2 pass, 0 fail, 11 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 185 — Source diagnostics panel polish

**Trigger**

The live Deribit demo needs a footer status that is readable at a glance. The
first source panel worked, but `src live` could hide stale health during quiet
periods, and row tokens used whitespace (`t 12`) that was harder to scan beside
the existing title status format.

**What landed**

- Added pure source-panel formatting helpers so demo chrome text can be tested
  without rendering a TUI frame.
- Switched row tokens to explicit key/value labels: `t=12 b=4 age=300ms`.
- Health now remains visible when it differs from the phase, e.g.
  `src live/stale · t=1 b=8 age=7s`.
- Error details are clipped with ASCII `...` before drawing so narrow panels do
  not smear stale terminal contents.
- Visual snapshots now cover live, stale, and error panel states.

**Notes**

- The panel remains demo-local. It is still app chrome, not a finance renderable
  for `src/`; the later theta app / `opentui-aestheta` pass can decide whether
  this becomes a reusable status component.

**Verification**

- In `opentui-tape`: `bun test tests/source-diagnostics-panel.test.ts tests/visual/source-diagnostics-panel.visual.test.ts`
  → 7 pass, 0 fail, 3 snapshots, 11 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 184 — Deribit live record smoke

**Trigger**

CP183 added `--record-smoke-ms`; the next proof was a real Deribit run that
records live source events and exits through the finalized recording path.

**What landed**

- Ran a live Deribit desk smoke with:
  `TAPE_SCREENSHOT_DIR=/tmp/opentui-deribit-record-smoke... bun run demos/desk.ts --source=deribit --instrument=BTC-PERPETUAL --source-timeout-ms=10000 --record-smoke-ms=3000`.
- The run exited `0`.
- It produced a packaged session with tick JSONL, book JSONL, ts index, preview
  PNG, and manifest.
- Manifest evidence:
  - `source: "deribit"`
  - `instrumentId: "BTC-PERPETUAL"`
  - `currency: "BTC"`
  - `tickCount: 1`
  - `bookCount: 8`
  - `previewWidth: 640`
  - `previewHeight: 384`
  - tags `source:deribit`, `instrument:BTC-PERPETUAL`

**Notes**

- Stderr only contained the known Bun `NO_COLOR` / `FORCE_COLOR` warning from
  the shell environment.
- Tick count was low over the 3s window, but book flow was healthy. Future smoke
  review should use a longer window or a more active instrument if trade count
  matters.

**Verification**

- Manual live smoke as above → exit `0`, packaged recording created with
  finalized manifest and replay sidecars.

## 2026-05-10 · Checkpoint 183 — Desk record-smoke mode

**Trigger**

The next queue needs a Deribit live recording smoke, but driving it manually
through terminal keypresses is brittle. Now that CP182 made quit-time
finalization reliable, the demo needs a small automation hook that can start
recording, wait briefly, finalize, and exit on its own.

**What landed**

- Added `--record-smoke-ms=N` to `desk.ts`.
- The flag starts recording shortly after startup, waits `N` milliseconds, then
  exits through the same async shutdown/finalization path as `q`.
- Added `demos/desk-smoke-controls.ts` with focused parsing tests.
- Added a CLI smoke test that runs the desk demo without manual key input and
  asserts the generated manifest has `endedAt`, counts, and source metadata.

**Notes**

- The covered test uses synthetic source so it is deterministic and CI-safe.
  The same flag is intended for local Deribit smoke:
  `TAPE_SCREENSHOT_DIR=/tmp/tape-smoke bun run demos/desk.ts --source=deribit --record-smoke-ms=3000`.

**Verification**

- In `opentui-tape`: `bun test tests/desk-smoke-controls.test.ts tests/tui/desk-record-smoke-cli.test.ts`
  → 4 pass, 0 fail, 13 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 182 — Recording finalization on quit

**Trigger**

The normal `c` stop path wrote final recording manifests with counts, preview
dimensions, source metadata, and `endedAt`. Quitting while recording only did
best-effort buffer flush/preview work, which could leave a live-stream smoke
recording looking unfinished in the replay picker.

**What landed**

- Added `demos/recording-manifest.ts` for pure initial/final manifest helpers.
- `desk.ts` now uses the same manifest helpers for record start, normal stop,
  and quit/signal shutdown.
- `shutdown(...)` is async and awaits active recording finalization before
  destroying the renderer and exiting.
- Added helper tests for synthetic and Deribit recording metadata.
- Added a real PTY regression that starts desk, presses `c`, waits for the
  recording directory, presses `q`, and asserts the final manifest has
  `endedAt`, tick/book counts, preview dimensions, source metadata, and tags.

**Notes**

- The PTY test intentionally waits for the recording directory on disk rather
  than checking the `REC` title badge; at 160 columns the title can clip the
  badge off the right edge, while the artifact boundary is the actual behavior
  we need to protect.

**Verification**

- In `opentui-tape`: `bun test tests/tui/desk-record-pty.test.ts tests/recording-manifest.test.ts`
  → 4 pass, 0 fail, 17 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 181 — Recording source metadata

**Trigger**

Before leaning harder on Deribit recording smoke, packaged recording manifests
should preserve the source mode and instrument directly. Tags already carried
some of this information, but review/replay tooling should not have to parse
tags to know which venue/instrument created a session.

**What landed**

- `RecordingManifest` and `RecordingSessionInfo` now support `source`,
  `instrumentId`, and `currency`.
- `desk.ts` writes source metadata when recording starts and when it finalizes
  counts/preview metadata.
- `packageFlatRecordingSession(...)` preserves source metadata from existing
  manifests.
- Replay list rows show source/instrument when present, e.g.
  `deribit:BTC-PERPETUAL`.
- Replay list search now indexes source, instrument, and currency metadata.

**Verification**

- In `opentui-tape`: `bun test tests/replay-files.test.ts tests/replay-list.test.ts`
  → 31 pass, 0 fail, 88 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 180 — Replay picker PTY navigation

**Trigger**

CP178 covered search and confirm through the real replay picker, but paging and
movement keys were still only covered at the pure parser/window level. Those
keys matter when the recording directory grows past the first visible page.

**What landed**

- Extended `tests/tui/replay-picker-pty.test.ts`.
- The test now creates an isolated recording root per scenario.
- Added a real PTY flow that creates 12 packaged recordings, confirms the
  initial selection marker, pages down with `d`, moves up with `k`, and quits
  cleanly with `q`.

**Verification**

- In `opentui-tape`: `bun test tests/tui/replay-picker-pty.test.ts` → 2 pass,
  0 fail, 3 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 179 — Source diagnostics panel

**Trigger**

CP177 made source diagnostics structured enough for dashboard/status surfaces,
but desk Deribit mode still only surfaced the compact title text. We need a
small renderable that can sit in a status row and make source health visible
without each future app reparsing strings.

**What landed**

- Added `SourceDiagnosticsPanelRenderable` in `demos/source-diagnostics-panel.ts`.
- Added visual snapshots for live and error states.
- The panel renders compact row labels (`t`, `b`, `err`) so narrow footer
  layouts do not truncate error context into unreadable fragments.
- `createDemoLayout(...)` can now opt into a source diagnostics panel.
- `desk.ts --source=deribit` wires the panel with the same summary state used
  by the title status.

**Notes**

- This remains demo-local rather than exported from `src/`: source lifecycle
  status is app chrome until the theta app and `opentui-aestheta` settle on the
  reusable status-card/navigation pattern.

**Verification**

- In `opentui-tape`: `bun test tests/visual/source-diagnostics-panel.visual.test.ts tests/source-diagnostics.test.ts`
  → 8 pass, 0 fail, 2 snapshots, 13 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 178 — Replay picker PTY search

**Trigger**

The replay picker had pure parser/window tests, and CP176 covered bad-target
CLI exits. The remaining UX risk was the real interactive picker path: readline
input, search filtering, confirm, and handoff into the OpenTUI replay renderer.

**What landed**

- Added `tests/tui/replay-picker-pty.test.ts`.
- The test synthesizes two packaged recording sessions under a temp
  `TAPE_SCREENSHOT_DIR`.
- It launches `demos/replay.ts --pick --fast` through the shared real-PTY
  harness, searches with `/needle`, confirms the filtered session, and asserts
  the replay renderer starts with the expected title/speed state.

**Notes**

- This intentionally uses packaged sessions rather than flat JSONL files so the
  picker path exercises the same manifest boundary real recordings use.

**Verification**

- In `opentui-tape`: `bun test tests/tui/replay-picker-pty.test.ts` → 1 pass,
  0 fail, 2 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 177 — Source diagnostics summary

**Trigger**

The desk title now has compact source diagnostics, but future dashboard/status
surfaces should not parse that title text. They need a structured summary with
health, rows, and optional detail text that can be styled by a renderable.

**What landed**

- Added `DemoSourceHealth`, `DemoSourceSummaryRow`, and `DemoSourceSummary`.
- Added `summarizeSourceDiagnostics(...)`.
- Summary output includes overall health, phase title, tick/book rows, age row
  when timestamps are available, error row when streams fail, and compact
  detail text for the latest error.
- Stale and error states are elevated explicitly so a future renderable can
  colour/status them without reimplementing source logic.

**Verification**

- In `opentui-tape`: `bun test tests/source-diagnostics.test.ts` → 6 pass,
  0 fail, 9 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 176 — Replay sidecar CLI guardrail

**Trigger**

A bad replay target such as `*.book.jsonl` or `*.jsonl.tsidx` used to create
rough terminal UX: the replay path could enter renderer startup and leave the
user staring at control sequences until the process was force-killed. The pure
resolver already rejects those sidecars, but the user-visible CLI boundary
needed a regression test proving it exits before OpenTUI starts.

**What landed**

- Added `tests/tui/replay-cli.test.ts`.
- The test runs `bun demos/replay.ts <bad sidecar>` as a child process.
- It asserts exit code `2`, the helpful sidecar message, and no alternate-screen
  marker or demo help/title text in stdout.
- Covered both order-book sidecars and timestamp-index sidecars.

**Notes**

- This is intentionally process-level rather than a pure unit test: the bug was
  the order of CLI validation vs renderer creation.
- The test strips `FORCE_COLOR` and sets `NO_COLOR` to avoid environment-specific
  Bun colour warnings from becoming snapshot noise.

**Verification**

- In `opentui-tape`: `bun test tests/tui/replay-cli.test.ts` → 2 pass,
  0 fail, 12 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 175 — Desk source diagnostics wiring

**Trigger**

CP174 introduced source diagnostics as data. Desk Deribit mode still needed to
consume that state instead of manually maintaining one-off `sourceStatus`,
`sourceTickCount`, and `sourceBookCount` variables.

**What landed**

- `desk.ts` now owns a `DemoSourceDiagnostics` value for source state.
- Preflight samples seed diagnostic tick/book counts.
- Live trade/book events update diagnostics with counts and latest timestamps.
- Stream/startup errors update per-stream error counts and keep writing the
  detailed stack to the existing error artifact.
- Desk title status now uses `formatSourceDiagnostics(...)`, producing compact
  state like `preflight t=... b=...`, `connecting t=... b=...`,
  `live t=... b=...`, and `error t=... b=... err=...`.

**Verification**

- In `opentui-tape`: `bun test tests/source-diagnostics.test.ts tests/source-adapter.test.ts tests/source-deribit.test.ts tests/source-controls.test.ts`
  → 16 pass, 0 fail, 34 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.
- Smoke: `timeout 2 bun run demos/desk.ts --source=synthetic` reached timeout
  as expected for a live demo.

## 2026-05-10 · Checkpoint 174 — Source diagnostics helper

**Trigger**

Desk Deribit mode now streams trades/books, but status text was assembled
inline in `desk.ts` as a single mutable string. The next source refinements need
counts, phases, stale detection, and stream errors to be represented as data
before they are shown in a dashboard/status surface.

**What landed**

- Added `demos/source-diagnostics.ts`.
- Added `DemoSourceDiagnostics` with phase, tick/book counts, last trade/book
  timestamps, per-stream error counts, and compact last-error text.
- Added helpers for phase transitions, preflight samples, live trade/book
  events, stream errors, and compact formatting.
- Added focused tests for synthetic, preflight, live, stale, and error states.

**Verification**

- In `opentui-tape`: `bun test tests/source-diagnostics.test.ts` → 4 pass,
  0 fail, 6 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 173 — IV demo PTY coverage

**Trigger**

`opentui-aestheta/packages/tui-test` now exposes semantic real-PTY locators and
terminal snapshots. `opentui-tape` should consume that shared harness so demo
regressions are caught at the same level users experience them: real stdin,
real stdout, and a parsed terminal screen.

**What landed**

- Added `@aestheta/tui-test` as a local dev dependency.
- Added `tests/tui/ivol-pty.test.ts`.
- The new PTY tests launch `demos/ivol.ts` as a real Bun process, assert the
  default `raster/native` surface state, press hotkeys for camera/cell/legend/
  axes/mesh, and snapshot visible title state.
- `test`, `test:watch`, and `prepublishOnly` now include `tests/tui/*.test.ts`;
  `test:tui` runs only the real-PTY slice.

**Notes**

- OpenTUI style boundaries can split help text into styled spans, so help-row
  assertions intentionally use regexes like `/legend.on/` rather than assuming
  spaces are plain ASCII cells.
- The test width is 180 columns so long hotkey help text is not clipped before
  assertions read it.

**Verification**

- In `opentui-tape`: `bun run test:tui` → 3 pass, 0 fail, 3 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 172 — Desk Deribit live streams

**Trigger**

The desk demo could prove Deribit data via a bounded preflight, but the
prototype needs to continue consuming live venue streams after startup. The
generic source runner and Deribit adapter factory are now in place, so the desk
can wire live trades/books into existing panels without importing exchange code
directly.

**What landed**

- `desk.ts --source=deribit` now creates a live Deribit adapter after the
  preflight sample and starts the generic live source runner.
- Live trades feed the chart rebuild buffer, trade tape, info bar, volume pane,
  live price line, recorder, and PerfHud.
- Live books feed the order-book/depth panel and book recorder.
- The title bar shows live tick/book counts and stream errors are written to
  the error artifact without killing the renderer.
- Synthetic tick handling now shares the same panel mutation helper used by
  live source ticks.

**Notes**

- This is still prototype-grade live mode: reconnect/gap/rate-limit diagnostics
  are not yet first-class UI rows. The next polish should make those diagnostics
  visible in a stable status surface.

**Verification**

- In `opentui-tape`: `bun test tests/source-adapter.test.ts tests/source-deribit.test.ts tests/source-controls.test.ts` → 12 pass,
  0 fail, 28 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.
- Smoke: `timeout 10 bun run demos/desk.ts --source=deribit --instrument=BTC-PERPETUAL --source-timeout-ms=10000`
  reached timeout as expected; stderr only contained Bun colour-env warning.
- Smoke: `timeout 2 bun run demos/desk.ts --source=synthetic` reached timeout
  as expected; stderr only contained Bun colour-env warning.

## 2026-05-10 · Checkpoint 171 — Deribit adapter factory

**Trigger**

Preflight and live desk mode should share the same dynamic Deribit adapter
construction. Keeping that factory in `source-deribit.ts` preserves the
no-hard-dependency boundary while avoiding duplicated import/client setup.

**What landed**

- Added `createDeribitDemoSource(...)`.
- `runDeribitPreflight(...)` now uses the shared factory.
- The factory keeps the default reconnect behavior opt-in and local to Deribit
  demo use.

**Notes**

- This is intentionally small but important: `desk.ts` can now create a live
  adapter without importing `tape-sources` directly.

**Verification**

- In `opentui-tape`: `bun test tests/source-deribit.test.ts` → 2 pass,
  0 fail, 2 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 170 — Generic live source runner

**Trigger**

Deribit desk mode needs continuous trade/book streams, but `desk.ts` should not
own the low-level async-iterable pump mechanics. The bridge layer already maps
source events into tape shapes, so it is the right place for a small cancellable
live runner.

**What landed**

- Added `startSourceLive(...)` to `demos/source-adapter.ts`.
- The runner starts trade and book pumps concurrently, maps events into
  `Tick` / `OrderBookSnapshot`, forwards book depth, and exposes a `close()`
  method plus a `done` promise.
- Stream errors are routed to an optional `onError` callback instead of
  creating unhandled rejections.
- Added tests for live pumping, cancellation, depth pass-through, and error
  routing.

**Notes**

- This remains adapter-neutral. Deribit wiring will use the same runner as any
  future venue adapter.

**Verification**

- In `opentui-tape`: `bun test tests/source-adapter.test.ts` → 7 pass,
  0 fail, 18 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 169 — Desk Deribit preflight mode

**Trigger**

The desk demo can parse source flags and has a Deribit preflight helper, but the
user-facing launch path still needed to call the helper and surface the sample
inside the existing OpenTUI panels.

**What landed**

- `desk.ts --source=deribit` now runs a bounded Deribit preflight before
  creating the renderer.
- The title bar shows a compact preflight status summary.
- The bounded sample seeds the trade tape, chart rebuild buffer, live price
  marker, and order book panel.
- Non-synthetic source launches no longer continue with synthetic ticks after
  the preflight sample; live streaming is the next explicit checkpoint.

**Notes**

- This is deliberately a preflight/sample mode, not a full live Deribit desk.
  It proves the adapter path can safely hand data to the OpenTUI panels without
  pretending a synthetic stream is real venue flow.

**Verification**

- In `opentui-tape`: `bun test tests/source-deribit.test.ts tests/source-controls.test.ts tests/source-adapter.test.ts` → 10 pass,
  0 fail, 22 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.
- Smoke: `timeout 2 bun run demos/desk.ts --source=synthetic` reached timeout
  as expected for a live demo; stderr only contained Bun colour-env warning.
- Smoke: `timeout 8 bun run demos/desk.ts --source=deribit --instrument=BTC-PERPETUAL --source-timeout-ms=10000`
  reached timeout as expected after startup; stderr only contained Bun
  colour-env warning.

## 2026-05-10 · Checkpoint 168 — Deribit desk preflight helper

**Trigger**

The demo source switch needs a guarded live Deribit touchpoint, but
`opentui-tape` should not gain a hard dependency on exchange adapters. The
Deribit path should load the sibling implementation only when explicitly used.

**What landed**

- Added `demos/source-deribit.ts`.
- `runDeribitPreflight(...)` dynamically imports the sibling
  `tape-sources/packages/deribit` adapter, creates a public client, and collects
  a bounded trade/book sample through the existing source bridge.
- Added compact preflight summary formatting for startup/status messages.
- Added unit coverage for formatting populated and empty samples.

**Notes**

- The dynamic import keeps default synthetic demo runs independent from
  `tape-sources`.
- This checkpoint adds the helper but does not yet call it from `desk.ts`.

**Verification**

- In `opentui-tape`: `bun test tests/source-deribit.test.ts tests/source-adapter.test.ts` → 7 pass,
  0 fail, 14 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-10 · Checkpoint 167 — Desk source flag plumbing

**Trigger**

The desk demo now has source flag parsing, but `desk.ts` still ignored that
selection. Before live Deribit rendering, the visible UI and recordings need to
acknowledge the chosen source and instrument.

**What landed**

- `desk.ts` now parses `--source`, `--instrument`, `--currency`,
  `--source-depth`, and `--source-timeout-ms`.
- The title bar includes a compact source tag.
- Non-synthetic launches use the requested instrument as the visible symbol.
- Recording manifests now tag sessions with `source:<kind>` and
  `instrument:<id>`, while preserving any user-provided `TAPE_RECORD_TAGS`.

**Notes**

- This checkpoint does not start live Deribit streams yet. It makes the
  source-selection state visible and durable first.

**Verification**

- In `opentui-tape`: `bun test tests/source-controls.test.ts tests/replay-files.test.ts` → 22 pass,
  0 fail, 52 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 166 — Deribit phase queue sync

**Trigger**

CP165 landed in the sibling `tape-sources` repo, so the `opentui-tape` phase
queue needed to stop advertising the combined dashboard smoke as still next.

**What landed**

- Updated the `Next` queue to prioritize the actual remaining OpenTUI work:
  `desk.ts` source flag integration, bounded sample usage, and source
  diagnostic status surfacing.
- Updated `Recent` to include CP165 as a cross-repo Deribit milestone.

**Verification**

- Docs-only; no tests run.

## 2026-05-09 · Checkpoint 164 — Bounded source bridge sampling

**Trigger**

The demo source switch needs a safe way to touch a live adapter without leaving
trade/book subscriptions running after a smoke sample completes. The existing
bridge could collect separate bounded streams, but it did not offer one
coordinated timeout/abort wrapper for dashboard-style sampling.

**What landed**

- Added `collectSourceSample(...)` to `demos/source-adapter.ts`.
- The helper collects trades and books concurrently, forwards caller aborts,
  enforces an optional timeout, passes book depth through, and aborts the
  internal controller in `finally`.
- `collectSourceTicks(...)` and `collectSourceBooks(...)` now return an empty
  array for non-positive limits and swallow abort-like errors only when their
  own signal was aborted.
- Added tests for bounded sampling, depth pass-through, subscription abort, and
  timeout partial samples.

**Notes**

- This keeps live demo probes from becoming runaway subscriptions. It also gives
  the future `desk.ts --source=deribit` path a reusable preflight primitive.

**Verification**

- In `opentui-tape`: `bun test tests/source-adapter.test.ts` → 5 pass,
  0 fail, 12 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 163 — Demo source flag vocabulary

**Trigger**

The next desk integration needs a stable CLI vocabulary before any live source
is wired into the renderer. Synthetic should remain the default, while Deribit
must be explicit and carry enough instrument/depth/timeout detail for guarded
smoke paths.

**What landed**

- Added `demos/source-controls.ts`.
- Added `--source=synthetic|replay|deribit`, `--instrument=...`,
  `--currency=...`, `--source-depth=...`, and `--source-timeout-ms=...`
  parsing helpers.
- Kept `synthetic` as the default source.
- Added formatting for compact title/status text.
- Added unit coverage for defaults, Deribit parsing, and invalid inputs.

**Notes**

- This is intentionally only the vocabulary checkpoint. The renderer is still
  on the synthetic path until the bounded bridge guardrails land.

**Verification**

- In `opentui-tape`: `bun test tests/source-controls.test.ts` → 3 pass,
  0 fail, 8 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 162 — Demo source adapter bridge

**Trigger**

The Deribit adapter is ready for integration, but `opentui-tape` should not
import venue packages directly. The demos need a tiny bridge from
source-adapter-shaped events into tape's existing `Tick` and
`OrderBookSnapshot` shapes.

**What landed**

- Added `demos/source-adapter.ts`.
- Trade events map into `Tick`, translating taker `buy` → `ask`, `sell` →
  `bid`, and unknown → `trade` for the existing `TradeTape` colour semantics.
- Book events map into `OrderBookSnapshot`, filtering non-finite levels and
  sorting bids/asks into tape's expected price ordering.
- Added bounded collection helpers for ticks and books.
- Added tests for trade mapping, book ordering, and bounded collection.

**Notes**

- This bridge is intentionally structural. It does not import `tape-sources`
  or Deribit code, preserving the a-la-carte package boundary.

**Verification**

- In `opentui-tape`: `bun test tests/source-adapter.test.ts` → 3 pass,
  0 fail, 6 expect() calls.
- In `opentui-tape`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 161 — Deribit bounded option smoke

**Trigger**

Option ticker smoke checks need a bounded fan-out. Fetching every option ticker
for an underlying is too expensive for an everyday smoke command.

**What landed**

- Added `limit` to the Deribit `optionTickers()` request shape.
- `DeribitJsonRpcPublicClient.optionTickers()` now slices the filtered option
  instrument list before calling `public/ticker`.
- Added deterministic coverage proving ticker calls are limited.
- Added `TAPE_DERIBIT_OPTIONS_SMOKE=1` for a live one-option sample.
- Added `bun run smoke:deribit` to run public, auth, and bounded option smoke
  tests together.

**Verification**

- In `tape-sources`: `bun test packages/*/tests/*.test.ts` → 29 pass,
  0 fail, 76 expect() calls, 3 skipped smoke tests.
- In `tape-sources`: `bun run typecheck` → clean.
- In `tape-sources`: `bun run smoke:deribit` → 3 pass, 0 fail,
  6 expect() calls.

## 2026-05-09 · Checkpoint 160 — Deribit WebSocket reconnect/backoff

**Trigger**

The transport could report disconnects, but long-running live demos need an
opt-in way to reconnect without changing the adapter contract.

**What landed**

- Added `reconnectMaxAttempts`, `reconnectBaseDelayMs`, and injectable `sleep`
  to `DeribitJsonRpcPublicClient`.
- WebSocket subscriptions can now reconnect after close while preserving the
  same async iterable consumer path.
- Reconnect attempts emit normalized `reconnect` diagnostics with
  `retryAfterMs`.
- Default behavior remains unchanged (`reconnectMaxAttempts` defaults to 0).
- Added deterministic fake-WebSocket coverage for reconnect and resubscribe.

**Verification**

- In `tape-sources`: `bun test packages/*/tests/*.test.ts` → 29 pass,
  0 fail, 75 expect() calls, 2 skipped smoke tests.
- In `tape-sources`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 159 — Deribit source smoke CLI

**Trigger**

Before wiring Deribit into the full OpenTUI desk, we need a narrow executable
that proves the `ExchangeAdapter` path end to end: transport → adapter →
normalized instruments/trades/books → plain summary output.

**What landed**

- Added `bun run source:deribit` in `tape-sources`.
- Added `scripts/deribit-source-smoke.ts`, a focused live source smoke entry.
- Added reusable smoke helpers for parsing CLI flags, bounded collection, and
  summary formatting.
- Added tests with a fixture adapter, so the workflow is covered without live
  network access.

**Usage**

- `bun run source:deribit --instrument=BTC-PERPETUAL --trades=3 --books=1`
- Optional flags: `--currency=BTC`, `--timeout-ms=10000`,
  `--trades=N`, `--books=N`.

**Notes**

- This is not the big TUI source switch yet. It is the deliberately small
  checkpoint that gives the next OpenTUI integration a known-good source path.

**Verification**

- In `tape-sources`: `bun test packages/*/tests/*.test.ts` → 28 pass,
  0 fail, 72 expect() calls, 2 skipped smoke tests.
- In `tape-sources`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 158 — Deribit HTTP rate-limit diagnostics

**Trigger**

Before the demos consume live source data, HTTP failures need enough structure
for app-level status surfaces. Deribit rate limits should be observable as
diagnostics, not just opaque thrown errors.

**What landed**

- Added client-level diagnostics to `DeribitJsonRpcPublicClient`.
- HTTP 429 responses now emit a normalized `rate-limit` diagnostic.
- `Retry-After` headers are parsed into `retryAfterMs` when present.
- Added fake-fetch coverage for 429 handling.

**Notes**

- WebSocket reconnect/backoff is still queued separately; this checkpoint only
  hardens request/response JSON-RPC paths.

**Verification**

- In `tape-sources`: `bun test packages/*/tests/*.test.ts` → 26 pass,
  0 fail, 68 expect() calls, 2 skipped smoke tests.
- In `tape-sources`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 157 — Deribit env-gated smoke helpers

**Trigger**

The local `.env` has Deribit credentials, but normal unit tests should remain
secret-free and deterministic. We need a clean path for opt-in authenticated
smoke checks without leaking values into logs or commits.

**What landed**

- Added Deribit env parsing helpers for local `.env`-style text.
- Added credential extraction that returns `null` when either required field is
  missing.
- Added a redaction helper for future diagnostics/debug output.
- Extended smoke tests with an authenticated token check gated by
  `TAPE_DERIBIT_AUTH_SMOKE=1`.
- The default suite still skips live public and auth smoke tests.

**Verification**

- In `tape-sources`: `bun test packages/*/tests/*.test.ts` → 25 pass,
  0 fail, 66 expect() calls, 2 skipped smoke tests.
- In `tape-sources`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 156 — Deribit auth helper

**Trigger**

Credentials are now available locally in `tape-sources/.env`, and later private
or authenticated public flows will need a narrow auth primitive. This checkpoint
adds the helper without reading secrets during normal tests.

**What landed**

- Added `authClientCredentials()` to `DeribitJsonRpcPublicClient`.
- Added `DeribitClientCredentialsAuthRequest` and `DeribitAuthToken` types.
- The helper calls Deribit's `public/auth` client-credentials flow and returns
  the token payload for later private request work.
- Added a fake-fetch test for auth request shape and token parsing.

**Notes**

- `.env` remains ignored and was not read, printed, or committed.
- Client-signature auth can be added later if we want to avoid sending the
  client secret on private infrastructure.

**References**

- Checked current Deribit authentication docs for `public/auth`, token shape,
  and HTTP/WebSocket token placement rules.

**Verification**

- In `tape-sources`: `bun test packages/*/tests/*.test.ts` → 22 pass,
  0 fail, 62 expect() calls, 1 skipped smoke test.
- In `tape-sources`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 155 — Deribit stream diagnostics

**Trigger**

Live feeds need observability before the demo starts depending on them. The UI
should receive normalized diagnostic events instead of needing to understand
Deribit channel internals.

**What landed**

- `DeribitSourceAdapter` now forwards subscription diagnostic callbacks into
  the injected public client.
- `DeribitJsonRpcPublicClient` emits diagnostics for WebSocket connect,
  disconnect, and error lifecycle events.
- Book streams track Deribit `prev_change_id` / `change_id` links and emit
  `gap` diagnostics when sequence continuity breaks.
- Added deterministic tests for WebSocket lifecycle diagnostics and book-gap
  diagnostics with an injected clock.

**Notes**

- Reconnect/backoff is still intentionally queued. This checkpoint makes the
  events observable first; the next hardening pass can decide retry policy
  without changing consumers.

**Verification**

- In `tape-sources`: `bun test packages/*/tests/*.test.ts` → 21 pass,
  0 fail, 60 expect() calls, 1 skipped smoke test.
- In `tape-sources`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 154 — Deribit public JSON-RPC transport

**Trigger**

The adapter shell needed an actual public transport implementation before a
demo source switch could be meaningful. Public market data is enough for the
next integration steps; the `.env` credentials are available for later private
flows but were intentionally not used or printed here.

**What landed**

- Added `.env` / `.env.*` ignores in `tape-sources`.
- Added `DeribitJsonRpcPublicClient`.
- HTTP JSON-RPC endpoint support covers `public/get_instruments` and
  `public/ticker` snapshots.
- WebSocket subscription support covers public `trades.*.100ms` and grouped
  `book.*.none.<depth>.100ms` streams.
- Added deterministic transport tests with injected `fetch` and `WebSocket`.
- Added an opt-in smoke test, skipped by default, enabled with
  `TAPE_DERIBIT_SMOKE=1`.

**References**

- Checked current official Deribit docs for JSON-RPC HTTP/WS endpoints,
  public subscriptions, trade channels, grouped order-book channels, ticker,
  and instruments.

**Verification**

- In `tape-sources`: `bun test packages/*/tests/*.test.ts` → 19 pass,
  0 fail, 54 expect() calls, 1 skipped smoke test.
- In `tape-sources`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 153 — Deribit adapter shell

**Trigger**

The mapper package proved raw payload normalization, but consumers still need a
single `ExchangeAdapter` shape to wire into demos or the future theta app. The
transport itself should remain injectable until we decide on HTTP/WS mechanics.

**What landed**

- Added `DeribitPublicClient`, an injected public-client interface for catalog,
  trade stream, book stream, and option ticker retrieval.
- Added `DeribitSourceAdapter`, which implements the core `ExchangeAdapter`
  contract by composing the injected client and CP152 mappers.
- Added adapter tests with a fixture client covering instrument filtering,
  trade/book streaming, and option-chain construction.
- Kept network code out of this checkpoint; the next slice can implement the
  actual public transport and smoke tests behind explicit flags.

**Verification**

- In `tape-sources`: `bun test packages/*/tests/*.test.ts` → 15 pass,
  0 fail, 46 expect() calls.
- In `tape-sources`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 152 — Deribit fixture mappers

**Trigger**

With the source contracts in place, the next lowest-risk slice was mapping
Deribit-shaped public payloads into the venue-neutral event model without
opening sockets or owning network lifecycle yet.

**What landed**

- Added `@aestheta/tape-sources-deribit`.
- Added fixture mappers for Deribit instruments, trades, order-book snapshots,
  option ticker rows, and option-chain snapshots.
- Normalized Deribit option IV percentages into decimal IV values so they line
  up with `opentui-tape` option surface expectations.
- Preserved Deribit-specific ids, sequence numbers, state, greeks, and raw
  payloads in `meta`.
- Added mapper tests using docs-shaped public payload fixtures.

**References**

- Checked current official Deribit API docs for public instruments, ticker /
  option greeks, order book, and trades before shaping the fixtures.

**Verification**

- In `tape-sources`: `bun test packages/*/tests/*.test.ts` → 12 pass,
  0 fail, 39 expect() calls.
- In `tape-sources`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 151 — Source adapter contract scaffold

**Trigger**

The next phase needs Deribit connectivity, but implementing a venue client
directly inside `opentui-tape` would blur the package boundary. The first step
was to define source contracts in the sibling `tape-sources` workspace.

**What landed**

- Added a minimal `tape-sources` package workspace.
- Added `@aestheta/tape-sources-core` with venue-neutral contracts for:
  instruments, trades, book snapshots/deltas, option-chain snapshots, source
  diagnostics, adapter capabilities, lifecycle, and cancellable subscriptions.
- Added `@aestheta/tape-sources-mock`, a deterministic in-memory adapter for
  wiring tests and demos before live venue code exists.
- Kept the contracts UI-free: no OpenTUI imports, no renderer dependencies, and
  venue-specific data remains in `meta`.

**Notes**

- The workspace root is not currently a jj repo. `opentui-tape` is, so this
  devlog checkpoint can be committed there; `tape-sources` itself will need a
  repo/jj initialization decision before its own commits can be recorded.
- Next logical step is a Deribit mapper package: fixtures in, normalized core
  events out, still without network code.

**Verification**

- In `tape-sources`: `bun test packages/*/tests/*.test.ts` → 7 pass,
  0 fail, 16 expect() calls.
- In `tape-sources`: `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 150 — Pre-Deribit breakpoint review

**Trigger**

The top queue still listed demo timeframe rebuild even though that work had
already landed earlier. Before starting exchange connectivity, the refinement
queue needed one clean pass so the next phase begins from an honest header.

**What landed**

- Trimmed the header queue to the Deribit/source-adapter phase and future-only
  visual polish ideas.
- Confirmed `demos/timeframe-controls.ts` owns timeframe rebuilds via
  `rebuildDemoTimeframe()`.
- Confirmed both desk and replay call `rebuildDisplayedBars(...)` when the
  interval hotkey changes, so interval changes rebuild the current history
  rather than only affecting future bars.
- Treat this as the logical breakpoint: next implementation work should start
  with the Deribit source contract spike from
  `docs/exchange-adapter-phase.md`.

**Verification**

- `bun test tests/timeframe-controls.test.ts tests/replay-list.test.ts
  tests/ivol-surface.test.ts tests/ivol-demo.test.ts` → 44 pass, 0 fail,
  266 expect() calls.
- `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 149 — IV raster viewport fit

**Trigger**

The camera review workflow could report projection bounds, but the renderer
still lacked a controlled way to center/scale the raster surface inside the
available viewport.

**What landed**

- Added `viewportFit` and `viewportFitPadding` to raster pixel generation.
- The raster renderer now samples projected bounds, computes a fit transform,
  and applies it consistently to the surface and frame axes.
- `IvolSurfaceChart` exposes `rasterViewportFit` and `setRasterViewportFit`.
- `demos/ivol.ts` enables viewport fit by default, adds `f` to toggle it, and
  persists the state in screenshot manifests.
- The camera snapshot script accepts `TAPE_IVOL_RASTER_FIT=true|false`.

**Verification**

- `bun test tests/ivol-surface.test.ts tests/ivol-demo.test.ts` → 26 pass,
  0 fail, 192 expect() calls.
- `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 148 — IV contour colour and alpha tuning

**Trigger**

The raster contour layer still used a hard-coded dark line and fixed opacity.
That made it difficult to review contour readability across the native raster
views and themes.

**What landed**

- Added `contourColor` and `contourAlpha` to `ivolSurfaceRasterPixels`.
- `IvolSurfaceChart` now routes contour colour through the theme axis colour
  and exposes `rasterContourAlpha` plus `setRasterContourAlpha`.
- `demos/ivol.ts` accepts `--raster-contour-alpha=0..1`, persists it in
  screenshot manifests, and shows it in help chrome.
- The ad-hoc raster snapshot script accepts
  `TAPE_IVOL_RASTER_CONTOUR_ALPHA=0..1` and records it in the manifest.

**Verification**

- `bun test tests/ivol-surface.test.ts tests/ivol-demo.test.ts` → 25 pass,
  0 fail, 188 expect() calls.
- `bun run typecheck` → clean.

## 2026-05-09 · Checkpoint 147 — Replay picker paging and search

**Trigger**

The replay picker had keyboard navigation, but longer recording folders still
needed better scanning. Restarting the command just to alter a search query was
still too much friction.

**What landed**

- Added picker actions for first/last row, page up/down, and live search.
- Interactive `--pick` now accepts `/query`, `s query`, `search query`, and
  `clear` without leaving the picker.
- Page movement uses the existing wrapping movement helper, keeping the
  implementation plain text and terminal-safe.

**Verification**

- `bun test tests/replay-list.test.ts` → 11 pass, 0 fail, 41 expect() calls.
- `bun run typecheck` → clean.

## 2026-05-08 · Checkpoint 146 — Exchange adapter phase plan

**Trigger**

We need a clean transition point from local rendering refinement into live
derivatives-market tooling. Deribit is the first venue, but the adapter boundary
must stay venue-neutral.

**What landed**

- Added `docs/exchange-adapter-phase.md`.
- The plan defines the refinement breakpoint, companion package boundary,
  initial adapter contracts, Deribit first slice, runtime expectations, demo
  integration path, and test strategy.
- Linked the plan from `DESIGN.md` under the market-data client non-goal so the
  core package boundary stays visible.

**Verification**

- `bun run typecheck` → clean.

## 2026-05-08 · Checkpoint 145 — IV camera fit metrics in snapshots

**Trigger**

After adding projection bounds, the ad-hoc screenshot workflow needed to carry
those numbers so camera reviews can see both the PNG and whether the sampled
surface clipped before being clamped.

**What landed**

- `scripts/ivol-raster-snapshots.ts` now records projection-fit summaries in
  `manifest.ivol-raster.json`.
- Each output row includes min/max projected pixel extents, finite sample
  count, clipped point count, and a `clipped` boolean.
- `nativeReview` entries include the same fit summary so the recommended manual
  review set is self-contained.

**Verification**

- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-ivol-cp145 TAPE_IVOL_CAMERAS=all
  bun run snap:ivol` → wrote all camera/cell PNGs plus manifest.
- `jq '.nativeReview' /tmp/opentui-ivol-cp145/manifest.ivol-raster.json` →
  balanced/front/steep all reported `clipped: false`.
- `bun run typecheck` → clean.

## 2026-05-08 · Checkpoint 144 — IV raster projection bounds

**Trigger**

Camera tweaks are currently judged from screenshots only. That is useful, but
it does not give tests or scripts a direct way to catch accidental clipping
before a reviewer opens the PNGs.

**What landed**

- Added `ivolSurfaceRasterProjectionBounds()`.
- The helper samples the same surface grid as the raster renderer but reports
  raw, unclamped projected extents and clipped-point counts.
- Exported the helper and its result type from the public cell-math surface.
- Added unit coverage that asserts the balanced camera fits a representative
  raster viewport without clipping.

**Verification**

- `bun test tests/ivol-surface.test.ts` → 14 pass, 0 fail,
  141 expect() calls.
- `bun run typecheck` → clean.

## 2026-05-08 · Checkpoint 143 — Text-safe replay thumbnails

**Trigger**

`--thumbs` could dump ANSI colour sequences into terminals where the preview was
not useful, which made the recording list noisy and harder to recover from.

**What landed**

- `--thumbs` now prints text-safe preview metadata by default.
- Added explicit ANSI modes via `--ansi-thumbs` or `--thumbs=ansi`.
- `--thumbs=text` / `--thumbs=metadata` document the safe mode directly.
- The interactive picker uses the same thumbnail mode rules as `--list`.

**Verification**

- `bun test tests/replay-list.test.ts` → 11 pass, 0 fail, 34 expect() calls.
- `bun run typecheck` → clean.

## 2026-05-08 · Checkpoint 142 — Replay picker keyboard navigation

**Trigger**

The replay picker still behaved like a one-shot numbered prompt. That was
fragile when scanning multiple recordings, and it encouraged users to rerun the
command after every small selection mistake.

**What landed**

- Added explicit picker action parsing for `j/k`, `n/p`, `up/down`, Enter,
  numeric jumps, and quit.
- Added wrapping selection movement so the picker can cycle through recordings.
- Added a small windowed list renderer with a visible `>` selected row. It uses
  plain text only; no alternate screen or cursor-control escape sequences.
- Wired `--pick` to loop until confirm, numeric jump, or cancel.

**Verification**

- `bun test tests/replay-list.test.ts` → 10 pass, 0 fail, 33 expect() calls.
- `bun run typecheck` → clean.

## 2026-05-08 · Checkpoint 141 — Options picker UX

**Trigger**

The options demo accepted keyboard movement, but the selected contract was not
visibly marked in the live grid. Navigation also clamped at the edges, which
felt worse than cycling through a compact option grid.

**What landed**

- Enabled `showSelection` in the options demo.
- Added wrapping selection movement for expiry and strike hotkeys.
- Help text now shows current expiry/strike index counts.
- Added focused unit coverage for selection wrapping.

**Verification**

- `bun test tests/options-selection.test.ts tests/visual/options-demo.visual.test.ts
  tests/options-metrics.test.ts` → 14 pass, 0 fail, 1 snapshot,
  47 expect() calls.
- `env -u FORCE_COLOR timeout 2 bun run d:options --metric=openInterest
  --theme=side --sens=2 --expiry=2026-03-20 --strike=95` → timed out as
  expected for live demo; stderr only contained Bun's command banner.
- `bun run typecheck` → clean.

## 2026-05-08 · Checkpoint 140 — Options split-pane visual baseline

**Trigger**

The options demo had component-level `OptionChain` visual coverage, but not a
full split-pane baseline covering the actual demo composition: title, legends,
call/put panes, comparison row, detail rows, and help chrome.

**What landed**

- Added `tests/visual/options-demo.visual.test.ts`.
- Snapshot covers the split calls/puts composition with open-interest metric,
  side heatmap theme, sensitivity, selected expiry/strike, pair comparison,
  color legend, and per-side detail rows.

**Verification**

- `bun test tests/visual/options-demo.visual.test.ts -u` → 1 pass,
  1 snapshot.
- `bun test tests/visual/options-demo.visual.test.ts
  tests/visual/option-chain.visual.test.ts tests/options-metrics.test.ts
  tests/options-detail.test.ts` → 23 pass, 0 fail, 6 snapshots,
  58 expect() calls.
- `bun run typecheck` → clean.

## 2026-05-08 · Checkpoint 139 — IV contour density controls

**Trigger**

The contour overlay was useful but too rigid: density was hard-coded, so visual
review could only choose all-or-nothing contours.

**What landed**

- Added `contourLevels` to `ivolSurfaceRasterPixels()`.
- Added `rasterContourLevels` and `setRasterContourLevels()` to
  `IvolSurfaceChart`.
- Added `--raster-contour-levels=<n>` to `d:ivol`.
- Added `TAPE_IVOL_RASTER_CONTOUR_LEVELS=<n>` to `bun run snap:ivol`.
- Screenshot/review manifests now record contour level count.

**Notes**

- The quick visual pass at 3 contour levels is much less busy than the original
  5-line default. Colour/alpha tuning remains a separate polish item.

**Verification**

- `bun test tests/ivol-surface.test.ts tests/ivol-demo.test.ts` → 23 pass,
  0 fail, 178 expect() calls.
- `bun run typecheck` → clean.
- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-cp139
  TAPE_IVOL_RASTER_CONTOURS=true TAPE_IVOL_RASTER_CONTOUR_LEVELS=3
  TAPE_IVOL_RASTER_MESH=false bun run snap:ivol` → wrote five PNGs plus
  manifest.
- Opened `/tmp/opentui-tape-cp139/ivol-raster-native.png`; lower contour
  density is visibly less noisy.

## 2026-05-08 · Checkpoint 138 — IV camera review checklist

**Trigger**

The ad hoc camera workflow emitted all useful PNGs, but the manifest did not
tell reviewers which images mattered most. That still leaves room for someone
to inspect the wrong raster encoding and miss a camera regression.

**What landed**

- IV raster review manifests now include `nativeReview`.
- Each manifest output now includes a boolean `review` flag.
- README now points reviewers at the manifest's `nativeReview` list.

**Verification**

- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-cp138
  TAPE_IVOL_CAMERAS=all TAPE_IVOL_RASTER_MESH=false bun run snap:ivol`
  → wrote 15 PNGs plus manifest.
- Checked the manifest has exactly three native review entries and a boolean
  `review` flag on every output.

## 2026-05-08 · Checkpoint 137 — IV steep camera retune

**Trigger**

After fixing `front`, the `steep` preset still had the same core problem:
too much of the surface was shoved into the right side and legend area.

**What landed**

- Retuned the `steep` raster camera preset.
- Kept a taller/higher read than `balanced` while shifting the surface left
  and reducing the old wall-like exaggeration.

**Verification**

- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-cp137 TAPE_IVOL_CAMERA=steep
  TAPE_IVOL_RASTER_MESH=false bun run snap:ivol` → wrote five PNGs plus
  manifest.
- Opened `/tmp/opentui-tape-cp137/ivol-raster-native.png`; steep is now
  distinct and framed instead of clipped into the right edge.

## 2026-05-08 · Checkpoint 136 — IV front camera retune

**Trigger**

The new ad hoc camera review made the `front` preset's failure obvious: it was
right-biased, clipped into the legend, and read more like a wall than a
surface.

**What landed**

- Retuned the `front` raster camera preset.
- Shifted the projection left, reduced height exaggeration, and kept a flatter
  perspective appropriate for a front-biased view.

**Verification**

- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-cp136 TAPE_IVOL_CAMERA=front
  TAPE_IVOL_RASTER_MESH=false bun run snap:ivol` → wrote five PNGs plus
  manifest.
- Opened `/tmp/opentui-tape-cp136/ivol-raster-native.png`; the front view now
  reads as a low surface and stays clear of the legend.

## 2026-05-08 · Checkpoint 135 — Ad hoc IV camera-angle review

**Trigger**

The default `balanced` IV camera improved, but two of the three camera presets
are still not useful enough. We need an obvious workflow that captures all
camera angles together so future projection work does not regress unnoticed.

**What landed**

- Added `bun run adhoc:ivol-cameras`.
- The workflow emits `balanced`, `front`, and `steep` PNGs across raster cell
  modes into `screenshots/ivol-raster-review/`.
- README now documents which native PNGs reviewers should open.
- README explicitly calls out that `front` and `steep` currently need camera
  work, so the workflow is an inspection aid rather than a false pass/fail.

**Notes**

- This wraps the CP134 `TAPE_IVOL_CAMERAS=all` support with defaults that keep
  mesh/contours off. That makes camera geometry easier to judge.

**Verification**

- `bun run adhoc:ivol-cameras` → wrote 15 PNGs plus
  `screenshots/ivol-raster-review/manifest.ivol-raster.json`.
- `test -s screenshots/ivol-raster-review/ivol-raster-balanced-native.png`
  → pass.
- `test -s screenshots/ivol-raster-review/ivol-raster-front-native.png`
  → pass.
- `test -s screenshots/ivol-raster-review/ivol-raster-steep-native.png`
  → pass.

## 2026-05-08 · Checkpoint 134 — IV raster camera matrix snapshots

**Trigger**

After the default camera retune, comparing camera presets still required
separate script runs. That makes projection work slower and easier to judge
inconsistently.

**What landed**

- `bun run snap:ivol` now accepts `TAPE_IVOL_CAMERAS=all`.
- Comma-separated camera subsets also work, e.g.
  `TAPE_IVOL_CAMERAS=balanced,steep`.
- Multi-camera runs include the camera name in each PNG filename.
- Manifest output records both the default camera and the emitted camera list.
- Each manifest output now records `{ camera, rasterCellMode, path }`.

**Notes**

- Single-camera runs keep the old filename shape (`ivol-raster-native.png`) to
  avoid needless churn in existing review folders.

**Verification**

- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-cp134
  TAPE_IVOL_CAMERAS=all TAPE_IVOL_RASTER_MESH=false bun run snap:ivol`
  → wrote 15 PNGs plus manifest.

## 2026-05-08 · Checkpoint 133 — IV raster contour overlay

**Trigger**

The raster surface has much better colour now, but slope and topology are still
hard to read without some optional structure. Mesh is useful but can be noisy;
contours are a different review layer worth testing.

**What landed**

- Added `contours` to `ivolSurfaceRasterPixels()`.
- Added `rasterContours` / `setRasterContours()` to `IvolSurfaceChart`.
- Added `k` in `d:ivol` to toggle contour overlay.
- Added `--raster-contours` / `--no-raster-contours` startup flags.
- Screenshot and review manifests record contour state.
- `bun run snap:ivol` honors `TAPE_IVOL_RASTER_CONTOURS=true|false`.

**Notes**

- First pass worked but looked like hard black zebra stripes in native raster.
  I reduced contour density and moved to a muted slate line before landing it.
- Default stays contour-off. The overlay is available for review/tuning rather
  than forced onto the main demo yet.

**Verification**

- `bun test tests/ivol-surface.test.ts tests/ivol-demo.test.ts
  tests/visual/ivol-demo.visual.test.ts -u` → 26 pass, 0 fail,
  2 snapshots, 190 expect() calls.
- `bun run typecheck` → clean.
- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-cp133b
  TAPE_IVOL_RASTER_CONTOURS=true TAPE_IVOL_RASTER_MESH=false bun run snap:ivol`
  → wrote five PNGs plus manifest.
- Opened `/tmp/opentui-tape-cp133b/ivol-raster-native.png`; contour overlay is
  visible, useful for shape reading, but still needs future density/styling
  refinement.

## 2026-05-08 · Checkpoint 132 — Configurable IV raster review snapshots

**Trigger**

The snapshot script produced the same default review folder every time. That
was good for one baseline, but IV polish now needs comparable captures across
camera/theme/sensitivity/legend/overlay combinations.

**What landed**

- `bun run snap:ivol` now honors:
  - `TAPE_IVOL_CAMERA=balanced|front|steep`
  - `TAPE_IVOL_THEME=vol|vol-inv|ice`
  - `TAPE_IVOL_SENSITIVITY=<positive number>`
  - `TAPE_IVOL_LEGEND=true|false`
  - `TAPE_IVOL_RASTER_LABELS=true|false`
  - `TAPE_IVOL_RASTER_MESH=true|false`
- Manifest output records all of those review knobs.
- Snapshot title/subtitle now reflect the active camera/theme/sensitivity.

**Notes**

- This should make future visual tuning much less slippery: every PNG folder
  can describe the exact review state without relying on memory or terminal
  scrollback.

**Verification**

- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-cp132 TAPE_IVOL_CAMERA=front
  TAPE_IVOL_THEME=ice TAPE_IVOL_SENSITIVITY=1.35 TAPE_IVOL_LEGEND=false
  TAPE_IVOL_RASTER_LABELS=true TAPE_IVOL_RASTER_MESH=true bun run snap:ivol`
  → wrote five PNGs and a manifest with the requested values.
- `bun run typecheck` → clean.
- `bun test tests/ivol-demo.test.ts` → 10 pass, 0 fail,
  40 expect() calls.

## 2026-05-08 · Checkpoint 131 — IV startup review presets

**Trigger**

The IV demo had hotkeys for theme, sensitivity, and legend visibility, but
repeatable review screenshots still needed command-line presets so the exact
visual state could be launched directly.

**What landed**

- Added `--theme=vol|vol-inv|ice` to `d:ivol`.
- Added `--sens=<n>` / `--sensitivity=<n>` startup parsing.
- Added `--legend` / `--no-legend`.
- Screenshot manifests now record `colorLegend`.
- Demo usage comments now show theme and sensitivity presets.

**Notes**

- Sensitivity values are accepted as numeric input and mapped to the nearest
  existing sensitivity preset, matching the demo's discrete hotkey model.

**Verification**

- `bun test tests/ivol-demo.test.ts` → 10 pass, 0 fail,
  40 expect() calls.
- `bun run typecheck` → clean.

## 2026-05-08 · Checkpoint 130 — IV raster default camera retune

**Trigger**

The live `bun run d:ivol` default still looked too much like a vertical wall:
the high-IV wing was face-on, clipped into the right side, and did not read
like the reference 3D surface the demo is aiming for.

**What landed**

- Re-tuned the default `balanced` raster camera.
- Widened the strike/term diagonal enough to read as a surface while pulling
  the sheet away from the colour legend.
- Lowered height gain versus the old balanced preset so the surface is less
  wall-like.
- Refreshed IV raster visual snapshots after the geometry change.

**Notes**

- I reviewed the generated native PNG after each tuning pass. The first pass
  flattened the wall but pushed the sheet too low/right; the final constants
  keep the better perspective without legend collision.
- This is still a hand-tuned camera. The safer long-term item remains a real
  viewport-fit projection that computes bounds before raster fill.

**Verification**

- `bun test tests/ivol-surface.test.ts tests/visual/ivol-surface.visual.test.ts
  tests/visual/ivol-demo.visual.test.ts -u` → 26 pass, 0 fail,
  13 snapshots, 174 expect() calls.
- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-ivol-after4 bun run snap:ivol`
  → wrote five review PNGs plus manifest.
- Opened `/tmp/opentui-tape-ivol-after4/ivol-raster-native.png`; default
  raster/native now reads as a tilted sheet and stays clear of the legend.

## 2026-05-08 · Checkpoint 129 — IV raster review manifest

**Trigger**

`bun run snap:ivol` now writes useful PNGs, but a review folder should also be
self-describing so we can see the dimensions and overlay state without opening
each file.

**What landed**

- `snap:ivol` writes `manifest.ivol-raster.json`.
- The manifest records created time, terminal dimensions, PNG cell dimensions,
  overlay defaults, and the output path for each raster cell mode.

**Tests**

- Script smoke verifies the manifest is emitted with the PNG set.

**Verification**

- `bun run typecheck` → clean.
- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-ivol-review bun run snap:ivol`
  → wrote five PNGs plus `manifest.ivol-raster.json`.
- `test -s /tmp/opentui-tape-ivol-review/manifest.ivol-raster.json` → pass.

## 2026-05-08 · Checkpoint 128 — IV screenshot overlay metadata

**Trigger**

The IV demo can now hide labels and mesh at startup, but screenshots did not
record those overlay choices. That made a captured PNG less reproducible than
the command that created it.

**What landed**

- IV screenshot manifests now include `rasterLabels`.
- IV screenshot manifests now include `rasterMesh`.
- `d:ivol` writes the current live overlay state into each `.ivol.json`.

**Tests**

- Updated manifest-shape coverage for the new fields.

**Verification**

- `bun run typecheck` → clean.
- `bun test tests/ivol-demo.test.ts` → 10 pass, 0 fail,
  34 expect() calls.

## 2026-05-08 · Checkpoint 127 — IV raster overlay presets

**Trigger**

After labels and mesh became hotkey toggles, review states still needed a
repeatable command-line path for screenshots and smoke runs.

**What landed**

- Added `--raster-labels` / `--no-raster-labels`.
- Added `--raster-mesh` / `--no-raster-mesh`.
- `d:ivol` applies those startup presets before first refresh.
- Demo usage comments now show `--raster-mesh` as a reproducible review knob.

**Tests**

- Added parser coverage for all four raster overlay flags.

**Verification**

- `bun run typecheck` → clean.
- `bun test tests/ivol-demo.test.ts tests/ivol-surface.test.ts
  tests/visual/ivol-demo.visual.test.ts` → 25 pass, 0 fail,
  2 snapshots, 180 expect() calls.
- `env -u FORCE_COLOR timeout 2 bun run d:ivol --mode=raster --raster-mesh
  --raster-labels` → timed out as expected for live demo; stderr only
  contained Bun's command banner.

## 2026-05-08 · Checkpoint 126 — IV raster mesh toggle

**Trigger**

Once labels were removed from review PNGs, the next visible issue was the
always-on sample-line mesh. It adds useful structure in some modes, but in
native review output it reads as noisy vertical striping.

**What landed**

- Added `mesh` to `ivolSurfaceRasterPixels()` options.
- Added `rasterMesh` and `setRasterMesh()` to `IvolSurfaceChart`.
- `d:ivol` now has an `m` hotkey for mesh on/off.
- `d:ivol` and `bun run snap:ivol` default mesh off for smoother review PNGs.
- Component defaults remain mesh-on for backwards-compatible direct usage.

**Tests**

- Added unit coverage that mesh-on and mesh-off raster pixels differ while
  mesh-off still draws a non-background surface.
- Refreshed IV demo visual snapshots.

**Verification**

- `bun run typecheck` → clean.
- `bun test tests/ivol-surface.test.ts tests/visual/ivol-demo.visual.test.ts
  tests/visual/ivol-surface.visual.test.ts -u` → 26 pass, 0 fail,
  13 snapshots, 174 expect() calls.
- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-ivol-review bun run snap:ivol`
  → wrote five review PNGs.
- Opened `/tmp/opentui-tape-ivol-review/ivol-raster-native.png`; default
  review output is now smooth mesh-off, while mesh-on is still available.

## 2026-05-08 · Checkpoint 125 — IV raster label control

**Trigger**

The CP123/CP124 review PNGs made the next easy polish issue visible: raster
axis labels were drawn with a solid background over the actual surface, leaving
black scars through the region we are trying to judge.

**What landed**

- Added `showRasterLabels` to `IvolSurfaceChart`.
- Added `setShowRasterLabels()` for live demo toggles.
- `d:ivol` and `bun run snap:ivol` hide raster labels by default.
- Added the `a` hotkey in `d:ivol` to toggle raster axis labels when needed.
- Left renderable default labels enabled for direct component usage and
  existing renderable snapshots.

**Notes**

- I tried a viewport-fit projector before this checkpoint, but the PNG review
  showed it collapsed the actual surface to the right edge. That attempt was
  backed out; viewport fitting should return as a better-designed projection
  pass rather than another camera-constant tweak.

**Tests**

- Refreshed IV demo visual snapshots.
- Regenerated raster PNG review images.

**Verification**

- `bun run typecheck` → clean.
- `bun test tests/visual/ivol-demo.visual.test.ts
  tests/visual/ivol-surface.visual.test.ts -u` → 15 pass, 0 fail,
  13 snapshots, 43 expect() calls.
- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-ivol-review bun run snap:ivol`
  → wrote five review PNGs.
- Opened `/tmp/opentui-tape-ivol-review/ivol-raster-native.png`; the surface
  no longer has `IV/skew/term` label boxes punched through it.

## 2026-05-08 · Checkpoint 124 — IV raster camera fit

**Trigger**

The new CP123 review PNG made the next visual flaw obvious: the default
balanced camera pushed the native surface into the lower-right corner, where it
collided with the colour legend and wasted most of the left/top viewport.

**What landed**

- Added an explicit `xBase` to raster camera parameters.
- Recentered all raster camera presets, with the default balanced camera moving
  left and up.
- Updated raster frame projection to use the same camera base as the surface.

**Tests**

- Refreshed IV surface and IV demo visual snapshots.
- Re-ran PNG review generation and opened the native review image.

**Verification**

- `bun run typecheck` → clean.
- `bun test tests/ivol-surface.test.ts tests/visual/ivol-surface.visual.test.ts
  tests/visual/ivol-demo.visual.test.ts -u` → 25 pass, 0 fail,
  13 snapshots, 171 expect() calls.
- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-ivol-review bun run snap:ivol`
  → wrote five review PNGs.
- Opened `/tmp/opentui-tape-ivol-review/ivol-raster-native.png`; default
  surface now sits in frame much better, though a future viewport-fit projector
  should replace hand-tuned camera constants.

## 2026-05-08 · Checkpoint 123 — IV raster review PNGs

**Trigger**

Native raster snapshots show as solid block glyphs in text form because the
actual signal is the true-colour cell foreground/background. We need a quick,
repeatable way to write PNGs for human review between visual changes.

**What landed**

- Added `bun run snap:ivol`.
- The script renders `native`, `quarter`, `sextant`, `braille`, and `block`
  with identical strike-axis, balanced-camera settings.
- PNGs are written under ignored `screenshots/ivol-raster-review/` by default.
- Environment knobs allow larger terminal and cell-pixel dimensions:
  `TAPE_IVOL_SNAPSHOT_WIDTH`, `TAPE_IVOL_SNAPSHOT_HEIGHT`,
  `TAPE_IVOL_CELL_WIDTH`, `TAPE_IVOL_CELL_HEIGHT`, and
  `TAPE_IVOL_SNAPSHOT_DIR`.

**Tests**

- Script execution doubles as a smoke test and produces review artifacts.

**Verification**

- `bun run typecheck` → clean.
- `TAPE_IVOL_SNAPSHOT_DIR=/tmp/opentui-tape-ivol-review bun run snap:ivol`
  → wrote five review PNGs.
- Opened `/tmp/opentui-tape-ivol-review/ivol-raster-native.png`; review shows
  the surface is still biased too far right/bottom, so camera fit remains next.

## 2026-05-08 · Checkpoint 122 — Native IV raster density

**Trigger**

With `raster/native` now the review default, the renderable should spend more
of its fidelity budget there. The previous native path used a tiny 2×4 pixel
buffer per terminal cell, which made the surface chunkier than necessary before
OpenTUI had a chance to downsample it.

**What landed**

- Raised native raster backing resolution from 2×4 to 4×8 pixels per terminal
  cell.
- Native sample density now scales from the backing pixel dimensions, while the
  explicit terminal-cell encoder modes retain their lower fixed density.
- Kept the terminal-cell modes unchanged so CP121 snapshots remain useful for
  comparing the separate encoder path.

**Tests**

- Refreshed IV surface and IV demo snapshots that exercise `raster/native`.
- Existing PNG review tests continue to assert non-trivial colour output.

**Verification**

- `bun run typecheck` → clean.
- `bun test tests/visual/ivol-surface.visual.test.ts
  tests/visual/ivol-demo.visual.test.ts -u` → 15 pass, 0 fail,
  13 snapshots, 42 expect() calls.

## 2026-05-08 · Checkpoint 121 — IV raster mode baselines

**Trigger**

The IV surface has several raster paths now, and visual polish needs stable
before/after evidence for each one rather than ad-hoc terminal impressions.

**What landed**

- Added a visual snapshot matrix for `native`, `quarter`, `sextant`, `braille`,
  and `block` raster cell modes.
- Each snapshot uses the same strike-axis, balanced-camera surface, making mode
  differences easier to review.
- Assertions verify the active raster label and the presence of the core IV and
  term labels before matching the full snapshot.

**Tests**

- Added five new visual snapshots in `ivol-surface.visual.test.ts`.

**Verification**

- `bun run typecheck` → clean.
- `bun test tests/visual/ivol-surface.visual.test.ts -u` → 11 pass,
  0 fail, 11 snapshots, 28 expect() calls.

## 2026-05-08 · Checkpoint 120 — IV strike/native defaults

**Trigger**

Interactive review showed `y=strike` plus `raster/native` is currently the only
IV surface path that reads close to the intended 3D surface. The demo should
start there instead of making reviewers cycle into the least-bad view manually.

**What landed**

- `d:ivol` now starts on `strike` as the y-axis.
- Raster cell mode ordering now starts with `native`.
- `IvolSurfaceChart` defaults raster surfaces to the native supersampled path.
- Demo visual fixtures explicitly use `raster/native` so screenshots and
  snapshots represent the preferred review baseline.
- Existing quarter-cell raster visual coverage remains pinned by passing
  `rasterCellMode: "quarter"` explicitly.

**Tests**

- Refreshed IV demo visual snapshots for the new default axis/cell mode.
- Preserved focused quarter-glyph snapshot coverage in the renderable visual
  suite.

**Verification**

- `bun run typecheck` → clean.
- `bun test tests/ivol-demo.test.ts tests/visual/ivol-demo.visual.test.ts
  tests/visual/ivol-surface.visual.test.ts -u` → 20 pass, 0 fail,
  8 snapshots, 52 expect() calls.

## 2026-05-08 · Checkpoint 119 — IV raster cell controls

**Trigger**

After CP118 made terminal-cell encoding the default raster path, review needed a
way to compare quarter, sextant, Braille, block, and native output without code
edits.

**What landed**

- Added `IVOL_RASTER_CELL_MODES`.
- `d:ivol` accepts `--raster-cell=quarter|sextant|braille|block|native`.
- Added `x` hotkey to cycle raster cell encoders.
- Title/help text now show the active raster cell mode.
- IV screenshot filenames and `.ivol.json` manifests include the raster cell
  mode.

**Tests**

- Added parser coverage for `--raster-cell`.
- Added screenshot filename and manifest coverage for raster cell mode.
- Refreshed full IV demo snapshots with the new title metadata.

**Verification**

- `bun run typecheck` → clean.
- `bun test tests/ivol-demo.test.ts tests/visual/ivol-demo.visual.test.ts -u`
  → 14 pass, 0 fail, 2 snapshots, 44 expect() calls.
- `env -u FORCE_COLOR timeout 2 bun run d:ivol --mode=raster --camera=front
  --raster-cell=sextant` → timed out as expected for live demo; stderr only
  contained Bun's command banner.

## 2026-05-08 · Checkpoint 118 — IV raster terminal cells

**Trigger**

The pure encoder from CP117 needed to become the default visual path for IV
raster surfaces so terminal output is deliberate rather than opaque
supersampled-buffer output.

**What landed**

- Added `IvolRasterCellMode = native|block|quarter|sextant|braille`.
- `IvolSurfaceChart` now defaults raster mode to `quarter` terminal-cell
  encoding.
- Preserved the previous `drawSuperSampleBuffer()` path behind `native`.
- Raster pixel density now comes from the selected cell mode.
- Raster legend includes the active cell mode (`raster/quarter`, etc.).

**Tests**

- Refreshed the raster surface visual snapshot.
- Added a visual assertion that raster mode includes non-full quarter glyphs.

**Verification**

- `bun run typecheck` → clean.
- `bun test tests/visual/ivol-surface.visual.test.ts -u` → 6 pass,
  0 fail, 6 snapshots, 8 expect() calls.

## 2026-05-08 · Checkpoint 117 — terminal raster cell encoder

**Trigger**

CP116 identified the ctx-style framebuffer-to-terminal-cell pass as the missing
portable bridge for higher-fidelity IV surfaces.

**What landed**

- Added `rgbaToTerminalCells()` and `terminalRasterCellSize()` in
  `src/cell-math/terminal-raster.ts`.
- Supports `block`, `quarter`, `sextant`, and `braille` output modes.
- Uses true-colour foreground/background pairs and a small two-cluster pass per
  cell so sloped RGBA raster edges survive terminal downsampling.
- Re-exported the helpers from the library entrypoint.

**Tests**

- Added focused unit coverage for mode geometry, quarter diagonal masks,
  Braille dot masks, sextant detail, background skipping, and origin offsets.

**Verification**

- `bun test tests/terminal-raster.test.ts` → 7 pass, 0 fail,
  25 expect() calls.

## 2026-05-08 · Checkpoint 116 — ctx.graphics IV surface plan

**Trigger**

The IV raster still reads chunkier than the reference surface imagery. A review
of `ctx.graphics` showed that the useful idea is not the full C graphics stack,
but its framebuffer-to-terminal-cell conversion path.

**What landed**

- Added `_ref/charting/ctx-graphics-ivol-surface-plan.md`.
- Captured the ctx-inspired architecture:
  RGBA raster buffer → quarter/sextant/Braille terminal cells → OpenTUI buffer.
- Documented the next checkpoint sequence for portable IV raster cell encoders,
  renderable integration, demo controls, and eventual glyphfit boundary review.

**Notes**

- `drawSuperSampleBuffer()` remains useful, but direct terminal-cell encoding is
  the portable path we can test and tune ourselves.

**Verification**

- Documentation-only checkpoint; no tests required.

## 2026-05-08 · Checkpoint 115 — Options startup presets

**Trigger**

The options demo now has review screenshots and manifests, but reproducing a
specific review state still required manual hotkey navigation.

**What landed**

- `d:options` accepts startup presets:
  `--metric=iv|openInterest|bid|ask|theo`, `--theme=surface|side`,
  `--sens=N`, `--expiry=...`, and `--strike=N`.
- Presets are parsed through testable helpers.
- Smoke-tested a side-theme open-interest preset.

**Tests**

- Added startup preset parser coverage.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/options-metrics.test.ts
  tests/visual/options-color-legend.visual.test.ts` → 12 pass,
  0 fail, 1 snapshot, 40 expect() calls.
- `env -u FORCE_COLOR timeout 2 bun run d:options --metric=openInterest
  --theme=side --sens=2 --expiry=2026-03-20 --strike=95` → timed out as
  expected for live demo, no runtime error output beyond Bun's command banner.

## 2026-05-08 · Checkpoint 114 — Options screenshot manifests

**Trigger**

Options screenshots now exist, but review metadata should travel with those
PNGs just like IV shots.

**What landed**

- Options screenshots now write adjacent `.options.json` manifests.
- Manifest records metric, heatmap theme, sensitivity, selected expiry/strike,
  PNG path, creation time, kind, and version.
- Added helper coverage for manifest path and manifest shape.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/options-metrics.test.ts` → 10 pass,
  0 fail, 34 expect() calls.

## 2026-05-08 · Checkpoint 113 — Options screenshot hotkey

**Trigger**

After CP112 made the options legend truly coloured, the split-pane options demo
needed the same quick PNG review path as the trading and IV demos.

**What landed**

- Added `s` screenshot capture to `demos/options.ts`.
- Screenshot filenames include active metric and heatmap theme.
- Help text reports the most recent saved screenshot filename.

**Tests**

- Added deterministic options screenshot filename coverage.
- Re-ran options legend visual coverage.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/options-metrics.test.ts
  tests/visual/options-color-legend.visual.test.ts` → 10 pass,
  0 fail, 1 snapshot, 35 expect() calls.
- `env -u FORCE_COLOR timeout 2 bun run d:options` → timed out as expected
  for live demo, no runtime error output beyond Bun's command banner.

## 2026-05-08 · Checkpoint 112 — Options true-colour legend

**Trigger**

The options demo legend still used a single-colour glyph ramp, which made it
less useful now that the heatmaps themselves support true-colour palettes.

**What landed**

- Added `OptionColorLegendRenderable` for per-cell coloured legend swatches.
- Wired the options demo to update the legend with the active metric domain and
  heatmap theme.
- Added reusable palette sampling for option legend swatches.

**Tests**

- Added palette derivation coverage.
- Added visual snapshot coverage for the coloured legend row.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/options-metrics.test.ts
  tests/visual/options-color-legend.visual.test.ts -u` → 9 pass,
  0 fail, 1 snapshot, 34 expect() calls.

## 2026-05-08 · Checkpoint 111 — IV screenshot manifests

**Trigger**

Saved IV screenshots are useful, but a folder of PNGs quickly loses context:
source file, mode, camera, side, y-axis, and sensitivity are not machine-readable.

**What landed**

- `d:ivol` now writes an adjacent `.ivol.json` manifest for each screenshot.
- Manifest records source, spot, mode, camera, y-axis, side, theme, sensitivity,
  PNG path, creation time, kind, and version.
- Added helpers for manifest path and manifest construction.

**Tests**

- Added stable manifest path and manifest shape coverage.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-demo.test.ts` → 10 pass,
  0 fail, 27 expect() calls.

## 2026-05-08 · Checkpoint 110 — IV demo startup presets

**Trigger**

After screenshots and fixture loading, review still required manual key presses
to reach a specific camera/axis/side before capturing an image.

**What landed**

- `d:ivol` accepts startup presets:
  `--mode=heatmap|raster|isometric`, `--camera=balanced|front|steep`,
  `--y-axis=logMoneyness|moneyness|strike|delta`, and
  `--side=all|call|put`.
- Existing file/spot args are parsed through the same helper.
- Added validation tests for preset parsing and bad modes.

**Hurdles / notes**

- This makes reproducible review commands possible, e.g.
  `bun run d:ivol demos/fixtures/ivol-demo-spx.jsonl --spot=5200
  --mode=raster --camera=front --y-axis=moneyness --side=put`.

**Tests**

- Added `demo args support quote file and startup view presets`.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-demo.test.ts
  tests/visual/ivol-demo.visual.test.ts` → 13 pass, 0 fail,
  2 snapshots, 39 expect() calls.
- Smoke-ran the SPX fixture with startup presets; timed out as expected for the
  live demo with no runtime error beyond Bun's command banner.

## 2026-05-08 · Checkpoint 109 — SPX fixture visual baselines

**Trigger**

CP107 added an SPX-like fixture and CP108 made screenshots readable. The visual
suite still only locked the synthetic DEMO product, so file-loaded sparse
surfaces could regress without a focused baseline.

**What landed**

- Added a terminal-scale character snapshot for the SPX fixture raster view.
- Added a PNG review check for the SPX fixture, including colour variety and
  non-black pixel coverage.
- Refactored IV demo visual test setup so synthetic and fixture compositions
  share the same attach path.

**Hurdles / notes**

- The fixture surface is intentionally sparse, and it reads differently from the
  synthetic smooth surface. That is useful: it protects the real-ish loading
  path and exposes different framing/label behaviour.

**Tests**

- Added `SPX fixture raster composition stays reviewable`.
- Added `SPX fixture raster PNG has reviewable color and text`.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/visual/ivol-demo.visual.test.ts -u` →
  4 pass, 0 fail, 2 snapshots, 14 expect() calls.

## 2026-05-08 · Checkpoint 108 — Readable text in review PNGs

**Trigger**

Reviewing the SPX fixture PNG showed that the screenshot path preserved the
surface but dropped normal text labels, making saved images hard to inspect
outside the terminal.

**What landed**

- `renderFrameToPng(...)` now rasterizes basic ASCII text with a tiny built-in
  5×7 bitmap font.
- Text glyphs are padded inside their cells so titles/help rows stay readable
  rather than becoming solid blocks.
- Added PNG-rendering coverage that checks ASCII text produces foreground
  pixels.

**Hurdles / notes**

- This is intentionally not a full font engine. It is enough for review images
  to retain titles, labels, legend values, and hotkey hints without adding a
  font dependency.
- Manually reviewed `/tmp/opentui-tape-review/ivol-spx-text-padded.png`; the
  SPX fixture screenshot now preserves readable context around the surface.

**Tests**

- Added `renders ASCII text cells with the foreground colour`.
- Re-ran IV demo PNG visual coverage.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/screenshot.test.ts
  tests/visual/ivol-demo.visual.test.ts` → 7 pass, 0 fail,
  1 snapshot, 23 expect() calls.

## 2026-05-08 · Checkpoint 107 — SPX-like IV fixture

**Trigger**

CP106 added quote-file loading, but the repo still lacked a concrete fixture
that stakeholders and tests could use immediately.

**What landed**

- Added `demos/fixtures/ivol-demo-spx.jsonl`, a small SPX-like term/strike IV
  surface fixture.
- Added fixture-load test coverage that builds a moneyness surface from the
  file.
- Smoke-ran `d:ivol` against the fixture and `--spot=5200`.

**Hurdles / notes**

- The fixture is illustrative, not market data. It is intentionally small and
  reviewable by eye.
- A future fixture visual baseline should render this file specifically rather
  than only the synthetic DEMO product.

**Tests**

- Added `checked-in SPX fixture loads into a surface`.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-demo.test.ts` → 8 pass,
  0 fail, 22 expect() calls.
- `env -u FORCE_COLOR timeout 2 bun run d:ivol
  demos/fixtures/ivol-demo-spx.jsonl --spot=5200` → timed out as expected for
  live demo, no runtime error output beyond Bun's command banner.

## 2026-05-08 · Checkpoint 106 — IV quote file loading

**Trigger**

The IV surface demo was still locked to synthetic data. To make the terminal
toolbelt useful for real derivative-market inspection, it needs a lightweight
path from dumped option quotes into the renderer.

**What landed**

- `d:ivol` accepts a positional quote file or `--quotes=path`.
- Quote files can be JSON arrays or JSONL records shaped like `OptionQuote`.
- `--spot=N` controls the forward reference used for moneyness transforms.
- The subtitle identifies the loaded source file and spot.
- Added parse validation for required fields: `expiry`, `strike`, `type`, and
  `iv`, plus optional greeks/market fields.

**Hurdles / notes**

- This is intentionally a raw `OptionQuote` loader, not a vendor adapter. It
  gives us product loading without prematurely baking in a data-provider schema.
- Next useful fixture work is adding a small checked-in product sample so visual
  regressions can use something less synthetic.

**Tests**

- Added JSONL parsing coverage.
- Added JSON-array parsing and bad-side rejection coverage.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-demo.test.ts
  tests/visual/ivol-demo.visual.test.ts` → 9 pass, 0 fail,
  1 snapshot, 26 expect() calls.

## 2026-05-08 · Checkpoint 105 — IV demo screenshot hotkey

**Trigger**

After adding PNG coverage in tests, the running IV demo still lacked the review
ergonomics that desk/replay already have: while cycling cameras/themes, there
was no quick way to save exactly what the terminal is showing.

**What landed**

- Added `s` screenshot capture to `demos/ivol.ts`, saving PNGs under
  `TAPE_SCREENSHOT_DIR` or `screenshots/`.
- Moved side cycling from `s` to `o` to keep `s` consistent with the other
  demos' screenshot meaning.
- Added stable, shell-friendly IV screenshot filename formatting.
- Help text now shows the last saved screenshot filename after capture.

**Hurdles / notes**

- This is screenshot capture, not recording packaging. It gives us a lightweight
  review loop for IV visuals while the product-loading story is still synthetic.

**Tests**

- Added deterministic filename helper coverage.
- Re-ran IV demo visual coverage to ensure the help/control chrome remains sane.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-demo.test.ts
  tests/visual/ivol-demo.visual.test.ts` → 7 pass, 0 fail,
  1 snapshot, 22 expect() calls.

## 2026-05-08 · Checkpoint 104 — IV demo PNG visual guard

**Trigger**

CP103 added a terminal-scale character snapshot, but raster-heavy IV views are
primarily about colour and shape. Character snapshots are still a partial proxy
for what humans inspect in Ghostty/iTerm/etc.

**What landed**

- Extended the `ivol-demo` visual test to render the default raster composition
  through `captureFrame(...)` and `renderFrameToPng(...)`.
- Added a PNG decode assertion for expected dimensions and meaningful opaque
  colour variation.
- Refactored the test setup so character and PNG checks share the same default
  demo composition.

**Hurdles / notes**

- This still does not replace a real screenshot/gut-check of the running demo,
  but it covers the PNG review path and catches blank/monochrome render output.
- Next ergonomic step is wiring an `s` hotkey into `d:ivol` so screenshots are
  easy to capture while cycling cameras/themes.

**Tests**

- Added `default raster demo can be reviewed as a color PNG`.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/visual/ivol-demo.visual.test.ts` →
  2 pass, 0 fail, 1 snapshot, 8 expect() calls.

## 2026-05-08 · Checkpoint 103 — Full-demo raster IV visual guard

**Trigger**

The running `d:ivol` raster view looked bad in a real terminal even though the
component snapshots and pixel tests passed. The gap was test scope: we were not
capturing the default full-demo layout with title, subtitle, legend, footer,
and terminal-scale raster geometry.

**What landed**

- Added a terminal-scale `ivol-demo` visual snapshot for the default raster
  composition.
- Re-tuned raster camera presets so the default surface sits inside the view
  instead of riding the bottom edge under the legend/footer.
- Repositioned raster axis labels to match the tighter camera framing.

**Hurdles / notes**

- The answer to “are we doing visual testing?” was: partially, and too narrowly.
  Small renderable snapshots missed full-demo composition failures.
- Character snapshots still cannot fully represent 24-bit colour perception.
  We should add a PNG/screenshot review loop for raster-heavy demos.

**Tests**

- Added `tests/visual/ivol-demo.visual.test.ts`.
- Regenerated IV surface/demo visual snapshots.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-surface.test.ts
  tests/ivol-demo.test.ts tests/visual/ivol-surface.visual.test.ts
  tests/visual/ivol-demo.visual.test.ts -u` → 21 pass, 0 fail,
  7 snapshots, 152 expect() calls.

## 2026-05-08 · Checkpoint 102 — Raster IV face lighting

**Trigger**

The filled raster mesh had body, but the surface still read as flat colour
bands. The next small renderer-side improvement was adding depth cues without
changing the OpenTUI-only rendering path.

**What landed**

- Triangle fills now compute a projected face normal and apply a subtle light
  factor before writing shaded pixels.
- Wire/splat strokes remain bright over the filled mesh, preserving surface
  contour structure.
- Added pixel-level coverage that verifies filled raster surfaces produce
  shaded intermediate colours beyond raw palette stops.

**Hurdles / notes**

- This is deliberately softer than a full 3D renderer. It gives the terminal
  raster path more shape while keeping CPU work bounded and deterministic.
- Further occlusion polish could separate foreground wire brightness from
  distant grid lines, especially in steep camera mode.

**Tests**

- Added `raster triangle fills create shaded colours beyond palette stops`.
- Re-ran IV visual snapshots to ensure geometry/chrome stayed stable.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-surface.test.ts
  tests/visual/ivol-surface.visual.test.ts` → 16 pass, 0 fail,
  6 snapshots, 135 expect() calls.

## 2026-05-08 · Checkpoint 101 — Denser IV demo surface

**Trigger**

After raster fill and labels, the synthetic demo data itself became the most
visible source of chunky geometry: 5 expiries × 9 strikes does not give the
renderer enough structure to resemble a real volatility surface.

**What landed**

- Expanded the IV demo grid to 8 expiries × 18 strikes.
- Smoothed the synthetic smile/skew formula so the denser lattice has a more
  continuous term/wing profile.
- Added helper-test coverage that asserts the demo grid remains dense.

**Hurdles / notes**

- This improves the showcase without changing the core `IvolSurface` data
  model. Real product ingestion can still supply arbitrary expiries/strikes.
- The next renderer-side improvement should be lighting/occlusion so the
  continuous surface reads with more depth.

**Tests**

- Extended `tests/ivol-demo.test.ts` for minimum synthetic grid density.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-demo.test.ts
  tests/ivol-surface.test.ts` → 13 pass, 0 fail, 140 expect() calls.

## 2026-05-08 · Checkpoint 100 — Raster IV frame and labels

**Trigger**

CP99 exposed camera presets, but the raster frame still used fixed balanced
geometry and raster mode lacked crisp terminal text labels. The surface read
better, but orientation still felt vague.

**What landed**

- Raster pixel frame geometry now derives from the active camera preset.
- `IvolSurfaceChart` overlays crisp `IV`, `skew`, and `term` labels in raster
  mode after drawing the supersampled pixel surface.
- Visual snapshots now lock the labeled raster view.

**Hurdles / notes**

- The labels are intentionally drawn in the renderable layer, not the pixel
  rasterizer, so they stay legible at terminal-cell resolution.
- This is still a pragmatic OpenTUI renderer. The next visual jumps are denser
  demo data and lighting/occlusion polish.

**Tests**

- Regenerated IV surface visual snapshots.
- Re-ran raster pixel/unit coverage.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-surface.test.ts
  tests/visual/ivol-surface.visual.test.ts -u` → 15 pass, 0 fail,
  6 snapshots, 134 expect() calls.

## 2026-05-08 · Checkpoint 99 — Raster IV camera presets

**Trigger**

After filled raster surfaces, the next visible IV surface gap was framing:
different products and terminal sizes need quick camera comparison without
editing constants.

**What landed**

- Added raster camera presets: `balanced`, `front`, and `steep`.
- `ivolSurfaceRasterPixels(...)` accepts `camera`.
- `IvolSurfaceChart` accepts `rasterCamera` and exposes `setRasterCamera(...)`.
- `demos/ivol.ts` adds `c` to cycle cameras and includes the active camera in
  raster-mode title text.

**Hurdles / notes**

- The frame/axis overlay still uses the existing balanced geometry. A later
  pass should make the raster frame share camera params or move labels into the
  renderable layer.

**Tests**

- Added a pixel-output regression that verifies camera presets change raster
  projection.
- Extended demo title tests for the raster camera tag.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-surface.test.ts
  tests/ivol-demo.test.ts` → 13 pass, 0 fail, 138 expect() calls.

## 2026-05-08 · Checkpoint 98 — Filled raster IV surface mesh

**Trigger**

The IV raster view still read too much like scattered wire strokes. To move
toward the expected 3D volatility-surface look, raster mode needs continuous
surface fill, not just projected sample lines.

**What landed**

- Raster rendering now fills each projected grid quad as two shaded triangles.
- Wire/splat drawing still runs over the filled mesh, keeping term/skew contour
  structure visible.
- Triangle fill uses the same z-buffer as lines and points, so nearer surface
  patches occlude farther ones consistently.

**Hurdles / notes**

- This is still a CPU pixel renderer inside the existing OpenTUI supersample
  path. It is a visual upgrade without introducing a Three.js/browser
  dependency into the terminal demo.
- Next polish should improve camera/framing controls and axis labels, since the
  surface itself now has enough body to carry those labels.

**Tests**

- Regenerated IV surface visual snapshots.
- Re-ran raster pixel coverage to ensure output remains true-colour and
  non-background.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-surface.test.ts
  tests/visual/ivol-surface.visual.test.ts -u` → 14 pass, 0 fail,
  6 snapshots, 133 expect() calls.

## 2026-05-08 · Checkpoint 97 — Queue trim after controls batch

**Trigger**

CP92-CP96 completed several top-queue items. Leaving those items in `Next`
would make the devlog less useful for stakeholders.

**What landed**

- Removed completed replay picker, crossed-book guardrail, and basic options
  heatmap-control items from `Next`.
- Promoted follow-on work that remains real: richer IV raster polish, true-colour
  legend swatches, keyboard picker UX, tape-store v1 coordination, and true demo
  timeframe rebuild controls.

**Verification**

- Docs-only checkpoint; no code verification required beyond reviewing the
  header limits.

## 2026-05-08 · Checkpoint 96 — Options colour legend layer

**Trigger**

The heatmap parameter list included a colour legend layer. After sensitivity
and theme controls, the options demo needed an always-visible hint for the
active domain.

**What landed**

- Added a compact colour-ramp legend row to `demos/options.ts`.
- Added `formatOptionColorLegend(...)` for IV, OI, and premium metrics.
- The legend tracks the post-sensitivity domain, so the displayed min/max match
  the actual heatmap colour mapping.

**Hurdles / notes**

- This checkpoint uses a compact glyph ramp (`▁▂▃▄▅▆▇█`) in a text row. A
  future richer legend can draw per-swatch true-colour cells, but this gives
  immediate context without another renderable.

**Tests**

- Added option metric tests for IV, OI, and premium colour legend labels.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/options-metrics.test.ts` → 7 pass,
  0 fail, 28 expect() calls.

## 2026-05-08 · Checkpoint 95 — Options heatmap theme control

**Trigger**

After sensitivity, the next heatmap parameter was theme control. The options
split panes needed a fast way to compare a shared IV-style surface palette
against side-coloured call/put palettes.

**What landed**

- Added options heatmap theme presets: `surface` and `side`.
- `v` toggles the active heatmap theme in `demos/options.ts`.
- `surface` preserves the shared IV gradient for IV views.
- `side` forces distinct call/put palettes, including IV, for side-first
  comparison.
- Title and legend show the active theme.

**Hurdles / notes**

- Non-IV metrics already used side palettes; the new `side` theme mainly gives
  IV the same call/put visual separation when desired.
- The formal colour legend layer remains in the queue as a separate checkpoint.

**Tests**

- Extended option metric tests for shared surface palette vs side palettes and
  theme label formatting.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/options-metrics.test.ts` → 6 pass,
  0 fail, 25 expect() calls.

## 2026-05-08 · Checkpoint 94 — Options heatmap sensitivity controls

**Trigger**

The queue called for heatmap controls in the options split panes. Sensitivity
is the smallest useful control because it changes how strongly the IV/OI/premium
surface maps into colour without changing the underlying quotes.

**What landed**

- Added shared sensitivity presets for the options demo: `0.5x`, `1x`, `2x`.
- `[` / `]` now lower/raise heatmap sensitivity in `demos/options.ts`.
- The adjusted domain is applied to both call and put panes so split panes stay
  comparable.
- Title and legend show the active sensitivity.

**Hurdles / notes**

- Sensitivity is implemented as domain expansion/narrowing around the midpoint:
  higher sensitivity narrows the displayed domain and increases colour contrast.
- Theme cycling and a dedicated colour legend layer remain separate queue items.

**Tests**

- Added option metric helper coverage for domain widening/narrowing and
  sensitivity label formatting.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/options-metrics.test.ts` → 6 pass,
  0 fail, 20 expect() calls.

## 2026-05-08 · Checkpoint 93 — OrderBook input guardrails

**Trigger**

Depth polish called for crossed-book guardrails. The renderer already had a
crossed-book separator warning, but `OrderBook` still trusted input ordering
and finite sizes for best bid/ask accessors.

**What landed**

- `OrderBook` now normalizes asks and bids in the constructor and mutation API.
- Invalid levels are dropped: wrong side, non-finite price/size, or size `<= 0`.
- Both sides are sorted price-descending after ingestion, preserving the
  existing display contract while making quote helpers robust to raw snapshots.

**Hurdles / notes**

- Crossed books are still allowed and visibly warned; this checkpoint prevents
  malformed ordering from creating false spreads, not true market crosses.
- The normalization lives in `OrderBook` rather than the pure depth transform
  because quote helpers read the stored sides before render-time transforms.

**Tests**

- Added unit coverage for unsorted/invalid side normalization.
- Re-ran the existing OrderBook visual suite to ensure layout did not move.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/order-book.test.ts
  tests/visual/order-book.visual.test.ts` → 15 pass, 0 fail, 7 snapshots,
  30 expect() calls.

## 2026-05-08 · Checkpoint 92 — Interactive replay picker

**Trigger**

The replay UX queue still had the interactive recording picker. We already had
`--list` and `--pick=N`, but choosing a recent recording still required a
manual list-then-command loop.

**What landed**

- `bun run demos/replay.ts --pick` now lists matching sessions and prompts for
  a recording number.
- Existing filters work with the picker: `--tag`, `--search`, and `--thumbs`
  all apply before selection.
- `--pick=N` remains the non-interactive fast path.
- Added a small parser helper for picker input so invalid selections stay
  deterministic and testable.

**Hurdles / notes**

- The prompt intentionally runs before OpenTUI renderer creation so a bad pick
  exits as normal shell text, not as a raw-terminal UI failure.
- This is still a simple numbered picker; keyboard navigation inside a TUI
  list can come later if the list grows beyond the current 10-row preview.

**Tests**

- Extended replay-list coverage for interactive picker input parsing.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/replay-list.test.ts` → 7 pass, 0 fail,
  20 expect() calls.

## 2026-05-08 · Checkpoint 91 — Unified chart mode + dense OHLC bars

**Trigger**

The one-key `b box` + `m mode` split was starting to leak implementation
details into the demo UX. The user also called out that CP90's three-cell OHLC
bars were too wide: interval/timeframe controls should own density, not glyph
width.

**What landed**

- Replaced the demo's separate box toggle with one chart-mode cycle:
  `candles → box → OHLC → HA → line → range`.
- Moved mode-to-style mapping into `demos/timeframe-controls.ts` so desk and
  replay use the same chart-mode source of truth.
- Changed `style: "bar"` / compatibility `style: "range"` from three-cell OHLC
  bars to one-column OHLC glyphs:
  - `┤` = open tick on the left
  - `├` = close tick on the right
  - `┼` = open and close on the same row
  - `│` = high-low stem
- Updated desk/replay title and help copy to show `m mode` as the only chart
  presentation control.

**Hurdles / notes**

- This keeps library concepts separate internally: aggregation/transform
  remains distinct from render style, but the demos expose the user-facing
  model as one chart mode.
- The CP90 three-cell design was faithful to the visual reference in isolation,
  but wrong for a scrolling terminal chart where horizontal history matters.

**Tests**

- Added/updated `candleCells` coverage for one-column OHLC open/close/doji
  codepoints.
- Updated the Candle visual snapshot for dense OHLC bars.
- Extended timeframe-control tests for chart-mode formatting and mode-to-style
  mapping.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/candle-cells-box.test.ts
  tests/visual/candle-box.visual.test.ts tests/timeframe-controls.test.ts -u`
  → 20 pass, 0 fail, 5 snapshots, 75 expect() calls.
- Smoke: `timeout 2 bun run demos/desk.ts` and
  `timeout 2 bun run demos/replay.ts /tmp/tape-replay-smoke.jsonl --speed=4`
  both reached timeout with empty `TAPE_ERROR_LOG` and stderr.

## 2026-05-08 · Checkpoint 90 — OHLC bar-style range display

**Trigger**

The CP89 range bricks were visually distinct, but the user showed traditional
OHLC bar-chart references: high-low stem, open tick to the left, close tick to
the right. Range aggregation should read like that when selected in the demo.

**What landed**

- Added `style: "bar"` to `CandleStyle`; `style: "range"` remains accepted as
  a compatibility alias for the same OHLC bar rendering path.
- OHLC bar style now uses three cells per bar: left open tick, center high-low
  stem, right close tick.
- `desk.ts` and `replay.ts` force the candle pane to `style: "bar"` while range
  aggregation is active, while preserving the user's block/box candle
  preference for time and Heikin-Ashi modes.

**Hurdles / notes**

- The clearer geometry costs horizontal density because every bar consumes
  three cells. That is the right tradeoff for the references; ultra-dense range
  views can come later as a separate compact style.
- CP89 remains useful as a record of the wrong turn: bricks were legible as
  ranges, but did not match expected market-chart grammar.

**Tests**

- Updated `candleCells` unit coverage to assert explicit OHLC tick/stem
  codepoints and three-column output.
- Updated the Candle visual snapshot to pin left/stem/right OHLC geometry.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/candle-cells-box.test.ts
  tests/visual/candle-box.visual.test.ts` → 12 pass, 0 fail, 5 snapshots,
  40 expect() calls.
- Smoke: `timeout 2 bun run demos/desk.ts` reached timeout with empty
  `TAPE_ERROR_LOG` and stderr.

## 2026-05-08 · Checkpoint 89 — Range bar visual style

**Trigger**

Range bars were usable as aggregation but not visually distinct from normal
candles. The user called out that range bars should read as a different block
type rather than just another mode label.

**What landed**

- Extended `CandleStyle` with `range`.
- `candleCells(..., { style: "range" })` now renders solid high-low bricks
  with explicit block codepoints instead of candle body/wick joins.
- `desk.ts` and `replay.ts` force `style: "range"` while range aggregation is
  active, while preserving the user's block/box preference for time and
  Heikin-Ashi bars.

**Hurdles / notes**

- This is a local explicit-codepoint style rather than a separate glyphfit
  charset, which keeps it small and predictable. A dedicated glyphfit range
  charset may still make sense if we want more variants later.

**Tests**

- Added unit coverage that range style emits explicit block bricks and avoids
  box-style wick/body join glyphs.
- Added a range-style Candle visual snapshot.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/candle-cells-box.test.ts
  tests/visual/candle-box.visual.test.ts -u` → 12 pass, 0 fail, 5 snapshots,
  39 expect() calls.
- Smoke: `timeout 2 bun run demos/desk.ts` reached timeout with empty
  `TAPE_ERROR_LOG` and stderr.

## 2026-05-08 · Checkpoint 88 — Restore non-line candle modes

**Trigger**

After CP87, only line mode rendered correctly. The new absolute LineChart
overlay was clearing the candle pane while inactive, hiding time,
Heikin-Ashi, and range bars.

**What landed**

- LineChart starts hidden inside the shared demo layout.
- `desk.ts` and `replay.ts` only set the line overlay visible while line mode
  is active.
- Switching back to any candle-backed mode hides the overlay before updating
  Candle bars.

**Tests**

- Added a visual regression where a hidden LineChart sits over a Candle and
  must not blank the underlying bars.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/visual/line-chart.visual.test.ts -u`
  → 2 pass, 0 fail, 2 snapshots, 4 expect() calls.
- Smoke: `timeout 2 bun run demos/desk.ts` reached timeout with empty
  `TAPE_ERROR_LOG` and stderr.

## 2026-05-08 · Checkpoint 87 — Correct line chart mode

**Trigger**

The demo's line mode was visibly wrong: it collapsed bars to OHLC dojis and
then asked the candle renderer to draw them, producing one dash per bar plus a
row of neutral pattern diamonds.

**What landed**

- Added `lineCells(...)`, a braille-resolution connected line cell generator.
- Added `LineChart`, a renderable that draws close values as a connected
  braille trace.
- `desk.ts` and `replay.ts` now switch the candle pane between Candle and
  LineChart for line mode.
- Pattern annotations are cleared in line mode so the doji classifier no longer
  paints neutral diamonds across the top.

**Hurdles / notes**

- The user's instinct was right: line chart is not a bar transform for display
  purposes. It can share the same data window, but it needs a different
  renderable.
- Range bars are still rendered with normal candle glyphs. That makes them
  usable as aggregation, but not visually distinct enough; keep the custom
  range-bar glyph/charset pass in the top queue.

**Tests**

- Added `tests/line-cells.test.ts` for braille line geometry.
- Added `tests/visual/line-chart.visual.test.ts` to pin the connected trace
  and guard against dash-style regressions.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/line-cells.test.ts
  tests/timeframe-controls.test.ts tests/visual/line-chart.visual.test.ts -u`
  → 9 pass, 0 fail, 1 snapshot, 31 expect() calls.
- Smoke: `timeout 2 bun run demos/desk.ts` reached timeout with empty
  `TAPE_ERROR_LOG` and stderr.

## 2026-05-08 · Checkpoint 86 — Supersampled IV surface renderer

**Trigger**

The cell-native isometric pass still read as glyph art, not a volatility
surface. The product direction is a full terminal toolbelt for derivatives, so
the IV surface needs a real pixel-backed path closer to the reference 3D plots.

**What landed**

- Added `ivolSurfaceRasterPixels(...)`, which samples the IV grid, projects it
  into an isometric view, and writes a true RGBA pixel buffer.
- `IvolSurfaceChart` now supports `mode: "raster"` and draws the pixel buffer
  through OpenTUI's `drawSuperSampleBuffer(...)`.
- `demos/ivol.ts` now defaults to raster mode and cycles
  `raster → heatmap → isometric` with `v`.
- Kept the previous heatmap and glyph-isometric modes as fallbacks/comparison
  views rather than removing them.

**Hurdles / notes**

- The first raster pass is wire/surface-line oriented rather than fully
  triangle-filled. It is already pixel-backed and 24-bit, but the next polish
  pass should add camera controls, better axis labels, and denser shaded mesh
  filling.
- Visual snapshots flatten terminal pixels into captured glyph blocks, so they
  are useful as a regression gate but not a faithful preview of the color-rich
  terminal output.

**Tests**

- Added unit coverage that the raster renderer produces non-background,
  multi-color RGBA pixels.
- Added a visual snapshot for `mode: "raster"`.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/ivol-surface.test.ts
  tests/ivol-demo.test.ts tests/visual/ivol-surface.visual.test.ts -u` →
  18 pass, 0 fail, 6 snapshots, 142 expect() calls.
- Smoke: `timeout 3 bun run d:ivol` reached timeout with empty
  `TAPE_ERROR_LOG`; stderr only contained Bun's script banner.

## 2026-05-08 · Checkpoint 85 — Demo candle transform modes

**Trigger**

The pure Heikin-Ashi, line-bar, and range-bar calculations needed to become
usable in the live desk and replay demos tonight, not just exist as helpers.

**What landed**

- Added shared demo bar-building controls for `time`, `heikin-ashi`, `line`,
  and `range` modes.
- Live `desk.ts` exposes `m` to cycle bar modes; range mode cycles through
  the configured range sizes before returning to time bars.
- `replay.ts` mirrors the same `m` control so recorded sessions can be
  reviewed under the same bar transforms.
- Title/help rows now show the active bar mode alongside the timeframe.

**Hurdles / notes**

- Both demos rebuild displayed bars from their tick window when transforms are
  active, which keeps HA/line/range behavior honest and makes interval changes
  recalculate the visible series instead of only affecting future candles.
- Range bars do not have a true fixed-time interval, so the existing x-axis
  interval remains a formatting hint until we add a dedicated range-axis pass.

**Tests**

- Extended `tests/timeframe-controls.test.ts` to cover transformed demo bar
  builds and label formatting.

**Verification**

- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/timeframe-controls.test.ts
  tests/bar-transforms.test.ts` → 13 pass, 0 fail, 32 expect() calls.
- Smoke: `timeout 2 bun run demos/desk.ts` and `timeout 2 bun run
  demos/replay.ts /private/tmp/opentui-tape-smoke.jsonl --speed=8` both
  reached timeout with empty `TAPE_ERROR_LOG` and stderr.

## 2026-05-08 · Checkpoint 84 — IV heatmap controls

**Trigger**

Requested heatmap parameters and controls: theme, sensitivity, and a color
legend layer.

**What landed**

- Added `showColorLegend` / `setShowColorLegend(...)` to
  `IvolSurfaceChart`.
- The color legend reserves a narrow right-side layer, renders the active
  palette vertically, and labels the current IV min/max domain.
- `demos/ivol.ts` now has:
  - `t` to cycle heat themes.
  - `[` / `]` to lower / raise sensitivity by narrowing the IV domain.
  - `l` to toggle the color legend layer.
- Added `sensitivityDomain(...)`, `IVOL_SENSITIVITY`, and
  `IVOL_BASE_DOMAIN` helpers for deterministic demo controls.

**Hurdles / notes**

- Sensitivity is expressed as domain zoom around the same midpoint. That keeps
  colors comparable while still making small vol changes easier to inspect.
- This checkpoint wires the controls into the IV surface demo first. The
  options split-pane heatmaps remain in the queue because their controls need
  side-by-side ergonomics rather than a simple single-chart hotkey row.

**Tests**

- Added a visual snapshot for the color legend layer.
- Added a deterministic sensitivity-domain unit test.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/ivol-demo.test.ts tests/visual/ivol-surface.visual.test.ts -u` →
  clean, 9 pass, 0 fail, 5 snapshots, 14 expect() calls.
- Smoke: `timeout 3 bun run d:ivol` reached timeout with empty
  `TAPE_ERROR_LOG`; stderr only contained Bun's script banner.

---

## 2026-05-08 · Checkpoint 83 — Candle bar calculations

**Trigger**

Requested additional candle-derived calculations for market review:
Heikin-Ashi, line chart bars, and range bars.

**What landed**

- Added `heikinAshiBars(...)`.
- Added `lineBars(...)` with `close`, `hl2`, `hlc3`, and `ohlc4` source modes.
- Added `aggregateTicksToRangeBars(...)` for tick-derived price-range bars.
- Exported the helpers and option types from the cell-math barrel and root
  package export.

**Hurdles / notes**

- These are pure transforms, not demo hotkeys yet. Demo wiring remains in the
  top queue so we can expose them in the dashboard once the API shape is
  settled.
- Range bars currently close when the active bar's high-low span reaches
  `rangeSize`; overshoot is preserved in the closed OHLC rather than clipped
  to an exact synthetic close.

**Tests**

- Added `tests/bar-transforms.test.ts` covering Heikin-Ashi recurrence, line
  value modes, range-bar completion, partial bars, and invalid input handling.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/bar-transforms.test.ts tests/tick-aggregation.test.ts` → clean,
  11 pass, 0 fail, 16 expect() calls.

---

## 2026-05-08 · Checkpoint 82 — Roadmap trim for chart transforms / heatmap controls

**Trigger**

New analysis workflows need to be visible in the queue before more code lands:
additional candle-derived bar series and better heatmap review controls.

**What landed**

- Trimmed the top `Next` queue to prioritize:
  - Heikin-Ashi, line-bar, and range-bar calculations.
  - Heatmap theme, sensitivity, and color legend controls.
  - The IV pixel/Three renderer spike.
- Kept replay and depth polish in the top five, while lower-priority option
  chain polish remains discoverable in earlier detailed notes.

**Hurdles / notes**

- The header stays intentionally short. The detailed record here carries the
  full wording so the specific requested items do not get lost when the header
  is trimmed again.

**Tests**

- Documentation-only checkpoint; no code tests required.

**Verification**

- Read-through of `DEVLOG.md` top section confirmed the header remains within
  the ≤5 item convention.

---

## 2026-05-08 · Checkpoint 81 — Dot-sampled IV isometric surface

**Trigger**

The dense CP79 isometric pass still used heatmap block glyphs, so it looked
like slabbed colour tiles rather than a plotted volatility surface. The
reference libraries point toward a better terminal-native interim: project a
dense field of coloured sample dots instead of pretending cells are mesh faces.

**What landed**

- Swapped isometric IV glyphs from block fills to dot/point glyphs.
- Reduced oversampling so the surface reads as strands / projected samples
  instead of a solid rectangular cloud.
- Adjusted the projection to give IV height more visual influence and push
  term/skew across the floor plane.
- Moved the isometric frame pass after the surface draw so axes and labels stay
  legible on top of the projected samples.

**Hurdles / notes**

- This is deliberately still cell-native, not Three.js. It is much closer to
  `dings`/`termplotter` terminal plotting, but it will not match the matplotlib
  screenshot until we add a real pixel/image render path.
- OpenTUI exposes supersampled pixel-buffer drawing, so the next major spike
  should render the IV mesh into an RGBA buffer and let the terminal display it
  as pixels. That is the right path for a true shaded 3D surface.

**Tests**

- Updated the isometric visual snapshot and kept cell projection bounds covered
  in `tests/ivol-surface.test.ts`.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test tests/ivol-surface.test.ts
  tests/visual/ivol-surface.visual.test.ts -u` → clean, 11 pass, 0 fail,
  4 snapshots, 128 expect() calls.

---

## 2026-05-08 · Checkpoint 80 — 24-bit IV gradient

**Trigger**

The IV heatmaps were still reading as four colour buckets. That makes the
surface look synthetic and hides small vol changes, especially in the options
demo where the IV metric should feel like a real volatility ramp.

**What landed**

- Added `rgbaGradient(...)` and `ivSurfaceGradient(...)` helpers.
- Added a shared IV surface ramp from deep violet through blue/cyan/green,
  yellow/orange, and high-vol red.
- `demos/ivol.ts` now uses a 160-step true-colour IV palette.
- `demos/options.ts` now applies the same dense palette for IV mode and keeps
  the side-specific palettes for open-interest and premium modes.

**Hurdles / notes**

- This fixes colour resolution, not geometry. The current isometric shape still
  needs the next checkpoint to stop drawing block tiles and move toward the
  dot/wire plotting style from the reference charting libraries.

**Tests**

- Added `tests/palettes.test.ts` for gradient size, interpolation, and options
  demo metric-specific palette selection.
- Updated the existing options metric test so IV now expects a shared product
  volatility ramp while non-IV metrics keep distinct call/put palettes.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/palettes.test.ts tests/ivol-demo.test.ts tests/options-detail.test.ts`
  → clean, 12 pass, 0 fail, 26 expect() calls.
- Full gate after CP80/CP81: `bun run typecheck && env -u FORCE_COLOR
  bun run test && bun run build` → clean, 484 pass, 0 fail, 113 snapshots,
  36 038 expect() calls, build complete.
- Smoke: `timeout 3 bun run d:ivol` and `timeout 3 bun run d:options`
  both reached timeout with empty `TAPE_ERROR_LOG`.

---

## 2026-05-08 · Checkpoint 79 — Dense IV isometric surface

**Trigger**

The first isometric pass read like a sparse scatter plot. The intended review
target is closer to a terminal approximation of a continuous volatility
surface: dense sheet, clear axes, and IV encoded by both height and colour.

**What landed**

- `ivolSurfaceIsoCells(...)` now resamples the IV grid densely across the
  target rect instead of emitting only one point per source quote bucket.
- Added bilinear interpolation when neighbouring IV cells are finite, with a
  nearest-finite fallback for sparse chains so holes do not collapse the view.
- Isometric render mode now suppresses heatmap row/expiry labels and draws a
  compact pseudo-3D frame with term, skew, and IV axis labels.
- The isometric visual snapshot now shows a filled surface sheet rather than
  isolated points.

**Hurdles / notes**

- This is still a terminal-native approximation, not a real triangulated mesh.
  The interpolation is visual-only inside the isometric cell generator; the
  underlying `buildIvolSurface(...)` model remains the sparse product grid.
- A right-side colourbar and optional contour overlays are still useful next
  polish items, especially for comparing surfaces across products.
- For sparse live option chains we may eventually want an explicit
  `interpolation: "none" | "nearest" | "bilinear"` option so users can decide
  whether missing quotes should stay visually absent.

**Tests**

- Updated the isometric cell unit test to assert dense resampling while keeping
  target-rect bounds and direct codepoint emission covered.
- Updated the isometric visual snapshot for the filled surface view.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/ivol-surface.test.ts tests/visual/ivol-surface.visual.test.ts` →
  clean, 11 pass, 0 fail, 4 snapshots, 333 expect() calls.
- Smoke: `timeout 3 bun run d:ivol` reached timeout with empty
  `TAPE_ERROR_LOG`; stderr only contained Bun's script banner.
- Full gate: `bun run typecheck && env -u FORCE_COLOR bun run test &&
  bun run build` → clean, 481 pass, 0 fail, 113 snapshots, build complete.

---

## 2026-05-08 · Checkpoint 78 — IV surface demo

**Trigger**

The new surface renderable needed a reviewable OpenTUI entry point so the
terminal toolbelt can be exercised interactively.

**What landed**

- Added `demos/ivol.ts`.
- Added `demos/ivol-surface-demo.ts` with deterministic synthetic option
  quotes, expiry-specific forwards, and title formatting helpers.
- New package script: `bun run d:ivol`.
- Demo hotkeys:
  - `v` toggles heatmap / isometric.
  - `y` cycles log-moneyness / moneyness / strike / delta.
  - `s` cycles all / call / put.
  - `q` quits.

**Hurdles / notes**

- The synthetic surface has put-wing skew, term structure, and call-wing lift
  so both heatmap and isometric modes have visible shape without external data.
- The demo keeps the reference price as expiry-specific forwards, not a single
  spot, because forward-adjusted moneyness is the more useful default for vol
  review.

**Tests**

- Added `tests/ivol-demo.test.ts` for synthetic quote grid size, finite IVs,
  moneyness surface sanity, and title copy.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/ivol-demo.test.ts tests/ivol-surface.test.ts
  tests/visual/ivol-surface.visual.test.ts` → clean, 14 pass, 0 fail,
  4 snapshots, 55 expect() calls.
- Smoke: `timeout 3 bun run d:ivol` reached timeout with empty
  `TAPE_ERROR_LOG`; stderr only contained Bun's script banner.

---

## 2026-05-08 · Checkpoint 77 — IV surface isometric mode

**Trigger**

The design bias is heatmap-first for accuracy, but the terminal derivative
toolbelt should also include a shape-oriented view of the volatility surface.

**What landed**

- Added `ivolSurfaceIsoCells(...)`, a pure cell-math projection from
  `(expiry, y-axis, IV)` points into terminal cells.
- The projection uses a simple isometric transform inspired by termplotter and
  a per-cell z-buffer so nearer/higher samples win when points collide.
- `IvolSurfaceChart` now supports `mode: "heatmap" | "isometric"` plus
  `setMode(...)`.
- Isometric cells encode IV through both glyph density and the configured
  palette.

**Hurdles / notes**

- This intentionally renders points, not triangulated mesh faces. Sparse option
  chains should not imply interpolated liquidity/quotes unless an interpolation
  option is explicitly requested later.
- The legend only annotates `iso` in isometric mode to preserve narrow heatmap
  legends.

**Tests**

- `tests/ivol-surface.test.ts` covers projected cell bounds and explicit
  codepoint emission.
- `tests/visual/ivol-surface.visual.test.ts` adds an isometric snapshot.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/ivol-surface.test.ts tests/visual/ivol-surface.visual.test.ts` →
  clean, 11 pass, 0 fail, 4 snapshots, 48 expect() calls.

---

## 2026-05-08 · Checkpoint 76 — IV surface heatmap renderable

**Trigger**

CP75 produced the product-level IV grid, but reviewers need a terminal surface
that reads as an actual derivative-market view rather than a raw matrix.

**What landed**

- Added `IvolSurfaceRenderable` / `IvolSurfaceChart`.
- Renders top-down IV heatmaps from `buildIvolSurface(...)`.
- Supports y-axis modes from CP75, side filtering, explicit domains, and
  product reference prices.
- Adds compact expiry headers, y-axis labels, and an IV/domain legend.
- Root exports now expose the renderable, options, theme, and default theme.

**Hurdles / notes**

- The y-label pass de-duplicates repeated source rows when a sparse surface is
  scaled taller than its data. The heat itself still expands by nearest-neighbor
  sampling, which keeps cell geometry stable and matches the generic Heatmap.
- The value name is `IvolSurfaceChart` so it does not collide with the pure
  `IvolSurface` model type.

**Tests**

- Added `tests/visual/ivol-surface.visual.test.ts` snapshots for log-moneyness
  with chrome, raw strike without chrome, and put-delta focus mode.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/ivol-surface.test.ts tests/visual/ivol-surface.visual.test.ts` →
  clean, 9 pass, 0 fail, 3 snapshots, 25 expect() calls.

---

## 2026-05-08 · Checkpoint 75 — IV surface model

**Trigger**

We are broadening the options work from a chain heatmap into a derivative
market-analysis toolbelt. The first missing primitive is a product-level IV
surface that can view volatility by expiry against strike, moneyness,
log-moneyness, or delta.

**What landed**

- Added `buildIvolSurface(...)`, a pure projection helper for
  `OptionQuote[] -> expiry x y-axis IV grid`.
- Supports `yAxis: "strike" | "moneyness" | "logMoneyness" | "delta"`.
- Supports product reference prices as a constant, expiry-keyed record/map, or
  callback, so forward-by-expiry surfaces can be represented.
- Exports `IvolSurface`, `IvolSurfaceOptions`, `IvolYAxis`, `IvolXAxis`, and
  `IvolReferencePrice` through the cell-math barrel and package root.

**Hurdles / notes**

- The model intentionally preserves sparse cells as `NaN`, matching the
  existing Heatmap/OptionChain behavior. Interpolation should be an explicit
  later option, not hidden in the base projection.
- `delta` surfaces naturally become sparse when only one side has greeks for
  a given expiry; tests assert the NaN cell rather than collapsing columns.

**Tests**

- Added `tests/ivol-surface.test.ts` for side filtering, duplicate averaging,
  strike/moneyness/log-moneyness/delta axes, expiry-specific forwards, and
  invalid reference handling.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/ivol-surface.test.ts tests/options-surface.test.ts` → clean, 11 pass,
  0 fail, 52 expect() calls.

---

## 2026-05-08 · Checkpoint 74 — Glyphfit primitive migration

**Trigger**

The original design called out a few non-finance primitives that belonged in
`opentui-glyphfit`: direct ShapeVector cell drawing, chart-oriented charsets,
and reusable sub-cell ShapeVector builders. They had been implemented inside
tape long enough to prove the API shape, so this checkpoint moves ownership to
glyphfit and leaves tape as the finance/domain layer.

**What landed**

- Published the companion surface locally in `opentui-glyphfit` v0.6.0:
  `drawShapeCells`, `ShapeCellOp`, `CANDLE`, `CANDLE_BOX`, `SPARK`, `DEPTH`,
  `AXIS`, `verticalFill`, `horizontalFill`, and `verticalWick`.
- Replaced tape's local implementations with compatibility re-exports from
  glyphfit so existing `opentui-tape` import paths continue to work.
- Bumped tape's glyphfit peer floor to `>=0.6.0`; local development links to
  the sibling `../opentui-glyphfit` checkout.
- Updated DESIGN to mark the glyphfit companion surface as delivered instead
  of future/blocking.

**Hurdles / notes**

- `opentui-glyphfit` had pre-existing local `.gitignore` and `tsconfig.json`
  edits; they were intentionally left out of the checkpoint commit.
- Glyphfit's bare `bun test` discovered `_ref/chartscii-*` fixtures with
  missing external deps, so its package scripts now scope the test gate to
  first-party `tests/*.test.ts`.
- Tape's bare `bun test tests/` also wandered into `_ref/charting`; package
  scripts now use explicit first-party test globs.
- Screenshot rasterization still has some generic-looking code in tape; that
  remains a future extraction candidate once glyphfit has a clearer raster API.

**Tests**

- Added `tests/glyphfit-interop.test.ts` to assert tape's public charsets,
  builder helpers, and `drawShapeCells` compatibility export are backed by
  glyphfit.
- Glyphfit added first-party tests for chart charsets, sub-cell builders, and
  explicit-codepoint direct drawing.

**Verification**

- Glyphfit: `bun run typecheck && env -u FORCE_COLOR bun test tests/*.test.ts
  && bun run build` → clean, 269 pass, 0 fail, build complete.
- Tape: `bun run typecheck && env -u FORCE_COLOR bun run test && bun run
  build` → clean, 467 pass, 0 fail, 109 snapshots, 35892 expect() calls;
  build complete.

---

## 2026-05-08 · Checkpoint 73 — Demo startup TDZ fix

**Trigger**

`bun run demo` threw during startup and left the terminal full of renderer
escape sequences. The error log showed `refreshLabels()` reading
`recentTicks` before initialization.

**What landed**

- Moved desk timeframe rebuild state (`t`, `currentBar`, `lastTradePrice`,
  `recentTicks`) above the first `applyTheme()` call.
- Kept the fix narrow so the renderer, stream, and layout behavior remain
  unchanged.

**Hurdles / notes**

- CP72 made the title label depend on `recentTicks`; the existing TDZ comment
  around label state was exactly the pattern this violated.
- A timed smoke run is the right regression check here because the bug was in
  demo module startup, not a pure helper.

**Tests**

- Smoke: `env -u FORCE_COLOR TAPE_ERROR_LOG=/tmp/opentui-tape-demo.err
  timeout 3 bun run demo` now reaches the timeout with an empty error log.

**Verification**

- Targeted: `bun run typecheck` → clean.
- Smoke: `timeout` exit 124 as expected; stderr only contained Bun's script
  banner, and `/tmp/opentui-tape-demo.err` was empty.
- Full: `env -u FORCE_COLOR bun test tests/ && bun run build` → 464 pass,
  0 fail, 109 snapshots, 35884 expect() calls; build complete.

---

## 2026-05-08 · Checkpoint 72 — Configurable rebuild history

**Trigger**

The desk demo discloses its timeframe rebuild window, but the limit was still
hard-coded to 20k ticks. Heavier demos should be able to trade memory for
longer interval rebuilds.

**What landed**

- Added `parseRebuildTickLimit()`.
- `desk.ts` reads `TAPE_REBUILD_TICKS`; numeric values set the live rebuild
  history cap, and `all` / `unbounded` disables trimming.
- The title's `rebuild=<used>/<limit>` label now naturally shows `all` for
  unbounded live history.

**Hurdles / notes**

- Invalid or non-positive values fall back to the default 20k in the demo.
  The parser keeps the fallback at least 1 so a bad default cannot disable
  history by accident.

**Tests**

- `tests/timeframe-controls.test.ts` covers numeric, unbounded, invalid, and
  fallback values.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/timeframe-controls.test.ts tests/tick-aggregation.test.ts` →
  typecheck clean; 8 pass, 0 fail, 20 expect() calls.

---

## 2026-05-08 · Checkpoint 71 — Option pair comparison

**Trigger**

The split calls/puts demo now focuses the active metric per side, but users
still had to mentally compare call vs put values at the selected strike.

**What landed**

- Added `formatOptionComparison()`.
- `demos/options.ts` renders a selected pair row with call value, put value,
  and call-minus-put for the active metric.
- Missing sides or missing metric values render as `--` instead of producing
  misleading zeros.

**Hurdles / notes**

- Kept this as a compact text row above the heatmaps. More ambitious Greek
  comparison could become its own panel once the OptionChain UX grows.

**Tests**

- `tests/options-detail.test.ts` covers IV/OI/bid comparisons and missing
  values.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/options-detail.test.ts tests/options-metrics.test.ts
  tests/visual/option-chain.visual.test.ts` → typecheck clean; 16 pass,
  0 fail, 5 snapshots, 28 expect() calls.

---

## 2026-05-08 · Checkpoint 70 — Replay pick by index

**Trigger**

After `--list`, `--tag`, and `--search`, replaying a session still required
copying a long path. Review should support the common "show the filtered
list, then play item N" flow.

**What landed**

- Added `pickRecordingSession()` with one-based list indexes.
- `bun run demos/replay.ts --pick=2 --tag=breakout` replays the second
  session after applying the same list filters.
- Usage copy now advertises `--pick=N`.

**Hurdles / notes**

- This is intentionally non-interactive. A future picker can build on the
  same filtered-session selection semantics.

**Tests**

- `tests/replay-list.test.ts` covers one-based selection and invalid indexes.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-list.test.ts tests/replay-files.test.ts` → typecheck clean;
  25 pass, 0 fail, 59 expect() calls.

---

## 2026-05-08 · Checkpoint 69 — Recording review metadata

**Trigger**

The replay list can now filter manifests by notes and tags, but live desk
recordings still required a post-processing pack step to add that metadata.

**What landed**

- Added `recordingReviewMetadataFromEnv()`.
- `desk.ts` includes `TAPE_RECORD_NOTE` and comma-separated
  `TAPE_RECORD_TAGS` in the manifest when recording starts and when it stops.
- Metadata is trimmed and tag values are de-duplicated in insertion order.

**Hurdles / notes**

- Avoided an interactive prompt for now because OpenTUI owns raw terminal
  mode during the demo. Env-driven metadata gives reviewers a safe checkpoint;
  a richer in-app note editor can be a later UX pass.

**Tests**

- `tests/replay-files.test.ts` covers env parsing and empty metadata.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts tests/replay-list.test.ts` → typecheck clean;
  24 pass, 0 fail, 54 expect() calls.

---

## 2026-05-08 · Checkpoint 68 — Rebuild-window labels

**Trigger**

CP63 made interval changes rebuild candles from history, but the live demo
uses a bounded recent-tick window. That limit should be visible when users
are evaluating timeframe behavior.

**What landed**

- Added `formatRebuildWindow()`.
- `desk.ts` title now shows `rebuild=<used>/<max>` for its bounded recent
  tick history.
- `replay.ts` title now shows that rebuilds use the played prefix.

**Hurdles / notes**

- This is disclosure, not a new control. Configurable rebuild history remains
  a future demo-polish item.

**Tests**

- `tests/timeframe-controls.test.ts` covers rebuild-window label formatting.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/timeframe-controls.test.ts tests/tick-aggregation.test.ts` →
  typecheck clean; 7 pass, 0 fail, 12 expect() calls.

---

## 2026-05-08 · Checkpoint 67 — Metric-focused option details

**Trigger**

After side-specific option legends, the selected contract detail rows still
looked the same for every metric. Cycling IV/OI/bid/ask/theo should also
shift the detail row's emphasis.

**What landed**

- `formatOptionDetail()` accepts an optional focus metric.
- The options demo passes the active metric into both call and put detail
  rows.
- Focused bid/ask/theo fields use fuller labels (`BID`, `ASK`, `THEO`) and
  move ahead of the other metric fields.

**Hurdles / notes**

- The default detail output is unchanged when no focus metric is supplied, so
  existing tests and helper callers keep the compact shape.

**Tests**

- `tests/options-detail.test.ts` covers focused metric ordering and labels.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/options-detail.test.ts tests/options-metrics.test.ts
  tests/visual/option-chain.visual.test.ts` → typecheck clean; 14 pass,
  0 fail, 5 snapshots, 23 expect() calls.

---

## 2026-05-08 · Checkpoint 66 — Replay metadata search

**Trigger**

Review notes and tags were stored in manifests, but `--list` still showed a
flat newest-first list. Once recordings accumulate, reviewers need a cheap
way to narrow the list by why a session was saved.

**What landed**

- Added `filterRecordingSessions()`.
- `bun run demos/replay.ts --list --tag=breakout --search=close` filters
  sessions by tags plus free text.
- Search text matches session path, symbol, notes, and tags.

**Hurdles / notes**

- `--tag` now has a dual use: with `--pack` it writes tags; with `--list` it
  filters tags. That keeps the CLI vocabulary small and mirrors how the
  metadata is used.

**Tests**

- `tests/replay-list.test.ts` covers tag filtering and free-text search.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-list.test.ts tests/replay-files.test.ts` → typecheck clean;
  23 pass, 0 fail, 52 expect() calls.

---

## 2026-05-08 · Checkpoint 65 — ANSI preview thumbnails

**Trigger**

`--list --thumbs` printed metadata-shaped block placeholders. In real
terminals that looked like white rectangles, not image previews, and was not
useful for scanning recordings.

**What landed**

- `--thumbs` now decodes `preview.png` files and renders compact ANSI
  half-block thumbnails.
- The thumbnail path works in ordinary terminals without depending on Kitty,
  iTerm, or other image protocols.
- Missing/unreadable previews still fall back to the old dimension tile.

**Hurdles / notes**

- This is a colour downsample, not a full inline image. That is intentional:
  it keeps the output copyable, lightweight, and broadly compatible while
  still giving a real visual hint.

**Tests**

- `tests/replay-list.test.ts` covers direct PNG-to-ANSI rendering and the
  list formatter's thumbnail output.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-list.test.ts tests/replay-files.test.ts` → typecheck clean;
  22 pass, 0 fail, 49 expect() calls.

---

## 2026-05-07 · Checkpoint 64 — Preview dimension metadata

**Trigger**

Recording stop now writes a preview PNG, and `--list --thumbs` can use the
image dimensions. The manifest still did not persist those dimensions, so
review metadata depended on reopening the PNG later.

**What landed**

- Recording manifests now support `previewWidth` and `previewHeight`.
- `desk.ts` records preview pixel dimensions when writing `preview.png`.
- `packageFlatRecordingSession()` preserves existing preview dimensions or
  infers them from the source preview PNG when packaging.
- `listRecordingSessions()` prefers manifest dimensions and falls back to PNG
  header inspection.

**Hurdles / notes**

- The manifest stores rendered PNG pixel dimensions, not terminal cell
  dimensions. That matches what a reviewer sees if the preview is opened or
  embedded later.

**Tests**

- `tests/replay-files.test.ts` covers packaging preview dimension metadata
  and list-session recovery from the manifest.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts tests/replay-list.test.ts` → typecheck clean;
  21 pass, 0 fail, 45 expect() calls.

---

## 2026-05-07 · Checkpoint 63 — Demo timeframe rebuild

**Trigger**

The `i` hotkey was easy to misunderstand. It used to change the bar interval
for future candle rolls, but the visible candle pane did not have a single
shared rebuild path for the played/recent history.

**What landed**

- Added `rebuildDemoTimeframe()` as the demo-layer rebuild helper.
- `desk.ts` now rebuilds candles from its bounded recent tick history when
  interval changes.
- `replay.ts` now rebuilds candles from the played prefix when interval
  changes, keeping replay progress deterministic.
- Empty-history rebuilds clear candle-derived state while preserving the
  correct fallback bucket.

**Hurdles / notes**

- The live desk demo intentionally rebuilds from `MAX_REBUILD_TICKS`, not an
  unbounded forever history. That keeps the demo responsive while still
  proving the core aggregation path can recalculate visible candles.

**Tests**

- `tests/timeframe-controls.test.ts` covers full-shape interval rebuilds and
  empty-history fallback behavior.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/timeframe-controls.test.ts tests/tick-aggregation.test.ts` →
  typecheck clean; 6 pass, 0 fail, 9 expect() calls.

---

## 2026-05-07 · Checkpoint 62 — Replay review metadata

**Trigger**

Packed replay sessions are becoming review artefacts, not just raw
recordings. The manifest needed a lightweight way to carry human notes and
tags so future pickers/search can show why a capture matters.

**What landed**

- Recording manifests now accept optional `notes` and `tags`.
- `packageFlatRecordingSession()` accepts notes/tags and preserves existing
  manifest metadata when repacking.
- `bun run demos/replay.ts --pack ... --note=TEXT --tag=TAG` writes review
  metadata into the packaged manifest.
- `--list` rows show tags; `--list --thumbs` also shows notes.

**Hurdles / notes**

- Tags are trimmed and de-duplicated at package time. Search/filtering is
  intentionally deferred so this checkpoint stays focused on packaging and
  display metadata.

**Tests**

- `tests/replay-files.test.ts` covers manifest round-tripping for notes/tags.
- `tests/replay-list.test.ts` covers tag display and note display in
  thumbnail output.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts tests/replay-list.test.ts` → typecheck clean;
  20 pass, 0 fail, 42 expect() calls.

---

## 2026-05-07 · Checkpoint 61 — Option side legends

**Trigger**

The split calls/puts option demo was functionally useful, but both panes used
the same colour ramp and the shared metric legend. That made the panes feel
duplicative instead of side-aware.

**What landed**

- Added `formatOptionSideMetricLegend()` for pane-local labels like
  `CALLS · IV 20%-65%`.
- Added `optionSideTheme()` with distinct call and put heat palettes.
- Wired the options demo so each pane uses its own side palette while sharing
  the metric domain.

**Hurdles / notes**

- This remains demo-layer polish. The core `OptionChain` still receives a
  plain `theme`, which keeps the renderable side-agnostic and reusable for
  aggregate or custom strategy surfaces.

**Tests**

- `tests/options-metrics.test.ts` covers side legend copy and distinct
  side palettes.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/options-metrics.test.ts tests/visual/option-chain.visual.test.ts` →
  typecheck clean; 10 pass, 0 fail, 5 snapshots, 17 expect() calls.

---

## 2026-05-07 · Checkpoint 60 — Replay list thumbnails

**Trigger**

The recording manifest now captures a preview image when recording stops, but
`--list` only printed the path. Review sessions need a quick visual hint in
the terminal without opening every PNG.

**What landed**

- Added `demos/replay-list.ts` for reusable recording-list formatting.
- `bun run demos/replay.ts --list --thumbs` prints the normal session row
  plus a compact preview tile.
- Preview tiles adapt their block shape from stored PNG dimensions and fall
  back to a stable `preview: none` row when no preview exists.

**Hurdles / notes**

- This is deliberately metadata-backed, not image decoding. It is fast,
  dependency-free, and enough to distinguish wide/tall/unknown captures in a
  terminal list. A richer interactive picker remains a future item.

**Tests**

- `tests/replay-list.test.ts` covers compact row formatting, thumbnail tile
  formatting, and no-preview fallback output.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-list.test.ts tests/replay-files.test.ts` → typecheck clean;
  19 pass, 0 fail, 40 expect() calls.

---

## 2026-05-07 · Checkpoint 59 — Streaming book replay cursor

**Trigger**

Replay could target a packaged session with a sibling `.book.jsonl`, but it
loaded the whole book stream before rendering the first tick. That makes
large recordings awkward and keeps replay from behaving like a seekable
stream.

**What landed**

- `readBookSnapshotsJsonl()` now parses book JSONL incrementally from the
  file stream.
- Added `ReplayBookCursor`, a forward timestamp cursor that prefetches one
  snapshot and advances to the latest snapshot at or before the current tick.
- `demos/replay.ts` now uses the cursor for order-book sidecars and reopens it
  on restart.
- Replay labels show `books=stream:<read-count>` so reviewers can see that
  the sidecar is being consumed lazily.

**Hurdles / notes**

- Ticks are still loaded eagerly. That is fine for now because replay timing,
  interval rebuilds, and progress labels all depend on random access to the
  tick array. The book stream was the larger avoidable memory spike.
- Validation errors are rewritten with the real stream record number because
  per-record cursor validation otherwise only sees a one-row slice.

**Tests**

- `tests/replay-book-cursor.test.ts` covers bounded prefetching, timestamp
  advancement, and stream record-number validation errors.
- `tests/book-jsonl.test.ts` still covers load/read round-trips and early
  stream termination.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/book-jsonl.test.ts tests/replay-book-cursor.test.ts` → typecheck
  clean; 8 pass, 0 fail, 19 expect() calls.

---

## 2026-05-07 · Checkpoint 58 — Timestamp-index compaction

**Trigger**

The `.tsidx` sidecar accelerates timestamp seeks, but interrupted writes or
manual edits can leave duplicate, invalid, or stale rows. Rebuilding worked
for missing sidecars; compaction makes cleanup explicit for dirty sidecars.

**What landed**

- Added `TapeStore.compactTsIndex()`.
- Compaction flushes pending ticks, rewrites `.tsidx` from the canonical
  JSONL tape, and reports before/after byte counts.
- The method is a no-op shape when timestamp indexing is disabled.

**Hurdles / notes**

- `rebuildTsIndex()` remains as the plain recovery API. `compactTsIndex()`
  returns byte counts because reviewers/debuggers need to see whether a
  bloated sidecar actually shrank.

**Tests**

- `tests/tape-store.test.ts` covers duplicate/stale/invalid index rows,
  byte shrinkage, and continued seek-backed iteration after compaction.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/tape-store.test.ts` → typecheck clean; 30 pass, 0 fail,
  66 expect() calls.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 443 pass, 0 fail, 109 snapshots,
  35 826 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 57 — Stale lock recovery

**Trigger**

TapeStore lockfiles are intentionally conservative, but interrupted demo or
recording sessions can leave a sidecar behind. Recovery previously required
manual deletion, which is easy to forget during repeated capture/replay
loops.

**What landed**

- Added `lockStaleMs` to `TapeStore.open()` options.
- When opted in, open may remove a lockfile older than the threshold and
  retry acquisition once.
- Default behavior is unchanged: existing locks still fail fast.

**Hurdles / notes**

- This is age-based recovery, not PID probing. That keeps behavior portable
  and predictable for copied folders, containers, and replay artefacts.
- Fresh locks remain protected even when `lockStaleMs` is configured.

**Tests**

- `tests/tape-store.test.ts` covers stale recovery and fresh-lock refusal.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/tape-store.test.ts` → typecheck clean; 29 pass, 0 fail,
  60 expect() calls.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 442 pass, 0 fail, 109 snapshots,
  35 820 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 56 — Pack output directory

**Trigger**

After adding `--pack`, `--force`, and `--move`, review workflows still had
one awkward gap: packaged sessions always landed next to the source flat
recording. Sometimes we want a clean review folder.

**What landed**

- `packageFlatRecordingSession()` accepts `outputDir`.
- `bun run demos/replay.ts --pack path --out=DIR` writes to
  `DIR/<source-stem>/`.
- The source flat recording remains in place unless `--move` is also passed.
- Existing `sessionDir` override still wins for direct API callers.

**Hurdles / notes**

- `--out` names the containing directory, not the exact session directory.
  That keeps bulk workflows predictable: each source tape gets its own
  packaged folder under the selected root.

**Tests**

- `tests/replay-files.test.ts` covers custom output directory packaging and
  confirms the original flat tick tape remains when move mode is not set.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 16 pass, 0 fail,
  37 expect() calls.
- Smoke: `env -u FORCE_COLOR bun run demos/replay.ts --pack
  /tmp/opentui-tape-cp56-src/tape-OUT.jsonl --out=/tmp/opentui-tape-cp56-out`
  → exit 0, source tick remained, packaged `recording.jsonl` present.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 440 pass, 0 fail, 109 snapshots,
  35 817 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 55 — Pack move mode

**Trigger**

CP51/CP52 made old flat recordings safe to package, but users still had to
manually clean up the loose JSONL, book, index, and manifest files after
confirming the session folder. A deliberate move mode rounds out that path.

**What landed**

- `packageFlatRecordingSession()` accepts `move: true`.
- `bun run demos/replay.ts --pack path --move` copies first, writes the
  packaged manifest, then removes the old flat artefacts.
- CLI output says `moved → ...` so the destructive path is visible.
- Move mode respects the existing collision guard; use `--force --move` only
  when replacing an existing packaged session is intended.

**Hurdles / notes**

- This is copy-then-unlink rather than filesystem rename. That keeps the
  session manifest portable and lets each known sidecar land under canonical
  packaged names.

**Tests**

- `tests/replay-files.test.ts` covers sidecar cleanup after a successful
  move-mode package.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 15 pass, 0 fail,
  34 expect() calls.
- Smoke: `env -u FORCE_COLOR bun run demos/replay.ts --pack
  /tmp/opentui-tape-cp55-move/tape-MOVE.jsonl --move` → exit 0,
  flat tick removed, packaged `recording.jsonl` present.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 439 pass, 0 fail, 109 snapshots,
  35 814 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 54 — Option metric domains

**Trigger**

After CP50, IV/OI/bid/ask/theo could all drive the same heatmap. The demo
still used fixed domains, which made premium metrics hard to compare and
gave reviewers no visible range for the active colour scale.

**What landed**

- Added `demos/options-metrics.ts` for metric-specific domain derivation,
  legends, and title copy.
- IV domains round to 5 percentage-point boundaries.
- Open interest and premium domains anchor at zero and round upward.
- `demos/options.ts` now renders a legend row and applies the active domain
  to both call and put chains.

**Hurdles / notes**

- The first pass keeps one shared domain across calls/puts so side-by-side
  comparison stays honest. Side-specific legends/palettes are left in Next
  because they need a UI decision, not just math.

**Tests**

- `tests/options-metrics.test.ts` covers rounded domains, legends, and title
  copy.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/options-metrics.test.ts tests/options-surface.test.ts
  tests/visual/option-chain.visual.test.ts` → typecheck clean; 13 pass,
  0 fail, 5 snapshots, 42 expect() calls.
- Smoke: `timeout 2 env -u FORCE_COLOR bun run demos/options.ts` →
  expected exit 124, empty error log.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 438 pass, 0 fail, 109 snapshots,
  35 807 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 53 — Live price contrast

**Trigger**

The live price overlay tag used white text over the bull/green marker
colour. On the new `pro` palette and the existing light-green defaults,
that made the current price hard to read.

**What landed**

- `defaultLivePriceLineTheme()` now uses black label text on the coloured
  marker background.
- Shared demo theme wiring now derives the label foreground from the chart
  background and keeps the marker background on the bull colour.
- Added `livePriceLineThemeFor()` so demo contrast mapping is testable
  without needing to inspect private renderable state.

**Hurdles / notes**

- Character snapshots do not capture foreground/background colours, so this
  needed explicit theme assertions instead of only visual snapshots.

**Tests**

- `tests/demo-layout.test.ts` covers the demo live-price theme mapping.
- `tests/visual/live-price-line.visual.test.ts` covers default label colour
  bytes alongside the existing geometry snapshots.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/demo-layout.test.ts tests/visual/live-price-line.visual.test.ts` →
  typecheck clean; 10 pass, 0 fail, 4 snapshots, 21 expect() calls.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 435 pass, 0 fail, 109 snapshots,
  35 800 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 52 — Pack collision policy

**Trigger**

CP51 made old flat recordings packageable, but the first implementation
would overwrite an existing packaged session. That is too surprising for
review loops where screenshots may already contain reviewed artefacts.

**What landed**

- `packageFlatRecordingSession()` now takes an options object.
- Existing target session folders are rejected by default.
- `bun run demos/replay.ts --pack path --force` deliberately overwrites the
  packaged files.
- The error message points users at `--force` instead of dropping them into
  a half-rendered replay attempt.

**Hurdles / notes**

- The policy is directory-level, not file-level. If the target session
  folder exists, pack stops unless forced. That avoids stale sidecar files
  surviving when the incoming flat recording has fewer artefacts than the
  older packaged folder.
- Move mode is still deferred: copy-first keeps old recordings intact until
  we have more confidence in the packaging workflow.

**Tests**

- `tests/replay-files.test.ts` covers accidental overwrite refusal and
  forced overwrite replacement.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 14 pass, 0 fail,
  27 expect() calls.
- Smoke: first `--pack` succeeded, second `--pack` exited 2 with a
  collision message, and `--pack --force` succeeded for
  `/tmp/opentui-tape-cp52-pack/tape-FLAT.jsonl`.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 433 pass, 0 fail, 109 snapshots,
  35 797 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 51 — Pack flat recordings

**Trigger**

Old recordings could exist as loose `tape.jsonl`, `.book.jsonl`,
`.jsonl.tsidx`, and `.tape.json` files. CP37+ prefers session folders, so
reviewers need a path from old flat artefacts into the packaged layout.

**What landed**

- Added `packageFlatRecordingSession()` in `demos/replay-files.ts`.
- Added CLI support:
  `bun run demos/replay.ts --pack path/to/tape.jsonl`
- Packing copies the flat tick tape plus present book/index/preview sidecars
  into `path/to/tape/`.
- The generated session manifest uses portable relative paths.

**Hurdles / notes**

- Packing is intentionally copy-based, not destructive. A future move mode
  can remove old files after a successful package, but copy-first is safer
  while users may still have loose recordings around.
- Existing target directory collision policy is still simple overwrite for
  matching artifact filenames; this is now explicit in the Next queue.

**Tests**

- `tests/replay-files.test.ts` covers packaging a flat recording with book
  and timestamp-index sidecars.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 13 pass, 0 fail,
  23 expect() calls.
- Smoke: packed `/tmp/opentui-tape-cp51-pack/tape-FLAT.jsonl` via
  `bun run demos/replay.ts --pack ...` → portable
  `tape-FLAT/recording.tape.json` created.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 432 pass, 0 fail, 109 snapshots,
  35 793 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 50 — Option premium heat metrics

**Trigger**

CP49 added premium fields to selected-contract details. The heatmap itself
still only supported IV and OI, so the new data could not be inspected
across strikes/expiries.

**What landed**

- `OptionMetric` now supports `bid`, `ask`, and `theo`.
- `buildOptionChainSurface()` projects bid/ask/theo just like IV/OI.
- OptionChain selection summaries label the active premium metric.
- `demos/options.ts` cycles `m` through IV, OI, bid, ask, and theo.

**Hurdles / notes**

- The demo uses a fixed premium domain for now. A future pass should derive
  or display metric-specific domains and legends so the color scale is more
  obvious during review.

**Tests**

- `tests/options-surface.test.ts` covers premium metric projection.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/options-surface.test.ts tests/options-detail.test.ts
  tests/option-chain.test.ts` → typecheck clean; 11 pass, 0 fail,
  41 expect() calls.
- Smoke: `bun run demos/options.ts` under a 2-second timeout → expected
  exit 124, empty error log.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 431 pass, 0 fail, 109 snapshots,
  35 788 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 49 — Option quote premium fields

**Trigger**

CP46 left bid/ask/theo as future work because `OptionQuote` only carried
IV/OI and Greeks. The demo detail rows are much more useful once selected
contracts can show actual premium context.

**What landed**

- `OptionQuote` now supports optional `bid`, `ask`, and `theo` fields.
- `demos/options.ts` generates synthetic bid/ask/theo premiums.
- `formatOptionDetail()` includes `B`, `A`, and `TH` fields before Greeks.

**Hurdles / notes**

- These fields are currently detail-only. Heatmap projection still supports
  IV and OI; bid/ask/theo surfaces are a separate metric design checkpoint.

**Tests**

- `tests/options-detail.test.ts` covers bid/ask/theo formatting.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/options-detail.test.ts tests/options-surface.test.ts` →
  typecheck clean; 7 pass, 0 fail, 31 expect() calls.
- Smoke: `bun run demos/options.ts` under a 2-second timeout → expected
  exit 124, empty error log.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 430 pass, 0 fail, 109 snapshots,
  35 785 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 48 — Replay preview dimensions

**Trigger**

CP44 added `preview.png` and CP45 surfaced the preview path in `--list`.
The next small polish step is showing whether that image is real and how
large it is.

**What landed**

- Replay session metadata reads PNG dimensions from the preview header.
- `bun run demos/replay.ts --list` appends `WIDTHxHEIGHT` after
  `preview=...` when a readable PNG is present.
- Missing or invalid previews still list the path without failing the
  session scan.

**Hurdles / notes**

- The PNG reader is intentionally tiny: it validates the PNG signature and
  reads IHDR width/height only. That is enough for list metadata and avoids
  a rendering dependency in the CLI path.

**Tests**

- `tests/replay-files.test.ts` writes a small PNG header fixture and checks
  preview dimensions flow through `listRecordingSessions()`.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 12 pass, 0 fail,
  18 expect() calls.
- Smoke: generated a temp session with an `800x600` preview header and ran
  `TAPE_SCREENSHOT_DIR=/tmp/opentui-tape-cp48-list bun run
  demos/replay.ts --list` → output included `preview=... 800x600`.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 430 pass, 0 fail, 109 snapshots,
  35 785 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 47 — Pro demo theme

**Trigger**

The user supplied a concrete palette and asked for a new theme named `pro`.
This belongs in the shared demo theme bundle so desk and replay both cycle
through it.

**What landed**

- Added `PRO_THEME` to `demos/demo-layout.ts`.
- Wired `pro` into `DESK_THEMES` and `REPLAY_THEMES`.
- Used the requested palette anchors:
  - teal/red for candle bull/bear
  - silver/gray for doji/wicks/help
  - black `#363A45` as panel background
  - green/orange for bid/ask depth
  - white for title text

**Hurdles / notes**

- The provided color names include more hues than the current theme bundle
  exposes. The extra palette colors remain candidates for future surfaces
  like OptionChain heat ramps, alerts, or toolbar accents.

**Tests**

- `tests/demo-layout.test.ts` now asserts the theme-cycle names and `pro`
  palette anchors.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/demo-layout.test.ts` → typecheck clean; 4 pass, 0 fail,
  14 expect() calls.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 430 pass, 0 fail, 109 snapshots,
  35 785 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 46 — OptionChain side detail rows

**Trigger**

The split calls/puts demo showed two heatmaps, but the selected contract
detail was still cramped inside the OptionChain renderable. The demo needs
clear per-side summaries so a reviewer can compare call vs put exposure
without squinting.

**What landed**

- Added `demos/options-detail.ts` for selected-side lookup and compact
  detail formatting.
- `demos/options.ts` now renders dedicated CALL and PUT detail rows under
  each pane.
- The OptionChain heatmap marker remains active, but the built-in summary
  row is disabled in the demo to avoid duplicate text.

**Hurdles / notes**

- The detail formatter uses ASCII Greek names (`D/G/T/V`) rather than
  symbols so the row stays predictable across terminals and snapshots.
- Bid/ask/theo are still future work because `OptionQuote` does not carry
  those fields yet.

**Tests**

- `tests/options-detail.test.ts` covers side selection, compact detail
  formatting, and missing-selection text.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/options-detail.test.ts` → typecheck clean; 3 pass, 0 fail,
  4 expect() calls.
- Smoke: `bun run demos/options.ts` under a 2-second timeout → expected
  exit 124, empty error log.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 429 pass, 0 fail, 109 snapshots,
  35 781 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 45 — Recording list metadata

**Trigger**

Once every recording can carry `preview.png`, the list command needed a
little more context than path + creation time. Reading full tapes just to
print a list would be wasteful, so the manifest became the metadata source.

**What landed**

- Explicit recording stop rewrites the manifest with:
  - `endedAt`
  - `tickCount`
  - `bookCount`
- Replay session metadata exposes those fields.
- `bun run demos/replay.ts --list` now prints duration, tick/book counts,
  and preview path when present.

**Hurdles / notes**

- The counts are only guaranteed after explicit stop because shutdown is
  intentionally best-effort and does not await the full close/count path.
- The list still stays text-first. A future picker can consume the same
  metadata and render `preview.png` as a visual hint.

**Tests**

- `tests/replay-files.test.ts` covers count/duration metadata propagation
  through session listing.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 12 pass, 0 fail,
  18 expect() calls.
- Smoke: generated a temp session with count/duration/preview metadata and
  ran `TAPE_SCREENSHOT_DIR=/tmp/opentui-tape-cp45-list bun run
  demos/replay.ts --list` → output included `7s`, `700 ticks`,
  `7 books`, and `preview=.../preview.png`.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 426 pass, 0 fail, 109 snapshots,
  35 777 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 44 — Recording preview screenshot

**Trigger**

Recording sessions now package replay files cleanly, but there is no visual
hint for "what was this session?" The next picker/list UI needs a stable
preview artifact instead of asking humans to infer from timestamps.

**What landed**

- Desk recordings include `previewPath: "preview.png"` in the session
  manifest.
- Stopping a recording writes `preview.png` into the same session folder by
  capturing the current terminal frame and rendering it as PNG.
- Quit-while-recording also attempts the same preview capture before
  teardown.
- Replay session metadata resolves `previewPath` relative to the manifest,
  matching tick/book/index portability.

**Hurdles / notes**

- The preview is captured before the title flash changes to the "recorded"
  message, so it represents the live chart state rather than the stop
  notification.
- Screenshot capture remains best-effort on shutdown. Explicit stop will
  surface errors through the existing fatal logger because the user is still
  in the app.

**Tests**

- `tests/replay-files.test.ts` covers packaged preview path derivation and
  relative manifest resolution.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 12 pass, 0 fail,
  18 expect() calls.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 426 pass, 0 fail, 109 snapshots,
  35 777 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 43 — Recent recording session list

**Trigger**

`--latest` covers the fastest replay loop, but reviewers also need a quick
way to see what sessions exist without browsing `screenshots/` by hand.

**What landed**

- `bun run demos/replay.ts --list` prints the 10 newest recording sessions.
- The list uses `TAPE_SCREENSHOT_DIR` for alternate capture roots, matching
  `--latest`.
- `listRecordingSessions()` exposes structured session metadata for future
  picker UI work.
- Recent sessions sort newest-first by manifest mtime with deterministic
  path tie-breaks.

**Hurdles / notes**

- The output is intentionally plain text: path, optional symbol, createdAt.
  Duration / tick count would require either reading the tape or persisting
  richer manifest metadata, so that stayed on the Next queue.
- Invalid session manifests are ignored during listing rather than making
  the whole command fail. Explicit replay of an invalid manifest still
  reports the validation error.

**Tests**

- `tests/replay-files.test.ts` covers session listing order and metadata.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 12 pass, 0 fail,
  18 expect() calls.
- Smoke: generated old/new temp sessions and ran
  `TAPE_SCREENSHOT_DIR=/tmp/opentui-tape-cp43-list bun run
  demos/replay.ts --list` → newest session printed first.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 426 pass, 0 fail, 109 snapshots,
  35 777 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 42 — Replay latest recording session

**Trigger**

After packaging recordings as session directories, replay still required
copying a full path from `screenshots/`. The fast path during demo review is:
record, stop, replay newest.

**What landed**

- `bun run demos/replay.ts --latest` resolves the newest recording session
  under `screenshots/`.
- `TAPE_SCREENSHOT_DIR=/path` scopes `--latest` for tests or alternate
  capture roots.
- The finder also accepts a root that is itself a session directory, so
  scripted callers can be permissive.
- Session selection is based on manifest mtime, with path-name tie-breaks
  for deterministic behavior.

**Hurdles / notes**

- This intentionally ignores old flat `.jsonl` artefacts for now. CP37+
  sessions have enough metadata to be unambiguous; old-file migration stays
  separate from quick demo navigation.
- A richer picker could show the last few sessions, but `--latest` solves
  the common record/replay loop without adding terminal UI state.

**Tests**

- `tests/replay-files.test.ts` covers newest-session discovery from a
  screenshots-style root.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 11 pass, 0 fail,
  17 expect() calls.
- Smoke: generated old/new temp sessions, then ran
  `TAPE_SCREENSHOT_DIR=/tmp/opentui-tape-cp42-latest bun run
  demos/replay.ts --latest --speed=4` under a 2-second timeout →
  expected exit 124, no replay error log.
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 425 pass, 0 fail, 109 snapshots,
  35 776 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 41 — Portable recording manifests

**Trigger**

CP37 made each recording a session directory, but the manifest still stored
cwd-relative paths like `screenshots/tape-.../recording.jsonl`. Moving that
directory elsewhere would break replay unless the JSON was hand-edited.

**What landed**

- New desk recordings write portable manifest paths:
  - `recording.jsonl`
  - `recording.book.jsonl`
  - `recording.jsonl.tsidx`
- Replay resolves relative manifest paths from the manifest's directory.
- Absolute paths still resolve as-is.
- Old cwd-relative manifests still work when the referenced path exists
  from the current working directory.
- Directory replay remains the recommended handle for packaged sessions.

**Hurdles / notes**

- The resolver intentionally checks cwd-relative paths before joining with
  the manifest directory. That preserves CP34-CP40 recordings that already
  contain `screenshots/...` values.
- A future migration command could pack old flat artefacts into a session
  folder, but replay compatibility is already maintained.

**Tests**

- `tests/replay-files.test.ts` covers relative manifest path resolution.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 10 pass, 0 fail,
  16 expect() calls.
- Smoke: generated a portable session, moved its directory, and replayed
  the moved directory path directly (2-second timeout exit 124,
  no error log).
- Full suite: `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 424 pass, 0 fail, 109 snapshots,
  35 775 expect() calls.
- Build: `bun run build` → build complete; 46 source files,
  10 JS artefacts, 38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 40 — OptionChain split panes

**Trigger**

After CP39 added a selected-cell marker and Greeks summary, the next
OptionChain review item was a split calls/puts view. The existing renderable
already supports `optionType`, so the safest design was composition: two
OptionChain instances, one filtered to calls and one to puts, sharing the
same selected strike/expiry.

**What landed**

- `demos/options.ts` now renders side-by-side CALLS and PUTS panes.
- The panes share metric and selection controls:
  - `m` toggles IV / open interest
  - `h/l` moves expiry
  - `k/j` moves strike
- Each pane keeps its own side-filtered selection summary, so call and put
  Greeks/metric values can diverge naturally.
- Added a split-pane visual snapshot that composes two OptionChains in a
  row and verifies both selected cells render markers.

**Hurdles / notes**

- This intentionally does not add a new `OptionChainSplit` renderable yet.
  Composition is enough for demo review and avoids locking in a layout API
  before we know whether consumers want horizontal split, vertical split, or
  a linked pair of separate panes.
- The next useful OptionChain polish is richer per-side summary content once
  we decide how much data should fit in one terminal row.

**Tests**

- `tests/visual/option-chain.visual.test.ts` now includes a split calls/puts
  snapshot with shared selection.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/visual/option-chain.visual.test.ts -u` → typecheck clean;
  5 pass, 0 fail, 5 snapshots.
- Smoke: `timeout 2 env -u FORCE_COLOR TAPE_ERROR_LOG=/tmp/opentui-tape-options.err
  bun run demos/options.ts` → expected timeout exit 124, no error log.
- `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 423 pass, 0 fail, 109 snapshots,
  35 774 expect() calls.
- `bun run build` → build complete; 46 source files, 10 JS artefacts,
  38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 39 — OptionChain selection polish

**Trigger**

The OptionChain shell could render IV/OI surfaces, but there was no way to
point at a specific strike/expiry and inspect contract details. The roadmap
called this out as cursor + Greeks tooltip polish.

**What landed**

- `OptionQuote` now supports optional Greeks: `delta`, `gamma`, `theta`,
  and `vega`.
- `OptionChain` accepts a `selection` and can reserve a bottom summary row
  with `showSelection`.
- Selected cells render a `◆` marker over the heat surface.
- `getSelectionSummary()` returns the selected quotes, respecting
  `optionType` filters.
- `setSelection(...)` moves or clears the selected contract at runtime.
- The selection summary row shows expiry, strike, call/put/all mode, active
  metric value, and available averaged Greeks.
- Added `demos/options.ts`, a deterministic standalone OptionChain demo with
  `m` metric toggle, `t` type filter, and `h/l/k/j` selection movement.

**Hurdles / notes**

- This is a cursor/summary layer, not the full split-pane call/put layout.
  The split-pane version remains queued because it needs a stronger layout
  decision than the current single-surface shell.
- Summary values average multiple legs when calls+puts are selected. That is
  appropriate for the current aggregated surface, but a future split view
  should show separate call and put summaries.

**Tests**

- `tests/option-chain.test.ts` covers selected summaries, optionType
  narrowing, and clearing/moving selection.
- `tests/visual/option-chain.visual.test.ts` covers the marker and Greeks
  summary row.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/option-chain.test.ts tests/visual/option-chain.visual.test.ts` →
  typecheck clean; 7 pass, 0 fail, 4 snapshots, 11 expect() calls.
- Smoke: `timeout 2 env -u FORCE_COLOR TAPE_ERROR_LOG=/tmp/opentui-tape-options.err
  bun run demos/options.ts` → expected timeout exit 124, no error log.
- `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 422 pass, 0 fail, 108 snapshots,
  35 773 expect() calls.
- `bun run build` → build complete; 46 source files, 10 JS artefacts,
  38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 38 — True timeframe rebuilds

**Trigger**

The `[i]` interval control changed only the future roll boundary. Existing
candles stayed in their old buckets, which made the label read like a
timeframe control while the chart behaved like a future-only bar-width
toggle.

**What landed**

- Added public `aggregateTicksToBars(...)` for deterministic tick→OHLCV
  aggregation by interval bucket.
- Desk now keeps a bounded recent raw-tick window and rebuilds the visible
  candle, volume, x-axis, info bar, y-axis, live-price marker, and pattern
  overlay when `[i]` changes.
- Replay now supports `[i]` too. It rebuilds from `ticks.slice(0, cursor)`,
  so the already-played section of a recording changes timeframe in place.
- Replay title/help now show the active bar interval.
- Existing live streaming still uses `Candle.onTick(...)` on the hot path;
  aggregation is used when a full timeframe rebuild is requested.

**Hurdles / notes**

- Desk history is bounded at 20 000 ticks to avoid unbounded memory at high
  target TPS. That is enough for interactive demo review, but a production
  app should pair this with a tape-store-backed historical window.
- The new aggregation helper accepts out-of-order buckets and sorts output
  bars by timestamp, while preserving input order for open/close inside a
  bucket.

**Tests**

- `tests/tick-aggregation.test.ts` covers OHLCV aggregation, interval
  rebuild shape changes, sorted bucket output, and invalid data handling.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/tick-aggregation.test.ts` → typecheck clean; 4 pass, 0 fail,
  6 expect() calls.
- Smoke: `demos/desk.ts` and `demos/replay.ts /tmp/opentui-tape-cp37-session
  --speed=4` both ran to the expected 2-second timeout exit 124 with no
  error log.
- `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 418 pass, 0 fail, 107 snapshots,
  35 765 expect() calls.
- `bun run build` → build complete; 46 source files, 10 JS artefacts,
  38 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 37 — Recording session packaging

**Trigger**

The flat `screenshots/` layout made a recording look like three unrelated
targets: tick JSONL, book JSONL, and timestamp index. CP34 made the manifest
safe to choose, but the folder still invited accidental sidecar replay.

**What landed**

- New desk recordings now write to a session directory:
  `screenshots/tape-{seed}-{timestamp}/`.
- Each session contains:
  - `recording.tape.json`
  - `recording.jsonl`
  - `recording.book.jsonl`
  - `recording.jsonl.tsidx`
- Replay accepts the session directory itself and resolves
  `recording.tape.json` automatically.
- Old flat `.tape.json` and `.jsonl` recordings remain supported.
- Directory inputs without `recording.tape.json` fail before OpenTUI starts
  with a plain replay-target error.

**Hurdles / notes**

- Manifest paths are still written as cwd-relative paths, matching the old
  flat recordings. A future polish pass should make packaged manifests use
  relative paths from their own directory so sessions can be moved around
  without editing JSON.
- This intentionally stops short of an archive format. A directory is easier
  to inspect while the recording format is still evolving.

**Tests**

- `tests/replay-files.test.ts` covers session path derivation, directory
  resolution, and directory rejection when the manifest is absent.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 9 pass, 0 fail,
  15 expect() calls.
- Smoke: generated a packaged `/tmp/opentui-tape-cp37-session` recording
  and replayed the directory path directly (2-second timeout exit 124,
  no error log).
- `bun run typecheck && env -u FORCE_COLOR bun test tests/` →
  typecheck clean; 414 pass, 0 fail, 107 snapshots,
  35 759 expect() calls.
- `bun run build` → build complete; 45 source files, 10 JS artefacts,
  37 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 36 — Crossed-book guardrails

**Trigger**

While reviewing depth behavior, we noted two related market-structure
concerns: synthetic books should spread outward from the midpoint, and a
book where best bid exceeds best ask should not quietly render as a
negative spread line that looks normal.

**What landed**

- `OrderBook` now exposes `getQuote()` with best ask, best bid, spread,
  midpoint, and crossed status in one call.
- Added `isCrossed()` for simple guard checks in demos and downstream apps.
- Crossed books render a warning separator label:
  `crossed N.NN (bid>ask)`.
- `OrderBookTheme` gained a `crossed` color, with demos mapping it to the
  active bear/warning tint.
- Normal books keep the existing spread/mid separator behavior.

**Hurdles / notes**

- This checkpoint warns rather than rejecting or normalizing. That keeps
  tape useful for diagnosing bad feeds, recorded bugs, or intentionally
  adversarial fixtures. A stricter ingest layer can still choose to reject
  crossed snapshots before they reach the renderable.
- The synthetic book itself was already adjusted in CP28 to spread outward;
  the guardrail here covers any caller-provided or replayed sidecar stream.

**Tests**

- `tests/order-book.test.ts` covers `isCrossed()` and `getQuote()`.
- `tests/visual/order-book.visual.test.ts` adds a crossed-book separator
  snapshot.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/order-book.test.ts tests/visual/order-book.visual.test.ts` →
  typecheck clean; 14 pass, 0 fail, 7 snapshots, 27 expect() calls.

---

## 2026-05-07 · Checkpoint 35 — Replay recorded book stream

**Trigger**

CP33 started recording sibling `.book.jsonl` files and CP34 made the
manifest the obvious replay target. The next UX step was to make replay
actually consume that sidecar instead of regenerating a synthetic book for
new recordings.

**What landed**

- Replay now loads `bookPath` from the `.tape.json` manifest when it exists.
- Book snapshots are schema-checked before `createCliRenderer(...)`, so a
  malformed sidecar exits with normal stderr instead of corrupting terminal
  state.
- Playback aligns book snapshots by timestamp using a cursor and applies the
  latest snapshot with `snapshot.ts <= tick.ts`.
- Older tick-only fixtures still fall back to the deterministic synthetic
  book evolver, so existing snapshots and recordings remain usable.
- The replay title shows a compact `books=N` badge when a recorded book
  stream is active.

**Hurdles / notes**

- The current sidecar loader reads the whole book stream into memory. That is
  fine for demo captures, but longer recordings should eventually reuse the
  timestamp index / seek machinery instead of becoming a second big array.
- The flat `screenshots/` file layout still invites accidental sidecar
  selection. The manifest handles replay targeting, but a packaging pass is
  now queued to make each recording feel like one object instead of three
  loose files.

**Tests**

- `tests/replay-files.test.ts` now validates book snapshot shape in addition
  to manifest, sidecar, and tick-shape handling.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 6 pass, 0 fail,
  12 expect() calls.
- Smoke: replaying the latest `.tape.json` manifest with its book sidecar
  starts normally (2-second timeout exit 124, no error log).
- `env -u FORCE_COLOR bun test tests/` → 409 pass, 0 fail,
  106 snapshots, 35 747 expect() calls.
- `bun run build` → build complete; 45 source files, 10 JS artefacts,
  37 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 34 — Replay target UX

**Trigger**

User recorded a demo session, saw the expected tick JSONL, book JSONL,
and `.tsidx` files in `screenshots/`, then accidentally replayed the
book/index sidecars. Replay treated those records as ticks, started the
OpenTUI renderer, and failed inside `TradeTape` when `price` was missing.
That left the terminal in a bad-feeling state and sometimes required a
force kill.

**Root cause**

`demos/replay.ts` eagerly loaded whichever path it was handed with
`loadTicksJsonl(...)` and only discovered schema problems after playback
had already mutated renderables. Sidecar JSON is valid JSONL, just not
tick JSONL, so syntax-level parsing was not enough protection.

**What landed**

- Added `demos/replay-files.ts`, a small recording-target helper module.
- Replay now resolves and validates targets before `createCliRenderer(...)`
  runs, so bad inputs exit in normal terminal mode with plain stderr.
- `.book.jsonl` paths are rejected with a message pointing at the matching
  tick JSONL or manifest.
- `.jsonl.tsidx` paths are rejected with a message pointing at the tick
  JSONL.
- Tick records are schema-checked (`symbol`, `ts`, `price`, optional
  `size`/`side`) before playback starts.
- The live demo now writes a `.tape.json` manifest alongside recording
  artefacts. The manifest is the recommended replay target and points at
  the tick JSONL, book JSONL, and timestamp index.
- Replay accepts either `.tape.json` or raw tick `.jsonl`, preserving
  compatibility with older recordings.

**Hurdles / notes**

- This still leaves multiple physical files in `screenshots/`, but gives
  them one obvious handle. A later packaging pass could move each session
  into its own directory or archive if the flat folder remains noisy.
- Replay does not yet consume the book sidecar; the manifest makes that
  transition straightforward because the path is already discovered.

**Tests**

- `tests/replay-files.test.ts` covers path derivation, sidecar rejection,
  manifest resolution, and tick-shape validation.

**Verification**

- Repro: replaying the recorded `.book.jsonl` now exits 2 with sidecar
  guidance and no `TAPE_ERROR_LOG` file.
- Repro: replaying the recorded `.jsonl.tsidx` now exits 2 with tick-file
  guidance and no `TAPE_ERROR_LOG` file.
- Smoke: replaying the matching tick `.jsonl` still starts normally
  (2-second timeout exit 124, no error log).
- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/replay-files.test.ts` → typecheck clean; 5 pass, 0 fail,
  10 expect() calls.
- `env -u FORCE_COLOR bun test tests/` → 408 pass, 0 fail,
  106 snapshots, 35 745 expect() calls.
- `bun run build` → build complete; 45 source files, 10 JS artefacts,
  37 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 33 — Book stream recording

**Trigger**

With tick recording/replay becoming more durable, the next roadmap item
was capturing the L2 order-book stream alongside ticks so depth views can
eventually replay real book states instead of synthetic reconstruction.

**What landed**

- Added `OrderBookSnapshot` as a public type: timestamp, optional symbol,
  asks, and bids.
- Added book snapshot JSONL helpers:
  `encodeBookSnapshotsJsonl`, `decodeBookSnapshotsJsonl`,
  `writeBookSnapshotsJsonl`, `appendBookSnapshotsJsonl`,
  `readBookSnapshotsJsonl`, and `loadBookSnapshotsJsonl`.
- The live demo recorder now creates a sibling `.book.jsonl` file next to
  the tick tape and appends synthetic book snapshots in batches.
- Demo recording close flushes the book buffer before reporting the tick
  and book snapshot counts.
- Root replay exports now expose the book-stream helpers for downstream
  fixtures and future replay wiring.

**Hurdles / notes**

- This checkpoint records book state but does not yet make `demos/replay.ts`
  consume it. Replay still derives a synthetic book from ticks. That is now
  explicit in the Next queue rather than hidden as a vague future idea.
- The book recorder is intentionally demo-local batching, not a second
  full `TapeStore` clone. If book streams become first-class persisted
  artefacts, they should probably share the lock/index/store machinery
  instead of growing a parallel implementation.
- Crossed-book validation is still pending. The JSONL layer preserves what
  it is given; the guardrail checkpoint should decide whether invalid
  books are rejected, normalized, or rendered with warnings.

**Tests**

- `tests/book-jsonl.test.ts` covers pure encode/decode, missing trailing
  newline tolerance, filesystem write/read, append-without-overwrite, and
  early-stop async iteration.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/book-jsonl.test.ts` → typecheck clean; 5 pass, 0 fail,
  9 expect() calls.
- `env -u FORCE_COLOR bun test tests/` → 403 pass, 0 fail,
  106 snapshots, 35 735 expect() calls.
- `bun run build` → build complete; 45 source files, 10 JS artefacts,
  37 declaration files rewritten.
- Smoke: `timeout 2 env -u FORCE_COLOR bun run demos/desk.ts` →
  expected timeout exit 124, error log 0 bytes.

---

## 2026-05-07 · Checkpoint 32 — TapeStore timestamp index

**Trigger**

After CP31 made the writer side safe, the remaining tape-store v1 item was
timestamp-indexed seek so replay queries do not always have to scan from
byte zero.

**What landed**

- Added an optional sidecar timestamp index at `${path}.tsidx`, enabled by
  default and configurable with `tsIndex` / `tsIndexPath`.
- Flushes append timestamp → byte-offset entries alongside tick JSONL
  writes. The data file remains canonical; if the sidecar is missing or
  unreadable, iteration falls back gracefully.
- `iter({ fromTs })` now uses the sidecar to start reading from the first
  matching line boundary when possible, then still applies the existing
  inclusive `fromTs` / `toTs` filters.
- Added `rebuildTsIndex()` for legacy fixture import or sidecar recovery.
- Trim rewrites the timestamp index after the canonical JSONL file is
  rewritten, so offsets stay valid after retention compaction.
- `readTicksJsonl(...)` now accepts a byte-offset option for shared use by
  the store.

**Hurdles / notes**

- Verification exposed a subtle flush race: threshold flushing moved ticks
  out of `buffer` before `inflight` was assigned. A concurrent `flush()` or
  `count()` could briefly see neither buffered nor durable ticks. CP32
  fixes that by assigning `inflight` before the first awaited pre-append
  stat.
- `count()` and `iter()` now wait for any in-flight append before reading
  the canonical file. That keeps exact read APIs honest even while the hot
  write path remains buffered.
- The index is currently one entry per tick. That is simple and exact; a
  later compaction/stride option can shrink sidecars for very large tapes.

**Tests**

- `tests/tape-store.test.ts` now covers sidecar creation, non-zero offsets,
  seek-backed `fromTs` iteration, sidecar rebuild, trim index rewrite, and
  the in-flight count/flush race that surfaced during implementation.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/tape-store.test.ts tests/jsonl-roundtrip.test.ts` →
  typecheck clean; 40 pass, 0 fail, 78 expect() calls.
- `env -u FORCE_COLOR bun test tests/` → 398 pass, 0 fail,
  106 snapshots, 35 726 expect() calls.
- `bun run build` → build complete; 44 source files, 10 JS artefacts,
  36 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 31 — TapeStore lockfile

**Trigger**

The next tape-store v1 item called for lockfile coordination so two
writers cannot silently interleave JSONL appends into the same tape.

**What landed**

- `TapeStore.open(...)` now acquires an exclusive sidecar lockfile by
  default at `${path}.lock`.
- A second writer for the same tape fails fast with a lock-held error
  instead of corrupting the stream.
- `close()` releases the file descriptor and removes the lockfile.
- Added `lock: false` for callers that already have an external
  coordinator, plus `lockPath` for custom sidecar placement.
- Updated TapeStore docs from the old v0 single-writer warning to the new
  one-writer-per-lock contract.

**Hurdles / notes**

- The lock is intentionally simple and conservative: no stale-lock
  stealing yet. That can come later with pid/mtime policy, but the first
  safety win is preventing accidental double writers.
- The lockfile stores basic metadata (`path`, `pid`, `createdAt`) so a
  human can inspect it during a messy dev shutdown.

**Tests**

- `tests/tape-store.test.ts` covers second-writer rejection, lock cleanup
  on close, reopening after release, and the explicit `lock: false`
  escape hatch.

**Verification**

- Targeted: `bun run typecheck && env -u FORCE_COLOR bun test
  tests/tape-store.test.ts` → typecheck clean; 25 pass, 0 fail,
  45 expect() calls.
- `env -u FORCE_COLOR bun test tests/` → 396 pass, 0 fail,
  106 snapshots, 35 714 expect() calls.
- `bun run build` → build complete; 44 source files, 10 JS artefacts,
  36 declaration files rewritten.

---

## 2026-05-07 · Checkpoint 30 — OptionChain shell

**Trigger**

The next major roadmap item was the option-chain layer on top of the
generic Heatmap from CP26: a first strike × expiry surface for IV/OI
without yet tackling cursor tooltips, split call/put panes, or Greeks.

**What landed**

- Added `buildOptionChainSurface(...)`, a pure projection helper that maps
  option quotes into a row-major strike × expiry grid.
- Surface axes are deterministic: expiries sort ascending, strikes default
  to descending, and callers can pass explicit expiries/strikes when they
  need a stable chain layout.
- The helper supports `metric: "iv" | "openInterest"` and optional
  `optionType: "call" | "put"` filtering. Duplicate quotes in one grid
  cell are averaged, so an unfiltered surface can aggregate both sides.
- Added `OptionChain`, a renderable shell with expiry headers, strike
  labels, themeable chrome, explicit domain controls, and heat cells
  delegated to `heatmapCells(...)`.
- Root and barrel exports now include the option quote/surface types,
  `buildOptionChainSurface`, `OptionChain`, and `defaultOptionChainTheme`.

**Hurdles / notes**

- Kept this deliberately small. The component is now useful as a static
  surface and as a reusable paint primitive; the richer trader workflow
  belongs in a follow-up checkpoint.
- When the heat surface is taller than the source strike count, strike
  labels repeat according to the same nearest-neighbour sampling as the
  cells. That keeps labels aligned with the actual sampled source row.
- A future split view should decide whether calls and puts share the same
  colour domain or each normalize independently; both are reasonable but
  tell different stories.

**Tests**

- `tests/options-surface.test.ts` covers axis sorting, sparse cells,
  explicit axes, IV/OI metric selection, type filtering, duplicate
  averaging, and empty/finiteness handling.
- `tests/visual/option-chain.visual.test.ts` snapshots labelled IV,
  label-free OI, and live setter updates.

**Verification**

- Targeted: `env -u FORCE_COLOR bun test tests/options-surface.test.ts
  tests/visual/option-chain.visual.test.ts -u` → 7 pass, 0 fail,
  3 snapshots, 30 expect() calls.
- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/` → 394 pass, 0 fail,
  106 snapshots, 35 709 expect() calls.
- `bun run build` → build complete; 44 source files, 10 JS artefacts,
  36 declaration files rewritten.

---

## 2026-05-07 · Planning note — True timeframe control

**Observation**

The demo `i` hotkey currently changes the bar interval for future candle
rolls only. That makes it a forward-looking aggregation setting, not a true
timeframe switch. This is acceptable for today, but it can confuse the demo
mental model because existing candles do not re-bucket.

**Future checkpoint shape**

- Keep a replayable tick buffer in the demo, bounded enough for live use.
- When the user changes timeframe, rebuild the visible OHLC series from the
  buffered ticks using the selected interval.
- Recompute paired views from the rebuilt bars: Candle, VolumePane, XAxis,
  InfoBar, PatternAnnotated, YAxis, and LivePriceLine.
- Decide how replay mode should behave: rebuild from all loaded ticks, or
  rebuild only through the current cursor so the visual remains
  time-correct during playback.
- Add tests around re-bucketing exact boundary ticks and preserving volume.

**Notes**

- This is a good stress test for the core streaming engine: it separates
  "append the next tick" from "derive bars for a selected timeframe".
- The implementation may want a pure helper such as `ticksToBars(...)`
  before the demos consume it. That would also make later persisted replay
  and non-demo consumers easier to validate.

---

## 2026-05-07 · Checkpoint 29 — Live price overlay

**Trigger**

User asked to add a component that tracks live price as a layer over the
chart, matching the reference image's dotted horizontal line and right-edge
price pill.

**What landed**

- Added `LivePriceLine`, a renderable overlay that maps `{ price, scale }`
  to a dotted guide row and optional right-edge label.
- The overlay supports clamping, precision, custom glyph cadence, and theme
  controls for line, label, label background, and chart background.
- `demo-layout.ts` now wraps Candle in a relative `candlePane` and layers
  `LivePriceLine` absolutely above it with higher z-index.
- `desk.ts` and `replay.ts` feed the overlay from the current tick price
  and Candle scale, and clear it on reset/restart.

**Notes**

- The overlay intentionally does not clear its own rectangle; Candle clears
  the pane beneath it, then the line inks only the marker cells. That keeps
  the layer from erasing candles.
- This is a good seed for a later generalized marker system: last price,
  VWAP, entry, stops, targets, and alert levels can share the same mapping
  and right-edge label logic.

**Tests**

- `tests/visual/live-price-line.visual.test.ts` covers in-range rendering,
  top clamp behavior, hidden out-of-range behavior when clamp is disabled,
  and narrow-width label omission.

**Verification**

- Targeted: `bun test tests/visual/live-price-line.visual.test.ts -u` →
  4 pass, 0 fail.
- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/` → 387 pass, 0 fail,
  103 snapshots, 35 679 expect() calls.
- `bun run build` → build complete; 42 source files, 10 JS artefacts,
  35 declaration files rewritten.
- Smoke: `timeout 2 env -u FORCE_COLOR bun run demos/desk.ts` →
  expected timeout exit 124, error log 0 bytes.
- Smoke: `timeout 2 env -u FORCE_COLOR bun run demos/replay.ts
  /tmp/tape-replay-smoke.jsonl --speed=4` → expected timeout exit 124,
  error log 0 bytes.

---

## 2026-05-07 · Checkpoint 28 — Depth v2

**Trigger**

User noticed the depth chart read backwards for market-maker style books:
resting liquidity was visually fattest near the midpoint, while real books
often fan more size outward from the spread. The same thread asked for a
future split between per-level depth and cumulative liquidity from midpoint,
plus price-level grouping (`0.01`, `0.1`, `1`).

**What landed**

- Added `transformDepthLevels(...)` as pure cell-math plumbing with two
  modes:
  - `level` — one bar per price bucket.
  - `cumulativeFromMid` — aggregate liquidity as distance increases away
    from the spread.
- Added optional price grouping. Asks round up and bids round down, so a
  coarse bucket never improves the displayed quote.
- `OrderBook` and `DepthLadder` now accept `viewMode` and `priceGroup`,
  plus setters for live controls.
- `desk.ts` and `replay.ts` both gained hotkeys:
  - `d` toggles `level` / `cum`.
  - `g` cycles `raw` / `0.01` / `0.1` / `1`.
- The synthetic L2 book now grows outward from the midpoint rather than
  decaying outward. That intentionally changed the long replay order-book
  visual snapshot.
- Full-suite verification exposed a real TapeStore close race in the
  synchronous `write(...)` threshold path. `flush()` now loops across
  chained in-flight appends so `close()` waits for every queued batch.

**Hurdles / notes**

- The transform runs before visible-row slicing. That means cumulative ask
  sizes remain correct even when the order book can only show the best N ask
  buckets.
- Spread text still reports the raw best bid/ask rather than grouped
  buckets. That felt right for now: grouping is a display transform, while
  the spread is market state.
- A future book-stream checkpoint should decide whether crossed/invalid
  books are rejected before rendering or surfaced as a visible warning row.

**Tests**

- `tests/depth-transform.test.ts` covers finite filtering, ask/bid bucket
  direction, cumulative ask/bid math, and group-before-cumulative behavior.
- `tests/replay-determinism.test.ts` gained an outward-liquidity assertion
  for `syntheticBookEvolver`.
- `tests/visual/order-book.visual.test.ts` gained a cumulative+grouped
  OrderBook snapshot.
- `tests/visual/replay.visual.test.ts` snapshot updated for the intentional
  synthetic book profile change.
- `tests/tape-store.test.ts` gained a regression test for queued threshold
  flushes from a tight synchronous write loop.

**Verification**

- Targeted: `bun test tests/depth-transform.test.ts
  tests/replay-determinism.test.ts` → 21 pass, 0 fail,
  35 027 expect() calls.
- Targeted: `bun test tests/visual/order-book.visual.test.ts -u` →
  6 pass, 0 fail.
- Targeted: `bun test tests/visual/replay.visual.test.ts -u` →
  3 pass, 0 fail.
- Targeted: `bun test tests/tape-store.test.ts --test-name-pattern
  "queued threshold|seeded stream"` → 2 pass, 0 fail.
- `bun run typecheck` → clean.
- `env -u FORCE_COLOR bun test tests/` → 383 pass, 0 fail,
  99 snapshots, 35 675 expect() calls.
- `bun run build` → build complete; 41 source files, 10 JS artefacts,
  34 declaration files rewritten.

---

## 2026-05-07 · Planning note — Live price overlay

**Observation**

The candle chart needs an always-current price layer like the reference
image: a horizontal dotted/dashed guide across the chart at the live price,
plus a right-edge price label/pill. This is different from the InfoBar: it
anchors the current price spatially inside the chart.

**Future checkpoint shape**

- Add a reusable renderable/layer, likely `LivePriceLine`, that can be
  placed over or adjacent to `Candle`.
- Inputs should be `{ price, scale, width/height }`, with theme controls
  for line colour, label colour, and background.
- Render line glyphs with a dotted/dashed style (`·`, `┄`, or spaced
  `─` depending on charset fit) and right-align a compact formatted price
  label.
- Wire it into `desk.ts` and `replay.ts` through the shared demo layout.
- Add visual snapshots for: in-range price, top/bottom clamp behaviour,
  narrow width, and hidden/empty state.

**Notes**

- The label should not fight `YAxis`; probably lives in the right gutter or
  over the chart's final columns only when there is room.
- This might become a more general `PriceMarker` primitive later, useful
  for last price, entry price, stop/target, VWAP, or alert levels.

---

## 2026-05-07 · Checkpoint 27 — Shared demo layout

**Trigger**

After CP25/CP26, `desk.ts` and `replay.ts` had the same chart layout,
theme fan-out, pattern-label formatting, dimensions, and footer HUD wiring
copied in two places. The next item in the trimmed queue was to dedup that
before adding another depth/option-chain mode on top of the demos.

**What landed**

- `demos/demo-layout.ts` now owns the shared demo chrome:
  root/title/info row, y-axis column, pattern row, Candle, VolumePane,
  XAxis, right-side OrderBook/TradeTape, footer help text, PerfMonitor,
  and PerfHud.
- The shared module also owns demo dimensions (`Y_AXIS_WIDTH`,
  `VOLUME_HEIGHT`, `TRADE_TAPE_HEIGHT`, `BAR_INTERVAL_MS`), theme bundles,
  `applyDemoTheme(...)`, and `formatPatternTag(...)`.
- `desk.ts` keeps its live-stream, recording, seed, TPS, and label logic,
  but delegates the common layout/theme work.
- `replay.ts` keeps CLI parsing, playback timing, speed controls, and
  replay labels, but delegates the same layout/theme work.
- Replay intentionally keeps the smaller theme cycle (`default`,
  `phosphor`), while desk keeps (`default`, `bloomberg`, `phosphor`).
- While verifying the full suite, a pre-existing TapeStore close race
  surfaced: threshold-triggered `writeMany(...)` flushes could still be
  in flight after `close()` if the buffer had already been drained.
  `close()` now always routes through `flush()`, which awaits inflight
  writes before returning.

**Tests**

- `tests/demo-layout.test.ts` — 3 tests covering shared dimensions, theme
  list shape, and pattern tag formatting for bullish/bearish/neutral/empty
  matches.
- `tests/tape-store.test.ts` gained a regression case for closing
  immediately after a threshold-triggered flush.

**Verification**

- Targeted: `bun test tests/demo-layout.test.ts` → 3 pass, 0 fail,
  10 expect() calls.
- Targeted: `bun test tests/tape-store.test.ts --test-name-pattern
  "writeMany|close waits"` → 2 pass, 0 fail, 2 expect() calls.
- `bun test tests/` → 375 pass, 0 fail, 98 snapshots,
  35 665 expect() calls.
- `bun run typecheck` → clean.
- `bun run build` → build complete; 41 source files, 10 JS artefacts,
  34 declaration files rewritten.
- Smoke: `timeout 2 env -u FORCE_COLOR bun run demos/desk.ts` → expected
  timeout exit 124, empty stderr/error log.
- Smoke: `timeout 2 env -u FORCE_COLOR bun run demos/replay.ts
  /tmp/tape-replay-layout-smoke.jsonl --speed=4` → expected timeout exit
  124, empty stderr/error log.

**Hurdles / notes**

- I kept `refreshLabels(...)` local in each demo. The labels are where the
  demo-specific state lives, and pushing that into the helper would have
  made the extraction more abstract without actually reducing drift risk.
- Line-count change after extraction: `desk.ts` 803 → 496,
  `replay.ts` 558 → 362, with `demo-layout.ts` carrying the shared
  376-line surface.
- The first full-suite pass exposed the TapeStore race above. The
  isolated `writeMany` test passed on its own, which matched the code
  read: it was a timing-sensitive close/inflight interaction rather than
  a deterministic serialization bug.
- This sets up the next depth checkpoint nicely: the new depth mode and
  grouping hotkeys should only need to be wired through one shared layout.

---

## 2026-05-07 · Planning note — Depth ladder backlog

**Observation**

The current depth demo reads inverted around the midpoint: bid/ask bars are
tighter near mid, while real market-maker ladders usually spread liquidity
out from the midpoint / spread. The best bid and best ask should be the
inside edge; successive levels should move outward in price.

**Future checkpoint shape**

- Fix the synthetic book evolver/demo fixtures so visible bid/ask levels
  distribute outward from the midpoint instead of compressing toward it.
- Add an explicit depth view mode:
  - `level` — current per-price-level size view.
  - `cumulativeFromMid` — aggregate size as distance increases away from
    the midpoint/spread. This is the view we do not currently cover.
- Add configurable price grouping / bucket size, e.g. `0.01`, `0.1`, `1`.
  This should probably live in pure book aggregation helpers first, then
  flow into `DepthLadder` / `OrderBook` renderables and finally demo
  hotkeys.

**Notes**

- The aggregation API should be test-first. Good fixtures: sparse book,
  crossed/invalid book rejection, exact bucket-boundary prices, and
  cumulative monotonicity away from mid.
- UI affordance can be compact later: one hotkey for mode, one for bucket
  size. The important part is getting the model language right before
  painting it.

---

## 2026-05-07 · Checkpoint 26 — Heatmap renderable

**Trigger**

The next top-level item after demo perf controls was a generic Heatmap:
the reusable grid primitive needed before an option-chain surface. Keeping
it generic first should let correlation matrices, volatility buckets, and
future options panels share one small rendering path.

**What landed**

- `src/cell-math/heatmap.ts` — `heatmapCells(...)` maps a flat
  row-major numeric grid into terminal cells with nearest-neighbour
  scaling. Missing and non-finite values emit nothing, so the renderable's
  background shows through.
- `HeatmapTheme` exposes `{ palette, bg }`; finite bounds are derived from
  the data unless callers provide a valid `{ min, max }` domain.
- Heat cells emit direct shade codepoints (`░▒▓█`) via `CellOp.cp`, while
  colour comes from the palette. This keeps silhouettes meaningful in
  character snapshots and still allows terminal colour ramps.
- `src/renderables/Heatmap.ts` — `HeatmapRenderable` / `Heatmap` with
  `setGrid(...)`, `setDomain(...)`, and `setTheme(...)`.
- Root and barrel exports now include `heatmapCells`, `Heatmap`,
  `HeatmapRenderable`, `HeatmapOptions`, `HeatmapTheme`, and
  `defaultHeatmapTheme`.
- README and DESIGN now list Heatmap as part of the active public surface;
  Phase 3's next work is OptionChain on top of it rather than Heatmap
  itself.

**Tests**

- `tests/heatmap-cells.test.ts` — 5 unit tests for one-cell-per-value
  mapping, scaled sampling, non-finite skips, domain clamping, and invalid
  rect handling.
- `tests/visual/heatmap.visual.test.ts` — 3 snapshots covering scaled
  grids, `setGrid(...)`, and background gaps for non-finite cells.

**Verification**

- Targeted: `bun test tests/heatmap-cells.test.ts
  tests/visual/heatmap.visual.test.ts` → 8 pass, 0 fail, 3 snapshots,
  11 expect() calls.
- `bun test tests/` → 371 pass, 0 fail, 98 snapshots,
  35 654 expect() calls.
- `bun run typecheck` → clean.
- `bun run build` → build complete; 41 source files, 10 JS artefacts,
  34 declaration files rewritten.

**Hurdles / notes**

- I initially expected midpoint data to pick the second shade, but the
  rounded four-bucket ramp picks `▓`; tests now document that exactly.
- The test helper had to copy `CellOp.cp` conditionally because
  `exactOptionalPropertyTypes` rejects writing `cp: undefined`. Good catch
  from typecheck, and a useful reminder for future cell-op collectors.
- This deliberately avoids option-chain semantics. The next layer should
  decide strike/expiry labels, IV/OI domains, cursor/tooltip behaviour, and
  whether multiple heat fields share one palette.

---

## 2026-05-07 · Checkpoint 25 — Demo perf controls

**Trigger**

CP24 made TPS/FPS visible, but the live demo still had no way to push
those numbers around on purpose. The user asked for adjustable TPS/FPS
controls and set a working rule: every delivered checkpoint gets tests,
devlog detail, and a `jj commit`.

**What landed**

- `demos/perf-controls.ts` — tiny pure helper module for demo
  performance controls:
  - `LIVE_TICK_INTERVAL_PRESETS_MS = [200, 100, 50, 25, 10, 5]`
    (5, 10, 20, 40, 100, 200 target TPS)
  - `FPS_WARN_PRESETS = [15, 30, 45, 60]`
  - preset stepping / cycling and `formatTargetTps(...)`.
- `demos/desk.ts`:
  - `[` / `]` lower / raise target input TPS by stepping the tick
    interval preset and restarting the tick timer.
  - The synthetic stream is retimed when TPS changes, using the last
    tick timestamp and last trade price so the chart keeps moving
    forward rather than jumping back to the beginning.
  - `f` cycles the FPS warning threshold and calls
    `perfHud.setWarnFps(...)`.
  - Title now includes `target={N} TPS` and `warn={N} FPS`; help row
    advertises `[] tps` and `f fps`.
- `demos/replay.ts`:
  - `f` cycles the FPS warning threshold for replay as well.
  - Replay already had `<` / `>` for playback speed/TPS pressure, so
    those stay the TPS control there.
  - Title now includes `warn={N} FPS`; help row advertises `f fps`.
- `PerfHudRenderable` gained `setWarnFps(...)` so demos and consumers
  can retune the warning threshold without reconstructing the HUD.
- README demo hotkeys now mention `[] target TPS` and `f FPS warn`.

**Tests**

- `tests/perf-controls.test.ts` — 4 unit tests for preset clamping,
  cycling, invalid lengths, and target-TPS formatting.

**Verification**

- Targeted: `bun test tests/perf-controls.test.ts
  tests/perf-monitor.test.ts tests/visual/perf-hud.visual.test.ts`
  → 18 pass, 0 fail, 4 snapshots, 31 expect() calls.
- `bun test tests/` → 363 pass, 0 fail, 95 snapshots,
  35 643 expect() calls.
- `bun run typecheck` → clean.
- `bun run build` → build complete; 39 source files, 10 JS artefacts,
  32 declaration files rewritten.
- `timeout 2 env -u FORCE_COLOR bun run demos/desk.ts` → expected
  timeout exit 124, empty stderr.
- `timeout 2 env -u FORCE_COLOR bun run demos/replay.ts
  /tmp/tape-replay-smoke.jsonl --speed=4` → expected timeout exit
  124, empty stderr.

**Hurdles / notes**

- Retiming the generator mid-stream cannot preserve PRNG state because
  `syntheticTicks(...)` owns its seeded PRNG internally. The compromise
  is deterministic and visually smooth enough: restart from the same
  seed, last timestamp, and last price. If we ever need perfect
  continuity, the stream primitive needs an explicit resumable PRNG
  state.
- The live title is getting dense. Demo-layout extraction is still the
  right next cleanup before adding another pane or more controls.

---

## 2026-05-07 · Checkpoint 24 — PerfMonitor + PerfHud

**Trigger**

After CP23 closed the record/replay loop, the demos still lacked a
quick way to see whether replay speed, render coalescing, or high tick
rates were stressing the terminal. The half-started work in the tree
had the right idea: a tiny library monitor plus a one-row HUD.

**What landed**

- `src/perf/perf-monitor.ts` — `PerfMonitor` tracks tick and frame
  timestamps in independent sliding windows. `windowMs` defaults to
  1 second, `maxEvents` defaults to 4 096, and both are clamped away
  from invalid values. The injected `now` clock keeps tests fully
  deterministic.
- `src/renderables/PerfHud.ts` — one-row `Renderable` for `TPS` and
  `FPS`. It records one frame inside `renderSelf`, warns when FPS
  drops below `warnFps`, supports `showTps` / `showFps`, and follows
  the usual partial-theme pattern.
- Root exports now include `PerfMonitor`, `PerfHud`, their option
  types, `PerfHudTheme`, and `defaultPerfHudTheme`. The renderables
  barrel exports the HUD too.
- `demos/desk.ts` adds a footer row: help text flexes left, PerfHud
  sits at width 20 on the right. Each input tick calls
  `perfMonitor.recordTick()` and `perfHud.poke()`.
- `demos/replay.ts` gets the same footer HUD, with `maxEvents` raised
  to 8 000 so accelerated playback can report multi-thousand TPS
  without clipping.
- README now lists OrderBook, TradeTape, and PerfHud in the public
  renderable inventory, adds a short performance-monitoring example,
  and updates the phase table through the current alpha surface.

**Tests**

- `tests/perf-monitor.test.ts` — 10 unit tests covering empty state,
  reset, sliding-window math, independent tick/frame counters,
  sub-second windows, bounded memory, `maxEvents: 1`, and robust
  defaults.
- `tests/visual/perf-hud.visual.test.ts` — 4 deterministic snapshots:
  combined TPS/FPS, FPS-only warning case, high-TPS k-suffix, and the
  first measured HUD frame from an otherwise empty monitor.

**Verification**

- `bun test tests/` → 359 pass, 0 fail, 95 snapshots,
  35 631 expect() calls.
- `bun run typecheck` → clean.
- `bun run build` → build complete; 39 source files, 10 JS artefacts,
  32 declaration files rewritten.
- `timeout 2 env -u FORCE_COLOR bun run demos/desk.ts` → expected
  timeout exit 124, empty stderr.
- `timeout 2 env -u FORCE_COLOR bun run demos/replay.ts
  /tmp/tape-replay-smoke.jsonl --speed=4` → expected timeout exit
  124, empty stderr.

**Notes**

- The HUD displays `FPS 1.0` on its first render because rendering the
  HUD is itself a measured frame. The visual test name now says that
  directly instead of calling it a zero-rate frame.
- The monitor implementation is a bounded timestamp array, not a ring
  buffer; docs were corrected so the complexity story matches the
  code actually shipped.

---

## 2026-05-07 · Checkpoint 23 — Replay demo + record/replay render-equivalence

**Trigger**

Top of CP22's "Next" queue. Recording (CP22) without replay was half
the loop. With `bun run demos/replay.ts <path>` the cycle closes:
record a session, kill the demo, replay the JSONL, see the same
geometry play back.

**What landed**

- `demos/replay.ts` — standalone playback demo. Argv parser supports
  `<path.jsonl>`, `--fast` (no inter-tick wait), `--speed=N`
  (multiplier on wall-clock pace). Exits 2 with usage when path is
  missing.
- Layout mirrors `desk.ts`: InfoBar, YAxis, PatternAnnotated, Candle,
  VolumePane, XAxis, OrderBook, TradeTape — same renderables, same
  themes, same chrome. Only the input source differs.
- Hotkeys: `q t b p s` mirror the live demo. `<` / `>` halve / double
  speed (or jump from MAX to 8x when slowing). `r` restarts playback
  from the beginning of the fixture.
- Playback driver: async `playbackLoop()`. For each tick, computes
  `dt = (next.ts - prev.ts) / speed`, awaits `Math.min(dt, 1000)`
  (capping so a 30-minute gap in the fixture doesn't lock up the
  UI), then applies. `Infinity` speed means no waiting — a 200-tick
  fixture replays in milliseconds in `--fast` mode.
- OrderBook stream: recorded fixtures only carry ticks, so the
  replay derives a deterministic book stream from a
  `syntheticBookEvolver` seeded by hashing the first tick's ts +
  price. Same fixture → same book replay. Acknowledged in the
  "Next" queue: a real solution captures the OrderBook stream
  alongside the ticks.
- Title bar: `tape · REPLAY · {filename} · {N/M ticks} · {speed}x`
  with `MAX` badge when `--fast`. Patterns / pause / box / theme
  badges work the same as the live demo.
- `tradeTape.push` honours an existing `tick.side` if the recording
  has one; otherwise falls back to the same price-direction
  inference the live demo uses. Real recordings from upstream feeds
  with native side data will render with correct colours.

**Smoke tests**

- `bun run demos/replay.ts /tmp/tape-replay-smoke.jsonl --fast` →
  clean exit on SIGTERM, empty error log.
- `bun run demos/replay.ts /tmp/does-not-exist.jsonl` → exits 2
  with `replay: file not found: ...`.
- `bun run demos/replay.ts` → exits 2 with usage.

**Headline integration test**

`tests/tape-store.test.ts` gains a "record + replay produces a
byte-identical Candle frame" test. The recording side drives a
Candle with N=800 seeded ticks AND writes each to a TapeStore. Frame
captured. Store closed, ticks reloaded via `loadTicksJsonl`, fed
through a fresh Candle. Frame captured. Asserted byte-equal.

If this test ever fails, the record/replay loop has a leak —
buffer flush ordering, JSONL precision, generator iteration —
and the entire `c`/`replay.ts` pipeline is broken. It's the most
expensive test in the suite (two test renderers + one I/O round-
trip) but it guards the whole product promise in one assertion.

**Test count**: 345 pass (was 344 at CP22, +1). 91 snapshots,
35 612 expect() calls. Typecheck clean. Build clean. Replay demo
runs 2 s under `timeout` with empty error log.

**Tradeoffs noted (not yet acted on)**

- `replay.ts` and `desk.ts` share ~150 lines of layout and theme
  code. Worth extracting to a shared module before a third demo
  exists. Added to "Next" as item 2.
- The synthetic book-replay-from-tick-hash is a stopgap. A
  realistic record/replay session needs the actual book snapshots
  saved at recording time. Added to "Next" as item 4.

**Hurdles**

- The `<` / `>` keys come through openTUI as `event.sequence` (not
  `event.name`) on most terminals because the keys carry shift
  modifiers. Fell through the `switch` and into the
  `event.sequence` branch — same pattern as the existing `+` / `-`
  handler in `desk.ts`. Worth memoising as a tip but not yet
  pin-worthy.
- First-cut `restartPlayback()` reset cursor to 0 but didn't
  re-launch the loop, so pressing `r` after the loop had finished
  silently did nothing. Added a check: if cursor was at end and
  the loop is no longer in flight, re-spawn `playbackLoop()`. The
  guard `!alive === false` is awkward but correct given the
  shutdown flag's semantics.

**Next obvious steps**

1. Heatmap renderable. Last big primitive in the Phase 3 inventory.
2. Demo dedup — extract layout / theme bundle / lifecycle to a
   shared module. desk.ts and replay.ts both consume it.
3. tape-store v1 — lockfile coordination so a recording session
   can be inspected by a separate replay process while ongoing.

---

## 2026-05-07 · Checkpoint 22 — Demo recording hotkey + flashTitle helper

**Trigger**

CP21 shipped tape-store v0 but the only way to exercise it was the
test suite. Wiring it into the demo's `c` hotkey makes the feature
visible, surfaces any API roughness against real-time use, and gives
follow-on replay work (next CP) an output format to consume.

**What landed**

- `demos/desk.ts` — new `c` hotkey toggles recording via a module-
  scope `recorder: TapeStore | null`. First press opens
  `screenshots/tape-{seedHex}-{ISO}.jsonl` with
  `flushIntervalMs: 250, flushThreshold: 200`; second press captures
  the count, closes the store (which flushes the buffered window),
  and flashes the result on the title bar.
- Title bar shows `· ● REC` while recording is active; `refreshLabels`
  inserts the badge between the pause/state badge and the pattern
  tag. The bullet-circle character makes recording visually obvious
  without taking another row.
- `flashTitle(message, color, durationMs)` helper extracted from
  `saveScreenshot`. Both `s` (PNG save) and `c` (recording start /
  stop) now share the same one-off title flash. Restoration is
  guarded by `if (!alive) return` so a flash queued just before
  shutdown doesn't try to write to a destroyed TextBuffer.
- `shutdown()` closes any active recorder before destroying the
  renderer, so a `q` quit (or SIGINT/SIGTERM) flushes the buffered
  window. Errors in close are routed to the existing error-log
  handler from CP18.
- Help line gets `c rec` between `r reset` and `+/- maxSize`.

**TDZ regression caught immediately**

First boot threw `Cannot access 'recorder' before initialization` —
the `refreshLabels()` call inside `applyTheme()` runs at module init
and reads `recorder` for the REC badge, but `recorder` was declared
in the synthetic-stream section AFTER `applyTheme()`. Same hoist as
the seed-table fix in CP18 — moved both `recorder` and
`recorderPath` up alongside the other mode flags. The error log
handler from CP18 surfaced the file/line cleanly so the diagnosis
took seconds rather than minutes.

**One demo-shaped test added**

`tests/tape-store.test.ts` gains a "demo recording session" test
that mirrors the toggleRecording flow exactly: open with the demo's
flush options, write 537 ticks (a non-round number so any off-by-one
in the flushThreshold logic surfaces), capture count BEFORE close
(matches the demo's `const count = await r.count(); await r.close()`
sequence), reload, assert count and ticks both round-trip. Catches
regressions in the (count → close → reload) sequence which is
fragile because count includes buffered ticks and close flushes
them — if the order is ever swapped silently, the demo would
under-report tick counts.

**Test count**: 344 pass (was 343 at CP21, +1). Typecheck clean.
Build clean. Demo runs 2 s under `timeout` with empty error log.

**Next obvious steps**

1. `demos/replay.ts <path>` — companion to recording: load a JSONL
   fixture and feed it through the demo's renderables at wall-clock
   pace (or `--fast`). Closes the loop on record / replay.
2. `OrderBook` snapshots in the recording — currently the recorder
   only captures ticks, but a full session replay needs the book
   stream too. Likely a sibling JSONL file or a multiplexed format.

---

## 2026-05-07 · Checkpoint 21 — tape-store v0

**Trigger**

Top of the CP20 "Next" queue. Replayability (CP18) and storage
primitives (CP19) gave us deterministic streams and a serialisable
file format; tape-store v0 is the durable container that makes both
useful in production: open a file, push every tick, close — replay
later through the same JSONL primitives we already test against.

**What landed**

- `src/store/tape-store.ts` — `TapeStore` class. Static `open(path,
  opts)` factory, instance methods `write`, `writeMany`, `flush`,
  `trim`, `close`, `count`, `iter`, `fileSize`, `getPath`.
- `src/store/index.ts` barrel + main `src/index.ts` re-export
  (`TapeStore`, `TapeStoreOptions`).
- Buffering model:
  - `flushThreshold` (default 1 000) — buffer this many ticks before
    forcing a flush regardless of timer
  - `flushIntervalMs` (default 250) — auto-flush cadence; the
    setTimeout is `unref`'d so a script that's done writing can
    exit without waiting for the next tick
  - `flushThreshold = 1` is the strict-durability mode (every write
    hits disk); documented in the type docs
- Concurrency: single-writer-per-file v0. Concurrent flushes within
  a single instance are coalesced via an `inflight: Promise<void> | null`
  field — three callers all `await store.flush()` and resolve
  against the same disk write.
- Crash semantics: documented. Buffered ticks are lost on crash;
  callers needing stricter durability set `flushThreshold = 1`.
  `appendFile` errors restore the buffer at the front (not the back)
  so subsequent flushes resend in order.
- `trim(maxCount)` rewrites the file via temp + rename so a crash
  mid-trim leaves the original intact. `close()` auto-trims when
  `maxCount` was set on open.
- `iter(opts)` reads on-disk ticks first, then any still-buffered
  ticks. Optional `fromTs` / `toTs` filter inclusively. v0 walks
  the whole file — ts-indexed seek is a v1 concern.

**Layout decision**

Per DESIGN §8, tape-store was originally planned as a **separate
package**. Building it under `src/store/` rather than as its own
repo is a deliberate v0 trade-off:

- The current API surface evolves against tape's actual usage — when
  the demo's record/replay hotkey lands (next CP) we'll know
  whether buffering / iter / trim are right.
- Extraction is cheap: one barrel file plus the package.json sub-
  export rewrite.
- Avoids a second repo to maintain while the API is still moving.

The header comment in `src/store/index.ts` documents the intent and
the extraction trigger (API stability).

**Tests** (`tests/tape-store.test.ts` — 19 tests)

Five concern groups:

1. **Lifecycle** (4): open creates an empty file, parent dirs auto-
   created, close is idempotent, write-after-close throws.
2. **Round-trip durability** (3): 100-tick open/close/reopen/load
   identity; multi-session append (not overwrite); 1 000-tick
   `writeMany` round-trip.
3. **Buffering** (4): writes buffered until threshold/timer/flush;
   threshold flush drains; concurrent flushes coalesce (3 parallel
   `flush()` calls produce one write of N records, not 3N); flush
   after implicit-close is a no-op.
4. **Count / iter / fileSize** (4): count includes buffered; iter
   ts filter inclusive; iter yields buffered AFTER on-disk; fileSize
   reflects on-disk only.
5. **Trim** (3): drops oldest beyond cap; no-op when count <= cap;
   close auto-trims when `maxCount` was set on open.

Plus one **integration test**: 1 000-tick seeded stream → tape-store
with `flushThreshold: 250` (forces multi-flush path) → reload via
`loadTicksJsonl` → equals in-memory original. Same render-equivalence
property the JSONL tests enforce, validated one layer up.

**Test count**: 343 pass (was 324 at CP20, +19). 91 snapshots,
35 608 expect() calls. Typecheck clean. Build clean.

**Hurdles**

- First-cut `flush()` had a race where two concurrent callers each
  saw an empty buffer (the first having drained it) and both wrote
  empty data. Fixed by gating on `inflight: Promise | null` and
  early-returning when `buffer.length === 0` after waiting.
- `setTimeout` returned by Bun didn't have `unref` typed on the
  return shape. Cast through a structural type rather than `any` —
  the runtime check `typeof timer.unref === "function"` keeps it
  safe across Node and Bun.
- Tests originally cleaned up via `rmSync(tmpRoot, { recursive: true })`
  with no error catching; on macOS the `mkdtempSync` path
  occasionally lingered for a few ms after the test exited. Wrapped
  the rm in try/catch — a leftover tmp file is OS-cleaned anyway.

**Next obvious steps**

1. Demo: `c` hotkey toggles recording. While on, every tick goes to
   a TapeStore at `screenshots/tape-{seed}-{ISO_timestamp}.jsonl`.
   Title shows "● REC" badge.
2. Replay mode: `bun run demos/replay.ts <path>` reads a JSONL file
   and feeds it through the demo's renderables at wall-clock pace
   (or `--fast` for max speed).
3. tape-store v1: lockfile coordination, ts-indexed seek for huge
   files, optional fsync flag for hard-durability writes.

---

## 2026-05-07 · Checkpoint 20 — TradeTape Renderable + demo wiring

**Trigger**

Item 1 in CP19's "Next" queue. The package's name is _tape_; the
ticker tape was conspicuously missing from the renderable inventory.

**What landed**

- `src/renderables/TradeTape.ts` — new Renderable. Pre-allocated ring
  buffer (`Tick[]` of length `capacity`), O(1) `push(tick)`, never
  allocates after construction. `setTrades(...)` for bulk replace,
  `clear()`, `size()`, `setCapacity(n)` (preserves newest entries on
  shrink), `setTheme(partial)`.
- Layout per row: `[HH:MM:SS] [price+arrow] [size]`. Newest trade at
  the top; older trades scroll down and off the bottom. Side arrow:
  `↑` for `tick.side === "ask"` (taker hit ask, bullish print),
  `↓` for `"bid"` (bearish), `·` otherwise. Price text colour
  matches the arrow.
- Column-allocation priority is **time → price → size**. Price never
  truncates — if there's no room, columns drop. `padLeft` truncates
  by taking leading characters (not trailing) so a price that exceeds
  its column shows the magnitude rather than the cents.
- Size formatter handles K / M / B suffixes (matches OrderBook).
- Re-exported from main `src/index.ts` (`TradeTape`, `TradeTapeOptions`,
  `TradeTapeTheme`, `defaultTradeTapeTheme`).

**Demo (`demos/desk.ts`)**

- Right column is now a flex-column box with the OrderBook on top
  (flex-grow) and an 8-row TradeTape below it.
- New helper `resetPanels()` consolidates the panel-clear logic that
  was duplicated between the `r` and `n` hotkeys (and adds the new
  tape-clear call). Both keys go through it now.
- Tape side inference: synthetic ticks don't carry a `side`, so the
  demo derives one per print: `tick.price > prevPrice` → "ask"
  (buyer), `<` → "bid" (seller), `===` → "trade" (neutral). Real
  feeds will pass `tick.side` through directly. Cleared via
  `lastTradePrice = null` on reset.
- `applyTheme` now also feeds a `Partial<TradeTapeTheme>` so the
  buy/sell colours mirror the candle palette and the time / size
  / neutral text uses the help-fade tone.

**Tests**

- `tests/trade-tape.test.ts` — 7 unit tests for the ring buffer:
  empty start, push grows up to capacity, clear, setTrades with
  truncation, setCapacity preserves newest on shrink, setCapacity
  preserves all on grow, default capacity = height.
- `tests/visual/trade-tape.visual.test.ts` — 5 snapshots: mixed
  buy/sell/neutral with newest-at-top order, ring-buffer overflow,
  narrow-width column collapse, K/M size suffixes, timestamps off.

**Test count**: 324 pass (was 312 at CP19, +12). 91 snapshots,
35 574 expect() calls. Typecheck clean. Build clean. Demo runs
2 s under `timeout` with empty error log.

**Hurdles**

- First-cut column allocator gave size priority over price, leading
  to truncated `00.05↑` (the leading `1` chopped off `100.05↑`) at
  width 22. Inverted the priority and fixed `padLeft`'s slice
  direction so any future overflow truncates trailing rather than
  leading characters — losing the cents is recoverable, losing the
  magnitude is not.
- `setCapacity` initially overwrote the ring before reading from it
  (a subtle "for i in 0..filled, write to new[i]" bug that read from
  a half-overwritten old buffer). Fixed by collecting the
  newest-first snapshot into a temporary array, swapping the
  storage, then writing back. Costs one allocation per resize call —
  acceptable for what's a rare operation.
- "Size column collapses when width is too narrow" snapshot shows
  time and price running together with no separator at width=15.
  Considered hiding the time column entirely in that case but
  decided not to: HH:MM:SS is fixed-width, so the eye can still
  parse the boundary, and dropping 8 cells of useful info to gain
  one cell of whitespace is a bad trade. Documented the choice in
  the snapshot.

**Next obvious steps**

1. `tape-store` v0 — JSONL primitives + ring-buffer trim + writer
   coordination.
2. Optional `side` emission in `syntheticTicks` so the demo can drop
   its price-direction inference hack and use `tick.side` directly.

---

## 2026-05-07 · Checkpoint 19 — JSONL fixture I/O

**Trigger**

Item 4 from the CP18 "Next" queue. Replayability needs durable storage:
seeded streams give us reproducibility within a single run, but
cross-run / cross-tool / cross-machine replay needs a file format.
JSONL (newline-delimited JSON) is the obvious choice — every standard
unix tool can inspect it, every language has a one-line decoder, and
JS's `JSON.stringify` round-trips IEEE-754 doubles losslessly.

**What landed**

- `src/replay/jsonl.ts` — four-function surface:
  - `encodeTicksJsonl(source)` — pure string encoder (sync iterable)
  - `decodeTicksJsonl(text)` — pure string decoder (generator)
  - `writeTicksJsonl(path, source)` — file writer accepting sync OR
    async iterables; returns `{ count, bytes }`
  - `readTicksJsonl(path)` — async generator reading from disk
  - `loadTicksJsonl(path)` — convenience eager-load wrapper
- Re-exported from `src/replay/index.ts` and the main `src/index.ts`.
- Format: one `JSON.stringify(tick)` per line, `\n`-terminated. Empty
  input writes a 0-byte file. Decoder skips blank lines (so file
  concatenation is valid) and tolerates a missing final newline.
  Malformed lines throw `SyntaxError` — silent corruption would
  surface much later as bad chart geometry, which is the worst kind
  of test failure.

**Tests** (`tests/jsonl-roundtrip.test.ts` — 13 tests)

Three layers of coverage:

1. **String layer** (encode/decode):
   - empty round-trip, single tick, optional fields preserved /
     omitted by presence, missing trailing newline tolerated, blank
     lines skipped, malformed lines throw, 1 000-tick precision
     preservation across the seeded stream.
2. **Filesystem layer** (write/read):
   - Returned `count` and `bytes` match the file on disk, 1 000-tick
     write+read round-trips field-identically, accepts async
     iterables, generator stops cleanly mid-stream (cancellation
     test), empty file handled.
3. **Render-equivalence golden test**:
   - 2 000-tick seeded stream rendered through a Candle in-memory
     vs. the same stream written to JSONL and read back must
     produce a byte-identical character frame. This is the test
     that justifies fixtures: if it ever fails, fixtures and live
     generators are no longer interchangeable, and any "load
     fixture, render, snapshot" pattern is broken.

Tests use `mkdtempSync` for parallel-safe tmp paths; `afterAll` does
best-effort cleanup of the dir.

**Test count**: 312 pass (was 299 at CP18, +13 new). 86 snapshots,
35 557 expect() calls. Typecheck clean.

**Decisions**

- **No committed fixture file.** The render-equivalence test proves
  on every run that the JSONL output of seed=N is byte-equal to the
  in-memory generator's output of seed=N. Committing a `.jsonl`
  fixture would only catch a different problem (PRNG algorithm
  drift), and the existing long-stream visual snapshot at seed=42
  N=5000 already does that. Avoid committing redundant artefacts.
- **Buffered write, not streaming.** v0 holds the encoded text in
  memory before flushing once. Fine for fixtures up to a few
  hundred MB. Streaming chunked writes are a `tape-store`
  responsibility and live on the "Next" queue.
- **Schema validation deferred.** The decoder trusts that lines are
  well-formed Tick literals and only validates JSON syntax. A
  strict-mode option (`{ validate: true }` checking `symbol: string,
  ts: number, price: number`) is a future addition once an external
  consumer hits a bad file; over-engineering now would just slow
  the hot read path.

**Hurdles**

- Initial encoder used `lines.join("\n")` without a trailing newline,
  which made concatenated files have two records on the boundary
  line. Fixed by appending `"\n"` only when there are records (so
  empty input still writes 0 bytes).
- The `toAsync` adapter in jsonl.ts originally branched on
  `Symbol.iterator` first, which caused trouble when an
  `AsyncIterable` accidentally also exposed a sync iterator (e.g.
  Bun's `ReadableStream` shim). Re-ordered to check
  `Symbol.asyncIterator` first.

**Next obvious steps**

1. `TradeTape` Renderable — newest-at-top scrolling list of recent
   prints, side-tinted, fed by `Tick` push.
2. `tape-store` v0 — durable append-only log on top of the JSONL
   primitives plus size / age trimming.

---

## 2026-05-07 · Checkpoint 18 — Seeded synthetic stream + replay determinism

**Trigger**

User asked for replayability: deterministic tests over long periods
of test data, with `Math.random` removed from the library/demo so
"reset + run again" produces a byte-identical sequence.

**What landed**

- `src/replay/prng.ts` — `seededPrng(seed)` returns a `() => number`
  closure backed by xorshift32. Period 2³² − 1, fast (~3 ns/call),
  deterministic. The closure shape mirrors `Math.random` so any
  consumer can swap in a seeded version.
- `src/replay/synthetic.ts` — `syntheticTicks(opts)` generator that
  produces an infinite Tick stream from a seed. Geometric Brownian
  motion-flavoured price walk with configurable drift, volatility,
  and tick interval. `take(iter, n)` helper for bounding infinite
  generators inside tests.
- `src/replay/synthetic-book.ts` — `syntheticBookEvolver(opts)`
  factory. Returns a `next(mid)` function that produces a
  `{ asks, bids }` pair on each call by evolving exponentially-decayed
  liquidity targets with mean-reverting noise. Same model the demo
  used inline; lifted into a reusable factory so tests can drive an
  OrderBook deterministically.
- `src/replay/index.ts` barrel + main `src/index.ts` re-export.
- `demos/desk.ts` rewired to use the seeded stream:
  - Module-scope `SEED_TABLE` (5 hex constants) and `seedIdx` feed
    both the price stream and the book evolver. The `r` reset
    re-creates both with the same seed so the random walk visibly
    retraces from a clean slate.
  - New `n` hotkey ("next seed") cycles `seedIdx` through the table
    so the demo can show a different deterministic sequence without
    recompiling.
  - All `Math.random()` calls in the demo are gone; everything
    flows through `syntheticTicks` and `syntheticBookEvolver`.
  - Title bar shows ` · seed=0x…` so the active seed is visible at
    a glance; help line gains `n seed` between `b box` and
    `i interval`.
- `tests/replay-determinism.test.ts` — 15 tests covering:
  - PRNG: same seed → identical 1k samples; different seeds diverge
    inside 100 samples; seed 0 silently upgraded; output bounded
    in [0,1); gaussianFrom mean ≈ 0 / stddev ≈ 1 over 5k samples
  - Streams: same seed → byte-identical 10 000-tick streams (with
    `expect(a[i]).toEqual(b[i])` on every element); diverging seeds;
    monotonic timestamps; size bounds; `take` finite-bounded
  - Book: same seed + same `next(mid)` calls → identical book
    sequence over 100 steps; ordering invariants; size floor under
    hostile noise
  - Renderable replay: 5 000 seeded ticks through a Candle produce
    a byte-identical final character grid across two independent
    runs (this is the headline integration test)
- `tests/visual/replay.visual.test.ts` — 3 long-stream snapshots:
  Candle 5k ticks @ seed 42, OrderBook 5k mid prices @ seed 1337,
  box-style Candle 3k ticks @ seed 0xBEEF (with two-run equality
  assertion before the snapshot match). These serve as canary
  regression tests: any change that affects geometry or colour
  emission across thousands of ticks will surface here.

**Test count**: 299 pass (was 281 at CP17, +18 new). 86 snapshots.
35 536 expect() calls (most from the 10k element-wise comparisons).
Typecheck clean. Build clean.

**Why this matters**

Two reasons to invest in this now rather than later:

1. **`tape-store` v0 needs a stable input.** The next big feature is
   a durable ring buffer for ticks; testing it requires a stream
   that's reproducible offline. Seeded synthetic streams give us
   that immediately, and once `tape-store` lands, the same seeded
   stream can be persisted, replayed from disk, and verified
   against the in-memory output.
2. **CI stability.** Visual snapshots that depend on `Math.random`
   are flaky by construction. Replacing the global PRNG with a
   seeded one closes that hole; the new long-stream snapshots
   demonstrate the property by surviving 5 000 ticks of state
   accumulation.

**Hurdles**

- xorshift32 with `seed = 0` is a degenerate case (state stays 0 →
  always returns 0). Forced any zero seed up to `0xDEADBEEF`
  internally and documented the substitution. No public API
  change.
- `take(iter, n)` was originally written as `Array.from({length:n}).map(...)`
  but that exhausts the iterator into memory. Switched to a real
  generator so callers can stream-consume — important for the
  10k-tick determinism test that compares element-by-element rather
  than buffering both runs.
- The OrderBook visual snapshot was initially failing because
  `setBook(...)` mutated state but the test snapshotted only the
  final frame — order of `setBars`/`setBook`/`renderOnce` mattered.
  Pinned the test order in `replay.visual.test.ts` and documented
  the requirement: re-render after the LAST mutation only.
- TDZ on first run: `applyTheme()` calls `refreshLabels()` which
  reads `SEED_TABLE[seedIdx]`, but those were declared in the
  synthetic-stream section AFTER `applyTheme()` ran. Fix: hoisted
  `SEED_TABLE` and `seedIdx` up alongside the other module-scope
  mode flags (`themeIdx`, `intervalIdx`, `candleStyle`). Caught by
  the user — added a `process.on("uncaughtException")` /
  `unhandledRejection` handler that mirrors fatal errors to a
  stable file (`/tmp/opentui-tape-demo.err`, override via
  `TAPE_ERROR_LOG`) so future TDZ / async crashes are copy-pastable
  even when the renderer's mouse-capture mode blocks system copy.

**Bonus fix: TextBuffer-destroyed teardown race**

The error-log handler immediately surfaced the long-standing
TextBuffer-destroyed race that's been on the cleanup punch list
since CP15: a tick fires after the renderer is destroyed (e.g.
SIGTERM from `timeout` or a CI runner), tries to mutate
`title.content`, hits `TextBuffer is destroyed`. Fixed by adding
an `alive` lifecycle flag plus a unified `shutdown(exitCode)`
that:

- clears the tick timer
- destroys the renderer once
- exits cleanly

`SIGINT` / `SIGTERM` and the `q` hotkey all route through the same
`shutdown` path. The flag is checked at the top of the tick handler
so any in-flight tick after teardown begins becomes a no-op.

**Next obvious steps** (mirrors the Top "Next" header)

1. `tape-store` v0 — durable ring buffer.
2. Trade tape sub-pane on OrderBook.
3. Heatmap renderable.
4. JSONL fixture loader for long-stream golden tests.

---

## 2026-05-07 · Checkpoint 17 — CANDLE_BOX charset + OrderBook composite

**Trigger**

Two follow-ons from CP16's "next obvious steps": the heavy/light box-
drawing candle variant from `cli-candlestick-chart` / `py-candlestick-chart`,
and the user-visible `OrderBook` composite renderable building on the
existing `DepthLadder` primitive.

**What landed — CANDLE_BOX**

- `src/types.ts` — added optional `cp?: number` (Unicode codepoint) to
  `CellOp`. When set, `drawShapeCells` emits the codepoint directly and
  bypasses the charset matcher. Necessary because heavy and light
  box-drawing characters (e.g. `┃` and `│`) share identical 2×3
  ShapeVectors at glyphfit's quantisation — the matcher cannot
  disambiguate weight, so cell-math must specify the codepoint when
  weight matters.
- `src/draw.ts` — `drawShapeCells` honours `op.cp` when present;
  otherwise runs the matcher as before. Single-line change.
- `src/charsets/index.ts` — new `CANDLE_BOX` charset:
  `─━┃╻╹╽╿│╷╵`. Documented inline that most glyphs collapse to the
  same SV; the charset is exported primarily for direct codepoint
  lookups (e.g. `findCharFor(0x2503)` round-trips), not for matcher use.
- `src/cell-math/candle.ts` — added `style?: "block" | "box"` option
  to `candleCells`. The classification pass (body / body-thin / wick)
  is unchanged; the emit pass branches on style:
  - `block`: same as before (block characters via SV matching)
  - `box`: emits explicit codepoints based on body coverage and
    adjacency. Body↔wick boundaries use `╽` (wick over body) and
    `╿` (body over wick) for smooth-join transitions. Wick endpoints
    where the wick ink lives only in upper or lower half of the cell
    use `╵` / `╷`. True dojis use `━` (heavy horizontal).
- `src/renderables/Candle.ts` — `style` flows through `CandleOptions`
  to a `setStyle()` setter and into `renderSelf` which picks the
  matching charset (`CANDLE` vs `CANDLE_BOX`).

**Visual delta**

Same OHLC → block style vs box style:

```
block:        box:
█             ╿
█             ┃
▀             ╽
│             │
```

The box variant reads as lighter / more line-like; block reads as
heavier / more bar-like. Same geometry; different visual weight.

**What landed — OrderBook**

- `src/renderables/OrderBook.ts` — new composite Renderable. Stacks
  asks above bids with an optional spread/mid separator row in the
  middle. Each row is `[price] [bar] [size]` where the bar is rendered
  by the same `depthLadderCells` primitive that drives `DepthLadder`,
  and the price/size labels use `buffer.drawText`.
- `OrderBookTheme` extends `DepthTheme` with `bidPrice`, `askPrice`,
  `size`, `separator` colours.
- API:
  - `setBook({ asks, bids })`, `setAsks(...)`, `setBids(...)` for
    streaming updates
  - `setMaxSize(n | null)` — explicit override or auto-derive
  - `getBestAsk()`, `getBestBid()`, `getSpread()` accessors
  - `pricePrecision`, `showSpread`, `showPriceLabels`, `showSizeLabels`
    options for layout control
- Layout:
  - asks rendered top-down with the BEST ask (lowest price) at the
    bottom of the asks section, closest to the spread separator
  - bids rendered top-down with the BEST bid (highest price) at the
    top of the bids section
  - When asks count exceeds visible asks rows, the highest entries
    are dropped first so the best ask survives at the bottom
  - When the spread label doesn't fit (`label.length + 2 > width`),
    the row degrades to a plain `─────` rule
  - Per-side ladder uses a one-side-only theme so callers passing a
    level with the wrong `side` field still get the correct colour

**Tests**

- `tests/candle-cells-box.test.ts` — 6 unit tests covering: default
  (block) mode emits no `cp`; box mode emits a `cp` per cell; doji
  emits `━`; body↔wick boundary emits `╽`/`╿`; wick endpoints emit
  `╵`/`╷`; pure-body bars (no wick) never emit join glyphs.
- `tests/visual/candle-box.visual.test.ts` — 4 snapshots: bull/bear
  bars, sub-cell wick precision, flat doji series, body↔wick
  transition (single bar exercising every join glyph).
- `tests/order-book.test.ts` — 6 unit tests for accessors
  (`getBestAsk`, `getBestBid`, `getSpread`) and mutation API
  (`setBook`, `setAsks`, `setBids`, empty-side handling).
- `tests/visual/order-book.visual.test.ts` — 5 snapshots: symmetric
  book with spread, asymmetric (bids dominate), spread separator off,
  excess asks truncate (best ask survives at bottom), labels off.

**Demo wiring**

Once the library surface settled, the smoke demo (`demos/desk.ts`)
absorbed both new pieces so the visual surface is reachable without
code changes:

- The right pane swapped `DepthLadder` (18-wide) for `OrderBook`
  (30-wide). Synthetic `syntheticBook(mid)` now returns
  `{ asks, bids }` directly — `evolveSide` is unchanged but the
  emit step splits the two sides and orders each highest-first to
  match `OrderBook`'s contract. Sizes still mean-revert toward an
  exponentially-decaying target, so the book "breathes" each tick
  rather than sitting as a static envelope.
- New `b` hotkey toggles candle style block ↔ box. The title bar
  shows ` · box` while the box variant is active. State lives in a
  module-scope `candleStyle: CandleStyle` so the toggle survives
  theme cycles without `applyTheme()` having to know about it.
- `applyTheme()` now feeds a partial `OrderBookTheme` into
  `book.setTheme(...)` — bid/ask price labels track the bull/bear
  hue, size labels track the help fade, and the spread separator
  uses the help fade so the chrome reads quietly.
- `r` reset additionally clears the order book
  (`book.setBook({ asks: [], bids: [] })`) so a reset doesn't leave
  a stale book hanging from the previous run.
- `+` / `-` keys now adjust the order book's max size (was the
  depth ladder's; same `setMaxSize(n | null)` API).
- Help line updated to surface `b box` between `t theme` and
  `i interval`.

**Test count**: 281 pass (was 260 at CP16, +21 new). 83 snapshots.
Typecheck clean. Build emits 10 JS artefacts + 23 d.ts.

**Hurdles**

- TypeScript's `exactOptionalPropertyTypes: true` rejected
  `scratch.cp = undefined` for re-using the scratch CellOp across
  yields. Switched to `delete scratch.cp` per row before assignment
  in box mode. Costs a `delete` op per cell but the alternative
  (separate scratch per style) doubles the per-renderable scratch
  bookkeeping.
- First-cut spread label was getting truncated when the OrderBook's
  width was narrower than the formatted label. Fixed by checking
  `label.length + 2 > width` and falling back to a plain rule line
  when there isn't room for at least one `─` cell on each side.
- First-cut box-style rendering for full-coverage body cells emitted
  smooth-join transitions when an adjacent cell was a wick — but if
  the body fills the cell entirely, the wick lives in an *adjacent*
  cell, not this one. Plain `┃` is correct. Removed the over-eager
  branch and the rendered output cleaned up immediately.

**Cleanup punch list (carried forward)**

- (resolved in CP18) TextBuffer-destroyed teardown race.

**Next obvious steps**

1. `tape-store` v0 — durable ring buffer (DESIGN §8). Now the most
   complete chrome / chart / book composite surface; store unblocks
   deterministic replay across all of it.
2. Trade tape area as a third sub-pane in `OrderBook` (recent prints
   above or below the depth ladder). The synthetic stream already
   carries `tick.size` and `tick.side` so the data is there.
3. Heatmap renderable (DESIGN §10 phase 3) — generic palette-driven
   grid so option chains and correlation matrices have a primitive
   to compose against.

---

## 2026-05-07 · Checkpoint 16 — Alpha publish setup

**Trigger**

User asked to "set up the repo for publishing similar to opentui-glyphfit"
once the chrome pass landed. Mirror that package's build pipeline so
both org packages have a consistent ESM-first publishable shape.

**What landed**

- `scripts/build.ts` — direct port of glyphfit's build script with
  the entrypoint list adjusted for our four sub-exports (`.`,
  `./cell-math`, `./charsets`, `./patterns`). Marks `@opentui/core`
  AND `opentui-glyphfit` external since both are runtime peers.
- `package.json` cleanup:
  - Bumped to `0.2.0-alpha.0` for first publish (CP10–CP15 is enough
    new surface to justify a minor bump from 0.1.0; alpha tag keeps
    pre-1.0 churn obvious to consumers).
  - Description rewritten to mention the chrome + classifier surface.
  - `prepublishOnly` scoped to `tests/` so the publish gate doesn't
    pick up vendored test files in `_ref/charting/`.
  - Added `homepage`, `repository`, `bugs`, `author` so npm + GitHub
    surface the project home and issue tracker. All point at
    `github.com/voidfab/opentui-tape` (the org repo, not the
    accidentally-created personal one — fixed in this checkpoint).
- `docs/media/demo.gif` (committed for GitHub display, excluded from
  the npm tarball via the `files` allow-list). README embeds it via
  a `raw.githubusercontent.com/voidfab/opentui-tape/master/...` URL
  so the demo also renders on the npmjs.com landing page where
  relative paths outside the published file list would 404. Tarball
  size is unaffected (still 167 KB across 96 files).
- `.gitignore` no longer excludes `docs/media/` — the demo GIF is
  small enough (2.6 MB) to track via git, and `npm pack` honours the
  `files` allow-list so it does not bloat the published artefact.
  jj's per-repo `snapshot.max-new-file-size` was bumped to 5 MB to
  let the demo through.
- `README.md` refresh (carried in CP15 since it documents the chrome
  surface): Status badge "0.2.0-alpha — Phase 2.5", Quick Start
  leading with the composite `Chart`, full Renderable inventory,
  classifier API summary, expanded cell-math export list, and an
  updated phase status table reflecting CP1–CP15 actually shipped.

**Build verification**

- `bun run build` → 10 JS artefacts (4 entries + chunks), 22 .d.ts
  files. `dist/index.js`, `dist/cell-math/index.js`,
  `dist/charsets/index.js`, `dist/patterns/index.js` all exist with
  matching `.d.ts`.
- `bun run prepublishOnly` runs the full build + 260 tests, all
  pass.
- `npm pack --dry-run` reports 96 files, 166 KB packed, 731 KB
  unpacked. Includes `dist/` + `src/` + `README.md` + `DESIGN.md` +
  `CHANGELOG.md` + `LICENSE` per the `files` map.

**Cleanup punch list (carried forward)**

- TextBuffer-destroyed teardown race on `q` quit shows up at process
  exit. Pre-existing, not from this work; needs a separate fix.

**Next obvious steps**

1. `tape-store` v0 — durable ring buffer (DESIGN §8). The chrome
   makes deterministic replay much more useful than it was before.
2. `CANDLE_BOX` charset variant — cli/py's `┃╻╹╽╿╷╵` set as an opt-in
   alternative to our default `█▀▄│` set. ~½ day standalone.
3. `OrderBook` composite — DepthLadder × 2 mirrored + trade tape
   area, building on the CP15 chrome.

---

## 2026-05-07 · Checkpoint 15 — Phase 2.5 chrome pass: Y-axis, X-axis, InfoBar, VolumePane, Chart

**Trigger**

Survey of `_ref/charting/` (`cli-candlestick-chart`, `py-candlestick-chart`,
`tickrs`, `uPlot`) showed the gap between opentui-tape and the reference
libs is **chrome**, not cell-math. See `_ref/charting/comparison.md` for
the full survey, charset comparison, and lift estimates per feature.

**What landed**

- `src/cell-math/y-axis.ts` — `yAxisTicks(scale, height, options)` pure
  function. Returns `{ row, price, label }[]` with linearly-interpolated
  prices between `scale.max` (row 0) and `scale.min` (row height-1).
  Auto-precision picks decimals by span (5/4/3/2/1/0). Default spacing
  4 rows, matching `cli-candlestick-chart`'s `y % 4` cadence.
- `src/cell-math/x-axis.ts` — `xAxisTicks(bars, width, options)` and
  `renderXAxisRow(ticks, width)`. Right-anchors against the trailing
  bar to match `Candle`'s layout. `format` defaults to `"time"` for
  intra-day bar intervals (< 24h) and `"date"` otherwise; consumers
  can pass a custom `(ts, barInterval) => string` formatter.
- `src/renderables/YAxis.ts` — Renderable that draws right-aligned
  price labels and a thin `│` connector on the right edge. `setScale`
  feeds it the candle's effective scale; demo wires this on every tick.
- `src/renderables/XAxis.ts` — One-row time / date labels with right-
  edge clamp and collision drop. `tickCount=3` is the sane default
  (start / middle / end of visible window).
- `src/renderables/Candle.ts` — added `getScale()` so paired
  Renderables (Y-axis, volume pane) can mirror the auto-scale
  without reaching into private state. `onTick` now accumulates
  `tick.size` into the trailing bar's `volume` field — needed for
  the new VolumePane to render anything off the live demo stream.
- `src/cell-math/volume-pane.ts` — `volumePaneCells(bars, rect, theme, options)`
  generator. One column per bar, right-anchored. Bar height =
  `volume / maxVolume × height`; max auto-derives from visible window
  when not set. `zeroAsStub` opts in to a bottom-row stub for
  present-but-empty bars.
- `src/renderables/VolumePane.ts` — Renderable wrapper. Mirrors the
  candle's bull/bear/doji palette so a column's colour follows its
  paired candle. Demo replaces the prior generic Sparkline volume
  display with this column-aligned version.
- `src/renderables/Chart.ts` — composite Renderable that owns the
  flexbox layout: InfoBar at top, then a row of [yAxisCol with
  spacers + chartCol with annotation/candle/volume/xAxis]. Single
  `onTick(tick)` / `setBars(bars)` API fans out to all sub-renderables.
  Sub-renderables exposed as readonly fields for advanced tweaks
  (e.g. setting a custom InfoBar summary). Per-frame `renderSelf`
  override re-pulls the candle's effective auto-scale into the
  y-axis, so axis labels stay accurate when the candle's window
  shifts AND when the parent rect resizes (autofit on resize is
  effectively free with this pattern).
- `demos/chart.ts` (new) — minimal "give me a chart" demo. One
  Chart constructor + one onTick loop. Useful as a smoke-test for
  the composite vs the manual `desk.ts` setup which is now
  effectively the "advanced" path.
- `src/renderables/InfoBar.ts` — one-row summary: symbol, last price
  (sign-tinted), absolute change with arrow (↑/↓/·), pct change, H, L,
  optional volume. `summarizeBars(symbol, bars)` is a pure helper —
  exported alongside the renderable so consumers can pre-compute or
  override. Volume formatting auto-suffixes K/M/B; NaN volume hides
  the field.
- Demo wires the new chrome:
  - InfoBar above the chart, full-width.
  - Y-axis column (9 wide) to the left of the chart with spacers
    above (annotation row), in the middle (candle), and below
    (volume + x-axis) so the y-axis physically aligns with the
    candle and bars stay column-aligned across all chrome.
  - X-axis below volume, full chart width.
  - Theme cycle now syncs InfoBar bull/bear colours to the candle
    palette and tints both axis label colours to the theme's `help`
    fade so chrome reads as quiet UI rather than competing with the
    chart.
- Tests: 39 new unit tests across `tests/y-axis.test.ts`,
  `tests/x-axis.test.ts`, and `tests/volume-pane.test.ts`; 25 new
  visual snapshots across `tests/visual/y-axis.visual.test.ts`,
  `tests/visual/x-axis.visual.test.ts`,
  `tests/visual/info-bar.visual.test.ts`,
  `tests/visual/volume-pane.visual.test.ts`, and
  `tests/visual/chart.visual.test.ts` (composite). 260 pass total
  (was 182, +78 new). 74 snapshots, typecheck clean.

**Four implementation notes**

- The first cut of YAxis clamped `labelWidth` to `>= 1`, so passing
  `labelWidth: 0` (connector-only mode) silently produced 1-char
  labels that overran the connector. Relaxed to `>= 0` so the
  connector-only mode is reachable.
- `renderXAxisRow` originally let collision-shifted labels overwrite
  earlier labels at the same final position. Fixed by tracking
  occupied cells and silently dropping later ticks that would
  collide. Tick generators emit ticks left-to-right so the leftmost
  label wins on collision — usually what you want for a chart axis.
- The first cut of `volumePaneCells` test code spread the generator
  with `[...volumePaneCells(...)]`, which gave back N references to
  the SAME mutable scratch CellOp (matching the documented zero-alloc
  pattern from `candleCells` / `sparkCells`). Tests assert against the
  last-yielded values, so they can't read indexed entries directly.
  Added a `collect(gen)` helper that copies each yield into a fresh
  object before iteration moves on.
- Bun's `OptimizedBuffer` only emits cells that changed since the
  last frame. The InfoBar draws over a `fillRect` cleared bg, so
  changing the bar series invalidates and re-emits exactly the cells
  the new line touches; old cells outside the new line stay until
  overwritten. Not a bug — emerges as a visual artifact only when
  the InfoBar's content shrinks (e.g. switching from `100.05` to
  `99.99`). Subsequent draws clean it up.

**Cleanup punch list (carried forward)**

- `package.json`'s `build` script still references the missing
  `scripts/build.ts` — pre-existing, separate from this checkpoint.
- TextBuffer-destroyed teardown race on `q` quit shows up at process
  exit. Pre-existing, not from this work; needs a separate fix.

**Next obvious steps**

1. Alpha publish setup — port glyphfit's `scripts/build.ts`, bump
   version, refresh README. (Will land as CP16.)
2. `CANDLE_BOX` charset variant — cli/py's `┃╻╹╽╿╷╵` set as an opt-in
   alternative to our default `█▀▄│` set. ~½ day standalone.
3. `tape-store` v0 — durable ring buffer (DESIGN §8). Unblocked by
   Phase 2.5 since the chrome makes deterministic replay much more
   useful.

---

## 2026-05-07 · Checkpoint 14 — Liquid-market continuity in non-gap fixtures

**User feedback**

> Three Inside Up / Down: the SVG shows green candle, the exit of
> candle 1 is the entry of candle 2, red candle, the exit of candle 2
> is the entry to candle 3. In our snapshot neither the entry or exit
> of candle 1 is the entry of candle 2.
>
> In a vast majority of multi-candle patterns where the markets are
> liquid and efficient the expectation should be that the exit of one
> candle is the entry to another, only in low trading volume
> environments do you really see mal-structured candles.

**Diagnosis**

The OHLC fixtures across multi-bar patterns were technically valid
for the classifier (they matched the named pattern's predicate) but
unrealistic for liquid markets. Concretely: in three-inside-up the
prior fixture had `A.close = 99.8` and `B.open = 100.4` — a $0.60
gap. In real markets bar B opens at or extremely near bar A's close.

**Fix**

Redesigned all non-gap multi-bar fixtures so `bar[N+1].open ==
bar[N].close`. Exact equality, no rounding tolerance. The
classifier predicates already accept boundary-inclusive comparisons
(e.g. `mb.bodyBot <= ma.bodyBot` for engulfing) so this works
without classifier changes.

Patterns affected (12):
- bullish/bearish-engulfing
- bullish/bearish-harami
- three-white-soldiers / three-black-crows
- three-inside-up / three-inside-down
- three-outside-up / three-outside-down
- tweezer-top / tweezer-bottom (already had this property; added a
  doc-comment to confirm)

Patterns intentionally NOT touched (definitionally gapped):
- piercing-line (gap-down recovery)
- dark-cloud-cover (gap-up failure)
- bullish/bearish-kicker (full-gap reversal)
- morning/evening-star
- morning/evening-doji-star
- bullish/bearish-abandoned-baby

**Continuity verified at three layers**

1. Numeric equality of `B.open === A.close` (and C ↔ B for 3-bar
   patterns) — new dedicated unit-test fixtures.
2. Same row index for the matching body extremes in the rendered
   cell stream — added a `three inside up — B.open == A.close
   == bar A's body bottom row` invariant test that fetches both
   bars' max-y body cells and asserts row equality.
3. Visual snapshot inspection — the new harami snapshot shows bar A
   and bar B sharing row 12 (where A.close = B.open = 99.8). Three-
   inside-up shows three rows of overlap between A and B at the
   touch boundary; the "exit-of-B / entry-of-C" boundary is row 10
   shared across columns 2 (B's ▄) and 4 (C's ▀).

**Test fixture updates**

`tests/patterns.test.ts` updated to use the same OHLC values as the
visual fixtures — kept the principle from CP 10 that the unit tests
and visual snapshots share canonical OHLC, so a fixture change
surfaces in both.

`tests/visual/multi-bar-patterns.visual.test.ts` updated; 22 multi-
bar snapshots regenerated. The single `classifyAll` test (which uses
its own bars) was also tweaked to use liquid-market continuity.

`docs/patterns.md` got a new "Liquid-market continuity" section in
Conventions documenting the convention and the gap-pattern
exceptions, plus updated OHLC tables for the 12 affected patterns.

**Test count**: 182 pass (was 179 at CP 13). Typecheck clean. 49
snapshots.

**One subtle thing for future me**

The classifier's body-containment predicates use boundary-inclusive
comparisons (`<=` and `>=` on bodyTop/bodyBot). That choice already
admitted the liquid-market case but the fixtures were drifting away
from it. The boundary-inclusive predicate is intentional: in real
markets, you DO see exact equality between bar boundaries on
high-tick-rate venues. If we later want a stricter "gap required"
mode for piercing/dark-cloud (which currently demand the gap), the
predicates already use strict `<` / `>` for those — see
piercing-line's `b.open < a.low` check. So the two regimes coexist
in the existing classifier without contradiction.

---

## 2026-05-07 · Checkpoint 13 — Snapshot leading-newline + classifyAll + PatternAnnotated overlay

**Trigger**

User flagged a 1-character horizontal shift on the top line of
every snapshot — the first row was indented by the opening quote
character while subsequent rows started at column 0. Asked for
the leading row to sit on its own line. Then asked to continue
with the recommended next steps from CP11.

**Snapshot newline fix**

Modified `tests/visual/helpers.ts` `renderToFrame` to prepend a
`\n` to the captured frame. The serialized snapshot now reads:

```
"
│  
█  
█  
..."
```

instead of:
```
"│  
█  
█  
..."
```

Every row aligns at column 0 visually. All 49 visual snapshots
regenerated cleanly. The rescale visual test had its own internal
`renderTwiceAndCapture` helper that bypassed `renderToFrame`;
fixed it to prepend the same `\n` so its byte-for-byte
comparison still holds.

**Pre-existing test discovery leak**

Bun's `bun test` was discovering vendored test files in
`_ref/charting/uWrap-main/` (the user dropped third-party
references there in a recent session). Scoped the npm script
to `bun test tests/` so only project tests run.

**`classifyAll(bars, options?)` walker**

Added the trailing-bar walker described in DESIGN.md §12 and
CP11's wrap-up. Returns `IndexedMatches[]` where each entry is
`{ index, matches }` for positions with at least one hit.

Cost is O(n) — each step calls `classify(bars.slice(0, i+1))`
which itself is O(1) (max 3-bar trailing window). For a 10k-bar
backfill, this is well under 100 ms.

**`PatternAnnotated` Renderable**

Wraps the Candle's bar layout in a single-row overlay. For each
bar column whose trailing-bar top-match exceeds `confidenceFloor`,
the corresponding column shows ▲ / ▼ / ◆ (bull / bear / neutral).
Right-anchored to match Candle's bar layout — the marker for bar
at index `i` lands at column `width - visible + (i - startBar)`.

Cache: hashes the bar count and the trailing OHLC values to skip
re-running `classifyAll` when only layout changed. Last-bar
mutations (`Candle.onTick` updating high/low/close mid-bar) bust
the cache via the tail hash. Earlier bars are effectively
immutable in normal streaming flows.

**Demo wiring**

Added a 1-row `PatternAnnotated` above the Candle. Syncs theme
on each cycle (markers use the candle's bull/bear/doji
foreground colours so the overlay reads consistently). Resets
on `r` alongside the rest of the live state. Updates on each
bar-roll using the same finalized-bars slice the title tag uses.

**Hurdles**

- The width=1 test renderer produces an empty frame (`length === 0`)
  in `captureCharFrame`. Caused the doji-shows-◆ snapshot test
  to come up empty. Bumped the test fixture to width=3 with a
  right-anchored single bar — works, snapshots cleanly.
- `low-confidence patterns are suppressed` test originally used
  a textbook doji `bar(100, 100.5, 99.5, 100)`. Doji body=0
  yields confidence 1.0 from the doji classifier — the test's
  `floor: 1.0` accepts it (`>= 1.0`). Switched to an asymmetric
  near-doji `bar(100, 100.5, 99.95, 100.01)` which produces a
  plain doji at confidence ~0.6, suppressed by floor 0.90.
- The bullish/bearish-engulfing test fixtures' first bar is too
  small to match anything single-bar (body 0.4/range 0.7 → not
  doji, not marubozu, not hammer). So `classifyAll` only puts
  one entry at index 1 (the engulfing bar). Marker only renders
  on bar 2, which is correct. Documented the per-fixture
  expected match positions in the test descriptions.

**Test count**: 179 pass (was 170 at CP12). 49 snapshots, 330
expect() calls. Typecheck clean. Demo runs.

**What this enables for future work**

- **Backfill annotations.** Any chart with historical bars can
  call `classifyAll(history)` once and lay down a marker row
  with all named patterns highlighted. The annotation renderable
  doesn't care whether bars came from a live stream or a CSV
  load.
- **Plugin classifiers** (DESIGN.md §12). The current API
  signature `(bars, options) → matches` is the contract a
  plugin would implement. Once a second non-built-in consumer
  asks for a classifier, we'll add a registration API and
  default to merging built-in + plugin matches in the result.
- **Annotation row in tape-store consumers.** When `tape-store`
  ships, the same `PatternAnnotated` renderable can subscribe
  to a tape-store query (durable bar series) instead of an
  in-memory array. No API change required.

---

## 2026-05-07 · Checkpoint 12 — Multi-bar snapshot layout fix (no rendering bugs)

**Trigger**

User reported: "Three Inside Up / Down: transition from first
candle to the second is not properly aligned. Harami: second
column in the snapshot is mid candle. Some are cell perfect in
terms of height alignment, and some are a few cells off."

**Diagnosis (no actual rendering bug)**

I traced the cell-stream for the harami fixture against the
snapshot. The cell-math output matched the snapshot byte-for-byte
— bar B's body really IS at row 8-9 inside bar A's body (rows
1-12). That's the correct geometry for a harami: bar B is
*supposed* to sit at mid-height of bar A.

What the user perceived as "incorrect" was a layout problem:

1. **`BAR_WIDTH = 5` with right-anchored single bars left a 4-cell
   void to the left of every bar.** Each Candle was 5 wide but
   only rendered 1 cell of ink in the rightmost column. With
   `GUTTER = 2` between bars, adjacent bars ended up 7 columns
   apart (e.g. col 4 and col 11). The visual gap made bars look
   "disconnected" rather than "transitioning".
2. **Per-pattern scale variance.** Most fixtures used the default
   `{min: 98, max: 102.5}`, but kicker / three-inside / three-
   outside / abandoned-baby each used different scales sized to
   their own price ranges. Same prices mapped to different rows
   across snapshots → the user's "few cells off" observation.

**Fix**

- `BAR_WIDTH = 1, GUTTER = 1`. Bars now sit at columns
  `i * 2`. Adjacent bars are visually adjacent — the transition
  is obvious. Bar B at mid-height of bar A in a harami is now
  cell-aligned with bar A's body cells, so the inside-body
  relationship is unambiguous.
- `autoScale` per fixture (5% padding). Each snapshot fits its
  own bars at full vertical resolution. `HEIGHT` bumped to 15
  to give more rows for the snug-fit bars.
- All 22 snapshots regenerated. The new layout reads
  significantly cleaner — the geometric relationship between
  adjacent bars (engulf, harami, kicker gap, tweezer matching
  high/low, star gapping) is visually verifiable from the
  snapshot text.

**Trade-off the new layout makes**

Snapshots are NOT directly comparable across patterns (a price
of 100 can be at row 8 in one snapshot and row 5 in another).
Each snapshot is internally consistent across its bars. Documented
this in the test file's header comment so future readers don't
mistake it for a bug.

**Geometric invariants updated**

The cell-stream invariant tests (`cellsForBar`) now also derive
their scale via `autoScale` over the fixture's bars, matching what
`frameForBars` uses for the snapshot. Added one new invariant for
three-inside-up: bar C's body extends above bar A's top (smaller
min row) — confirms the "confirming bar" semantic at the
cell-stream level.

**Files touched**

- `tests/visual/multi-bar-patterns.visual.test.ts` — layout
  constants + autoScale + invariant updates.
- `tests/visual/__snapshots__/multi-bar-patterns.visual.test.ts.snap`
  — regenerated. 22 snapshots.

**Test count**: 170 pass (added one new invariant). Typecheck clean.

**One note for future me**

The single-bar suite (`tests/visual/one-bar-patterns.visual.test.ts`)
still uses `BAR_WIDTH = 5` with right-anchored single bars. That's
fine — there's only one bar per snapshot, so no transition issue.
Left as-is.

---

## 2026-05-07 · Checkpoint 11 — Full SVG-driven catalog + live demo classifier

**Trigger**

User dropped 38 reference SVGs into `_ref/svg/` from a charting site
and asked: "make sure we have specific visual tests for all of these
and that it aligns with your expectations." Then: "move on to the
next recommended move."

**SVG audit**

After tagging the generic candle types (Green/Red/TCG_Candles_Colour
— not patterns) and de-duping the existing 22, **12 patterns were
missing** from CP 10's catalog:

| Pattern | Family | Notes |
|---|---|---|
| Bullish/Bearish Kicker | 2-bar | Gap on the advance side; opposite-direction long bodies. Strong context-free reversal. |
| Tweezer Top / Bottom | 2-bar | Matching highs (top) or lows (bottom) within tunable tolerance. Required a new `tweezerTolerance` option. |
| Morning/Evening Doji Star | 3-bar | Variant of Morning/Evening Star where the middle bar is a doji. Emitted alongside the standard star match. |
| Bullish/Bearish Abandoned Baby | 3-bar | Strictest doji-star: doji's *full range* (high to low, including wicks) gaps below/above BOTH neighbours. |
| Three Inside Up/Down | 3-bar | Bullish/Bearish Harami + bar 3 closing past bar 1's open (confirms the harami reversal). |
| Three Outside Up/Down | 3-bar | Bullish/Bearish Engulfing + bar 3 closing past bar 2's close (confirms the engulfing reversal). |

For each: classifier predicate, ramp-based confidence, unit tests
(positive + at least one negative case), visual snapshot fixture,
and entry in `docs/patterns.md` with the canonical OHLC table.

**Design decisions worth noting**

- **Doji-star variants are additive, not exclusive.** A morning doji
  star fixture matches `morning-star` AND `morning-doji-star` (and
  potentially `bullish-abandoned-baby` if the strictest gap holds).
  All three appear in the result, sorted by descending confidence.
  The caller picks the most-confident match for display.
- **Three-Inside / Three-Outside are reversal-confirmation patterns
  that share a substring of conditions with their 2-bar precursors.**
  They re-evaluate the harami/engulfing predicate independently
  rather than depending on the 2-bar matcher having fired — keeps
  each multi-bar predicate self-contained, so future thresholds can
  diverge between the precursor and the confirmation.
- **`tweezerTolerance` is dimensionless: |Δhigh| / max(rangeA, rangeB).**
  Default 0.10 (10% of the larger bar's range). Allows real-world
  matches that aren't pixel-perfect highs.
- **Kicker is the strongest 2-bar signal in the catalog.** Confidence
  is a triple-min over (large body A, large body B, gap size). Gap
  is computed as `(b.open - a.open) / a.range` for bullish; the
  ramp tops out at 30% of A's range above A's open.

**Demo wiring (the "next recommended move")**

Added `Candle.getBars()` — a read-only snapshot — so the demo can
run `classify()` on the live bar series without duplicating the
tick-aggregation logic. The demo's tick loop now calls `classify()`
once per bar-roll (excluding the freshly-opened bar so the
classifier sees the *finalized* trailing bar at the tail) and
shows the top match in the title bar with bias-tinted colour:

```
tape · DEMO · default · 500ms bars · maxSize=auto · ▲ bullish-engulfing 0.78
                                                    ^^^                    
                                                    bull-coloured
```

Arrows: ▲ bullish, ▼ bearish, ◆ neutral (doji family). The pattern
tag disappears when no match exceeds the per-pattern confidence
floor on the most recent bar.

**Hurdles**

- One SVG misled me. `Morning_Doji_Star.svg` shows the doji's body
  at y=603..610 — *above* (in price terms) bar 1's close at y=611.
  By the strict textbook gap rule (doji body top < bar 1 close)
  this would not match. The chart-site schematic appears to allow
  the doji to sit at or just above bar 1's close. Resolution: the
  morning-doji-star classifier uses `mb.bodyTop ≤ a.close` (≤, not
  <) for doji-star variants, since a doji body is essentially a
  line. The standard morning-star keeps the strict `<`. The
  `bullish-abandoned-baby` predicate is the strictest of the three
  and uses full-range gaps, so it does NOT match the relaxed
  schematic.
- Visual snapshot for the bullish kicker rendered the bull bar's
  body partly above the buffer's top row (the gap is large relative
  to the scale). Fixed by widening the per-test scale to
  `{ min: 98, max: 104.5 }`. Lesson: pattern fixtures sometimes
  need a per-pattern scale, not a shared one.
- Demo had to slice off the freshly-opened bar before classifying.
  When `bucket > currentBar` fires, `Candle.onTick` has just
  pushed a new bar with O==H==L==C. Classifying that bar produces
  a degenerate-flat doji; not what the user wants to see in the
  title bar. Slice with `bars.slice(0, -1)` to feed the classifier
  the bar that just *finalized*.

**Catalog totals**

- **Single-bar patterns: 12** (12 names: doji, long-legged-doji,
  gravestone-doji, dragonfly-doji, bullish/bearish-marubozu, hammer,
  hanging-man, inverted-hammer, shooting-star,
  bullish/bearish-spinning-top).
- **Two-bar patterns: 8** (4 names per direction: engulfing, harami,
  piercing-line/dark-cloud-cover, kicker, tweezer-top/bottom).
- **Three-bar patterns: 12** (4 named pairs: soldiers/crows,
  morning-star/evening-star, morning-doji-star/evening-doji-star,
  bullish/bearish-abandoned-baby, three-inside-up/down,
  three-outside-up/down).

Total: **26 named pattern matches** the classifier can emit.

**Test count**: 169 pass (was 138 at CP 10). 45 snapshots, 308
expect() calls. Typecheck clean.

**What this unblocks**

1. **PatternAnnotated overlay** — a Renderable that wraps `Candle`
   and overdraws palette modulations or marks on bars whose latest
   `classify(window)` result exceeds a confidence floor. The hook
   is now trivially available via `Candle.getBars()`. Hold off
   until a real consumer asks for it (DESIGN.md §12 plugin-API
   policy).
2. **Multi-window classification** — currently `classify(bars)`
   only returns trailing-bar matches. A future `classifyAll(bars)`
   could walk the array and report all hits with their indices,
   useful for backfill / chart annotations.
3. **Pattern-context refinement** — the classifier is context-free
   today (Hammer ≡ Hanging Man only differ by body colour). A
   future option `trendContext: { lookback: number }` could
   compute a simple trend signal from the prior N bars and refine
   the bull/bear flag accordingly. Out of scope for now.

---

## 2026-05-07 · Checkpoint 10 — Multi-bar pattern catalog + classifier

**Goal**

Build the pattern classification module sketched in DESIGN.md §12,
on top of the single-bar visual catalog from CP 6. Pure-function,
no rendering coupling, multi-match — the foundation for the
"background process to identify and classify when shapes/patterns
are identified" the user has been pulling toward.

**Shipped**

- `src/patterns/index.ts` — `classify(input, options?)` returning
  `PatternMatch[]` sorted by descending confidence. Both single-bar
  and multi-bar dispatch from one entry point. Confidence built
  with a `ramp(value, lo, hi)` soft-step helper and a `combine(...)`
  min-aggregate (weakest sub-criterion wins, so any match's
  confidence is bounded by its weakest gate).
- Catalog: 12 single-bar patterns (the CP 6 catalog) plus 10 multi-bar
  patterns (engulfing / harami / piercing line / dark cloud cover /
  three white soldiers / three black crows / morning star /
  evening star).
- `tests/patterns.test.ts` — 36 unit tests, including negative
  cases ("partial overlap is not engulfing", "no gap is not piercing
  line", "harami body must be inside outer body").
- `tests/visual/multi-bar-patterns.visual.test.ts` — 10 snapshot
  fixtures + 4 cell-stream geometric invariants. Same OHLC values
  as the unit tests, so any divergence surfaces in both places.
- Docs: extended `docs/patterns.md` with multi-bar canonical OHLC
  tables and a classifier API summary.
- Wiring: re-exported from `src/index.ts` and added a
  `opentui-tape/patterns` sub-export to `package.json` for users
  who want the classifier without the renderable surface.

**Design decisions worth noting (for future revisits)**

| Decision | Why |
|---|---|
| `classify(bars)` only returns trailing-bar matches | Returning every single-bar match for every position in a long history would explode output for a streaming caller. Inspect specific bars with `classify(bars[i])`. |
| "Small body" for multi-bar patterns is RELATIVE, not absolute | A textbook harami's "small inner body" can have `body/range = 0.4` and still be small *relative* to the outer bar's body. The classifier uses `body(B) ≤ 0.5 × body(A)` for harami, and similar ratios for stars. The single-bar `smallBodyRatio` (default 0.30) only governs single-bar shapes (hammer, star, spinning top). |
| Hammer ≡ Hanging Man and Inverted Hammer ≡ Shooting Star resolved by body colour | The classifier has no notion of preceding trend, so it can't distinguish them on context. It returns the bull-named pattern when `close > open` and the bear-named one when `close < open`. Doji bodies (`open == close`) emit BOTH names with bullish=null implicitly via separate paths. |
| `confidence` is the min over sub-criteria, not the product | Multiplication double-counts redundant signals (e.g. "this is a doji body" AND "this body is a doji body"). Min keeps the score honest: only as confident as the weakest gate. |
| Char-only snapshots are colour-blind for direction | Bullish-engulfing and bearish-engulfing produce identical *silhouettes* at our resolution — the difference is fg colour, which `captureCharFrame` doesn't capture. Same as hammer ≡ hanging-man from CP 6. The classifier (which sees colours via the OHLC `close - open` sign) distinguishes them; the snapshot suite only locks the shape. Documented inline in `docs/patterns.md` and in the visual test file. |

**Hurdles**

- Initial test failures (6 of 36) on the first run all traced to
  three causes:
  1. **`a.bodyBot` typo in soldiers/crows.** I dereferenced the raw
     `OHLC` instead of the computed `Metrics` — `a.bodyBot` is
     undefined, so `b.open > a.bodyBot` was always false. The TS
     compiler didn't catch it because OHLC has no excess-property
     check at the access site (just gives `undefined`). **Lesson:**
     when a function takes parallel `(bar, metrics)` pairs, prefix
     metrics consistently (`m_a` / `ma`) to make the typo visible.
  2. **Harami's "small body" used `bodyRatio`** (against the bar's
     own range), not the conventional relative-to-outer criterion.
     Switched to `mb.body ≤ ma.body * 0.5`. Same fix for star
     middle-body.
  3. **The custom-thresholds API test fixture didn't exercise the
     boundary it claimed.** Bar `(100, 101, 99, 100.4)` has bodyRatio
     0.2, well below the default 0.30 — so it was already a
     spinning top. Replaced with `(99.6, 101, 99, 100.3)` which
     sits at bodyRatio 0.35, in the gap between default 0.30 and
     a relaxed 0.40.

- The `bun run build` script references `scripts/build.ts` which
  doesn't exist in the repo. Pre-existing issue unrelated to this
  CP. `bun run typecheck` is the actual quality gate; build can be
  fixed separately.

- The visual test layout uses a `BoxRenderable(flexDirection: "row")`
  parent and per-bar `marginLeft: GUTTER` to space bars cleanly. Took
  one iteration to find — first attempt tried to set `.left` directly
  on each Candle, which Yoga ignores when the parent is a flex
  container.

**Cleanup happened this CP**

- Deleted the empty `tests/visual/doji-shapes.visual.test.ts` stub
  and its matching `__snapshots__/doji-shapes.visual.test.ts.snap`
  per the punch list at the top of CP 9.

**Test count**: 138 pass (88 + 36 classifier + 10 multi-bar visual +
4 multi-bar invariants). Typecheck clean.

**What this unblocks (for the next session)**

1. **Visual annotation overlay** — a Renderable that wraps `Candle`
   and overdraws palette modulations or marks on bars whose latest
   `classify()` result exceeds a confidence floor. The hook described
   in DESIGN.md §12. Pure layer on top; no changes to `Candle` itself.
2. **Plugin registration API** — DESIGN.md §12 calls this out as
   intentionally deferred until two real consumers prove the
   signature. Tape's own demo is consumer #1; the annotation
   overlay above could become #2.
3. **Demo integration** — the demo's synthetic tick stream produces
   bars at user-cycled intervals; calling `classify(bars)` after
   each bar-roll and printing the top match in the title bar would
   be a natural end-to-end smoke test.

---

## 2026-05-06 · Checkpoint 9 — Body-wick adjacency bridging + PNG capture + realistic depth

**The remaining outliers from checkpoint 8**

User flagged 5 candles in the live demo that still looked off. Diagnosis:
small bodies rendered as a single half-block (`▀` or `▄`) in one cell
have a half-cell gap between the body's "non-ink" half and the adjacent
wick `│` (which spans full cell height). Specifically:
  - Body `▀` at cell N → ink in TOP HALF of cell N, empty BOTTOM HALF.
  - Wick `│` at cell N+1 → spans FULL height of cell N+1.
  - Gap: bottom half of cell N (between ▀'s end and the cell boundary).

The wick visually "skips" the body because the body's empty half doesn't
connect to the wick's full-height stroke.

**Fix: adjacency-aware body rendering**

Two-pass approach in `candleCells`:

1. **Pass 1 (classify)**: tag each row as `body-thin` / `body` / `wick` /
   `empty` based on the bar's geometry.
2. **Pass 2 (emit)**: for each non-empty row, look at neighbours and
   decide which glyph to use:
   - True doji body: always `─`.
   - Body cell with coverage ≥ 0.85: `█`.
   - Body in upper half of cell, ink below (wick or another body cell):
     bridge with `█`.
   - Body in lower half of cell, ink above: bridge with `█`.
   - Body in upper half, no ink below (bar's bottom edge): `▀`.
   - Body in lower half, no ink above (bar's top edge): `▄`.
   - Wick cell: `│`.

This means half-blocks (`▀`/`▄`) only appear at the *outer* edges of
bars where there's no wick to connect to. Interior body fragments
always bridge with `█`.

**Trade-off**

Body sizes are now overstated by up to one cell at boundaries. A body
of 0.55 cells straddling cell boundary previously rendered as `▄`+`▀`
(1.0 cells visible, but with a half-cell gap) → now renders as `▄`+`█`
or `█`+`▀` (1.5 cells visible, no gap). The visual continuity wins;
body proportions are roughly right at substantial scales.

Marubozu unchanged (`▄ █ █ █ █ █ █ ▀`) because outer-edge cells stay
half-blocks.

**Realistic depth distribution**

`syntheticBook` in the demo previously used a uniformly-random walk
across all 5 levels (each level fluctuating in `[1, 50]`). Replaced
with a realistic pattern: each level i targets
`peak * exp(-decay * i)` (peak 35, decay 0.45), with mean-reverting
noise. Result: heavy depth at the top of book, tapering exponentially
toward the wings. Book "breathes" but maintains shape.

**PNG screenshot capture (`s` hotkey)**

New `src/screenshot.ts` module:

- `captureFrame(buffer)` — reads `getSpanLines()` from any
  `OptimizedBuffer` and produces a `CapturedFrame` (per-cell char +
  fg + bg).
- `renderFrameToPng(frame, opts)` — rasterizes each cell's glyph
  analytically (block characters, eighth-blocks, quadrants,
  box-drawing `─`/`│`) at configurable pixel dimensions. Writes a
  PNG via `pngjs`. Unsupported codepoints (text glyphs in title/help
  bar) render as bg only — no font dependency.

Demo additions:
  - `p` — pause/resume the synthetic tick stream.
  - `s` — save current frame to `screenshots/tape-<theme>-<timestamp>.png`
    (override directory with `TAPE_SCREENSHOT_DIR`). Title bar flashes
    "saved → <path>" briefly.

**Files impacted (for future revisits)**

| File | Change | Trade-off implication |
|---|---|---|
| `src/cell-math/candle.ts` | 2-pass classify+emit, adjacency bridging | Bodies overstated by up to 1 cell at boundaries — revisit if higher precision is needed via custom non-block glyphs |
| `src/cell-math/sv-builders.ts` | (unchanged this checkpoint, but `verticalFill`/`verticalWick` retained for direct `drawShapeCells` users) | Tape's Candle no longer uses these; downstream consumers may |
| `src/charsets/index.ts` | (unchanged this checkpoint, ▔ already removed in CP 8) | The CANDLE charset is already opinionated; no eighth-blocks emitted by Candle itself |
| `src/screenshot.ts` | NEW — PNG capture and rasterizer | Cell rasterizer is a tape-local copy of glyphfit's geometry; if glyphfit ever exports `rasterizeCell` from its public surface we should DRY |
| `demos/desk.ts` | depth algo + p/s hotkeys + save flash | Demo-only; not exported |
| `package.json` | `pngjs` + `@types/pngjs` added as devDeps | Used by demo and tests; not a runtime dep of consumers |

**Tests**

- 4 new screenshot tests (`tests/screenshot.test.ts`):
  - Frame capture preserves dimensions
  - Frame capture preserves rendered chars (full-block detection)
  - PNG output is a valid PNG of correct dimensions
  - █ cells render with the expected fg colour at the pixel level
- All previous tests still pass.

**Test count**: 88 pass (52 unit + 32 visual/invariant + 4 screenshot).
Typecheck clean.

---

## 2026-05-06 · Checkpoint 8 — Opinionated rendering: half-blocks for bodies, `│` for wicks

**The complaint, revisited**

User's screenshot showed candles with what looked like horizontal "ticks"
or "+" marks superimposed on otherwise-clean wicks. Several bars had
small horizontal block fragments embedded in their wicks at positions
that didn't correspond to any meaningful bar feature. Diagnosis: those
were `▂` and `▔` glyphs — partial-cell wick endpoints rendered with
horizontal-block characters because that's what naturally matched the
band-overlap ShapeVector.

The root issue: at terminal resolution, `▂` (lower 2/8 block) and `▔`
(upper 1/8 block) **read visually as horizontal lines**, indistinguish-
able from `─` or from a body crossbar at a quick glance. When they
appear as wick endpoints, the wick looks like it has a horizontal cap.
When they appear as body fragments, the body looks like it could be
mistaken for a wick fragment. Either way: visually confusing.

**The fix: opinionated rendering**

Trade some geometric precision for clear visual semantics. Each cell
gets exactly one of these glyphs:

| Glyph | Means | When emitted |
|---|---|---|
| `─` | True doji body | `open == close` (body height < 0.1 cell rows) |
| `▀` | Body in upper half of cell | Body cell, coverage center < 0.5 within cell |
| `▄` | Body in lower half of cell | Body cell, coverage center ≥ 0.5 within cell |
| `█` | Body fills cell | Body cell, coverage ≥ 0.85 |
| `│` | Wick | Any wick cell with coverage ≥ 0.25 |
| (empty) | Skipped | Wick cell with coverage < 0.25, or empty cell |

What we lose:
- Sub-cell-precise body sizing. A body covering 25% of a cell renders as
  `▀` (representing 50%), overstating slightly. A body covering 75%
  renders as `▀` too, understating slightly.
- Wick endpoint precision. A wick reaching halfway into a cell renders
  as a full `│`, overstating endpoint by up to half a cell.

What we gain:
- Bodies are unambiguously bodies (filled rectangles).
- Wicks are unambiguously wicks (thin vertical lines).
- No glyph in the chart looks like both at once.
- A small body straddling cells reads as `▄` + `▀` — visually a small
  block, NOT a horizontal mark with caps.

**Implementation changes**

- `candleCells` no longer uses `verticalFill` / `verticalWick` to compute
  SVs. Instead it picks one of five canonical SVs (`─` / `▀` / `▄` /
  `█` / `│`) directly, based on coverage center and threshold tests.
  The matcher then resolves each canonical SV to its exact glyph.
- `▔` removed from CANDLE — was added in checkpoint 7 to fix body
  fragments rounding to space, but with explicit half-block emission
  it's no longer needed and was source of the visual confusion.
- `verticalFill` (3-level quantize) and `verticalWick` (band-overlap)
  remain as exported utilities for users of the lower-level
  `drawShapeCells` API.

**Trade-off discussion**

The user's reference images (long-legged doji, gravestone) show bodies
as horizontal crossbars that extend wider than the wick. At one cell
of horizontal width per bar, we cannot make a body crossbar wider than
a wick — both are 1 cell. So the visual distinction has to come from
glyph shape (block vs line) and color. We now lean on shape + color
fully:
- Body cells: `▀` / `▄` / `█` (filled blocks) in body color.
- Wick cells: `│` (thin line) in wick color.
- True doji: `─` (horizontal stripe) in doji color.

A body straddling a cell boundary reads as `▄` (top cell) + `▀` (bottom
cell) — adjacent half-blocks visually merging into a small block.
Compare to checkpoint-7 rendering of `▂` + `▔` for the same body: those
characters visually look like horizontal lines stacked vertically, not
a coherent block. The new rendering is dramatically more readable.

**Tests / snapshots**

All 84 tests pass; 23 visual snapshots updated. Hammer/spinning-top now
shows `▄` + `▀` body, not `▂` + `▔`. Long-legged doji shows clean
`│ │ │ │ ─ │ │ │ │` (no wick endpoint caps). Marubozu shows
`▄ █ █ █ █ █ █ ▀` (was `▄ █ █ █ █ █ █ ▔`).

`docs/patterns.md` updated to reflect the new glyph semantics.

**Test count**: 84 pass (52 unit + 32 visual/invariant). Typecheck clean.

---

## 2026-05-06 · Checkpoint 7 — Body rendering rewrite: 3-level quantization + ▔ glyph

**Root cause of "─ in weird spots"**

User asked what `─` represents and why it appeared on bars that clearly
have meaningful (non-doji) bodies. Two problems compounded:

1. `THIN_BODY_THRESHOLD = 1.0` (set in checkpoint 6) was way too
   aggressive — *any* body shorter than one full cell row became `─`.
   At realistic price scales most live bars are < 1 cell tall, so the
   chart was full of `─` glyphs that should have been small blocks.
2. `verticalFill` used **band-overlap** (continuous coverage values)
   while glyphfit's BLOCKS use **3-level boundary quantization**
   (0 / 0.5 / 1). The mismatch meant body cells with partial coverage
   produced ShapeVectors that didn't cleanly match any block character
   — the matcher would either return `space` (cell drops out) or pick
   a poor approximation.

**Semantic clarification**

For the record:

- `─` = TRUE doji marker. Only used when `open == close` (body has
  essentially zero height in price terms). It's a horizontal crossbar,
  matching the convention in candlestick charts.
- `▔` (UPPER ONE EIGHTH BLOCK) = thin body fragment at the top of a
  cell, OR a thin wick fragment ending in the top of a cell. Color
  distinguishes the two.
- `▂` (LOWER TWO EIGHTHS BLOCK) = thin body fragment at the bottom of
  a cell, OR a thin wick fragment starting from the bottom of a cell.
- `▀` `▄` `█` `▌` `▐` and the lower-eighth series = body fills.
- `│` = full-cell wick.

A small body straddling two cells now renders as `▂` + `▔` (or `▂` +
`▀`, etc.) — two adjacent partial-cell fragments visually joined into
a small block, semantically distinct from a wick `│`.

**Fix**

1. **Threshold lowered to 0.1** — only essentially-zero-height bodies
   (true dojis, body < 0.1 cell rows) get the `─` marker.
2. **`▔` (U+2594) added to CANDLE** with explicit SV
   `[0.5, 0.5, 0, 0, 0, 0]`. This is the missing "thin upper" glyph;
   without it, body fragments at the top of cells matched nothing
   better than `space`.
3. **`verticalFill` rewritten to use 3-level band quantization** —
   each sample band returns 1 (fully covered), 0.5 (partial / boundary
   in band), or 0 (no coverage). Matches glyphfit's BLOCKS convention
   so partial body coverage maps cleanly to discrete block characters.
4. **Visibility fallback removed** — no longer needed once the SV
   model produces clean discrete values.

**Visual results**

| Pattern | Before (CP 6) | After (CP 7) |
|---|---|---|
| Hammer body | `─` at one cell | `▂` + `▔` straddling two cells |
| Spinning Top body | `─` | `▂` + `▀` |
| Marubozu top edge | `▄` | `▄` (unchanged) |
| Marubozu bottom edge | `▀` | `▔` (more accurate — body covers only 25% of bottom cell) |
| True doji body | `─` | `─` (unchanged) |
| Wick partial at top | `▂` | `▂` (unchanged) |
| Wick partial at bottom | `▀` | `▔` (more accurate) |

**Updated `docs/patterns.md`** — silhouettes match new rendering.
Hammer reference now shows `▂` + `▔` body straddling, not `─`.

**Hurdles**

- Tied distances at 0.5 between several CANDLE entries for "boundary"
  SVs caused some bias toward whichever glyph appears first in the
  charset. The order matters: space first (so empty cells stay empty),
  then `█`/`▀`/`▄` (canonical full/half blocks), then `▔` (newly added
  between `▀` and `▄`), then `─` and `│`. Verified by tracing each
  one-bar pattern manually.
- Wicks still use band-overlap (continuous) — they need the smooth
  partial values to match `▂`/`▔` correctly at the wick endpoints.
  Bodies use 3-level quantize. Two functions (`verticalFill` vs
  `verticalWick`) intentionally use different models.

**Test count**: 84 pass (52 unit + 32 visual/invariant). Typecheck clean.

---

## 2026-05-06 · Checkpoint 6 — One-bar pattern catalog + thin-body consistency

**Bug fix — gravestone vs dragonfly labels were swapped**
- Caught while building the pattern catalog. In checkpoint 5 I had:
  - `gravestone doji` test using `O=C=H=101.5` (body at TOP) — that's
    actually a **dragonfly**.
  - `dragonfly doji` test using `O=C=L=99` (body at BOTTOM) — that's
    actually a **gravestone**.
  The geometry was rendering correctly; the labels in the test names
  were inverted. The README summary I sent in checkpoint 5 inherited
  the same wrong vocabulary. Apologies — fixed now with a shared
  reference doc (`docs/patterns.md`) we can both point at.

**Bug fix — alignment-dependent body rendering**
- A 0.55-cell body straddling cells unevenly (e.g. 0.05 in cell A,
  0.5 in cell B) rendered cleanly only on cell B; cell A's tiny
  0.15 sample-band density rounded to space. Same body height in
  a different price position with 50/50 alignment rendered as two
  clean partial cells. Visually inconsistent — same bar shape
  produces different glyph counts depending on where on the y-axis
  it lands.
- Fix: bumped `THIN_BODY_THRESHOLD` from 0.5 → 1.0. Any body shorter
  than one full cell row now renders as a single `─` cell at the
  body-mid row. Predictable, alignment-independent, semantically
  consistent ("if it's a small body, it's a stripe").
- Trade-off: a body just under one cell (0.95) renders as `─` rather
  than `▇`. The alternative was the alignment jitter described
  above, which the user perceived as illogical pattern shapes.

**Added — comprehensive one-bar pattern catalog**
- `tests/visual/one-bar-patterns.visual.test.ts` covers all 13
  patterns the user listed: doji, long-legged doji, gravestone doji,
  dragonfly doji, bullish/bearish marubozu, hammer, hanging man,
  inverted hammer, shooting star, spinning top (bull and bear).
- Each pattern has a snapshot test (locks the silhouette) **plus**
  a geometric-invariant test where applicable (asserts wick cells
  are above/below body cells using cell-stream filtering, not glyph
  inspection — catches the wick-direction bug at the data level).
- 12 visual snapshots + 7 geometric invariants in this file.
- Hammer/Hanging Man and Inverted Hammer/Shooting Star pairs
  documented as identical silhouettes — the only render difference
  is body colour (bull vs bear). Honest about what we can and
  cannot distinguish at this resolution.

**Added — `docs/patterns.md`**
- Living reference for shared vocabulary. Each of the 13 one-bar
  patterns documented with: canonical OHLC, expected silhouette,
  trading-context interpretation. The catalog tests exercise these
  exact OHLC values, so the reference doc and tests stay in sync.

**Added — DESIGN.md §12 — Pattern classification future direction**
- Sketched the future `opentui-tape/patterns` module: pure-function
  classifier returning `PatternMatch[]` (multi-match, with confidence,
  with bullish/bearish/null label). Multi-bar progressive support.
  Plugin registration via the same function signature. PineScript-like
  DSL as a later sugar layer.
- Explicitly **out of scope** for the first classifier release:
  plugin API and DSL. Ship the built-in catalog first; design the
  registration API once two real consumers prove the shape.

**Hurdles**
- Geometric tests initially all failed because I compared
  `op.fg === defaultCandleTheme().wick` — the helper returns a fresh
  RGBA each call, and `===` is reference equality. Fix: capture
  `THEME` at module scope and reuse. (RGBA value equality would be
  a nice utility upstream in `@opentui/core`; noting for later.)
- The doji-shapes.visual.test.ts file from checkpoint 5 is now empty
  (replaced by the catalog). Sandbox blocks `rm`. Manual delete:
  `tests/visual/doji-shapes.visual.test.ts` and
  `tests/visual/__snapshots__/doji-shapes.visual.test.ts.snap`.

**Test count**: 84 pass (52 unit + 32 visual/invariant). Typecheck clean.

---

## 2026-05-06 · Checkpoint 5 — Wick correctness + stale-ink fix + 1-cell gap

**Bug fix — wick inversion (gravestone vs dragonfly)**
- A doji whose body sits at the top or bottom of its range
  (gravestone: close == high; dragonfly: close == low) was rendering
  with the wrong-direction wick. Root cause: the previous
  `MIN_BODY_ROWS = 0.2` clamp pushed the body region 0.1 rows past
  the actual close price, eating wick territory asymmetrically. For a
  gravestone the lower clamp landed *between* close and low, so the
  body bled down into where the upper wick should have been the only
  visible feature.
- Fix: dropped MIN_BODY_ROWS entirely. `candleCells` now classifies
  bars as "thin" (body < 0.5 cell rows) and renders thin bodies as a
  single `─` cell at the body-mid row, leaving wick math untouched.
  Wicks always extend from the actual high/low to the actual body
  edges (`yBodyTR`/`yBodyBR`), so gravestone, dragonfly, hammer,
  shooting-star, and long-legged shapes are all drawn correctly.
- Added 6 new doji-shape snapshot tests
  (`tests/visual/doji-shapes.visual.test.ts`) — gravestone, dragonfly,
  long-legged, flat, hammer-like, shooting-star — to lock the
  geometry against future regressions.

**Bug fix — stale ink on rescale**
- Symptom: when `autoScale` widened the y-axis range (new local high
  or low arrived), wick cells from the previous frame remained on
  screen. Cells the new frame didn't ink were never overwritten.
- Fix: `Candle`, `Sparkline`, `DepthLadder` now call
  `buffer.fillRect(this.x, this.y, this.width, this.height,
  this.theme.bg)` at the top of `renderSelf`. OpenTUI's per-cell
  diff is correct; the bug was that we relied on it to clear cells
  we had no plan to draw. Filling first, then drawing, gives the
  diff the right baseline.
- Added 3 rescale regression tests
  (`tests/visual/rescale.visual.test.ts`) for each of Candle,
  Sparkline, DepthLadder. Each renders frame A, mutates the data
  in place, renders frame B in the same renderer, and asserts the
  result equals a fresh render of B's data. If stale ink leaks the
  test fails.

**Demo polish**
- Added a 1-cell gap between the depth ladder and the candle/volume
  column via `marginLeft: 1` on the DepthLadder. Easier to read when
  bars are tall enough to push right against the book.
- The composite test now mirrors this layout precisely.

**Removed**
- The bizarre asymmetric body-clamp from `candleCells` is gone — the
  logic is now strictly: thin body → `─` at mid-row, thick body →
  proper block. Wick math is independent and unconditionally uses
  actual price extremes.

**Hurdles**
- The `▌` glyph appearing as part of bull bar wicks was confusing
  while diagnosing — turned out the `verticalWick` density of 0.5
  ties exactly between several CANDLE charset entries and the matcher
  picks the first encountered. Adding `─`/`│` to CANDLE in
  checkpoint 4 already smoothed this; the gravestone/dragonfly fix
  here is a separate, more fundamental bug.
- The naming around `priceToRow` is mildly counter-intuitive (higher
  prices → smaller row indices). Added explicit comments tracking
  the variable meanings (`yBodyTR` = body top in row coords = small
  row number = higher price). Wrong intuition here is what allowed
  the inversion bug to live.

**Known issues / future work**
- *Wicks of partial-cell length sometimes round to half-blocks
  (`▀`, `▄`) when a `│` would be more appropriate.* Caused by ties
  in the matcher between symmetric SVs at distance² ≈ 0.5. Could be
  resolved by reordering CANDLE so `│` precedes `▀`/`▄` when ties
  are likely — but reordering will affect proper-block matches too.
  Defer until we have a richer body-vs-wick distinction in the SV.
- *Composite snapshot still uses 12-wide depth + 1-cell gap = 13
  cells reserved on the right.* Test is over a 40-wide buffer so
  candle/spark take 27 cells. Reasonably representative.

**Test count**: 71 pass (51 unit + 17 visual snapshots + 3 rescale).
Typecheck clean.

---

## 2026-05-06 · Checkpoint 4 — Demo alignment fix + parameter cycling + box-drawing in CANDLE

**Bug fix — volume sparkline alignment**
- The sparkline's right edge no longer drifts past the candle's. Layout
  now uses a left-flex column wrapping `Candle` (flex-grow) and
  `Sparkline` (height 4); the depth ladder is a fixed-width sibling at
  the right. Both candle and sparkline therefore inherit the same
  parent width.
- Added a non-snapshot regression test (`composite.visual.test.ts >
  candle and sparkline share their last column`) that asserts
  `lastInkColumn(candleRow) === lastInkColumn(sparkRow)` — strictly
  enforces the alignment, not just the visual look.

**Bug fix — thin doji rendering**
- Hunting the alignment bug surfaced a real charset issue: a doji whose
  body sits entirely inside one cell row (e.g. price 100 on scale
  99..101 with non-integer `priceToRow`) produces ShapeVector
  `[0, 0, 0.6, 0.6, 0, 0]`. CANDLE had no glyph closer than `space`
  (dist² 0.72 vs `▀`/`▄` at 2.02), so the doji rendered as nothing.
- Added `─` (U+2500, sv `[0, 0, 0.5, 0.5, 0, 0]`) and `│` (U+2502,
  sv `[0.5, 0.5, 0.5, 0.5, 0.5, 0.5]`) to the CANDLE charset.
  Doji bars now render as `─` (exact match), and thin centered wicks
  resolve to `│` instead of the old block-style approximation.
- Box-drawing codepoints aren't in glyphfit's BLOCKS; SVs declared
  inline using glyphfit's existing 0/0.5/1 quantization (same pattern
  as the DEPTH left-eighths from checkpoint 3).
- Updated visual snapshots; the "sub-cell wick precision" test now
  shows `│` glyphs instead of `▀▀` block approximations — a clear
  visual upgrade for free.

**Added — parameter cycling in the demo (glyphfit-style)**
- Title bar (`TextRenderable`) at the top showing current options.
- Help bar at the bottom listing hotkeys.
- Hotkeys:
  - `t` — cycle theme (default → bloomberg → phosphor)
  - `i` — cycle bar interval (250 / 500 / 1000 ms)
  - `r` — reset price walk + clear panels
  - `+` / `-` — adjust depth ladder maxSize (auto by default)
  - `q` — quit
- Three theme bundles defined inline in the demo:
  `default` (green/red on black), `bloomberg` (orange/grey),
  `phosphor` (monochrome green CRT).
- Each bundle covers candle + spark + depth + title/help colours so
  the look swaps consistently across panels.

**Added — `setTheme` / `setBarInterval` methods on Renderables**
- `Candle.setTheme(partial)`, `Sparkline.setTheme(partial)`,
  `DepthLadder.setTheme(partial)` — partial overlay merge, request
  redraw.
- `Candle.setBarInterval(ms)` — change bar bucket size at runtime
  for the `i` hotkey.
- All immutable from outside; current state held privately in the
  Renderable.

**Hurdles**
- The `noUncheckedIndexedAccess` strict flag turned the
  `INTERVALS_MS[idx]` accesses into `number | undefined`, requiring
  `!` non-null assertions where the index is known-valid. Acceptable
  trade-off for the safety guarantee.
- Cleanup: an empty `tests/visual/_debug.ts` is left over from
  diagnosing the alignment bug. Sandbox blocks `rm`. Manual delete
  when convenient — the file is harmless (Bun's `*.test.ts` pattern
  ignores it).

**Test count**: 62 pass (51 unit + 11 visual snapshots). Typecheck clean.

---

## 2026-05-06 · Checkpoint 3 — Phase 2: DepthLadder + DEPTH charset

**Added**
- `DEPTH` charset (`src/charsets/index.ts`) — left-eighth blocks
  `▏▎▍▌▋▊▉█` with shape data declared inline. Glyphfit's BLOCKS does not
  ship the left-eighth series, so the SVs for U+2589, U+258A, U+258B,
  U+258D, U+258E, U+258F are derived locally using glyphfit's existing
  3-level (in/on/out) boundary quantization. `▌` and `█` resolve through
  glyphfit's BLOCKS as before. Charset orders canonical shapes first so
  matcher ties pick the most recognisable codepoint.
- `horizontalBarCells(length, row, rect, fg, bg)` — builds N full blocks
  + an optional fractional trailing cell using `horizontalFill`. Inner
  primitive for any horizontal-bar visualisation (depth, volume profile,
  IV gauges).
- `depthLadderCells(levels, maxSize, rect, theme)` — stacks horizontal
  bars one per row, bid/ask coloured. Auto-scales to the largest level.
  Skips zero-size, NaN, or `maxSize <= 0` inputs.
- `DepthLadder` Renderable with `setLevels` + `setMaxSize` streaming
  methods.
- `defaultDepthTheme()` — bid green / ask red, matching candle bull/bear
  hues so a candle + ladder layout reads as one system.
- 9 new unit tests for `horizontalBarCells` + `depthLadderCells`.
- 3 new visual snapshots for `DepthLadder`.
- New composite visual snapshot mirroring the demo's full layout
  (candle + depth + sparkline under flexbox). One catch-all regression
  net for the demo before any manual run.

**Demo updated**
- Layout now: top row (Candle flex-grow + DepthLadder fixed 18 wide) /
  bottom (Sparkline). Depth ladder updates on every tick from a
  synthetic 5-level book around the current mid (random-walk sizes
  bounded `[1, 50]`).

**Changed**
- `src/index.ts` re-exports the new symbols.
- README test count updated.

**Hurdles**
- One typo'd path during a `Write` call created an accidental nested
  directory `opentui-tape/github.com/aestheta/opentui-tape/...`. The
  sandbox blocked `rm -rf` on the harness side. **Manual cleanup
  needed**: `rm -rf /Users/dk/Developer/+ghq/github.com/aestheta/github.com`
  — that whole subtree contains nothing real.
- Considered upstreaming left-eighth shape data to glyphfit. Decided
  against for this checkpoint: adding entries to BLOCKS would shift
  matcher results for some queries, breaking glyphfit's snapshot tests.
  A clean upstream path would be a new `BLOCKS_BAR` export there
  (additive, no behaviour change). Worth doing once we have a second
  consumer of the charset.

**Known limitations / future ideas**
- *Bid bars grow left-to-right* (same direction as asks). Not yet the
  classical split-mirror layout where bids grow right-to-left from a
  centre axis. Add when we build `OrderBook` (combines two ladders +
  trade tape). Mirror requires either (a) right-eighth shape data
  (Unicode only has `▕` and `▐`, much sparser than left-eighths) or
  (b) reversed cell placement using the same left-eighth charset.
  Plan: option (b) when the time comes.
- *No price labels yet* — DepthLadder shows bars only. Labels need
  `Text` overlays inside the same Box, which is straightforward but
  out of scope for cell-math primitives. Add at OrderBook stage.

**Test count**: 61 pass (50 unit + 11 visual snapshots). Typecheck clean.

---

## 2026-05-06 · Checkpoint 2 — Demo polish + visual tests + aestheta scaffold

**Added**
- `tests/visual/` — visual snapshot tests using `@opentui/core/testing`'s
  `createTestRenderer` + `captureCharFrame`. 7 snapshots across Candle and
  Sparkline. Catches geometry regressions before each demo run.
- `tests/visual/helpers.ts` — `renderToFrame(width, height, attach)` helper
  that boots a test renderer, runs one frame, and returns the char grid.
- Demo (`demos/desk.ts`):
  - `q` hotkey for graceful exit (clears the tick interval, calls
    `renderer.destroy()`, then `process.exit(0)`).
  - Volume sparkline now advances **one column per bar interval** (250 ms)
    rather than per tick (50 ms). Uses a small in-demo aggregator that
    accumulates `tick.size` and flushes on bar-roll. This keeps the
    sparkline columns aligned with the candle columns vertically.
  - Synthetic ticks now carry a `size` so the volume series isn't flat.
- `opentui-aestheta/` monorepo scaffold (workspaces config, README,
  packages/apps/registry directories). No published packages yet — the
  shadcn-style copy-and-own workflow is the long-term goal. `Shimmer` and
  `Drawer` will live here when implemented.

**Changed**
- `SPARK` charset reordered so canonical shapes win matcher ties. At 2×3
  sample resolution several eighth-blocks collapse to identical
  ShapeVectors (`▇ ≡ █`, `▅ ≡ ▄`, `▁ ≡ space`). Previous order made the
  matcher prefer `▇` for fully-covered cells; now `█` wins. Visible in
  the new sparkline snapshots: ascending ramp now resolves as `▂▄▆█`
  rather than `▂▃▆▇`.
- `DESIGN.md` — explicitly moved Shimmer/Drawer to opentui-aestheta in
  Phase 4, removed the open-question about shimmer/sticky interaction
  (no longer in scope here).

**Hurdles**
- Bun's first attempt at running the visual tests recursed into sibling
  projects (`opentui-glyphfit/tests/...`) and hit `EMFILE`. Cause was
  running from the parent directory; resolved by `cd`-ing into the
  package root explicitly. Worth knowing for future test setup —
  Bun's discovery is CWD-rooted.
- `createTestRenderer` is exported from `@opentui/core/testing`, **not**
  the main package entry. The error message ("Export named
  'createTestRenderer' not found") points at the right line but the
  module name is misleading.

**Known limitations / future ideas**
- *Wick rendering at 2×3 sample resolution.* A pure vertical wick has
  ShapeVector `[0.5, 0.5, 0.5, 0.5, 0.5, 0.5]` — symmetric, mid-density
  everywhere. Several characters tie at distance ≈ 1.0 (▀, ▄, ▌, ▐,
  quadrants). Today wicks render as block-style bars rather than thin
  lines. Adding `│` (U+2502) to the CANDLE charset would fix this but
  requires shape data not in glyphfit's BLOCKS today. Workaround:
  visually acceptable for the asciichart aesthetic; revisit when we
  add the AXIS charset (Phase 4) which will introduce box-drawing
  shape data anyway.
- *Eighth-block collisions.* Documented in the SPARK comment block. At
  2×3 resolution the lower-eighth charset has 5 distinct ShapeVectors,
  not 8. Glyphfit could resolve this by going to 2×4 or 3×4 sampling,
  but that's a bigger change scoped out of tape.
- *Demo could show a price/volume composite later* once we have axes
  and labels (Phase 4). For now both panels are floating in their own
  Box children.

**Test count**: 45 pass (38 unit + 7 visual snapshots). Typecheck clean.

---

## 2026-05-06 · Checkpoint 1 — Phase 1 foundations

Initial release. See CHANGELOG for the full inventory.
- DESIGN.md, package skeleton, types, errors.
- `drawShapeCells` (uses glyphfit's public `compileCharset` /
  `findBestCharIn` — no glyphfit changes required for v0.1).
- CANDLE and SPARK charsets via `buildCharset`.
- Cell-math: `verticalFill`, `horizontalFill`, `verticalWick`,
  `candleCells`, `sparkCells`, `priceToRow`, `autoScale`.
- Renderables: `Candle`, `Sparkline` with `onTick`/`push` streaming.
- 38 unit tests across 4 files.
- Smoke demo at `demos/desk.ts`.
