export const LIVE_TICK_INTERVAL_PRESETS_MS = [200, 100, 50, 25, 10, 5] as const
export const FPS_WARN_PRESETS = [15, 30, 45, 60] as const

export function stepPresetIndex(length: number, current: number, delta: number): number {
  if (!Number.isFinite(length) || length <= 0) return 0
  const max = Math.floor(length) - 1
  const next = Math.floor(current) + Math.trunc(delta)
  return Math.min(max, Math.max(0, next))
}

export function cyclePresetIndex(length: number, current: number): number {
  if (!Number.isFinite(length) || length <= 0) return 0
  return (Math.floor(current) + 1) % Math.floor(length)
}

export function formatTargetTps(intervalMs: number): string {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return "MAX"
  const tps = 1000 / intervalMs
  if (tps >= 100) return tps.toFixed(0)
  if (tps >= 10) return Number.isInteger(tps) ? tps.toFixed(0) : tps.toFixed(1)
  return tps.toFixed(2)
}
