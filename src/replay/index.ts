/**
 * Deterministic replay primitives.
 *
 * Library-internal: powers the demo's reproducible price walk and the
 * long-stream snapshot tests. Also useful for downstream consumers
 * building their own deterministic regression suites — accept any of
 * these in your own factories rather than calling `Math.random` so
 * tests stay byte-stable across runs.
 */

export { seededPrng, gaussianFrom } from "./prng.ts"
export {
  syntheticTicks, take, collect,
  type SyntheticTicksOptions,
} from "./synthetic.ts"
export {
  syntheticBookEvolver,
  type SyntheticBookOptions, type SyntheticBookEvolver,
} from "./synthetic-book.ts"
export {
  writeTicksJsonl, encodeTicksJsonl,
  readTicksJsonl, decodeTicksJsonl, loadTicksJsonl,
  type ReadTicksJsonlOptions,
} from "./jsonl.ts"
export {
  writeBookSnapshotsJsonl, appendBookSnapshotsJsonl,
  encodeBookSnapshotsJsonl, decodeBookSnapshotsJsonl,
  readBookSnapshotsJsonl, loadBookSnapshotsJsonl,
} from "./book-jsonl.ts"
export {
  aggregateTicksToBars,
  type AggregateTicksOptions,
} from "./aggregate.ts"
