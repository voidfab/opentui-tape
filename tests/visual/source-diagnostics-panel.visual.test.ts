import { describe, expect, test } from "bun:test"
import { SourceDiagnosticsPanelRenderable } from "../../demos/source-diagnostics-panel.ts"
import { renderToFrame } from "./helpers.ts"

describe("SourceDiagnosticsPanel visual", () => {
  test("renders live source summary compactly", async () => {
    const frame = await renderToFrame(42, 1, (ctx, root) => {
      const panel = new SourceDiagnosticsPanelRenderable(ctx, {
        width: 42,
        height: 1,
        summary: {
          health: "ok",
          title: "live",
          details: null,
          rows: [
            { label: "ticks", value: "12", health: "ok" },
            { label: "books", value: "4", health: "ok" },
            { label: "age", value: "300ms", health: "ok" },
          ],
        },
      })
      root.add(panel)
      return panel
    })

    expect(frame).toContain("src live")
    expect(frame).toMatchSnapshot()
  })

  test("renders error details on second row when available", async () => {
    const frame = await renderToFrame(38, 2, (ctx, root) => {
      const panel = new SourceDiagnosticsPanelRenderable(ctx, {
        width: 38,
        height: 2,
        summary: {
          health: "error",
          title: "error",
          details: "book stream disconnected",
          rows: [
            { label: "ticks", value: "3", health: "error" },
            { label: "books", value: "0", health: "error" },
            { label: "errors", value: "1 (books)", health: "error" },
          ],
        },
      })
      root.add(panel)
      return panel
    })

    expect(frame).toContain("book stream disconnected")
    expect(frame).toMatchSnapshot()
  })
})
