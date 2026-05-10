export type DemoSourcePhase =
  | "synthetic"
  | "preflight"
  | "connecting"
  | "live"
  | "stopped"
  | "error"

export type DemoSourceStream = "trades" | "books"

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

  const age = newestAgeMs(diagnostics, options.now)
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

function newestAgeMs(diagnostics: DemoSourceDiagnostics, now: number | undefined): number | null {
  if (now === undefined) return null
  const newest = Math.max(diagnostics.lastTradeTs ?? -Infinity, diagnostics.lastBookTs ?? -Infinity)
  if (!Number.isFinite(newest)) return null
  return Math.max(0, now - newest)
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
