/**
 * Drawing the ROUND SETS (R-RESULTS-STRENGTH-MID-01, R-RESULTS-STRENGTH-FINAL-01, owner 2026-12-01: "each round is
 * simulated against 100 random boards of the same round" and "sample from within the 500 most recent snapshots, the
 * same body of boards available to play against").
 *
 * The body: the newest 500 recorded games a table can be seated from (`newestRuns`), which is the server's rolling
 * window (`pool_runs.live`, the newest `pool_live_limit()` eligible runs by id). For one round: 100 boards drawn
 * uniformly at random from that body's boards of the round, with no board twice. The draw is SEEDED, so the same pool
 * always gives the same 100 boards (a board's score must be the same on every device). There is no weighting, no
 * spread by strength and no cap per player: the owner asked for random boards, and a pool that is mostly one
 * player's games gives a set that is mostly that player's boards. `shareOfTopOwner` reports it.
 */
import { makeRng } from '@game/core';

/** How many of the newest recorded games the sets are drawn from: the pool a player is seated against. */
export const ROUND_SETS_WINDOW = 500;

/** The newest `count` of `runs`, which arrive oldest first (the pool's id order, as the tool fetches it). */
export function newestRuns<T>(runs: readonly T[], count: number = ROUND_SETS_WINDOW): T[] {
  return count <= 0 ? [] : runs.slice(-count);
}

/** A stable 32-bit int from a string (the seed of one round's draw). */
export function hashOf(s: string): number {
  let h = 0x811c9dc5 | 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h | 0;
}

/**
 * `count` of the `keys`, drawn at random without replacement, seeded by `seed`. The order `keys` arrive in does not
 * matter (they are sorted first), so the draw depends only on WHICH boards are in the pool. Fewer candidates than
 * `count` returns them all. Returns the picked keys in draw order.
 */
export function drawRandomKeys(keys: readonly string[], count: number, seed: number): string[] {
  const pool = [...new Set(keys)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const rng = makeRng(seed);
  // Fisher-Yates, front to back: position i takes a uniformly random element of what is left.
  const n = Math.min(count, pool.length);
  for (let i = 0; i < n; i++) {
    const j = i + rng.int(pool.length - i);
    const t = pool[i]!; pool[i] = pool[j]!; pool[j] = t;
  }
  return pool.slice(0, n);
}

/** The seed of round `round`'s draw for set `version`. */
export const roundSetSeed = (version: string, round: number): number => hashOf(`${version}|round ${round}`);

/** The largest share (0..1) of `owners` held by one owner (null owners are each their own), and how many distinct. */
export function shareOfTopOwner(owners: readonly (string | null)[]): { top: number; distinct: number } {
  const per = new Map<string, number>();
  let anon = 0;
  for (const o of owners) { if (o === null) anon++; else per.set(o, (per.get(o) ?? 0) + 1); }
  const max = Math.max(0, ...per.values());
  return { top: owners.length ? max / owners.length : 0, distinct: per.size + anon };
}
