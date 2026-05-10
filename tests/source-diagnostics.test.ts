import { describe, expect, test } from "bun:test"
import {
  formatSourceDiagnostics,
  initialSourceDiagnostics,
  sourceDiagnosticsWithError,
  sourceDiagnosticsWithEvent,
  sourceDiagnosticsWithPhase,
  sourceDiagnosticsWithSample,
} from "../demos/source-diagnostics.ts"

describe("demo source diagnostics", () => {
  test("formats synthetic source compactly", () => {
    expect(formatSourceDiagnostics(initialSourceDiagnostics())).toBe("source=synthetic")
  })

  test("tracks preflight sample counts and latest timestamps", () => {
    const diagnostics = sourceDiagnosticsWithSample(initialSourceDiagnostics("preflight"), {
      ticks: [{ ts: 100 }, { ts: 200 }],
      books: [{ ts: 150 }],
    })

    expect(formatSourceDiagnostics(diagnostics)).toBe("preflight t=2 b=1")
    expect(formatSourceDiagnostics(diagnostics, { now: 7_000 })).toBe("preflight t=2 b=1 stale=7s")
  })

  test("tracks live events per stream", () => {
    let diagnostics = sourceDiagnosticsWithPhase(initialSourceDiagnostics(), "connecting")
    diagnostics = sourceDiagnosticsWithEvent(diagnostics, "trades", 1_000)
    diagnostics = sourceDiagnosticsWithEvent(diagnostics, "books", 1_100)

    expect(formatSourceDiagnostics(diagnostics, { now: 1_500 })).toBe("live t=1 b=1")
  })

  test("tracks stream errors without losing counts", () => {
    let diagnostics = initialSourceDiagnostics("live")
    diagnostics = sourceDiagnosticsWithEvent(diagnostics, "trades", 1_000)
    diagnostics = sourceDiagnosticsWithError(diagnostics, "books", new Error("book stream failed loudly"))

    expect(diagnostics.lastErrorMessage).toBe("book stream failed loudly")
    expect(formatSourceDiagnostics(diagnostics)).toBe("error t=1 b=0 err=1/books")
  })
})
