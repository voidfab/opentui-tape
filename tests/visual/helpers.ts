import { BoxRenderable, RGBA } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import type { Renderable } from "@opentui/core"

/**
 * Render a single Renderable factory into a fixed-size test buffer and
 * return the resulting character grid as a string.
 *
 * Snapshot-friendly: deterministic output for a given input, includes a
 * Unicode-safe character grid (one row per terminal row, newline-separated).
 *
 * Usage:
 *   const frame = await renderToFrame(40, 12, (ctx, root) => {
 *     const c = new Candle(ctx, { width: 40, height: 12, bars, scale })
 *     root.add(c)
 *     return c
 *   })
 *   expect(frame).toMatchSnapshot()
 */
export async function renderToFrame(
  width: number,
  height: number,
  attach: (ctx: import("@opentui/core").RenderContext, root: BoxRenderable) => Renderable,
): Promise<string> {
  const { renderer, renderOnce, captureCharFrame } = await createTestRenderer({
    width,
    height,
  })

  const ctx = renderer.root.ctx
  const root = new BoxRenderable(ctx, {
    width: "100%",
    height: "100%",
    backgroundColor: RGBA.fromValues(0, 0, 0, 1),
  })
  renderer.root.add(root)
  attach(ctx, root)

  await renderOnce()
  const frame = captureCharFrame()
  renderer.destroy()
  // Prepend a newline so that, in the serialized snapshot, the first
  // rendered row sits on its own line beneath the opening backtick/
  // quote rather than being indented by one column. This makes
  // every row in the snapshot left-aligned at the same visual column,
  // which matters for eyeballing transitions between bars.
  return "\n" + frame
}
