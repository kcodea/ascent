import { describe, expect, it } from 'vitest';
import type { RunState } from '@game/sim';
import { fightsOf, gameSoFar, streakOf } from './gameSoFar';

type Enc = { round: number; a: string; b: string; outcome: 'win' | 'lose' | 'draw'; damageToA: number; damageToB: number; fought: boolean; bye?: string };
const lobby = (encounters: Enc[]): RunState['lobby'] => ({ seats: [{ id: 's0' }, { id: 's1' }, { id: 's2' }], encounters } as unknown as RunState['lobby']);
const src = (encounters: Enc[], extra: Partial<RunState> = {}) => ({ lobby: lobby(encounters), history: [], goldSpent: 0, triplesMade: 0, tally: undefined, ...extra });

describe('the game so far (R-SPECTATE-GAMESOFAR-01)', () => {
  it('reads the player\'s fought rounds from the lobby log, from the player\'s side, with the damage both ways', () => {
    const enc: Enc[] = [
      { round: 2, a: 's1', b: 's0', outcome: 'win', damageToA: 0, damageToB: 5, fought: true }, // s1 beat me: I lost, took 5
      { round: 1, a: 's0', b: 's2', outcome: 'win', damageToA: 0, damageToB: 3, fought: true }, // I won, dealt 3
      { round: 1, a: 's1', b: 's2', outcome: 'draw', damageToA: 0, damageToB: 0, fought: true }, // not mine
      { round: 3, a: 's0', b: 's1', outcome: 'draw', damageToA: 0, damageToB: 0, fought: false }, // never fought
      { round: 3, a: 's0', b: 's2', outcome: 'lose', damageToA: 4, damageToB: 0, fought: true, bye: 's0' }, // a ghost fight
    ];
    expect(fightsOf({ lobby: lobby(enc), history: [] })).toEqual([
      { round: 1, outcome: 'win', dealt: 3, taken: 0 },
      { round: 2, outcome: 'lose', dealt: 0, taken: 5 },
      { round: 3, outcome: 'lose', dealt: 0, taken: 4 },
    ]);
    const g = gameSoFar(src(enc, { goldSpent: 41, triplesMade: 2 }));
    expect([g.w, g.l, g.t]).toEqual([1, 2, 0]);
    expect(g.dealt).toBe(3);
    expect(g.taken).toBe(9);
    expect(g.streak).toEqual({ kind: 'lose', n: 2 });
    expect(g.gold).toBe(41);
    expect(g.triples).toBe(2);
  });

  it('the tally: Refreshes, bought and sold, and the latest Tier reached with its round; absent means unknown, not 0', () => {
    expect(gameSoFar(src([])).rolls).toBeNull();
    const g = gameSoFar(src([], { tally: { rolls: 9, bought: 12, tierWave: { 2: 2, 3: 4, 4: 6 } } }));
    expect([g.rolls, g.bought, g.sold]).toEqual([9, 12, 0]);
    expect(g.tierUp).toEqual({ tier: 4, round: 6 });
  });

  it('a run with no lobby falls back to its history: outcomes, no damage', () => {
    const g = gameSoFar({ lobby: undefined, history: ['win', 'win', 'draw'], goldSpent: 0, triplesMade: 0, tally: undefined });
    expect(g.fights.map((f) => f.outcome)).toEqual(['win', 'win', 'draw']);
    expect(g.dealt).toBeNull();
    expect(g.streak).toBeNull(); // a tie ends a streak
    expect(streakOf([{ round: 1, outcome: 'win', dealt: 1, taken: 0 }, { round: 2, outcome: 'win', dealt: 1, taken: 0 }])).toEqual({ kind: 'win', n: 2 });
  });
});
