import type { RecordingSessionInfo } from "./replay-files.ts"

export function formatRecordingSessionLine(index: number, session: RecordingSessionInfo): string {
  const symbol = session.symbol === undefined ? "" : ` ${session.symbol}`
  const duration = formatSessionDuration(session.createdAt, session.endedAt)
  const counts = formatSessionCounts(session.tickCount, session.bookCount)
  const preview = formatSessionPreview(session.previewPath, session.previewWidth, session.previewHeight)
  const tags = formatSessionTags(session.tags)
  return `${index}. ${session.sessionDir}${symbol} ${session.createdAt}${duration}${counts}${tags}${preview}`
}

export function formatRecordingSessionThumbnail(session: RecordingSessionInfo): string {
  if (session.previewPath === undefined) {
    return ["   preview: none", ...noteLines(session.notes)].join("\n")
  }

  const dims = session.previewWidth === undefined || session.previewHeight === undefined
    ? "unknown"
    : `${session.previewWidth}x${session.previewHeight}`
  const aspect = thumbnailAspect(session.previewWidth, session.previewHeight)
  const cells = aspect === "wide"
    ? ["████████", "████████", "████████"]
    : aspect === "tall"
      ? ["████", "████", "████", "████"]
      : ["██████", "██████", "██████"]
  return [
    `   preview: ${dims} ${session.previewPath}`,
    ...cells.map(row => `   ${row}`),
    ...noteLines(session.notes),
  ].join("\n")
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

function noteLines(notes: string | undefined): string[] {
  if (notes === undefined || notes.length === 0) return []
  return [`   note: ${notes}`]
}

function thumbnailAspect(width: number | undefined, height: number | undefined): "wide" | "tall" | "square" {
  if (width === undefined || height === undefined || height <= 0) return "square"
  const ratio = width / height
  if (ratio >= 1.4) return "wide"
  if (ratio <= 0.75) return "tall"
  return "square"
}
