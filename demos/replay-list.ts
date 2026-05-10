import type { RecordingSessionInfo } from "./replay-files.ts"
import { readFileSync } from "node:fs"
import { PNG } from "pngjs"

export interface RecordingSessionFilter {
  readonly tags?: readonly string[]
  readonly query?: string | null
}

export function filterRecordingSessions(
  sessions: ReadonlyArray<RecordingSessionInfo>,
  filter: RecordingSessionFilter,
): RecordingSessionInfo[] {
  const tags = normalizeTags(filter.tags ?? [])
  const query = filter.query?.trim().toLowerCase() ?? ""
  return sessions.filter(session =>
    tags.every(tag => session.tags?.includes(tag) === true) &&
    (query.length === 0 || searchableSessionText(session).includes(query))
  )
}

export function pickRecordingSession(
  sessions: ReadonlyArray<RecordingSessionInfo>,
  index: number,
): RecordingSessionInfo | null {
  if (!Number.isInteger(index) || index < 1) return null
  return sessions[index - 1] ?? null
}

export type RecordingPickerAction =
  | { readonly kind: "confirm" }
  | { readonly kind: "first" }
  | { readonly kind: "last" }
  | { readonly kind: "move", readonly delta: number }
  | { readonly kind: "page", readonly delta: number }
  | { readonly kind: "pick", readonly index: number }
  | { readonly kind: "quit" }
  | { readonly kind: "search", readonly query: string | null }
  | { readonly kind: "invalid" }

export function parseRecordingPickInput(input: string): number | null {
  const parsed = Number(input.trim())
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

export function parseRecordingPickerAction(input: string): RecordingPickerAction {
  const raw = input.trim()
  const trimmed = raw.toLowerCase()
  if (trimmed.length === 0) return { kind: "confirm" }
  if (trimmed === "q" || trimmed === "quit" || trimmed === "exit") return { kind: "quit" }
  if (raw === "G" || trimmed === "end" || trimmed === "last") return { kind: "last" }
  if (trimmed === "g" || trimmed === "first" || trimmed === "home") return { kind: "first" }
  if (trimmed === "j" || trimmed === "n" || trimmed === "next" || trimmed === "down") {
    return { kind: "move", delta: 1 }
  }
  if (trimmed === "k" || trimmed === "p" || trimmed === "prev" || trimmed === "previous" || trimmed === "up") {
    return { kind: "move", delta: -1 }
  }
  if (trimmed === "d" || trimmed === "pgdn" || trimmed === "pagedown" || trimmed === "page down") {
    return { kind: "page", delta: 1 }
  }
  if (trimmed === "u" || trimmed === "pgup" || trimmed === "pageup" || trimmed === "page up") {
    return { kind: "page", delta: -1 }
  }
  if (trimmed === "/" || trimmed === "clear" || trimmed === "clear search") return { kind: "search", query: null }
  if (trimmed.startsWith("/")) return { kind: "search", query: raw.slice(1).trim() || null }
  if (trimmed.startsWith("s ")) return { kind: "search", query: raw.slice(2).trim() || null }
  if (trimmed.startsWith("search ")) return { kind: "search", query: raw.slice("search ".length).trim() || null }
  const index = parseRecordingPickInput(trimmed)
  return index === null ? { kind: "invalid" } : { kind: "pick", index }
}

export function moveRecordingPickerIndex(index: number, delta: number, length: number): number {
  const count = Math.max(0, Math.floor(length))
  if (count <= 0) return 1
  const current = Number.isInteger(index) ? index : 1
  const zeroBased = ((current - 1 + delta) % count + count) % count
  return zeroBased + 1
}

export function formatRecordingPickerWindow(
  sessions: ReadonlyArray<RecordingSessionInfo>,
  selectedIndex: number,
  options: { readonly limit?: number, readonly thumbs?: boolean, readonly thumbnailMode?: RecordingThumbnailMode } = {},
): string {
  const limit = Math.max(1, Math.floor(options.limit ?? 10))
  const selected = Math.min(Math.max(1, Math.floor(selectedIndex)), Math.max(1, sessions.length))
  const half = Math.floor(limit / 2)
  const maxStart = Math.max(0, sessions.length - limit)
  const start = Math.min(Math.max(0, selected - 1 - half), maxStart)
  const end = Math.min(sessions.length, start + limit)
  const lines: string[] = []
  for (let i = start; i < end; i++) {
    const session = sessions[i]
    if (session === undefined) continue
    const index = i + 1
    const marker = index === selected ? ">" : " "
    lines.push(`${marker} ${formatRecordingSessionLine(index, session)}`)
    if (options.thumbs === true && index === selected) {
      lines.push(options.thumbnailMode === undefined
        ? formatRecordingSessionThumbnail(session)
        : formatRecordingSessionThumbnail(session, { mode: options.thumbnailMode }))
    }
  }
  if (sessions.length > end) lines.push(`  ... ${sessions.length - end} more`)
  return lines.join("\n")
}

export function formatRecordingSessionLine(index: number, session: RecordingSessionInfo): string {
  const symbol = session.symbol === undefined ? "" : ` ${session.symbol}`
  const source = formatSessionSource(session.source, session.instrumentId)
  const duration = formatSessionDuration(session.createdAt, session.endedAt)
  const counts = formatSessionCounts(session.tickCount, session.bookCount)
  const preview = formatSessionPreview(session.previewPath, session.previewWidth, session.previewHeight)
  const tags = formatSessionTags(session.tags)
  return `${index}. ${session.sessionDir}${symbol}${source} ${session.createdAt}${duration}${counts}${tags}${preview}`
}

export type RecordingThumbnailMode = "metadata" | "ansi"

export function formatRecordingSessionThumbnail(
  session: RecordingSessionInfo,
  options: { readonly mode?: RecordingThumbnailMode } = {},
): string {
  if (session.previewPath === undefined) {
    return ["   preview: none", ...noteLines(session.notes)].join("\n")
  }

  const dims = session.previewWidth === undefined || session.previewHeight === undefined
    ? "unknown"
    : `${session.previewWidth}x${session.previewHeight}`
  if (options.mode !== "ansi") {
    return [
      `   preview: ${dims} ${session.previewPath}`,
      ...noteLines(session.notes),
    ].join("\n")
  }

  const thumbnail = renderPngAnsiThumbnail(session.previewPath) ?? fallbackThumbnail(session.previewWidth, session.previewHeight)
  return [
    `   preview: ${dims} ${session.previewPath}`,
    ...thumbnail.split("\n").map(row => `   ${row}`),
    ...noteLines(session.notes),
  ].join("\n")
}

export interface AnsiThumbnailOptions {
  readonly columns?: number
  readonly rows?: number
}

export function renderPngAnsiThumbnail(path: string, options: AnsiThumbnailOptions = {}): string | null {
  let png: PNG
  try {
    png = PNG.sync.read(readFileSync(path))
  } catch {
    return null
  }

  const columns = Math.max(1, Math.floor(options.columns ?? 16))
  const rows = Math.max(1, Math.floor(options.rows ?? 6))
  const out: string[] = []
  for (let row = 0; row < rows; row++) {
    let line = ""
    for (let col = 0; col < columns; col++) {
      const top = averageRegion(png, col, row * 2, columns, rows * 2)
      const bottom = averageRegion(png, col, row * 2 + 1, columns, rows * 2)
      line += `\x1b[38;2;${top.r};${top.g};${top.b}m\x1b[48;2;${bottom.r};${bottom.g};${bottom.b}m▀`
    }
    out.push(`${line}\x1b[0m`)
  }
  return out.join("\n")
}

export function formatSessionCounts(tickCount: number | undefined, bookCount: number | undefined): string {
  const parts: string[] = []
  if (tickCount !== undefined) parts.push(`${tickCount} ticks`)
  if (bookCount !== undefined) parts.push(`${bookCount} books`)
  return parts.length === 0 ? "" : ` · ${parts.join(" · ")}`
}

export function formatSessionDuration(createdAt: string, endedAt: string | undefined): string {
  if (endedAt === undefined) return ""
  const start = Date.parse(createdAt)
  const end = Date.parse(endedAt)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return ""
  const seconds = Math.round((end - start) / 1000)
  if (seconds < 60) return ` · ${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return ` · ${minutes}m${rest.toString().padStart(2, "0")}s`
}

export function formatSessionPreview(
  previewPath: string | undefined,
  width: number | undefined,
  height: number | undefined,
): string {
  if (previewPath === undefined) return ""
  const dims = width === undefined || height === undefined ? "" : ` ${width}x${height}`
  return ` preview=${previewPath}${dims}`
}

function formatSessionTags(tags: readonly string[] | undefined): string {
  return tags === undefined || tags.length === 0 ? "" : ` · #${tags.join(" #")}`
}

function searchableSessionText(session: RecordingSessionInfo): string {
  return [
    session.sessionDir,
    session.symbol,
    session.source,
    session.instrumentId,
    session.currency,
    session.notes,
    ...(session.tags ?? []),
  ].filter((value): value is string => value !== undefined).join(" ").toLowerCase()
}

function formatSessionSource(source: string | undefined, instrumentId: string | undefined): string {
  if (source === undefined) return ""
  if (instrumentId === undefined) return ` ${source}`
  return ` ${source}:${instrumentId}`
}

function normalizeTags(tags: readonly string[]): string[] {
  const out: string[] = []
  for (const raw of tags) {
    const tag = raw.trim()
    if (tag.length === 0 || out.includes(tag)) continue
    out.push(tag)
  }
  return out
}

function noteLines(notes: string | undefined): string[] {
  if (notes === undefined || notes.length === 0) return []
  return [`   note: ${notes}`]
}

function fallbackThumbnail(width: number | undefined, height: number | undefined): string {
  const aspect = thumbnailAspect(width, height)
  const cells = aspect === "wide"
    ? ["████████", "████████", "████████"]
    : aspect === "tall"
      ? ["████", "████", "████", "████"]
      : ["██████", "██████", "██████"]
  return cells.join("\n")
}

function thumbnailAspect(width: number | undefined, height: number | undefined): "wide" | "tall" | "square" {
  if (width === undefined || height === undefined || height <= 0) return "square"
  const ratio = width / height
  if (ratio >= 1.4) return "wide"
  if (ratio <= 0.75) return "tall"
  return "square"
}

function averageRegion(
  png: PNG,
  col: number,
  row: number,
  columns: number,
  rows: number,
): { r: number, g: number, b: number } {
  const x0 = Math.floor((col * png.width) / columns)
  const x1 = Math.max(x0 + 1, Math.floor(((col + 1) * png.width) / columns))
  const y0 = Math.floor((row * png.height) / rows)
  const y1 = Math.max(y0 + 1, Math.floor(((row + 1) * png.height) / rows))
  let r = 0, g = 0, b = 0, a = 0
  for (let y = y0; y < Math.min(y1, png.height); y++) {
    for (let x = x0; x < Math.min(x1, png.width); x++) {
      const idx = (y * png.width + x) * 4
      const alpha = png.data[idx + 3]! / 255
      r += png.data[idx]! * alpha
      g += png.data[idx + 1]! * alpha
      b += png.data[idx + 2]! * alpha
      a += alpha
    }
  }
  const denom = a <= 0 ? 1 : a
  return {
    r: Math.round(r / denom),
    g: Math.round(g / denom),
    b: Math.round(b / denom),
  }
}
