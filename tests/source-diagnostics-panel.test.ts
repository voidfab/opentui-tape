import { describe, expect, test } from "bun:test"
import {
  formatSourceDiagnosticsPanelDetail,
  formatSourceDiagnosticsPanelLine,
} from "../demos/source-diagnostics-panel.ts"
import type { DemoSourceSummary } from "../demos/source-diagnostics.ts"

describe("source diagnostics panel text", () => {
  test("formats live counts with explicit key/value tokens", () => {
    expect(formatSourceDiagnosticsPanelLine(summary({
      health: "ok",
      title: "live",
      rows: [
        ["ticks", "12", "ok"],
        ["books", "4", "ok"],
        ["age", "300ms", "ok"],
      ],
    }))).toBe("src live · t=12 b=4 age=300ms")
  })

  test("keeps stale health visible when the source phase is still live", () => {
    expect(formatSourceDiagnosticsPanelLine(summary({
      health: "stale",
      title: "live",
      rows: [
        ["ticks", "1", "stale"],
        ["books", "1", "stale"],
        ["age", "7s", "stale"],
      ],
    }))).toBe("src live/stale · t=1 b=1 age=7s")
  })

  test("compacts stream errors for narrow footer rows", () => {
    expect(formatSourceDiagnosticsPanelLine(summary({
      health: "error",
      title: "error",
      rows: [
        ["ticks", "3", "error"],
        ["books", "0", "error"],
        ["errors", "1 (books)", "error"],
      ],
    }))).toBe("src error · t=3 b=0 err=1/books")
  })

  test("truncates details with ascii ellipsis when width is tight", () => {
    const s = summary({
      health: "error",
      title: "error",
      details: "book stream disconnected because the socket closed",
    })

    expect(formatSourceDiagnosticsPanelDetail(s, 24)).toBe("book stream disconnec...")
    expect(formatSourceDiagnosticsPanelDetail(s, 3)).toBe("boo")
  })
})

function summary(input: {
  readonly health: DemoSourceSummary["health"]
  readonly title: string
  readonly details?: string | null
  readonly rows?: readonly [string, string, DemoSourceSummary["health"]][]
}): DemoSourceSummary {
  return {
    health: input.health,
    title: input.title,
    details: input.details ?? null,
    rows: (input.rows ?? []).map(([label, value, health]) => ({ label, value, health })),
  }
}
