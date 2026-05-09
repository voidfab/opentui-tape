export function moveOptionSelectionIndex(index: number, delta: number, length: number): number {
  const count = Math.max(0, Math.floor(length))
  if (count <= 0) return 0
  const current = Number.isInteger(index) ? index : 0
  return mod(current + delta, count)
}

function mod(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor
}
