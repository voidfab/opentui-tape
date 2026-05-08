import { RGBA } from "@opentui/core"

export interface RgbStop {
  readonly offset: number
  readonly r: number
  readonly g: number
  readonly b: number
}

export const IV_SURFACE_STOPS: readonly RgbStop[] = [
  { offset: 0.00, r: 48,  g: 24,  b: 168 },
  { offset: 0.18, r: 32,  g: 84,  b: 214 },
  { offset: 0.38, r: 89,  g: 196, b: 222 },
  { offset: 0.58, r: 186, g: 244, b: 181 },
  { offset: 0.76, r: 253, g: 216, b: 83  },
  { offset: 0.90, r: 244, g: 129, b: 79  },
  { offset: 1.00, r: 242, g: 54,  b: 69  },
]

export function rgbaGradient(stops: ReadonlyArray<RgbStop>, steps = 96): RGBA[] {
  const ordered = [...stops]
    .filter(stop => Number.isFinite(stop.offset))
    .sort((a, b) => a.offset - b.offset)
  if (ordered.length === 0) return []

  const count = Math.max(1, Math.floor(steps))
  const out: RGBA[] = []
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1)
    const [a, b] = enclosingStops(ordered, t)
    const span = b.offset - a.offset
    const local = span <= 0 ? 0 : (t - a.offset) / span
    out.push(RGBA.fromValues(
      lerpByte(a.r, b.r, local) / 255,
      lerpByte(a.g, b.g, local) / 255,
      lerpByte(a.b, b.b, local) / 255,
      1,
    ))
  }
  return out
}

export function ivSurfaceGradient(steps = 128): RGBA[] {
  return rgbaGradient(IV_SURFACE_STOPS, steps)
}

function enclosingStops(stops: ReadonlyArray<RgbStop>, t: number): [RgbStop, RgbStop] {
  if (t <= stops[0]!.offset) return [stops[0]!, stops[0]!]
  for (let i = 1; i < stops.length; i++) {
    const stop = stops[i]!
    if (t <= stop.offset) return [stops[i - 1]!, stop]
  }
  const last = stops[stops.length - 1]!
  return [last, last]
}

function lerpByte(a: number, b: number, t: number): number {
  return Math.round(a * (1 - t) + b * t)
}
