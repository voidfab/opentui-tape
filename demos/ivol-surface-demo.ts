import { readFileSync } from "node:fs"
import type { IvolRasterCamera, IvolRasterCellMode, IvolSurfaceMode, IvolYAxis, OptionExpiry, OptionQuote, OptionType } from "../src/index.ts"

export const IVOL_EXPIRIES = [
  "2026-01-16",
  "2026-02-20",
  "2026-03-20",
  "2026-04-17",
  "2026-06-19",
  "2026-09-18",
  "2026-12-18",
  "2027-03-19",
] as const
export const IVOL_STRIKES = [
  55, 60, 65, 70, 75, 80, 85, 90, 95,
  100,
  105, 110, 115, 120, 125, 130, 140, 150,
] as const
export const IVOL_Y_AXES: IvolYAxis[] = ["strike", "logMoneyness", "moneyness", "delta"]
export const IVOL_SIDES: Array<OptionType | null> = [null, "call", "put"]
export const IVOL_SENSITIVITY = [1, 1.35, 1.75, 2.25] as const
export const IVOL_RASTER_CAMERAS: IvolRasterCamera[] = ["balanced", "front", "steep"]
export const IVOL_RASTER_CELL_MODES: IvolRasterCellMode[] = ["native", "quarter", "sextant", "braille", "block"]
export const IVOL_THEME_NAMES = ["vol", "vol-inv", "ice"] as const
export const IVOL_BASE_DOMAIN = { min: 0.18, max: 0.85 } as const

export type IvolThemeName = typeof IVOL_THEME_NAMES[number]

export interface IvolDemoArgs {
  readonly quotesPath: string | null
  readonly spot: number
  readonly spotProvided: boolean
  readonly mode: IvolSurfaceMode | null
  readonly camera: IvolRasterCamera | null
  readonly rasterCellMode: IvolRasterCellMode | null
  readonly yAxis: IvolYAxis | null
  readonly side: OptionType | null | undefined
  readonly theme: IvolThemeName | null
  readonly sensitivity: number | null
  readonly colorLegend: boolean | null
  readonly rasterLabels: boolean | null
  readonly rasterMesh: boolean | null
  readonly rasterContours: boolean | null
  readonly rasterContourLevels: number | null
  readonly rasterContourAlpha: number | null
  readonly rasterViewportFit: boolean | null
}

export interface IvolScreenshotManifest {
  readonly kind: "ivol-screenshot"
  readonly version: 1
  readonly createdAt: string
  readonly pngPath: string
  readonly source: string
  readonly spot: number
  readonly mode: IvolSurfaceMode
  readonly camera: IvolRasterCamera
  readonly rasterCellMode: IvolRasterCellMode
  readonly yAxis: IvolYAxis
  readonly side: OptionType | null
  readonly theme: string
  readonly sensitivity: number
  readonly colorLegend: boolean
  readonly rasterLabels: boolean
  readonly rasterMesh: boolean
  readonly rasterContours: boolean
  readonly rasterContourLevels: number
  readonly rasterContourAlpha: number
  readonly rasterViewportFit: boolean
}

export interface IvolQuoteSource {
  readonly quotes: OptionQuote[]
  readonly spot: number | null
  readonly label: string | null
}

export function parseIvolDemoArgs(argv: ReadonlyArray<string>): IvolDemoArgs {
  let quotesPath: string | null = null
  let spot = 100
  let spotProvided = false
  let mode: IvolSurfaceMode | null = null
  let camera: IvolRasterCamera | null = null
  let rasterCellMode: IvolRasterCellMode | null = null
  let yAxis: IvolYAxis | null = null
  let side: OptionType | null | undefined
  let theme: IvolThemeName | null = null
  let sensitivity: number | null = null
  let colorLegend: boolean | null = null
  let rasterLabels: boolean | null = null
  let rasterMesh: boolean | null = null
  let rasterContours: boolean | null = null
  let rasterContourLevels: number | null = null
  let rasterContourAlpha: number | null = null
  let rasterViewportFit: boolean | null = null
  for (const arg of argv) {
    if (arg.startsWith("--quotes=")) {
      quotesPath = arg.slice("--quotes=".length)
    } else if (arg.startsWith("--spot=")) {
      const raw = arg.slice("--spot=".length)
      const parsed = Number(raw)
      if (!Number.isFinite(parsed) || parsed <= 0) throw new Error(`invalid --spot=${raw}`)
      spot = parsed
      spotProvided = true
    } else if (arg.startsWith("--mode=")) {
      mode = parseChoice(arg.slice("--mode=".length), ["raster", "heatmap", "isometric"], "mode")
    } else if (arg.startsWith("--camera=")) {
      camera = parseChoice(arg.slice("--camera=".length), IVOL_RASTER_CAMERAS, "camera")
    } else if (arg.startsWith("--raster-cell=")) {
      rasterCellMode = parseChoice(arg.slice("--raster-cell=".length), IVOL_RASTER_CELL_MODES, "raster-cell")
    } else if (arg.startsWith("--y-axis=")) {
      yAxis = parseChoice(arg.slice("--y-axis=".length), IVOL_Y_AXES, "y-axis")
    } else if (arg.startsWith("--side=")) {
      const raw = arg.slice("--side=".length)
      side = raw === "all" ? null : parseChoice(raw, ["call", "put"], "side")
    } else if (arg.startsWith("--theme=")) {
      theme = parseChoice(arg.slice("--theme=".length), IVOL_THEME_NAMES, "theme")
    } else if (arg.startsWith("--sens=") || arg.startsWith("--sensitivity=")) {
      const raw = arg.startsWith("--sens=") ? arg.slice("--sens=".length) : arg.slice("--sensitivity=".length)
      const parsed = Number(raw)
      if (!Number.isFinite(parsed) || parsed <= 0) throw new Error(`invalid --sensitivity=${raw}`)
      sensitivity = parsed
    } else if (arg === "--legend") {
      colorLegend = true
    } else if (arg === "--no-legend") {
      colorLegend = false
    } else if (arg === "--raster-labels") {
      rasterLabels = true
    } else if (arg === "--no-raster-labels") {
      rasterLabels = false
    } else if (arg === "--raster-mesh") {
      rasterMesh = true
    } else if (arg === "--no-raster-mesh") {
      rasterMesh = false
    } else if (arg === "--raster-contours") {
      rasterContours = true
    } else if (arg === "--no-raster-contours") {
      rasterContours = false
    } else if (arg.startsWith("--raster-contour-levels=")) {
      const raw = arg.slice("--raster-contour-levels=".length)
      const parsed = Number(raw)
      if (!Number.isFinite(parsed) || parsed < 2) throw new Error(`invalid --raster-contour-levels=${raw}`)
      rasterContourLevels = Math.floor(parsed)
    } else if (arg.startsWith("--raster-contour-alpha=")) {
      const raw = arg.slice("--raster-contour-alpha=".length)
      const parsed = Number(raw)
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) throw new Error(`invalid --raster-contour-alpha=${raw}`)
      rasterContourAlpha = parsed
    } else if (arg === "--raster-fit") {
      rasterViewportFit = true
    } else if (arg === "--no-raster-fit") {
      rasterViewportFit = false
    } else if (!arg.startsWith("--") && quotesPath === null) {
      quotesPath = arg
    }
  }
  return { quotesPath, spot, spotProvided, mode, camera, rasterCellMode, yAxis, side, theme, sensitivity, colorLegend, rasterLabels, rasterMesh, rasterContours, rasterContourLevels, rasterContourAlpha, rasterViewportFit }
}

export function sensitivityDomain(sensitivity: number, domain = IVOL_BASE_DOMAIN): { min: number, max: number } {
  const sens = Number.isFinite(sensitivity) && sensitivity > 0 ? sensitivity : 1
  const mid = (domain.min + domain.max) / 2
  const half = (domain.max - domain.min) / (2 * sens)
  return { min: mid - half, max: mid + half }
}

function parseChoice<const T extends string>(value: string, choices: ReadonlyArray<T>, name: string): T {
  if ((choices as ReadonlyArray<string>).includes(value)) return value as T
  throw new Error(`invalid --${name}=${value}; expected ${choices.join("|")}`)
}

export function syntheticIvolQuotes(spot = 100): OptionQuote[] {
  const out: OptionQuote[] = []
  for (let expiryIdx = 0; expiryIdx < IVOL_EXPIRIES.length; expiryIdx++) {
    const term = expiryIdx / Math.max(1, IVOL_EXPIRIES.length - 1)
    const forward = spot * (1 + term * 0.04)

    for (const strike of IVOL_STRIKES) {
      const logM = Math.log(strike / forward)
      const smile = Math.abs(logM) ** 1.35 * 0.95
      const putSkew = Math.max(0, -logM) ** 1.15 * 0.72
      const callWing = Math.max(0, logM) ** 1.20 * 0.40
      const termLift = 0.08 * Math.sqrt(term)
      const base = 0.20 + termLift + smile + putSkew + callWing

      for (const type of ["call", "put"] as const) {
        const sideBump = type === "put" ? Math.max(0, -logM) * 0.10 : Math.max(0, logM) * 0.06
        const iv = base + sideBump
        const intrinsic = type === "call" ? Math.max(0, forward - strike) : Math.max(0, strike - forward)
        const deltaBase = 0.5 - logM * 1.2
        out.push({
          expiry: IVOL_EXPIRIES[expiryIdx]!,
          strike,
          type,
          iv,
          openInterest: Math.round(300 + (1 - Math.min(1, Math.abs(logM) * 3)) * 900 + term * 250),
          bid: Math.max(0.01, intrinsic + iv * 2.5 - 0.08),
          ask: intrinsic + iv * 2.5 + 0.08,
          theo: intrinsic + iv * 2.5,
          delta: type === "call"
            ? Math.max(0.03, Math.min(0.97, deltaBase))
            : -Math.max(0.03, Math.min(0.97, 1 - deltaBase)),
          gamma: 0.02 + (1 - Math.min(1, Math.abs(logM) * 4)) * 0.08,
          theta: -0.01 - term * 0.05 - Math.abs(logM) * 0.04,
          vega: 0.10 + term * 0.20 + (1 - Math.min(1, Math.abs(logM) * 2)) * 0.15,
        })
      }
    }
  }
  return out
}

export function forwardByExpiry(spot = 100): Record<string, number> {
  const out: Record<string, number> = {}
  for (let i = 0; i < IVOL_EXPIRIES.length; i++) {
    const term = i / Math.max(1, IVOL_EXPIRIES.length - 1)
    out[`string:${IVOL_EXPIRIES[i]}`] = spot * (1 + term * 0.04)
  }
  return out
}

export function formatIvolTitle(
  yAxis: IvolYAxis,
  side: OptionType | null,
  mode: IvolSurfaceMode,
  camera: IvolRasterCamera = "balanced",
  rasterCellMode: IvolRasterCellMode = "native",
): string {
  const cameraTag = mode === "raster" ? ` · cam=${camera} · cell=${rasterCellMode}` : ""
  return `ivol surface · ${side ?? "all"} · y=${formatYAxis(yAxis)} · ${mode}${cameraTag}`
}

export function formatYAxis(yAxis: IvolYAxis): string {
  switch (yAxis) {
    case "strike": return "strike"
    case "moneyness": return "K/F"
    case "logMoneyness": return "ln(K/F)"
    case "delta": return "delta"
  }
}

export function formatIvolScreenshotName(
  mode: IvolSurfaceMode,
  themeName: string,
  iso = new Date().toISOString(),
  rasterCellMode?: IvolRasterCellMode,
): string {
  const safeTheme = themeName.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || "theme"
  const safeTs = iso.replace(/[:.]/g, "-")
  const cellTag = rasterCellMode === undefined ? "" : `-${rasterCellMode}`
  return `ivol-${mode}${cellTag}-${safeTheme}-${safeTs}.png`
}

export function ivolScreenshotManifestPath(pngPath: string): string {
  return pngPath.endsWith(".png") ? `${pngPath.slice(0, -4)}.ivol.json` : `${pngPath}.ivol.json`
}

export function buildIvolScreenshotManifest(args: Omit<IvolScreenshotManifest, "kind" | "version">): IvolScreenshotManifest {
  return {
    kind: "ivol-screenshot",
    version: 1,
    ...args,
  }
}

export function loadIvolQuotesFile(path: string): OptionQuote[] {
  return loadIvolQuoteSourceFile(path).quotes
}

export function loadIvolQuoteSourceFile(path: string): IvolQuoteSource {
  return parseIvolQuoteSourceText(readFileSync(path, "utf8"), path)
}

export function parseIvolQuotesText(text: string, source = "ivol quotes"): OptionQuote[] {
  return parseIvolQuoteSourceText(text, source).quotes
}

export function parseIvolQuoteSourceText(text: string, source = "ivol quotes"): IvolQuoteSource {
  const trimmed = text.trim()
  if (trimmed.length === 0) throw new Error(`${source}: no option quotes found`)
  const raw = parseJsonOrJsonl(trimmed)
  const rows = quoteRowsFromUnknown(raw, source)
  const quotes = rows.map((row, i) => optionQuoteFromUnknown(row, `${source}:${i + 1}`))
  if (quotes.length === 0) throw new Error(`${source}: no option quotes found`)
  return {
    quotes,
    spot: sourceSpotFromUnknown(raw),
    label: sourceLabelFromUnknown(raw),
  }
}

function optionQuoteFromUnknown(value: unknown, context: string): OptionQuote {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error(`${context}: expected an object`)
  const row = value as Record<string, unknown>
  const expiry = optionExpiry(row["expiry"] ?? row["expiryTs"], `${context}.expiry`)
  const strike = finiteNumber(row["strike"], `${context}.strike`)
  const type = optionType(row["type"] ?? row["optionType"], `${context}.type`)
  const iv = finiteNumber(row["iv"], `${context}.iv`)
  return {
    expiry,
    strike,
    type,
    iv,
    ...optionalNumber(row, "openInterest"),
    ...optionalNumber(row, "bid"),
    ...optionalNumber(row, "ask"),
    ...optionalNumberWithAlias(row, "theo", "mark"),
    ...optionalNumber(row, "delta"),
    ...optionalNumber(row, "gamma"),
    ...optionalNumber(row, "theta"),
    ...optionalNumber(row, "vega"),
  }
}

function parseJsonOrJsonl(trimmed: string): unknown {
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      return JSON.parse(trimmed) as unknown
    } catch (err) {
      if (!trimmed.includes("\n")) throw err
    }
  }
  return trimmed.split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0 && !line.startsWith("#"))
    .map(line => JSON.parse(line) as unknown)
}

function quoteRowsFromUnknown(raw: unknown, source: string): unknown[] {
  if (Array.isArray(raw)) return raw
  if (typeof raw !== "object" || raw === null) return [raw]
  const row = raw as Record<string, unknown>
  const optionChain = row["optionChain"]
  if (isObject(optionChain) && Array.isArray(optionChain["quotes"])) return optionChain["quotes"]
  const chain = row["chain"]
  if (isObject(chain) && Array.isArray(chain["quotes"])) return chain["quotes"]
  return [raw]
}

function sourceSpotFromUnknown(raw: unknown): number | null {
  if (!isObject(raw)) return null
  const source = raw["source"]
  const optionChain = raw["optionChain"]
  const chain = raw["chain"]
  return optionalFinite(source, "referenceSpot")
    ?? optionalFinite(optionChain, "spot")
    ?? optionalFinite(chain, "spot")
    ?? null
}

function sourceLabelFromUnknown(raw: unknown): string | null {
  if (!isObject(raw)) return null
  const source = raw["source"]
  if (isObject(source)) {
    const venue = typeof source["venueId"] === "string" ? source["venueId"] : null
    const currency = typeof source["currency"] === "string" ? source["currency"] : null
    if (venue !== null && currency !== null) return `${venue} ${currency}`
  }
  return typeof raw["schema"] === "string" ? raw["schema"] : null
}

function optionExpiry(value: unknown, context: string): OptionExpiry {
  if (typeof value === "string" && value.length > 0) return value
  if (typeof value === "number" && Number.isFinite(value)) return value
  throw new Error(`${context}: expected a string or finite number`)
}

function optionType(value: unknown, context: string): OptionType {
  if (value === "call" || value === "put") return value
  throw new Error(`${context}: expected "call" or "put"`)
}

function finiteNumber(value: unknown, context: string): number {
  if (typeof value === "number" && Number.isFinite(value)) return value
  throw new Error(`${context}: expected a finite number`)
}

function optionalNumber(row: Record<string, unknown>, key: keyof OptionQuote): Partial<OptionQuote> {
  const value = row[key]
  return typeof value === "number" && Number.isFinite(value) ? { [key]: value } : {}
}

function optionalNumberWithAlias(row: Record<string, unknown>, key: keyof OptionQuote, alias: string): Partial<OptionQuote> {
  const value = row[key] ?? row[alias]
  return typeof value === "number" && Number.isFinite(value) ? { [key]: value } : {}
}

function optionalFinite(value: unknown, key: string): number | null {
  if (!isObject(value)) return null
  const raw = value[key]
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
