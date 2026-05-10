import type { DemoSourceArgs } from "./source-controls.ts"
import type { RecordingManifest, RecordingReviewMetadata } from "./replay-files.ts"

export interface RecordingPreviewMetadata {
  readonly width: number
  readonly height: number
}

export interface FinalRecordingManifestOptions {
  readonly sourceArgs: DemoSourceArgs
  readonly createdAt: string
  readonly endedAt: string
  readonly tickCount: number
  readonly bookCount: number
  readonly reviewMeta?: RecordingReviewMetadata
  readonly preview?: RecordingPreviewMetadata | null
}

export interface InitialRecordingManifestOptions {
  readonly sourceArgs: DemoSourceArgs
  readonly createdAt: string
  readonly reviewMeta?: RecordingReviewMetadata
}

type WritableRecordingManifest = Omit<RecordingManifest, "kind" | "version">

export function initialRecordingManifest(options: InitialRecordingManifestOptions): WritableRecordingManifest {
  const reviewMeta = options.reviewMeta ?? {}
  return {
    createdAt: options.createdAt,
    tickPath: "recording.jsonl",
    bookPath: "recording.book.jsonl",
    tsIndexPath: "recording.jsonl.tsidx",
    previewPath: "preview.png",
    symbol: recordingSymbol(options.sourceArgs),
    ...recordingSourceMetadata(options.sourceArgs),
    ...reviewMeta,
    tags: recordingTags(options.sourceArgs, reviewMeta.tags),
  }
}

export function finalRecordingManifest(options: FinalRecordingManifestOptions): WritableRecordingManifest {
  const reviewMeta = options.reviewMeta ?? {}
  return {
    createdAt: options.createdAt,
    endedAt: options.endedAt,
    tickPath: "recording.jsonl",
    bookPath: "recording.book.jsonl",
    tsIndexPath: "recording.jsonl.tsidx",
    previewPath: "preview.png",
    ...(options.preview !== null && options.preview !== undefined
      ? { previewWidth: options.preview.width, previewHeight: options.preview.height }
      : {}),
    tickCount: options.tickCount,
    bookCount: options.bookCount,
    symbol: recordingSymbol(options.sourceArgs),
    ...recordingSourceMetadata(options.sourceArgs),
    ...reviewMeta,
    tags: recordingTags(options.sourceArgs, reviewMeta.tags),
  }
}

export function recordingTags(sourceArgs: DemoSourceArgs, extra: readonly string[] = []): readonly string[] {
  const sourceTag = `source:${sourceArgs.source}`
  const instrumentTag = `instrument:${recordingInstrumentId(sourceArgs)}`
  return Array.from(new Set([sourceTag, instrumentTag, ...extra]))
}

export function recordingSourceMetadata(sourceArgs: DemoSourceArgs): {
  readonly source: string
  readonly instrumentId: string
  readonly currency?: string
} {
  return {
    source: sourceArgs.source,
    instrumentId: recordingInstrumentId(sourceArgs),
    ...(sourceArgs.source === "deribit" ? { currency: sourceArgs.currency } : {}),
  }
}

function recordingSymbol(sourceArgs: DemoSourceArgs): string {
  return sourceArgs.source === "synthetic" ? "DEMO" : sourceArgs.instrumentId
}

function recordingInstrumentId(sourceArgs: DemoSourceArgs): string {
  return sourceArgs.source === "synthetic" ? "DEMO" : sourceArgs.instrumentId
}
