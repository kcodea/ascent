/** R-LIVE-RANKED-ONLY-01: the Live Games list keeps ranked lobby games and Ranked Duos only, even from a stale Worker. */
import { describe, expect, it } from 'vitest';
import { liveListed } from './liveRemote';

describe('liveListed (R-LIVE-RANKED-ONLY-01)', () => {
  it('keeps a ranked lobby game (no mode) and Ranked Duos; drops Practice, casual and Versus', () => {
    expect(([null, undefined, 'ranked_duos'] as const).map((mode) => liveListed({ mode }))).toEqual([true, true, true]);
    expect((['practice', 'casual', 'duel', 'group', 'duos'] as const).map((mode) => liveListed({ mode }))).toEqual([false, false, false, false, false]);
  });
});
