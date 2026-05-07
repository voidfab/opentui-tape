import type { DepthViewMode } from "../src/index.ts"

export const DEPTH_VIEW_MODES = ["level", "cumulativeFromMid"] as const satisfies readonly DepthViewMode[]
export const DEPTH_PRICE_GROUPS = [null, 0.01, 0.1, 1] as const

export function formatDepthViewMode(mode: DepthViewMode): string {
  return mode === "cumulativeFromMid" ? "cum" : "level"
}

export function formatDepthPriceGroup(group: (typeof DEPTH_PRICE_GROUPS)[number]): string {
  return group === null ? "raw" : group.toString()
}
