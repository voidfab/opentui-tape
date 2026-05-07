import type { Charset, CompiledCharset } from "opentui-glyphfit"
import { compileCharset, findBestCharIn } from "opentui-glyphfit"
import type { CellOp } from "./types.ts"

/**
 * The minimal buffer interface this library needs.
 *
 * Compatible with `@opentui/core`'s `OptimizedBuffer` and any test double
 * that exposes the same `drawChar` signature. Width/height aren't required
 * here because cell-math callers compute absolute coordinates.
 */
export interface DrawTarget {
  drawChar(
    char: number,
    x: number,
    y: number,
    fg: import("@opentui/core").RGBA,
    bg: import("@opentui/core").RGBA,
    attributes?: number,
  ): void
}

/**
 * Draw a stream of `CellOp`s into a buffer using `charset` for shape
 * matching.
 *
 * For each op, the ShapeVector is matched against the compiled charset and
 * the best codepoint is drawn at `(op.x, op.y)` with the op's fg/bg.
 *
 * This is the direct-shape equivalent of `drawGlyphFit`: it skips the
 * intensity-field sampling phase because the caller already knows the
 * sub-cell coverage geometry. Roughly 70% cheaper per cell than the
 * sampling path.
 *
 * Compiled charsets are cached per Charset reference inside glyphfit
 * (WeakMap), so repeated calls with the same charset reuse the same
 * typed-array form.
 */
export function drawShapeCells(
  target: DrawTarget,
  ops: Iterable<CellOp>,
  charset: Charset,
): void {
  const compiled: CompiledCharset = compileCharset(charset)
  for (const op of ops) {
    let cp: number | undefined = op.cp
    if (cp === undefined) {
      const idx = findBestCharIn(op.sv, compiled)
      cp = compiled.codepoints[idx]
    }
    if (cp === undefined) continue
    target.drawChar(cp, op.x, op.y, op.fg, op.bg)
  }
}
