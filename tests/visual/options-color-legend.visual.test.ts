import { describe, expect, test } from "bun:test"
import { OptionColorLegendRenderable } from "../../demos/options-color-legend.ts"
import { renderToFrame } from "./helpers.ts"

describe("OptionColorLegend visual", () => {
  test("renders min label, true-colour swatches, and max label", async () => {
    const frame = await renderToFrame(28, 1, (ctx, root) => {
      const legend = new OptionColorLegendRenderable(ctx, {
        width: 28,
        height: 1,
        metric: "iv",
        domain: { min: 0.2, max: 0.65 },
        heatmapTheme: "surface",
        swatches: 8,
      })
      root.add(legend)
      return legend
    })

    expect(frame).toContain("20%")
    expect(frame).toContain("65%")
    expect(frame).toMatchSnapshot()
  })
})
