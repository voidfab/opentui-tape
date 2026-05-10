export const DEMO_SOURCE_KINDS = ["synthetic", "replay", "deribit"] as const

export type DemoSourceKind = typeof DEMO_SOURCE_KINDS[number]

export interface DemoSourceArgs {
  readonly source: DemoSourceKind
  readonly instrumentId: string
  readonly currency: string
  readonly depth: number
  readonly timeoutMs: number
}

export const DEFAULT_DEMO_SOURCE_ARGS: DemoSourceArgs = {
  source: "synthetic",
  instrumentId: "BTC-PERPETUAL",
  currency: "BTC",
  depth: 10,
  timeoutMs: 10_000,
}

export function parseDemoSourceArgs(argv: ReadonlyArray<string>): DemoSourceArgs {
  let out = DEFAULT_DEMO_SOURCE_ARGS
  for (const arg of argv) {
    const [key, value] = splitArg(arg)
    if (key === "--source" && value !== null) {
      out = { ...out, source: parseDemoSourceKind(value) }
    } else if (key === "--instrument" && value !== null) {
      out = { ...out, instrumentId: requireNonEmpty(value, "instrument").toUpperCase() }
    } else if (key === "--currency" && value !== null) {
      out = { ...out, currency: requireNonEmpty(value, "currency").toUpperCase() }
    } else if (key === "--source-depth" && value !== null) {
      out = { ...out, depth: parsePositiveInt(value, "source-depth") }
    } else if (key === "--source-timeout-ms" && value !== null) {
      out = { ...out, timeoutMs: parsePositiveInt(value, "source-timeout-ms") }
    }
  }
  return out
}

export function formatDemoSourceArgs(args: DemoSourceArgs): string {
  if (args.source === "synthetic") return "source=synthetic"
  if (args.source === "replay") return "source=replay"
  return `source=deribit ${args.instrumentId}`
}

function parseDemoSourceKind(value: string): DemoSourceKind {
  if (isDemoSourceKind(value)) return value
  throw new Error(`source must be one of: ${DEMO_SOURCE_KINDS.join(", ")}`)
}

function isDemoSourceKind(value: string): value is DemoSourceKind {
  return (DEMO_SOURCE_KINDS as readonly string[]).includes(value)
}

function splitArg(arg: string): readonly [string, string | null] {
  const idx = arg.indexOf("=")
  if (idx === -1) return [arg, null]
  return [arg.slice(0, idx), arg.slice(idx + 1)]
}

function requireNonEmpty(value: string, label: string): string {
  const trimmed = value.trim()
  if (trimmed.length === 0) throw new Error(`${label} must not be empty`)
  return trimmed
}

function parsePositiveInt(value: string, label: string): number {
  const n = Number(value)
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${label} must be a positive integer`)
  return n
}
