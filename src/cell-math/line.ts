import type { CellOp, Rect, Scale, SparkTheme } from "../types.ts"
import { InvalidRectError } from "../errors.ts"
import { priceToRow, validateScale } from "./scale.ts"

const FULL: CellOp["sv"] = [1, 1, 1, 1, 1, 1]

export function* lineCells(
  series: ReadonlyArray<number>,
  scale: Scale,
  rect: Rect,
  theme: SparkTheme,
): Generator<CellOp, void, undefined> {
  validateScale(scale)
  if (rect.width <= 0 || rect.height <= 0)
    throw new InvalidRectError(`rect dims must be positive, got ${rect.width}x${rect.height}`)

  const visible = Math.min(series.length, rect.width)
  if (visible <= 0) return

  const dots = new Uint8Array(rect.width * rect.height)
  const start = series.length - visible
  let prev: Point | null = null

  for (let i = 0; i < visible; i++) {
    const value = series[start + i]
    if (value === undefined || !Number.isFinite(value)) {
      prev = null
      continue
    }

    const cellX = rect.width - visible + i
    const x = Math.min(rect.width * 2 - 1, Math.max(0, cellX * 2 + 1))
    const row = priceToRow(value, scale, rect.height)
    const y = Math.min(rect.height * 4 - 1, Math.max(0, Math.round(row * 4)))
    const point = { x, y }
    if (prev !== null) drawSubLine(dots, rect.width, rect.height, prev, point)
    else setDot(dots, rect.width, rect.height, x, y)
    prev = point
  }

  const scratch: CellOp = {
    x: 0,
    y: 0,
    sv: FULL,
    fg: theme.fg,
    bg: theme.bg,
  }

  for (let cellY = 0; cellY < rect.height; cellY++) {
    for (let cellX = 0; cellX < rect.width; cellX++) {
      const mask = dots[cellY * rect.width + cellX]!
      if (mask === 0) continue
      scratch.x = rect.x + cellX
      scratch.y = rect.y + cellY
      scratch.cp = 0x2800 + mask
      scratch.fg = theme.fg
      scratch.bg = theme.bg
      yield scratch
    }
  }
}

interface Point {
  readonly x: number
  readonly y: number
}

function drawSubLine(dots: Uint8Array, width: number, height: number, a: Point, b: Point): void {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = Math.round(a.x * (1 - t) + b.x * t)
    const y = Math.round(a.y * (1 - t) + b.y * t)
    setDot(dots, width, height, x, y)
  }
}

function setDot(dots: Uint8Array, width: number, height: number, x: number, y: number): void {
  if (x < 0 || y < 0 || x >= width * 2 || y >= height * 4) return
  const cellX = Math.floor(x / 2)
  const cellY = Math.floor(y / 4)
  dots[cellY * width + cellX]! |= brailleMask(x % 2, y % 4)
}

function brailleMask(x: number, y: number): number {
  if (x === 0) {
    switch (y) {
      case 0: return 0x01
      case 1: return 0x02
      case 2: return 0x04
      case 3: return 0x40
    }
  }
  switch (y) {
    case 0: return 0x08
    case 1: return 0x10
    case 2: return 0x20
    case 3: return 0x80
  }
  return 0
}
