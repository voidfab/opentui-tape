import { RGBA } from "@opentui/core"

export type TerminalRasterMode = "block" | "quarter" | "sextant" | "braille"

export interface TerminalRasterCell {
  readonly x: number
  readonly y: number
  readonly char: string
  readonly fg: RGBA
  readonly bg: RGBA
}

export interface TerminalRasterOptions {
  readonly mode?: TerminalRasterMode
  readonly originX?: number
  readonly originY?: number
  readonly background?: RGBA
  readonly includeEmpty?: boolean
}

interface RgbaBytes {
  r: number
  g: number
  b: number
  a: number
}

const QUARTER_CHARS = [
  " ", "▘", "▝", "▀",
  "▖", "▌", "▞", "▛",
  "▗", "▚", "▐", "▜",
  "▄", "▙", "▟", "█",
] as const

const SEXTANT_CHARS = [
  " ", "🬀", "🬁", "🬂", "🬃", "🬄", "🬅", "🬆",
  "🬇", "🬈", "🬉", "🬊", "🬋", "🬌", "🬍", "🬎",
  "🬏", "🬐", "🬑", "🬒", "🬓", "▌", "🬔", "🬕",
  "🬖", "🬗", "🬘", "🬙", "🬚", "🬛", "🬜", "🬝",
  "🬞", "🬟", "🬠", "🬡", "🬢", "🬣", "🬤", "🬥",
  "🬦", "🬧", "▐", "🬨", "🬩", "🬪", "🬫", "🬬",
  "🬭", "🬮", "🬯", "🬰", "🬱", "🬲", "🬳", "🬴",
  "🬵", "🬶", "🬷", "🬸", "🬹", "🬺", "🬻", "█",
] as const

export function terminalRasterCellSize(mode: TerminalRasterMode = "quarter"): { width: number, height: number } {
  switch (mode) {
    case "block": return { width: 1, height: 1 }
    case "quarter": return { width: 2, height: 2 }
    case "sextant": return { width: 2, height: 3 }
    case "braille": return { width: 2, height: 4 }
  }
}

export function* rgbaToTerminalCells(
  pixels: Uint8Array,
  width: number,
  height: number,
  options: TerminalRasterOptions = {},
): Generator<TerminalRasterCell, void, undefined> {
  const pixelWidth = Math.max(0, Math.floor(width))
  const pixelHeight = Math.max(0, Math.floor(height))
  if (pixelWidth <= 0 || pixelHeight <= 0) return
  if (pixels.length < pixelWidth * pixelHeight * 4)
    throw new RangeError(`pixel buffer too small for ${pixelWidth}x${pixelHeight} rgba8`)

  const mode = options.mode ?? "quarter"
  const cellSize = terminalRasterCellSize(mode)
  const columns = Math.ceil(pixelWidth / cellSize.width)
  const rows = Math.ceil(pixelHeight / cellSize.height)
  const background = rgbaBytes(options.background ?? RGBA.fromValues(0, 0, 0, 1))
  const originX = Math.floor(options.originX ?? 0)
  const originY = Math.floor(options.originY ?? 0)

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const samples = cellSamples(pixels, pixelWidth, pixelHeight, col, row, cellSize, background)
      const encoded = mode === "block"
        ? encodeBlock(samples, background)
        : encodeSubcell(samples, mode, background)
      if (encoded === null) {
        if (options.includeEmpty === true) {
          yield {
            x: originX + col,
            y: originY + row,
            char: " ",
            fg: rgbaFromBytes(background),
            bg: rgbaFromBytes(background),
          }
        }
        continue
      }

      yield {
        x: originX + col,
        y: originY + row,
        char: encoded.char,
        fg: rgbaFromBytes(encoded.fg),
        bg: rgbaFromBytes(encoded.bg),
      }
    }
  }
}

function cellSamples(
  pixels: Uint8Array,
  width: number,
  height: number,
  col: number,
  row: number,
  cellSize: { width: number, height: number },
  background: RgbaBytes,
): RgbaBytes[] {
  const out: RgbaBytes[] = []
  for (let y = 0; y < cellSize.height; y++) {
    for (let x = 0; x < cellSize.width; x++) {
      const px = col * cellSize.width + x
      const py = row * cellSize.height + y
      if (px >= width || py >= height) {
        out.push(background)
        continue
      }
      const i = (py * width + px) * 4
      out.push({
        r: pixels[i]!,
        g: pixels[i + 1]!,
        b: pixels[i + 2]!,
        a: pixels[i + 3]!,
      })
    }
  }
  return out
}

function encodeBlock(samples: ReadonlyArray<RgbaBytes>, background: RgbaBytes): { char: string, fg: RgbaBytes, bg: RgbaBytes } | null {
  const visible = meaningfulSamples(samples, background)
  if (visible.length === 0) return null
  return { char: "█", fg: averageColor(visible), bg: background }
}

function encodeSubcell(
  samples: ReadonlyArray<RgbaBytes>,
  mode: Exclude<TerminalRasterMode, "block">,
  background: RgbaBytes,
): { char: string, fg: RgbaBytes, bg: RgbaBytes } | null {
  const visible = meaningfulSamples(samples, background)
  if (visible.length === 0) return null

  let [fg, bg] = colorPair(visible, background)
  if (luma(fg) < luma(bg)) [fg, bg] = [bg, fg]

  let mask = 0
  let setCount = 0
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i]!
    if (!isMeaningful(sample, background)) continue
    const set = rgbDistance(sample, fg) <= rgbDistance(sample, bg)
    if (!set) continue
    mask |= subcellMask(mode, i)
    setCount++
  }

  if (mask === 0) return null
  const allSet = setCount >= visible.length && visible.length === samples.length
  if (allSet) return { char: " ", fg: bg, bg: fg }

  if (mode === "quarter") return { char: QUARTER_CHARS[mask]!, fg, bg }
  if (mode === "sextant") return { char: SEXTANT_CHARS[mask]!, fg, bg }
  return { char: String.fromCodePoint(0x2800 + mask), fg, bg }
}

function meaningfulSamples(samples: ReadonlyArray<RgbaBytes>, background: RgbaBytes): RgbaBytes[] {
  return samples.filter(sample => isMeaningful(sample, background))
}

function isMeaningful(sample: RgbaBytes, background: RgbaBytes): boolean {
  return sample.a > 8 && rgbDistance(sample, background) > 18 * 18
}

function colorPair(samples: ReadonlyArray<RgbaBytes>, background: RgbaBytes): [RgbaBytes, RgbaBytes] {
  let a = samples[0] ?? background
  let b = background
  let best = -1
  for (const left of samples) {
    for (const right of samples) {
      const distance = rgbDistance(left, right)
      if (distance > best) {
        best = distance
        a = left
        b = right
      }
    }
  }
  if (best <= 18 * 18) return [averageColor(samples), background]
  return refinePair(samples, a, b)
}

function refinePair(samples: ReadonlyArray<RgbaBytes>, a: RgbaBytes, b: RgbaBytes): [RgbaBytes, RgbaBytes] {
  const aSamples: RgbaBytes[] = []
  const bSamples: RgbaBytes[] = []
  for (const sample of samples) {
    if (rgbDistance(sample, a) <= rgbDistance(sample, b)) aSamples.push(sample)
    else bSamples.push(sample)
  }
  return [
    aSamples.length === 0 ? a : averageColor(aSamples),
    bSamples.length === 0 ? b : averageColor(bSamples),
  ]
}

function averageColor(samples: ReadonlyArray<RgbaBytes>): RgbaBytes {
  let r = 0
  let g = 0
  let b = 0
  let a = 0
  for (const sample of samples) {
    r += sample.r
    g += sample.g
    b += sample.b
    a += sample.a
  }
  const count = Math.max(1, samples.length)
  return {
    r: Math.round(r / count),
    g: Math.round(g / count),
    b: Math.round(b / count),
    a: Math.round(a / count),
  }
}

function subcellMask(mode: Exclude<TerminalRasterMode, "block">, sampleIndex: number): number {
  if (mode === "quarter" || mode === "sextant") return 1 << sampleIndex
  const x = sampleIndex % 2
  const y = Math.floor(sampleIndex / 2)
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

function rgbaBytes(color: RGBA): RgbaBytes {
  return {
    r: Math.round(color.r * 255),
    g: Math.round(color.g * 255),
    b: Math.round(color.b * 255),
    a: Math.round((color.a ?? 1) * 255),
  }
}

function rgbaFromBytes(color: RgbaBytes): RGBA {
  return RGBA.fromValues(color.r / 255, color.g / 255, color.b / 255, color.a / 255)
}

function rgbDistance(a: RgbaBytes, b: RgbaBytes): number {
  return (a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2
}

function luma(color: RgbaBytes): number {
  return color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722
}

