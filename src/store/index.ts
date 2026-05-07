/**
 * `tape-store` v0 — durable append-only tick storage.
 *
 * Lives under `opentui-tape/store` while the API stabilises. Per
 * DESIGN §8, the long-term home is a separate package; building it
 * here for now lets the API evolve against tape's actual usage and
 * keeps the test surface consolidated. Extraction is a one-day port
 * once the surface settles (the import surface is the only coupling).
 */

export { TapeStore, type TapeStoreOptions } from "./tape-store.ts"
