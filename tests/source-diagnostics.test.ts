import { describe, expect, test } from "bun:test"
import {
  formatSourceDiagnostics,
  initialSourceDiagnostics,
  sourceDiagnosticsWithError,
  sourceDiagnosticsWithEvent,
  sourceDiagnosticsWithPhase,
  sourceDiagnosticsWithSample,
  summarizeSourceDiagnostics,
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

  test("flags stale when either observed stream ages out", () => {
    let diagnostics = sourceDiagnosticsWithPhase(initialSourceDiagnostics(), "connecting")
    diagnostics = sourceDiagnosticsWithEvent(diagnostics, "trades", 10_000)
    diagnostics = sourceDiagnosticsWithEvent(diagnostics, "books", 1_000)

    expect(formatSourceDiagnostics(diagnostics, { now: 10_500 })).toBe("live t=1 b=1 stale=10s")
    expect(summarizeSourceDiagnostics(diagnostics, { now: 10_500 })).toMatchObject({
      health: "stale",
      rows: [
        { label: "ticks", value: "1", health: "stale" },
        { label: "books", value: "1", health: "stale" },
        { label: "age", value: "10s", health: "stale" },
      ],
    })
  })

  test("tracks stream errors without losing counts", () => {
    let diagnostics = initialSourceDiagnostics("live")
    diagnostics = sourceDiagnosticsWithEvent(diagnostics, "trades", 1_000)
    diagnostics = sourceDiagnosticsWithError(diagnostics, "books", new Error("book stream failed loudly"))

    expect(diagnostics.lastErrorMessage).toBe("book stream failed loudly")
    expect(formatSourceDiagnostics(diagnostics)).toBe("error t=1 b=0 err=1/books")
  })

  test("summarizes diagnostics for dashboard status surfaces", () => {
    let diagnostics = sourceDiagnosticsWithPhase(initialSourceDiagnostics(), "connecting")
    diagnostics = sourceDiagnosticsWithEvent(diagnostics, "trades", 1_000)
    diagnostics = sourceDiagnosticsWithEvent(diagnostics, "books", 1_100)

    expect(summarizeSourceDiagnostics(diagnostics, { now: 1_500 })).toEqual({
      health: "ok",
      title: "live",
      details: null,
      rows: [
        { label: "ticks", value: "1", health: "ok" },
        { label: "books", value: "1", health: "ok" },
        { label: "age", value: "500ms", health: "ok" },
      ],
    })
  })

  test("summary elevates stale and error states", () => {
    let diagnostics = sourceDiagnosticsWithEvent(initialSourceDiagnostics("live"), "trades", 1_000)
    expect(summarizeSourceDiagnostics(diagnostics, { now: 8_000 }).health).toBe("stale")

    diagnostics = sourceDiagnosticsWithError(diagnostics, "books", new Error("socket closed unexpectedly"))
    expect(summarizeSourceDiagnostics(diagnostics, { now: 8_000 })).toEqual({
      health: "error",
      title: "error",
      details: "socket closed unexpectedly",
      rows: [
        { label: "ticks", value: "1", health: "error" },
        { label: "books", value: "0", health: "error" },
        { label: "age", value: "7s", health: "stale" },
        { label: "errors", value: "1 (books)", health: "error" },
      ],
    })
  })
})
