import {
  collectSourceSample,
  type DemoSourceAdapter,
  type DemoSourceSample,
} from "./source-adapter.ts"
import type { DemoSourceArgs } from "./source-controls.ts"

export interface DeribitPreflightOptions {
  readonly args: DemoSourceArgs
  readonly tradeLimit?: number
  readonly bookLimit?: number
}

export interface DeribitPreflightResult {
  readonly sample: DemoSourceSample
  readonly diagnostics: readonly string[]
}

export interface DeribitAdapterFactoryOptions {
  readonly reconnectMaxAttempts?: number
}

interface DeribitModule {
  readonly DeribitJsonRpcPublicClient: new (options?: unknown) => unknown
  readonly DeribitSourceAdapter: new (options: { readonly client: unknown }) => DemoSourceAdapter
}

export async function runDeribitPreflight(options: DeribitPreflightOptions): Promise<DeribitPreflightResult> {
  const diagnostics: string[] = []
  const adapter = await createDeribitDemoSource({ reconnectMaxAttempts: 1 })
  const sample = await collectSourceSample(adapter, {
    instrumentId: options.args.instrumentId,
    tradeLimit: options.tradeLimit ?? 3,
    bookLimit: options.bookLimit ?? 1,
    depth: options.args.depth,
    timeoutMs: options.args.timeoutMs,
  })
  diagnostics.push(`deribit preflight ticks=${sample.ticks.length} books=${sample.books.length}`)
  return { sample, diagnostics }
}

export async function createDeribitDemoSource(
  options: DeribitAdapterFactoryOptions = {},
): Promise<DemoSourceAdapter> {
  const mod = await loadDeribitModule()
  const client = new mod.DeribitJsonRpcPublicClient({
    reconnectMaxAttempts: options.reconnectMaxAttempts ?? 1,
  })
  return new mod.DeribitSourceAdapter({ client })
}

export function formatDeribitPreflight(result: DeribitPreflightResult): string {
  const lastTick = result.sample.ticks.at(-1)
  const lastBook = result.sample.books.at(-1)
  const bestBid = lastBook?.bids[0]?.price
  const bestAsk = lastBook?.asks[0]?.price
  return [
    `ticks=${result.sample.ticks.length}`,
    `books=${result.sample.books.length}`,
    lastTick === undefined ? "last=-" : `last=${lastTick.price}`,
    bestBid === undefined && bestAsk === undefined ? "book=-" : `book=${bestBid ?? "-"}x${bestAsk ?? "-"}`,
  ].join(" · ")
}

async function loadDeribitModule(): Promise<DeribitModule> {
  const moduleUrl = new URL("../../tape-sources/packages/deribit/src/index.ts", import.meta.url).href
  const mod = await import(moduleUrl) as Partial<DeribitModule>
  if (typeof mod.DeribitJsonRpcPublicClient !== "function" || typeof mod.DeribitSourceAdapter !== "function") {
    throw new Error("Deribit source module did not expose the expected adapter classes")
  }
  return mod as DeribitModule
}
