import { describe, expect, test } from "bun:test"
import { Heatmap } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

describe("Heatmap visual", () => {
  test("2x2 grid scales to a 4x2 pane", async () => {
    const frame = await renderToFrame(4, 2, (ctx, root) => {
      const heatmap = new Heatmap(ctx, {
        width: 4, height: 2,
        columns: 2, rows: 2,
        values: [0, 0.33, 0.66, 1],
        min: 0, max: 1,
      })
      root.add(heatmap)
      return heatmap
    })
    expect(frame).toMatchSnapshot()
  })

  test("setGrid replaces values and dimensions", async () => {
    const frame = await renderToFrame(3, 2, (ctx, root) => {
      const heatmap = new Heatmap(ctx, {
        width: 3, height: 2,
        columns: 1, rows: 1,
        values: [0],
        min: 0, max: 1,
      })
      heatmap.setGrid([0, 0.5, 1, 1, 0.5, 0], 3, 2)
      root.add(heatmap)
      return heatmap
    })
    expect(frame).toMatchSnapshot()
  })

  test("non-finite cells leave background spaces", async () => {
    const frame = await renderToFrame(3, 1, (ctx, root) => {
      const heatmap = new Heatmap(ctx, {
        width: 3, height: 1,
        columns: 3, rows: 1,
        values: [0, Number.NaN, 1],
        min: 0, max: 1,
      })
      root.add(heatmap)
      return heatmap
    })
    expect(frame).toMatchSnapshot()
  })
})
