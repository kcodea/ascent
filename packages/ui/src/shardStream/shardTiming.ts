/** SHARD STREAM's clock (R-FX-CONSUME-SHARDS-01), on its own so the beat planner can read it without loading the renderer. */
/** The timing, ms at 1x. `burst` = the meal shatters; `hit` = the last mist lands and the number goes up. */
export const SHARD = {
  quiver: 30, burst: 220,
  /** The last shard is gone. */
  crumbled: 500,
  /** The mist has left the meal's slot: the Shop row may close, or a refill may land in it. */
  slotFree: 620,
  hit: 710, end: 1190,
} as const;
