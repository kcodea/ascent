/**
 * TURN COUNTDOWNS (R-TEXT-TURN-PIPS-01): the numbers every turn-pips badge draws come from `turnCountdown.ts`. These
 * pin each helper to the rule the engine actually fires on, by running the engine, so the badge cannot drift.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from './index';
import { applyEndOfTurn } from './recruit';
import {
  endOfTurnCadenceCountdown, endOfTurnCadenceDue, heroPowerTurnCountdown, questRepeatCountdown, runeTurnCountdown,
  PREPARATION_LOCK_TURNS, RUNESMITH_FORGE_WAVE, SUMMIT_TURNS,
} from './turnCountdown';
import { SUMMIT_TURNS as REDUCER_SUMMIT_TURNS } from './reducer';

const card = (uid: string, cardId: string): BoardCard =>
  ({ uid, cardId, tribe: CARD_INDEX[cardId]?.tribe ?? 'neutral', attack: 1, health: 1, keywords: [], golden: false });

describe('End of Turn cadence (Bellringer Voss): the countdown matches the real End of Turn, turn by turn', () => {
  it('turnsLeft 0 in the Shop exactly on the turns Voss copies its neighbour, 12 turns', () => {
    let s: RunState = { ...createRun(1), phase: 'recruit', board: [card('left', 'stray'), card('bv', 'n2_bellringer')], hand: [] };
    for (let turn = 1; turn <= 12; turn++) {
      const voss = s.board.find((c) => c.uid === 'bv')!;
      const tick = voss.eotTick ?? 0;
      const shop = endOfTurnCadenceCountdown(tick, 2);
      const handBefore = s.hand.length;
      const next = { ...s, hand: [...s.hand], board: s.board.map((c) => ({ ...c })) };
      applyEndOfTurn(next);
      const fired = next.hand.length > handBefore;
      expect(shop.turnsLeft === 0, `turn ${turn}: ready exactly when it fires`).toBe(fired);
      expect(endOfTurnCadenceDue(tick, 2)).toBe(fired);
      // After the End of Turn (the fight), the count runs from the next turn: a full period right after it fired.
      const after = endOfTurnCadenceCountdown(next.board.find((c) => c.uid === 'bv')!.eotTick ?? 0, 2, true);
      expect(after.turnsLeft, `turn ${turn}: combat`).toBe(fired ? 2 : 1);
      s = { ...next, hand: [] };
    }
  });
  // Owner 2026-12-03: "when it is placed, the pip should show [empty]. at the start of the next turn it should fill and
  // pulse showing that this turn it'll copy." All four cadence minions, played fresh (no tick yet), 12 turns each: the
  // Shop gem is gold exactly on the turns whose End of Turn really fires the card.
  it.each([['n2_bellringer', 2], ['b2_stonehorn', 2], ['moneymaker', 2], ['frontdrake', 3]] as const)('%s (every %i): gold exactly on its firing turns, empty when placed', (cardId, every) => {
    const fresh: BoardCard = { ...card('m', cardId) }; // eotTick undefined, as a freshly played card is
    let s: RunState = { ...createRun(1), phase: 'recruit', tier: 6, board: [card('left', 'stray'), fresh], hand: [card('h', 'stray')] };
    const fired: boolean[] = [];
    for (let turn = 1; turn <= 12; turn++) {
      const tick = s.board.find((c) => c.uid === 'm')!.eotTick ?? 0;
      const gold = endOfTurnCadenceCountdown(tick, every).turnsLeft === 0;
      const before = s.hand.length;
      const next = { ...s, hand: [...s.hand], board: s.board.map((c) => ({ ...c })) };
      applyEndOfTurn(next);
      const didFire = next.hand.length > before;
      fired.push(didFire);
      expect(gold, `turn ${turn}: gold exactly when it fires`).toBe(didFire);
      if (turn === 1) expect(gold, 'empty on the turn it is placed').toBe(false);
      s = { ...next, hand: [card('h', 'stray')] };
    }
    expect(fired.filter(Boolean)).toHaveLength(Math.floor(12 / every));
  });
  it('the period is the cadence; one more pip each turn', () => {
    expect([0, 1, 2, 3, 4, 5].map((t) => endOfTurnCadenceCountdown(t, 3))).toEqual([
      { period: 3, turnsLeft: 2 }, { period: 3, turnsLeft: 1 }, { period: 3, turnsLeft: 0 },
      { period: 3, turnsLeft: 2 }, { period: 3, turnsLeft: 1 }, { period: 3, turnsLeft: 0 },
    ]);
  });
});

describe('hero power countdowns read the engine state', () => {
  const run = (heroId: string, wave: number, extra: Partial<RunState> = {}): RunState =>
    ({ ...createRun(3, heroId), phase: 'recruit', wave, ...extra } as RunState);

  it('Runesmith: a 5-turn wait to the turn-5 forge (the reducer opens it on RUNESMITH_FORGE_WAVE)', () => {
    expect(RUNESMITH_FORGE_WAVE).toBe(5);
    expect([1, 2, 3, 4].map((w) => heroPowerTurnCountdown(run('runesmith', w), 'runeforge'))).toEqual(
      [4, 3, 2, 1].map((turnsLeft) => ({ period: 5, turnsLeft })));
    expect(heroPowerTurnCountdown(run('runesmith', 5), 'runeforge')).toBeNull();
    expect(heroPowerTurnCountdown(run('runesmith', 3), 'runeforge', { spent: true })).toBeNull();
  });
  it('Runeguard: the wait to the booked Epic forge (epicForgeWave)', () => {
    const r = run('runeguard', 3);
    expect(r.epicForgeWave).toBe(8);
    expect(heroPowerTurnCountdown(r, 'epicRuneforge')).toEqual({ period: 8, turnsLeft: 5 });
  });
  it('Gambler: the lock\'s period is the roll that set it; Aster\'s is Preparation\'s lock', () => {
    expect(heroPowerTurnCountdown(run('gambler', 4, { heroDiceRoll: 5 }), 'dice', { lockTurns: 3 })).toEqual({ period: 5, turnsLeft: 3 });
    expect(heroPowerTurnCountdown(run('gambler', 4, { heroDiceRoll: 5 }), 'dice', { lockTurns: 0 })).toBeNull();
    expect(heroPowerTurnCountdown(run('aster', 4), 'preparation', { lockTurns: 1 })).toEqual({ period: PREPARATION_LOCK_TURNS, turnsLeft: 1 });
  });
  it('Cassen: the commission\'s delay is the period, its due turn the end', () => {
    const r = run('cassen', 4, { commission: { kind: 'discover', dueWave: 6 } } as Partial<RunState>);
    expect(heroPowerTurnCountdown(r, 'commission')).toEqual({ period: 3, turnsLeft: 2 });
    expect(heroPowerTurnCountdown(run('cassen', 4), 'commission')).toBeNull();
  });
});

describe('rune and quest countdowns', () => {
  it('Rune of the Deep (every 2 turn setups): tick 1 of 2 pays next turn', () => {
    const r = { ...createRun(1), runeDeep: 3, runeDeepEvery: 2, runeDeepTick: 1 } as unknown as RunState;
    expect(runeTurnCountdown(r, 'rune_deep')).toEqual({ period: 2, turnsLeft: 1, atStart: true });
  });
  it('Rune of the Summit: the wait to turn 9, then 9 to 11, then nothing', () => {
    expect(REDUCER_SUMMIT_TURNS).toBe(SUMMIT_TURNS);
    const at = (wave: number) => runeTurnCountdown({ ...createRun(1), runeSummit: true, wave } as unknown as RunState, 'rune_summit');
    expect(at(4)).toEqual({ period: 9, turnsLeft: 5, atStart: true });
    expect(at(10)).toEqual({ period: 2, turnsLeft: 1, atStart: true });
    expect(at(11)).toBeNull();
  });
  it('a quest repeat reads the pending grant', () => {
    const r = { ...createRun(1), pendingQuestRewards: [{ questId: 'q', turnsLeft: 1 }] } as RunState;
    expect(questRepeatCountdown(r, 'q', 2)).toEqual({ period: 2, turnsLeft: 1, atStart: true });
    expect(questRepeatCountdown(r, 'other', 2)).toBeNull();
  });
});
