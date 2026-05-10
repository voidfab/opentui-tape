export interface DeskSmokeControls {
  readonly recordSmokeMs: number | null
}

export function parseDeskSmokeControls(argv: ReadonlyArray<string>): DeskSmokeControls {
  let recordSmokeMs: number | null = null
  for (const arg of argv) {
    const [key, value] = splitArg(arg)
    if (key === "--record-smoke-ms" && value !== null) {
      recordSmokeMs = parsePositiveInt(value, "record-smoke-ms")
    }
  }
  return { recordSmokeMs }
}

function splitArg(arg: string): readonly [string, string | null] {
  const idx = arg.indexOf("=")
  if (idx === -1) return [arg, null]
  return [arg.slice(0, idx), arg.slice(idx + 1)]
}

function parsePositiveInt(value: string, label: string): number {
  const n = Number(value)
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${label} must be a positive integer`)
  return n
}
