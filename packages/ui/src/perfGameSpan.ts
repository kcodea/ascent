import type { PerfBucket } from './perfMonitor';

/**
 * ONE SPEED REPORT PER FINISHED GAME (R-PERF-REPORT-EACH-GAME-01). The sampler runs for the whole sitting, so this says
 * which of its seconds belong to the game being played: a new game starts a fresh span, and a finished one is taken once.
 */
type RunLike = { seed: number; phase: string } | null | undefined;
const over = (r: RunLike): boolean => r?.phase === 'gameover' || r?.phase === 'victory';

/** Did this store change put a different game on screen? (A new run, a Continue, or a rematch on the same seed.) */
export const gameStarted = (prev: RunLike, next: RunLike): boolean =>
  !!next && !over(next) && (!prev || prev.seed !== next.seed || over(prev));

export function perfGameSpan() {
  let from = -Infinity;
  let taken = false;
  return {
    /** A game begins; `now` is the newest bucket's time (undefined before the first). */
    start(now: number | undefined): void { from = now ?? -Infinity; taken = false; },
    /** This game's buckets, or null when it was already reported or is shorter than `minSeconds` of visible play. */
    take(buckets: readonly PerfBucket[], minSeconds: number): PerfBucket[] | null {
      if (taken) return null;
      const mine = buckets.filter((b) => b.t > from);
      if (mine.filter((b) => !b.hidden).length < minSeconds) return null;
      taken = true;
      return mine;
    },
  };
}
