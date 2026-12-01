import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type QuestCombatMods } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from './index';
import { applyEndOfTurn } from './recruit';

/**
 * SPELLSTONE COUNTS ONLY THE RUBIES YOU CAST FROM HAND (R-SPELLSTONE-01, owner 2026-12-01).
 *
 * Player report: with the Spellstone and an Earthbreaker ("Whenever you cast a Shop spell, give your Dragons +2/+2"),
 * Blazer's Rally counted one Shop spell per minion it hit, while Mountainbond's payout and Assembler's End of Turn
 * counted none. The owner's ruling: the rune says "you cast", and a minion is not the player, so NONE of the three
 * count. Only a Ruby the player casts from hand is a Shop spell. Before this the combat Ruby primitive (`playRubyOn`)
 * booked every card-cast and rune-cast combat Ruby as a Shop-spell cast.
 *
 * The rune's other half is untouched: every Ruby, whoever casts it, still carries the run's Shop-spell bonuses.
 */

const EARTHBREAKER = 'd2_scalechanter';
const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1), setId: 'set2', phase: 'recruit', embers: 30, tier: 6, hand: [], board: [], shop: [], runeSpellstone: true, ...over } as RunState);
const at = (s: RunState, uid: string): BoardCard => s.board.find((c) => c.uid === uid)!;
/** Every buff on `c` that is not a Ruby: an Earthbreaker proc lands here under the Earthbreaker's own name. */
const nonRubyBuffs = (c: BoardCard) => (c.buffs ?? []).filter((b) => b.source !== 'Ruby');
const rubyCount = (c: BoardCard): number => (c.buffs ?? []).filter((b) => b.source === 'Ruby').reduce((n, b) => n + (b.count ?? 1), 0);

describe('Shop: only the hand-cast Ruby is a Shop spell', () => {
  it('a Ruby cast from hand counts once and wakes Earthbreaker once', () => {
    let s = run({ board: [body('eb', EARTHBREAKER), body('k1', 'k_beggy')], hand: [body('r', 'ruby', { attack: 1, health: 1 })] });
    s = reduce(s, { type: 'play', uid: 'r', targetUid: 'k1' }) as RunState;
    expect(s.spellsCast, 'one Shop-spell cast').toBe(1);
    expect(nonRubyBuffs(at(s, 'eb')).map((b) => [b.attack, b.health]), 'Earthbreaker gave its Dragons +2/+2 once').toEqual([[2, 2]]);
  });

  it('Mountainbond\'s payout casts its Rubies and counts no Shop spell', () => {
    let s = run({ board: [body('eb', EARTHBREAKER), body('mb', 'dw_mountainbond'), body('k1', 'k_beggy'), body('k2', 'k_geode')] });
    for (let i = 0; i < 8; i++) s = reduce(s, { type: 'roll' }) as RunState; // 8 Gold spent: one payout
    for (const uid of ['eb', 'mb', 'k1', 'k2']) expect(rubyCount(at(s, uid)), `${uid} took the Ruby`).toBe(1);
    expect([s.spellsCast, s.spellsThisTurn], 'no Shop-spell cast').toEqual([0, 0]);
    expect(nonRubyBuffs(at(s, 'eb')), 'Earthbreaker did not fire').toEqual([]);
  });

  it('Assembler\'s End of Turn casts its Rubies and counts no Shop spell', () => {
    const s = run({ board: [body('eb', EARTHBREAKER), body('as', 'k_assembler'), body('k1', 'k_beggy'), body('k2', 'k_geode')] });
    applyEndOfTurn(s);
    for (const uid of ['k1', 'k2']) expect(rubyCount(at(s, uid)), `${uid} took both Rubies`).toBe(2);
    expect([s.spellsCast, s.spellsThisTurn], 'no Shop-spell cast').toEqual([0, 0]);
    expect(nonRubyBuffs(at(s, 'eb')), 'Earthbreaker did not fire').toEqual([]);
  });

  it('a card-cast Ruby still carries the Shop-spell bonuses (the rune\'s other half)', () => {
    let s = run({ spellBonus: { attack: 3, health: 2 }, board: [body('mb', 'dw_mountainbond'), body('k1', 'k_beggy')] });
    for (let i = 0; i < 8; i++) s = reduce(s, { type: 'roll' }) as RunState;
    const ruby = (at(s, 'k1').buffs ?? []).find((b) => b.source === 'Ruby')!;
    expect([ruby.attack, ruby.health], 'a 1/1 Ruby plus the +3/+2 spell power').toEqual([4, 3]);
  });
});

describe('Combat: no card-cast or rune-cast Ruby is a Shop spell', () => {
  const blazerBoard = (golden = false): BoardMinion[] => [
    { cardId: 'k_blazer', attack: 3, health: 400, sourceUid: 'bz', keywords: ['RL'], ...(golden ? { golden: true } : {}) } as BoardMinion,
    { cardId: EARTHBREAKER, attack: 4, health: 400, sourceUid: 'eb', keywords: [] },
    { cardId: 'k_beggy', attack: 0, health: 400, sourceUid: 'k1', keywords: [] },
    { cardId: 'k_geode', attack: 0, health: 400, sourceUid: 'k2', keywords: [] },
  ];
  const wall = (): BoardMinion[] => [{ cardId: 'sandbag', attack: 0, health: 9, sourceUid: 'e0', keywords: [] }];
  const fight = (player: BoardMinion[], questMods: QuestCombatMods) =>
    simulate(player, wall(), makeRng(3), CARD_INDEX, combatSide({ tier: 6, tribes: ['kobold', 'dragon'] as never, questMods }), combatSide());
  const of = (r: ReturnType<typeof fight>, type: string) => r.events.filter((e) => e.type === type);
  const keyed = (r: ReturnType<typeof fight>, key: string) => r.events.filter((e) => (e as { key?: string }).key === key);

  it.each([[false, 1], [true, 2]] as const)('Blazer (golden=%s): its Rally lands the Rubies and casts no Shop spell', (golden, per) => {
    const r = fight(blazerBoard(golden), { runeSpellstone: true });
    const rubies = of(r, 'buff').filter((e) => (e as { ruby?: boolean }).ruby) as unknown as { attack: number }[];
    expect(rubies.length, 'the Rally still cast a Ruby on every minion').toBeGreaterThanOrEqual(4);
    expect(rubies[0]!.attack, 'Rubies per minion').toBe(per);
    expect(of(r, 'spellcast'), 'no Shop-spell cast').toEqual([]);
    expect(keyed(r, 'factory:spellCastBuffAll:spellCast'), 'Earthbreaker did not fire').toEqual([]);
    expect(r.playerSpellsCast ?? 0, 'nothing carried home to the run\'s spell count').toBe(0);
  });

  it('holding the Spellstone changes nothing about a fight\'s casts: the event log is identical without it', () => {
    expect(fight(blazerBoard(), { runeSpellstone: true }).events).toEqual(fight(blazerBoard(), {}).events);
  });

  it('a rune\'s combat Rubies (Attacking Gems) do not fire Enchantment', () => {
    const player: BoardMinion[] = [
      { cardId: 'pack', attack: 3, health: 30, sourceUid: 'p0', keywords: [] },
      { cardId: 'stray', attack: 1, health: 30, sourceUid: 'p1', keywords: [] },
    ];
    const r = simulate(player, [{ cardId: 'sandbag', attack: 1, health: 60, sourceUid: 'e0', keywords: [] }], makeRng(3), CARD_INDEX,
      combatSide({ tier: 6, tribes: ['beast', 'kobold'] as never, questMods: { runeAttackingGems: 1, runeSpellstone: true, runeEnchantment: 1 } }), combatSide());
    expect(r.events.some((e) => e.type === 'buff' && (e as { ruby?: boolean }).ruby), 'Attacking Gems did cast Rubies').toBe(true);
    expect(r.events.filter((e) => e.type === 'buff' && (e as { source?: string }).source === 'Enchantment'), 'Enchantment heard no Shop spell').toEqual([]);
  });
});
