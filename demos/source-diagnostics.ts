export type DemoSourcePhase =
  | "synthetic"
  | "preflight"
  | "connecting"
  | "live"
  | "stopped"
  | "error"

export type DemoSourceStream = "trades" | "books"
export type DemoSourceHealth = "idle" | "warming" | "ok" | "stale" | "error" | "stopped"

export interface DemoSourceDiagnostics {
  readonly phase: DemoSourcePhase
  readonly ticks: number
  readonly books: number
  readonly tradeErrors: number
  readonly bookErrors: number
  readonly lastTradeTs: number | null
  readonly lastBookTs: number | null
  readonly lastErrorStream: DemoSourceStream | null
  readonly lastErrorMessage: string | null
}

export interface DemoSourceSummaryRow {
  readonly label: string
  readonly value: string
  readonly health: DemoSourceHealth
}

export interface DemoSourceSummary {
  readonly health: DemoSourceHealth
  readonly title: string
  readonly rows: readonly DemoSourceSummaryRow[]
  readonly details: string | null
}

export function initialSourceDiagnostics(phase: DemoSourcePhase = "synthetic"): DemoSourceDiagnostics {
  return {
    phase,
    ticks: 0,
    books: 0,
    tradeErrors: 0,
    bookErrors: 0,
    lastTradeTs: null,
    lastBookTs: null,
    lastErrorStream: null,
    lastErrorMessage: null,
  }
}

export function sourceDiagnosticsWithPhase(
  diagnostics: DemoSourceDiagnostics,
  phase: DemoSourcePhase,
): DemoSourceDiagnostics {
  return { ...diagnostics, phase }
}

export function sourceDiagnosticsWithSample(
  diagnostics: DemoSourceDiagnostics,
  sample: { readonly ticks: readonly { readonly ts: number }[], readonly books: readonly { readonly ts?: number }[] },
): DemoSourceDiagnostics {
  return {
    ...diagnostics,
    phase: "preflight",
    ticks: diagnostics.ticks + sample.ticks.length,
    books: diagnostics.books + sample.books.length,
    lastTradeTs: sample.ticks.at(-1)?.ts ?? diagnostics.lastTradeTs,
    lastBookTs: sample.books.at(-1)?.ts ?? diagnostics.lastBookTs,
  }
}

export function sourceDiagnosticsWithEvent(
  diagnostics: DemoSourceDiagnostics,
  stream: DemoSourceStream,
  ts: number | null,
): DemoSourceDiagnostics {
  if (stream === "trades") {
    return {
      ...diagnostics,
      phase: "live",
      ticks: diagnostics.ticks + 1,
      lastTradeTs: ts ?? diagnostics.lastTradeTs,
    }
  }
  return {
    ...diagnostics,
    phase: "live",
    books: diagnostics.books + 1,
    lastBookTs: ts ?? diagnostics.lastBookTs,
  }
}

export function sourceDiagnosticsWithError(
  diagnostics: DemoSourceDiagnostics,
  stream: DemoSourceStream,
  err: unknown,
): DemoSourceDiagnostics {
  return {
    ...diagnostics,
    phase: "error",
    tradeErrors: diagnostics.tradeErrors + (stream === "trades" ? 1 : 0),
    bookErrors: diagnostics.bookErrors + (stream === "books" ? 1 : 0),
    lastErrorStream: stream,
    lastErrorMessage: compactErrorMessage(err),
  }
}

export function formatSourceDiagnostics(
  diagnostics: DemoSourceDiagnostics,
  options: { readonly now?: number, readonly staleAfterMs?: number } = {},
): string {
  if (diagnostics.phase === "synthetic") return "source=synthetic"

  const parts: string[] = [diagnostics.phase]
  parts.push(`t=${diagnostics.ticks}`)
  parts.push(`b=${diagnostics.books}`)

  const age = oldestObservedAgeMs(diagnostics, options.now)
  if (age !== null && age >= (options.staleAfterMs ?? 5_000)) {
    parts.push(`stale=${formatAge(age)}`)
  }

  const errors = diagnostics.tradeErrors + diagnostics.bookErrors
  if (errors > 0) {
    const stream = diagnostics.lastErrorStream ?? "trades"
    parts.push(`err=${errors}/${stream}`)
  }

  return parts.join(" ")
}

export function summarizeSourceDiagnostics(
  diagnostics: DemoSourceDiagnostics,
  options: { readonly now?: number, readonly staleAfterMs?: number } = {},
): DemoSourceSummary {
  const age = oldestObservedAgeMs(diagnostics, options.now)
  const stale = age !== null && age >= (options.staleAfterMs ?? 5_000)
  const errors = diagnostics.tradeErrors + diagnostics.bookErrors
  const health = sourceHealth(diagnostics.phase, errors, stale)
  const rows: DemoSourceSummaryRow[] = [
    { label: "ticks", value: String(diagnostics.ticks), health: rowHealth(health, diagnostics.lastTradeTs) },
    { label: "books", value: String(diagnostics.books), health: rowHealth(health, diagnostics.lastBookTs) },
  ]

  if (age !== null) {
    rows.push({ label: "age", value: formatAge(age), health: stale ? "stale" : "ok" })
  }
  if (errors > 0) {
    const stream = diagnostics.lastErrorStream ?? "trades"
    rows.push({ label: "errors", value: `${errors} (${stream})`, health: "error" })
  }

  return {
    health,
    title: diagnostics.phase === "synthetic" ? "synthetic" : diagnostics.phase,
    rows,
    details: diagnostics.lastErrorMessage,
  }
}

function oldestObservedAgeMs(diagnostics: DemoSourceDiagnostics, now: number | undefined): number | null {
  if (now === undefined) return null
  const ages = [diagnostics.lastTradeTs, diagnostics.lastBookTs]
    .filter((ts): ts is number => ts !== null)
    .map(ts => Math.max(0, now - ts))
  return ages.length === 0 ? null : Math.max(...ages)
}

function formatAge(ms: number): string {
  if (ms < 1_000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${Math.round(ms / 1_000)}s`
  return `${Math.round(ms / 60_000)}m`
}

function compactErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  return raw.replace(/\s+/g, " ").trim().slice(0, 96)
}

function sourceHealth(phase: DemoSourcePhase, errors: number, stale: boolean): DemoSourceHealth {
  if (phase === "synthetic") return "idle"
  if (errors > 0 || phase === "error") return "error"
  if (stale) return "stale"
  if (phase === "stopped") return "stopped"
  if (phase === "preflight" || phase === "connecting") return "warming"
  return "ok"
}

function rowHealth(health: DemoSourceHealth, lastTs: number | null): DemoSourceHealth {
  if (health === "error" || health === "stale" || health === "stopped") return health
  if (lastTs === null) return "warming"
  return health === "idle" ? "idle" : "ok"
}
