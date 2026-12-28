import { describe, it, expect } from 'vitest';
import { CARD_INDEX, poolFor } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from './index';
import { applyEndOfTurn } from './recruit';

/**
 * R-FX-REINFORCING-ALE-01, the engine's half: every resolution of a Reinforcing Ale names exactly the hand cards IT gave and who cast it, so
 * the UI can carry those cards, and no other, off the table and into the hand. Presentation only.
 */
const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const run = (over: Partial<RunState> = {}): RunState => ({
  ...createRun(1), setId: 'set2', phase: 'recruit', embers: 20, tier: 6, tribes: ['dwarf'], shop: [],
  pool: Object.fromEntries(poolFor('set2').buyable.map((c) => [c.id, 5])), board: [body('l', 'dw_brakka')], hand: [body('ale', 'wo_reinforcement')], ...over,
} as RunState);
const play = (s: RunState): RunState => reduce(s, { type: 'play', uid: 'ale' });
const newcomers = (before: RunState, after: RunState): string[] => { const had = new Set(before.hand.map((c) => c.uid)); return after.hand.filter((c) => !had.has(c.uid)).map((c) => c.uid); };
const FILL = ['pup', 'k_gemline', 'dw_foreman', 'knit', 'dw_orin', 'dm_velvet', 'karthus', 'b2_echohorn', 'stray'].map((id, i) => body(`f${i}`, id));

describe('a Reinforcing Ale says which cards it gave', () => {
  it('from your hand: the one new minion, by its uid', () => {
    const s = run(), next = play(s);
    expect(newcomers(s, next)).toHaveLength(1);
    expect(next.aleRecruitFx).toEqual([{ uids: newcomers(s, next), source: { kind: 'hand' }, phase: 'recruit' }]);
  });
  it('with Edward Keg-hands it is ONE cast that gave two, and three when he is Gilded (R-EDWARD-01)', () => {
    for (const [golden, n] of [[false, 2], [true, 3]] as const) {
      const s = run({ board: [body('l', 'dw_brakka'), body('e', 'dw_edward', { golden })] }), next = play(s);
      expect(next.aleRecruitFx).toHaveLength(1);
      expect(next.aleRecruitFx![0]!.uids).toHaveLength(n);
      expect(next.aleRecruitFx![0]!.uids).toEqual(newcomers(s, next));
    }
  });
  it('one free place: Edward\'s cast gives one card and names one', () => {
    const s = run({ board: [body('l', 'dw_brakka'), body('e', 'dw_edward')], hand: [body('ale', 'wo_reinforcement'), ...FILL] }), next = play(s);
    expect(next.aleRecruitFx![0]!.uids).toEqual(newcomers(s, next));
    expect(next.aleRecruitFx![0]!.uids).toHaveLength(1);
  });
  it('nothing given, nothing named: an End of Turn cast into a full hand', () => {
    const s = run({ hand: [...FILL, body('f9', 'dw_chef')], questRecurringEndOfTurn: ['recastFirstSpell'], firstSpellThisTurnId: 'wo_reinforcement' } as Partial<RunState>);
    applyEndOfTurn(s);
    expect(s.hand).toHaveLength(10);
    expect(s.aleRecruitFx!.length).toBeGreaterThan(0);
    for (const r of s.aleRecruitFx!) expect(r).toMatchObject({ uids: [], phase: 'endOfTurn', source: { kind: 'rune' } });
  });
  it('is gone with the next action', () => {
    const next = play(run());
    expect(reduce(next, { type: 'roll' }).aleRecruitFx ?? []).toEqual([]);
  });
  it('any other spell that gives a card names none', () => {
    const s = run({ hand: [body('ale', 'onthehouse')] }), next = play(s);
    expect(next.hand.length).toBeGreaterThan(0);
    expect(next.aleRecruitFx ?? []).toEqual([]);
  });
});
