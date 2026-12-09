/**
 * Polling cadences (ms) for TanStack Query hooks. Centralized so pages that
 * render the same resource agree on one interval: shared query keys only
 * share the cache when every consumer polls at the same pace.
 */
export const POLL = {
  /** Fast-forward the event cursor after a gap. */
  eventCatchup: 250,
  /** Instance detail while the instance is transitioning (scheduled, starting, …). */
  instanceBusy: 2_000,
  /** Instance lists and log following. */
  instanceList: 3_000,
  /** Live views: summaries, GPUs, live events, settled instance detail, unprobed runtimes. */
  live: 5_000,
  /** Fleet-wide views: backends and gateways lists, instance runs, placement plans. */
  fleet: 10_000,
  /** Gateway resource lists. */
  gatewayList: 15_000,
  /** Settled views: API keys, probed runtimes, gateway usage. */
  settled: 30_000,
  /** Runtime model caches, which change rarely. */
  runtimeModels: 60_000,
} as const
