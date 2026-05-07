import type { RGBA } from "@opentui/core"
import type { CellOp, Rect } from "../types.ts"
import { InvalidRectError } from "../errors.ts"

export interface HeatmapTheme {
  /** Colour ramp sampled from low to high. Must contain at least one colour. */
  readonly palette: ReadonlyArray<RGBA>
  /** Background used for empty / non-finite cells. */
  readonly bg: RGBA
}

export interface HeatmapCellsOptions {
  /** Explicit lower bound. If omitted, derived from finite visible values. */
  readonly min?: number
  /** Explicit upper bound. If omitted, derived from finite visible values. */
  readonly max?: number
}

const HEAT_CHARS = ["░", "▒", "▓", "█"] as const
const FULL: CellOp["sv"] = [1, 1, 1, 1, 1, 1]

/**
 * Yield CellOps for a palette-driven heatmap.
 *
 * `values` is a flat row-major grid of `gridWidth × gridHeight` numbers.
 * The grid is fitted into `rect` by nearest-neighbour sampling so callers
 * can render small matrices into larger terminal areas, or downsample
 * larger surfaces into compact panes. Non-finite / missing values yield
 * nothing; the renderable's background fill shows through.
 */
export function* heatmapCells(
  values: ReadonlyArray<number>,
  gridWidth: number,
  gridHeight: number,
  rect: Rect,
  theme: HeatmapTheme,
  opts: HeatmapCellsOptions = {},
): Generator<CellOp, void, undefined> {
  if (rect.width <= 0 || rect.height <= 0)
    throw new InvalidRectError(`rect dims must be positive, got ${rect.width}x${rect.height}`)
  if (gridWidth <= 0 || gridHeight <= 0 || values.length === 0) return

  const palette = theme.palette.length > 0 ? theme.palette : [theme.bg]
  const bounds = resolveBounds(values, gridWidth, gridHeight, opts)
  if (bounds === null) return
  const [min, max] = bounds

  const scratch: CellOp = {
    x: 0, y: 0,
    sv: FULL,
    fg: palette[0]!,
    bg: theme.bg,
    cp: HEAT_CHARS[0]!.codePointAt(0)!,
  }

  for (let y = 0; y < rect.height; y++) {
    const srcY = Math.min(gridHeight - 1, Math.floor((y * gridHeight) / rect.height))
    for (let x = 0; x < rect.width; x++) {
      const srcX = Math.min(gridWidth - 1, Math.floor((x * gridWidth) / rect.width))
      const value = values[srcY * gridWidth + srcX]
      if (value === undefined || !Number.isFinite(value)) continue

      const n = normalize(value, min, max)
      scratch.x = rect.x + x
      scratch.y = rect.y + y
      scratch.fg = palette[paletteIndex(n, palette.length)]!
      scratch.cp = HEAT_CHARS[paletteIndex(n, HEAT_CHARS.length)]!.codePointAt(0)!
      yield scratch
    }
  }
}

function resolveBounds(
  values: ReadonlyArray<number>,
  gridWidth: number,
  gridHeight: number,
  opts: HeatmapCellsOptions,
): [number, number] | null {
  if (
    opts.min !== undefined && opts.max !== undefined &&
    Number.isFinite(opts.min) && Number.isFinite(opts.max) &&
    opts.max > opts.min
  ) {
    return [opts.min, opts.max]
  }

  let min = Infinity
  let max = -Infinity
  const n = Math.min(values.length, gridWidth * gridHeight)
  for (let i = 0; i < n; i++) {
    const v = values[i]!
    if (!Number.isFinite(v)) continue
    if (v < min) min = v
    if (v > max) max = v
  }
  if (min === Infinity) return null
  return [min, max]
}

function normalize(value: number, min: number, max: number): number {
  if (!(max > min)) return 0.5
  return Math.min(1, Math.max(0, (value - min) / (max - min)))
}

function paletteIndex(n: number, length: number): number {
  if (length <= 1) return 0
  return Math.min(length - 1, Math.max(0, Math.round(n * (length - 1))))
}
