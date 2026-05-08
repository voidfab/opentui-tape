/**
 * Frame capture and PNG rasterization.
 *
 * Captures the current state of an OpenTUI buffer (chars + per-cell fg/bg
 * colors) and rasterizes it to a PNG. Each cell is rendered as a
 * cellWidth × cellHeight rectangle of pixels:
 *
 *   - Block characters (`█`, `▀`, `▄`, eighth-blocks, quadrants, etc.)
 *     rasterize analytically from their geometric definitions.
 *   - Box-drawing line characters (`─`, `│`) render as 2-pixel-wide
 *     centered stripes.
 *   - Unsupported codepoints (text glyphs in the title/help bar) render
 *     as their bg colour only — no text rendering. This is intentional:
 *     the chart area uses block characters exclusively, and a font
 *     dependency would be heavy for a screenshot utility. Basic ASCII text
 *     uses a tiny built-in 5×7 bitmap font so saved review images keep their
 *     labels and controls.
 *
 * Used by the demo's `s` hotkey to save reviewable images.
 */

import type { OptimizedBuffer, RGBA } from "@opentui/core"
import { PNG } from "pngjs"

export interface CapturedCell {
  readonly char: number
  readonly fg: RGBA
  readonly bg: RGBA
}

export interface CapturedFrame {
  readonly width: number
  readonly height: number
  /** Row-major flat array, length `width * height`. */
  readonly cells: ReadonlyArray<CapturedCell>
}

/** Capture the current visible state of an OpenTUI buffer. */
export function captureFrame(buffer: OptimizedBuffer): CapturedFrame {
  const width = buffer.width
  const height = buffer.height
  const cells: CapturedCell[] = new Array(width * height)
  const lines = buffer.getSpanLines()

  for (let y = 0; y < height; y++) {
    const line = lines[y]
    let cx = 0
    if (line) {
      for (const span of line.spans) {
        for (const codepoint of stringCodepoints(span.text)) {
          if (cx >= width) break
          cells[y * width + cx] = {
            char: codepoint,
            fg: span.fg,
            bg: span.bg,
          }
          cx++
        }
      }
    }
    while (cx < width) {
      cells[y * width + cx] = EMPTY_CELL
      cx++
    }
  }
  return { width, height, cells }
}

const EMPTY_CELL: CapturedCell = {
  char: 0x20,
  fg: { r: 0, g: 0, b: 0, a: 1 } as RGBA,
  bg: { r: 0, g: 0, b: 0, a: 1 } as RGBA,
}

function* stringCodepoints(s: string): Iterable<number> {
  for (const c of s) {
    yield c.codePointAt(0) ?? 0x20
  }
}

export interface RenderToPngOptions {
  /** Pixels per cell column. Default 8. */
  cellWidth?: number
  /** Pixels per cell row. Default 16. */
  cellHeight?: number
}

/**
 * Render a CapturedFrame to a PNG byte buffer.
 *
 * Cell width 8 × height 16 gives a 1600×... image for a 200-wide chart —
 * crisp at typical screen scaling and small enough to share. Bump up for
 * a higher-resolution wallpaper-quality output.
 */
export function renderFrameToPng(
  frame: CapturedFrame,
  opts: RenderToPngOptions = {},
): Buffer {
  const cw = opts.cellWidth ?? 8
  const ch = opts.cellHeight ?? 16
  const imgW = frame.width * cw
  const imgH = frame.height * ch

  const png = new PNG({ width: imgW, height: imgH })
  const out = png.data

  for (let cy = 0; cy < frame.height; cy++) {
    for (let cx = 0; cx < frame.width; cx++) {
      const cell = frame.cells[cy * frame.width + cx]!
      rasterCell(out, imgW, cx * cw, cy * ch, cw, ch, cell.char, cell.fg, cell.bg)
    }
  }

  return PNG.sync.write(png)
}

/**
 * Rasterize one cell into `out` at pixel offset `(ox, oy)`.
 *
 * Pixel-level glyph mask for known block / box-drawing codepoints, falling
 * back to bg-only fill for unrecognised chars (text glyphs in the
 * title/help bar). Mask is computed inline per pixel — fast enough at
 * typical chart sizes; not optimised for very large outputs.
 */
function rasterCell(
  out: Uint8Array,
  imgW: number,
  ox: number, oy: number,
  cw: number, ch: number,
  cp: number,
  fg: RGBA, bg: RGBA,
): void {
  const fgR = (fg.r * 255) | 0, fgG = (fg.g * 255) | 0, fgB = (fg.b * 255) | 0
  const bgR = (bg.r * 255) | 0, bgG = (bg.g * 255) | 0, bgB = (bg.b * 255) | 0

  for (let py = 0; py < ch; py++) {
    for (let px = 0; px < cw; px++) {
      const fx = px / cw
      const fy = py / ch
      const isFg = isFgPixel(cp, fx, fy, px, py, cw, ch)
      const idx = ((oy + py) * imgW + (ox + px)) * 4
      out[idx] = isFg ? fgR : bgR
      out[idx + 1] = isFg ? fgG : bgG
      out[idx + 2] = isFg ? fgB : bgB
      out[idx + 3] = 255
    }
  }
}

/**
 * Determine if pixel `(fx, fy)` is foreground for codepoint `cp`.
 * `fx`/`fy` in [0, 1); `px`/`py` are integer pixel offsets within the cell;
 * `cw`/`ch` are cell pixel dimensions.
 *
 * Covers the glyph vocabulary used by tape's renderables (CANDLE, SPARK,
 * DEPTH charsets) plus space. Unrecognised codepoints render as bg.
 */
function isFgPixel(
  cp: number,
  fx: number, fy: number,
  px: number, py: number,
  cw: number, ch: number,
): boolean {
  switch (cp) {
    case 0x20:   return false                                   // space
    case 0x2588: return true                                    // █  full
    case 0x2580: return fy < 0.5                                // ▀  upper half
    case 0x2584: return fy >= 0.5                               // ▄  lower half
    case 0x258c: return fx < 0.5                                // ▌  left half
    case 0x2590: return fx >= 0.5                               // ▐  right half

    // Box drawing — render as 2-pixel-wide stripes centered in the cell.
    case 0x2500: {                                              // ─  horizontal
      const lo = Math.floor((ch - 2) / 2)
      return py >= lo && py < lo + 2
    }
    case 0x2502: {                                              // │  vertical
      const lo = Math.floor((cw - 2) / 2)
      return px >= lo && px < lo + 2
    }

    // Lower eighth-blocks
    case 0x2581: return fy >= 7 / 8                              // ▁
    case 0x2582: return fy >= 6 / 8                              // ▂
    case 0x2583: return fy >= 5 / 8                              // ▃
    case 0x2585: return fy >= 3 / 8                              // ▅
    case 0x2586: return fy >= 2 / 8                              // ▆
    case 0x2587: return fy >= 1 / 8                              // ▇

    // Left eighth-blocks
    case 0x258f: return fx < 1 / 8                               // ▏
    case 0x258e: return fx < 2 / 8                               // ▎
    case 0x258d: return fx < 3 / 8                               // ▍
    case 0x258b: return fx < 5 / 8                               // ▋
    case 0x258a: return fx < 6 / 8                               // ▊
    case 0x2589: return fx < 7 / 8                               // ▉

    // Quadrant blocks
    case 0x2596: return fx < 0.5 && fy >= 0.5                    // ▖ LL
    case 0x2597: return fx >= 0.5 && fy >= 0.5                   // ▗ LR
    case 0x2598: return fx < 0.5 && fy < 0.5                     // ▘ UL
    case 0x259d: return fx >= 0.5 && fy < 0.5                    // ▝ UR
    case 0x259a: return (fx < 0.5 && fy < 0.5) ||
                       (fx >= 0.5 && fy >= 0.5)                  // ▚ UL+LR
    case 0x259e: return (fx >= 0.5 && fy < 0.5) ||
                       (fx < 0.5 && fy >= 0.5)                   // ▞ UR+LL
    case 0x2599: return !(fx >= 0.5 && fy < 0.5)                 // ▙ all but UR
    case 0x259b: return !(fx >= 0.5 && fy >= 0.5)                // ▛ all but LR
    case 0x259c: return !(fx < 0.5 && fy >= 0.5)                 // ▜ all but LL
    case 0x259f: return !(fx < 0.5 && fy < 0.5)                  // ▟ all but UL

    // Shade characters (rare, but supported)
    case 0x2591: return ((px + py) & 3) === 0                    // ░ light shade
    case 0x2592: return ((px + py) & 1) === 0                    // ▒ medium shade
    case 0x2593: return ((px + py) & 3) !== 0                    // ▓ dark shade

    default: return isTextGlyphPixel(cp, px, py, cw, ch)
  }
}

function isTextGlyphPixel(cp: number, px: number, py: number, cw: number, ch: number): boolean {
  const glyph = textGlyph(cp)
  if (glyph === undefined) return false
  const glyphW = Math.max(5, Math.floor(cw * 0.72))
  const glyphH = Math.max(7, Math.floor(ch * 0.72))
  const x0 = Math.floor((cw - glyphW) / 2)
  const y0 = Math.floor((ch - glyphH) / 2)
  if (px < x0 || py < y0 || px >= x0 + glyphW || py >= y0 + glyphH) return false
  const gx = Math.floor(((px - x0) * 5) / glyphW)
  const gy = Math.floor(((py - y0) * 7) / glyphH)
  return glyph[gy]?.charAt(gx) === "1"
}

function textGlyph(cp: number): readonly string[] | undefined {
  if (cp >= 0x61 && cp <= 0x7a) cp -= 0x20
  if (cp === 0x00b7) return TEXT_GLYPHS["·"]
  return TEXT_GLYPHS[String.fromCodePoint(cp)]
}

const TEXT_GLYPHS: Readonly<Record<string, readonly string[]>> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10011", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "_": ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "\\": ["10000", "01000", "01000", "00100", "00010", "00010", "00001"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "[": ["01110", "01000", "01000", "01000", "01000", "01000", "01110"],
  "]": ["01110", "00010", "00010", "00010", "00010", "00010", "01110"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "\"": ["01010", "01010", "01010", "00000", "00000", "00000", "00000"],
  "·": ["00000", "00000", "00000", "01100", "01100", "00000", "00000"],
}
