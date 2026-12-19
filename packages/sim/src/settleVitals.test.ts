/**
 * R-SPECTATE-HEALTH-LOSS-01: `settleVitals` is the ONE implementation of the settle's Health/Armor math. The reducer's
 * `settleCombat` sets the run's pools from it and the watch screen reads it at its own strike impact, so the two can
 * never drift. Pinned: for every branch (lobby loss through Armor, lobby win, draw, Practice unlimited and normal,
 * Versus stamped pools, a non-lobby loss) the function's answer is exactly what `settleCombat` leaves on the run, and
 * a lobby settle re-seeds seat 0 from the pools going into the hit (`seatSeed`).
 */
import { describe, expect, it } from 'vitest';
import type { CombatResult } from '@game/core';
import { createLobbyRun, createRun, reduce, settleVitals, type Action, type RunState } from './index';

/** Into a fight with an empty board (a certain loss), pools set, and the result optionally rewritten. */
function fight(s: RunState, pools: { resolve: number; armor: number }, edit?: (r: CombatResult) => CombatResult): RunState {
  s = reduce({ ...s, board: [] as never, ...pools }, { type: 'faceOmen' } as Action);
  expect(s.phase).toBe('combat');
  expect(s.lastCombat?.result).toBe('lose');
  return edit ? { ...s, lastCombat: edit(s.lastCombat!) } : s;
}

function expectMatchesSettle(pre: RunState): ReturnType<typeof settleVitals> {
  const want = settleVitals(pre, pre.lastCombat!);
  const after = reduce(pre, { type: 'settleCombat' } as Action);
  expect(after.combatSettled).toBe(true);
  expect({ resolve: after.resolve, armor: after.armor }).toEqual({ resolve: want.resolve, armor: want.armor });
  if (want.seatSeed) expect({ resolve: after.lobby!.seats[0]!.resolve, armor: after.lobby!.seats[0]!.armor }).toEqual(want.seatSeed);
  return want;
}

const practice = (health: 'unlimited' | 'normal') => createLobbyRun(11, 'aster', {}, 'practice', {
  opponents: 'players', botDifficulty: 3, health, timeMult: 1, tribes: [],
});

describe('settleVitals equals what settleCombat leaves on the run', () => {
  it('a lobby loss: the capped loss damage, through Armor into Health', () => {
    const pre = fight(createLobbyRun(11, 'aster', {}, 'lobby'), { resolve: 30, armor: 1 }, (r) => ({ ...r, playerDamage: 6 }));
    const v = expectMatchesSettle(pre);
    expect(v.armor).toBe(0);
    expect(v.resolve).toBeLessThan(30);
    expect(v.seatSeed).toEqual({ resolve: 30, armor: 1 });
  });

  it('a lobby win and a draw: nothing moves', () => {
    for (const result of ['win', 'draw'] as const) {
      const pre = fight(createLobbyRun(11, 'aster', {}, 'lobby'), { resolve: 30, armor: 4 }, (r) => ({ ...r, result, playerDamage: 0 }));
      expect(expectMatchesSettle(pre)).toMatchObject({ resolve: 30, armor: 4 });
    }
  });

  it('Practice on unlimited health takes nothing; on normal health it takes the lobby hit', () => {
    const free = expectMatchesSettle(fight(practice('unlimited'), { resolve: 30, armor: 2 }));
    expect(free).toEqual({ resolve: 30, armor: 2 });
    const normal = expectMatchesSettle(fight(practice('normal'), { resolve: 30, armor: 2 }));
    expect(normal.resolve + normal.armor).toBeLessThan(32);
  });

  it('Versus lands the resolver\'s stamped pools (and nothing without them)', () => {
    const lobby = fight(createLobbyRun(11, 'aster', {}, 'lobby'), { resolve: 30, armor: 2 });
    const vs = { ...lobby, mode: 'versus' } as RunState;
    expect(expectMatchesSettle({ ...vs, lastCombat: { ...vs.lastCombat!, versusVitals: { health: 21, armor: 3 } } })).toEqual({ resolve: 21, armor: 3 });
    expect(expectMatchesSettle(vs)).toEqual({ resolve: 30, armor: 2 });
  });

  it('a run with no lobby: a loss takes playerDamage, Armor first', () => {
    const pre = fight(createRun(7, 'aster'), { resolve: 30, armor: 2 }, (r) => ({ ...r, playerDamage: 5 }));
    expect(pre.lobby).toBeFalsy();
    expect(expectMatchesSettle(pre)).toEqual({ resolve: 27, armor: 0 });
  });
});
