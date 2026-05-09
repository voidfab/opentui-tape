# ctx.graphics notes for higher-fidelity IV surfaces

This note captures the parts of `/Users/dk/Developer/+ghq/github.com/aestheta/ctx.graphics`
that are worth adopting for `opentui-tape`'s IV surface renderer.

The short version: ctx.graphics is not a charting library. It is a compact C
vector/raster engine with a terminal backend. The valuable pattern is its
pipeline:

1. Draw into a high-resolution RGBA framebuffer.
2. Downsample that framebuffer into terminal cells.
3. Preserve sub-cell structure with Unicode block / sextant / Braille glyphs.
4. Preserve colour with 24-bit foreground and background ANSI values.

That is the missing bridge between a real projected IV surface and a terminal
component. We should adopt the architecture, not vendor the library wholesale.

## Source references

- `ctx.graphics/bin/ctx-convert.c`
  - `ctx_utf8_output_buf()` converts RGBA8 pixels into quarter block or Braille
    terminal output.
  - It uses 24-bit ANSI foreground/background colours and chooses glyph bits by
    comparing each subpixel to representative colours.
  - The converter also maps terminal cell geometry into virtual pixel geometry:
    quarter mode is roughly 2x2 pixels per cell, Braille is 2x4.

- `ctx.graphics/src/backend-term.c`
  - `ctx_term_output_buf_quarter()`, `ctx_term_output_buf_sextant()`, and
    `ctx_term_output_buf_braille()` are the more production-shaped versions of
    the converter.
  - `ctx_term_find_color_pair()` clusters each cell into two colours before
    selecting the glyph pattern.
  - `ctx_new_term()` picks the per-cell virtual resolution from the selected
    terminal mode.

- `ctx.graphics/docs/protocol/index.html`
  - Documents the ctx vector protocol and terminal escape mode. This is useful
    background, but we should avoid requiring ctx-aware terminals.

- `ctx.graphics/bin/plot.sh`
  - Shows a small coordinate DSL using terminal-cell relative coordinates.
    The idea is worth copying as an internal viewport transform, but not as a
    shell protocol.

## Why our current IV raster still disappoints

The current `ivolSurfaceRasterPixels()` path already renders a projected surface
into RGBA pixels, but `IvolSurfaceChart` sends those pixels through
`drawSuperSampleBuffer()`. That produces colour, but it does not give us direct
control over the terminal-cell representation. Character snapshots collapse into
large block-like areas, and the visible terminal output can feel chunky because
the renderer has no domain-aware terminal glyph pass.

The surface needs an explicit terminal-cell encoder:

```
Option quotes
  -> buildIvolSurface()
  -> ivolSurfaceRasterPixels()   // projected RGBA surface
  -> rgbaToTerminalCells()       // block/sextant/braille + fg/bg
  -> buffer.drawText()           // OpenTUI cell buffer
```

This keeps the mathematically useful part of the renderer in pixels while still
making the terminal output deliberate, testable, and portable.

## Target architecture

### 1. Reusable raster cell encoder

Add a pure helper that converts RGBA pixels to cells:

```ts
type TerminalRasterMode = "block" | "quarter" | "sextant" | "braille"

interface TerminalRasterCell {
  x: number
  y: number
  char: string
  fg: RGBA
  bg: RGBA
}

function rgbaToTerminalCells(
  pixels: Uint8Array,
  width: number,
  height: number,
  options?: {
    mode?: TerminalRasterMode
    background?: RGBA
    originX?: number
    originY?: number
  },
): TerminalRasterCell[]
```

Mode mapping:

| Mode | Virtual pixels per cell | Main use |
|---|---:|---|
| `block` | 1x1 | Stable fallback, char snapshots, minimal terminals |
| `quarter` | 2x2 | Filled surfaces with smooth-ish silhouette |
| `sextant` | 2x3 | Better vertical resolution when terminal supports Symbols for Legacy Computing |
| `braille` | 2x4 | Dense lines/mesh/detail, best for wireframes and sparse surfaces |

`block` should use `█` with foreground colour and chart background. The other
modes should use a foreground/background colour pair plus subcell bitmask.

### 2. Per-cell colour pair selection

Use a simple two-cluster strategy inspired by ctx:

1. Start with the darkest and brightest meaningful pixels in the cell.
2. Assign each subpixel to the closest colour by squared RGB distance.
3. Recompute the two centroids once.
4. Make the darker centroid the background unless the whole cell is effectively
   filled.
5. Build the glyph bitmask from the subpixel-to-centroid assignment.

This preserves sloped edges and grid detail much better than averaging the whole
cell down to one colour.

### 3. IV renderer integration

`IvolSurfaceChart` should gain a renderer mode option distinct from the market
view mode:

```ts
type IvolRasterTerminalMode = "block" | "quarter" | "sextant" | "braille"
```

Initial default should be `quarter` because it gives smoother filled surfaces
without relying on less common sextant glyph support. The demo can then expose
future hotkeys to cycle cell encoders independently of surface camera.

### 4. Pixel density from terminal mode

Do not hardcode `pixelWidth = cols * 2` and `pixelHeight = rows * 4` for every
mode. Derive pixel density from the selected cell encoder:

```ts
block:   cols * 1, rows * 1
quarter: cols * 2, rows * 2
sextant: cols * 2, rows * 3
braille: cols * 2, rows * 4
```

Then make `ivolSurfaceRasterPixels()` render into that virtual raster. This is
one of the big lessons from ctx: terminal geometry is part of the rasterizer
contract, not an afterthought.

### 5. Keep native image paths available

OpenTUI's `drawSuperSampleBuffer()` remains useful for PNG captures and any
terminal/runtime that can display true image-like supersampled buffers well.
The new encoder should be an additional portable path, not a deletion of the
pixel renderer.

### 6. Visual testing

Add tests at two layers:

- Unit tests for `rgbaToTerminalCells()`:
  - quarter bitmask selection
  - Braille bitmask selection
  - foreground/background colour separation
  - transparent/background-only cell collapse

- Visual / PNG tests for `IvolSurfaceChart`:
  - raster chart uses nontrivial Unicode glyphs, not only `█`
  - PNG review contains readable text and enough colour diversity
  - camera presets still change the rendered output

## Checkpoint plan

### CP116: Document and extract the raster-cell encoder

- Add this note.
- Add `src/cell-math/terminal-raster.ts`.
- Export `rgbaToTerminalCells()` and `terminalRasterCellSize()`.
- Add focused unit tests.

### CP117: Use encoded terminal cells for IV raster mode

- Add `rasterCellMode` to `IvolSurfaceChartOptions`.
- Default IV raster rendering to `quarter`.
- Preserve `drawSuperSampleBuffer()` behind an explicit `native` or fallback path
  if needed.
- Update snapshots.

### CP118: Demo controls and review presets

- Add an IV demo hotkey for cell encoder mode.
- Include encoder mode in title, legend, screenshot filename, and screenshot
  manifest.
- Add parser support for `--raster-cell=quarter|sextant|braille|block`.

### CP119: Surface readability polish

- Tune raster camera defaults once the terminal-cell encoder is in place.
- Keep labels outside the densest surface region where possible.
- Add a lightweight mesh or contour overlay only if it improves readability.

### CP120: Decide generic package boundary

- If `terminal-raster.ts` stays finance-agnostic and proves useful for other
  renderers, move it to `opentui-glyphfit`.
- Until then, keep it in tape so IV-surface iteration remains fast.

## Risks and guardrails

- Sextant glyphs are visually excellent but not universally supported. Quarter
  blocks should remain the default.
- Braille is dense and widely supported, but can look like point-cloud texture
  on filled surfaces. It may be better as a wireframe/mesh mode than the default.
- Two-colour clustering can make smooth gradients noisier. Keep `block` and
  `native` paths available for comparison.
- Do not depend on ctx terminal escape mode. OpenTUI should remain the only
  runtime dependency for demos.

