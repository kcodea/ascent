/**
 * GRIFF: "When a DIFFERENT friendly Beast dies in combat" (owner 2026-12-11: "Change griff to 'when a different beast'
 * so that griffs don't trigger themselves"; R-GRIFF-DIFFERENT-01). A dying Griff never summons a Griff: not its own
 * copy, not another Griff's copy, not a Griff played to the board. Every case drives the real `simulate()`.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type CombatSideState, type QuestCombatMods } from '@game/core';
import { CARD_INDEX } from '@game/content';

const bm = (cardId: string, uid: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId, attack, health, sourceUid: uid, keywords: [...(CARD_INDEX[cardId]?.keywords ?? [])], ...extra } as BoardMinion);
const NEST = { runeGriffsNest: true } as QuestCombatMods;
type Hand = NonNullable<CombatSideState['handMinions']>;
const griffs = (n: number): Hand =>
  Array.from({ length: n }, (_, i) => ({ uid: `g${i}`, cardId: 'b2_griff', attack: 3, health: 3, keywords: [], golden: false }));
const wall = (): BoardMinion[] => [bm('nanobot', 'w', 50, 5000)];
const fight = (ours: BoardMinion[], mine: Partial<CombatSideState>, side: 'player' | 'enemy' = 'player') => {
  const a = combatSide({ tier: 6, tribes: ['beast'], ...mine });
  const b = combatSide({ tier: 1 });
  return side === 'player' ? simulate(ours, wall(), makeRng(5), CARD_INDEX, a, b) : simulate(wall(), ours, makeRng(5), CARD_INDEX, b, a);
};
const summons = (events: readonly CombatEvent[], side: 'player' | 'enemy' = 'player') =>
  events.filter((e): e is Extract<CombatEvent, { type: 'summon' }> => e.type === 'summon' && e.side === side && e.minion.cardId === 'b2_griff');
const deaths = (events: readonly CombatEvent[], uid: string) => events.filter((e) => e.type === 'death' && e.target === uid).length;

describe('Griff: a different friendly Beast (R-GRIFF-DIFFERENT-01)', () => {
  it('prints "different" on both variants', () => {
    const g = CARD_INDEX['b2_griff']!;
    const owner = 'When a different friendly **Beast** dies in combat, summon this from hand. (Once per combat)';
    expect([g.text, g.goldenText]).toEqual([owner, 'When a different friendly **Beast** dies in combat, summon this from hand with double stats. (Once per combat)']); // Gilded: double stats (owner 2026-12-15)
  });
  it("Griff's Nest: the copy dying does not summon Griff again", () => {
    const r = fight([bm('pup', 'p1', 1, 1)], { handMinions: griffs(1), questMods: NEST });
    const s = summons(r.events);
    expect(s).toHaveLength(1);
    expect(deaths(r.events, s[0]!.minion.uid), 'the copy really died').toBe(1);
  });
  it("Griff's Nest: a second different Beast dying still summons it a second time", () => {
    const r = fight([bm('pup', 'p1', 1, 1), bm('pup', 'p2', 1, 1)], { handMinions: griffs(1), questMods: NEST });
    expect(summons(r.events)).toHaveLength(2);
  });
  it('two Griffs in hand do not trigger each other', () => {
    const r = fight([bm('pup', 'p1', 1, 1)], { handMinions: griffs(2), questMods: NEST });
    expect(summons(r.events)).toHaveLength(2); // one each, from the Pup; none from a Griff dying
  });
  it('a Griff played to the board dying summons nothing', () => {
    const r = fight([bm('b2_griff', 'gb', 3, 3)], { handMinions: griffs(1) });
    expect(r.events.filter((e) => e.type === 'death' && e.side === 'player'), 'the board Griff really died').toHaveLength(1);
    expect(summons(r.events)).toHaveLength(0);
  });
  it('the enemy side works the same way', () => {
    const r = fight([bm('pup', 'p1', 1, 1)], { handMinions: griffs(1), questMods: NEST }, 'enemy');
    expect(summons(r.events, 'enemy')).toHaveLength(1);
  });
});
