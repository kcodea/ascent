/**
 * GRIFF IS NOT ENGRAVED ANY MORE (owner 2026-12-10: "Remove engraved from Griff"). The card has no keyword and keeps
 * nothing from a fight. The engine rule built for it stays and is pinned below with the keyword GRANTED to a Griff: an
 * Engraved body keeps its gains, and an Engraved copy summoned from the hand carries them home to the hand card.
 *
 * History: GRIFF WAS ENGRAVED (owner 2026-12-04: "give Griff the Engraved keyword. 'Engraved. When a friendly Beast dies in combat,
 * summon this from hand. (Once per combat)'"; R-GRIFF-ENGRAVED-01).
 *
 * The keyword is not just a label. On the board Griff keeps its combat gains like every Engraved minion. A copy summoned
 * from the hand carries the gains it kept home to the Griff in hand (the hand carry-back), under their own source label.
 * And the per-combat cap the engine uses is the ONE shared function the card text reads (R-GRIFF-TEXT-01).
 *
 * Every case drives the real `simulate()` or the real reducer.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { combatSide, handSummonOnDeathCap, makeRng, simulate, type BoardMinion, type CombatEvent, type CombatSideState, type QuestCombatMods } from '@game/core';
import { CARD_INDEX, SETS, poolFor } from '@game/content';
import { CONFIG, createRun, reduce, type BoardCard, type BoardSnapshot, type RunState } from './index';

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState => ({
  ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set5'), tribes: [...SETS.set5.tribes], phase: 'recruit', tier: 6, embers: 60,
  discover: undefined, discoverQueue: undefined, pool: Object.fromEntries(poolFor('set5').buyable.map((c) => [c.id, 5])), board, hand, ...over,
} as RunState);
const foeBoard = (s: RunState, attack: number, health: number): BoardSnapshot => ({
  v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: [{ cardId: 'nanobot', attack, health, keywords: ['T'] }], seed: 1, origin: 'self',
} as BoardSnapshot);
const faceOmen = (s: RunState, attack: number, health: number): RunState =>
  reduce({ ...s, servedBoards: { [s.wave]: foeBoard(s, attack, health) } }, { type: 'faceOmen' });

const bm = (cardId: string, uid: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId, attack, health, sourceUid: uid, keywords: [...(CARD_INDEX[cardId]?.keywords ?? [])], ...extra } as BoardMinion);
const fight = (ours: BoardMinion[], theirs: BoardMinion[], mine: Partial<CombatSideState> = {}, side: 'player' | 'enemy' = 'player') => {
  const a = combatSide({ tier: 6, tribes: ['beast'], ...mine });
  const b = combatSide({ tier: 1 });
  return side === 'player' ? simulate(ours, theirs, makeRng(5), CARD_INDEX, a, b) : simulate(theirs, ours, makeRng(5), CARD_INDEX, b, a);
};
type Hand = NonNullable<CombatSideState['handMinions']>;
const griff = (over: Partial<Hand[number]> = {}): Hand =>
  [{ uid: 'g', cardId: 'b2_griff', attack: 3, health: 3, keywords: ['EG'], golden: false, ...over }]; // the keyword GRANTED
const griffSummons = (events: readonly CombatEvent[], side: 'player' | 'enemy' = 'player') =>
  events.filter((e): e is Extract<CombatEvent, { type: 'summon' }> => e.type === 'summon' && e.side === side && e.minion.cardId === 'b2_griff');
/** A Taunt pup dies first (Griff's trigger); Bloodmoon then gives every Beast +4/+6 after each Beast attack. */
const beasts = (): BoardMinion[] => [bm('pup', 'p1', 1, 1, { keywords: ['T'] }), bm('b2_bloodmoon', 'bm', 1, 5000)];
const wall = (): BoardMinion[] => [bm('nanobot', 'w', 5, 300)];

describe('Griff as content', () => {
  it('has no keyword and no Engraved in its text, on both variants (owner 2026-12-10)', () => {
    const g = CARD_INDEX['b2_griff']!;
    expect(g.keywords).toEqual([]);
    const owner = 'When a different friendly **Beast** dies in combat, summon this from hand. (Once per combat)';
    expect(g.text).toBe(owner);
    expect(g.goldenText).toBe('When a different friendly **Beast** dies in combat, summon this from hand with double stats. (Once per combat)'); // owner 2026-12-15
    expect(g.goldenText).not.toContain('Engraved');
  });
  it('keeps nothing from a fight: not on the board, and not through a copy summoned from the hand', () => {
    const onBoard = fight([bm('b2_griff', 'gb', 3, 5000), bm('b2_bloodmoon', 'bm', 1, 5000)], wall());
    expect((onBoard.playerPermaBuffs ?? []).filter((b) => b.sourceUid === 'gb')).toEqual([]);
    const plain: Hand = [{ uid: 'g', cardId: 'b2_griff', attack: 3, health: 3, keywords: [], golden: false }];
    const fromHand = fight(beasts(), wall(), { handMinions: plain });
    expect(griffSummons(fromHand.events)).toHaveLength(1);
    expect((fromHand.playerHandBuffs ?? []).filter((b) => b.uid === 'g')).toEqual([]);
    const before = run([card('pup', 'p1', { keywords: ['T'], attack: 1, health: 1 }), card('b2_bloodmoon', 'bm', { attack: 1, health: 5000 })], [card('b2_griff', 'g')]);
    const s = reduce(faceOmen(before, 5, 300), { type: 'resolveCombat' });
    const g = s.hand.find((c) => c.uid === 'g')!;
    expect([g.attack, g.health]).toEqual([3, 3]);
  });
});

describe('a Griff GRANTED Engraved (the engine rule, R-GRIFF-ENGRAVED-01)', () => {
  it('on the board: it keeps its combat gains, like any Engraved minion', () => {
    const r = fight([bm('b2_griff', 'gb', 3, 5000, { keywords: ['EG'] }), bm('b2_bloodmoon', 'bm', 1, 5000)], wall());
    const kept = (r.playerPermaBuffs ?? []).filter((b) => b.sourceUid === 'gb');
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((b) => b.engraved && b.label === 'Bloodmoon')).toBe(true);
    expect(kept.reduce((n, b) => n + b.attack, 0)).toBeGreaterThan(0);
  });

  it('from the hand: the copy\'s kept gains carry home to the Griff in hand, under their source label', () => {
    const r = fight(beasts(), wall(), { handMinions: griff() });
    expect(griffSummons(r.events)).toHaveLength(1);
    const home = (r.playerHandBuffs ?? []).filter((b) => b.uid === 'g');
    expect(home.length).toBeGreaterThan(0);
    expect(home.every((b) => b.label === 'Bloodmoon')).toBe(true);
    const copy = griffSummons(r.events)[0]!.minion.uid;
    const gained = r.events.filter((e): e is Extract<CombatEvent, { type: 'buff' }> => e.type === 'buff' && e.target === copy)
      .reduce((n, e) => n + e.attack, 0);
    expect(home.reduce((n, b) => n + b.attack, 0), 'exactly what the copy gained').toBe(gained);
  });

  it("Griff's Nest: both copies carry home; the enemy side works the same way", () => {
    const one = fight(beasts(), wall(), { handMinions: griff() });
    const nest = fight([bm('pup', 'p1', 1, 1, { keywords: ['T'] }), bm('pup', 'p2', 1, 1, { keywords: ['T'] }), bm('b2_bloodmoon', 'bm', 1, 5000)], wall(),
      { handMinions: griff(), questMods: { runeGriffsNest: true } as QuestCombatMods });
    expect(griffSummons(nest.events)).toHaveLength(2);
    expect((nest.playerHandBuffs ?? []).some((b) => b.uid === 'g')).toBe(true);
    const foe = fight(beasts(), wall(), { handMinions: griff() }, 'enemy');
    expect(foe.enemyCarry?.handBuffs?.filter((b) => b.uid === 'g')).toEqual((one.playerHandBuffs ?? []).filter((b) => b.uid === 'g'));
  });

  it('through the reducer: the Griff in hand is bigger after the fight, the gain named for its source', () => {
    const before = run([card('pup', 'p1', { keywords: ['T'], attack: 1, health: 1 }), card('b2_bloodmoon', 'bm', { attack: 1, health: 5000 })], [card('b2_griff', 'g', { keywords: ['EG'] })]);
    expect(before.hand[0]!.keywords).toContain('EG');
    const s = reduce(faceOmen(before, 5, 300), { type: 'resolveCombat' });
    const g = s.hand.find((c) => c.uid === 'g')!;
    expect(griffSummons(s.lastCombat!.events)).toHaveLength(1);
    expect(g.attack).toBeGreaterThan(3);
    expect(g.health).toBeGreaterThan(3);
    expect(JSON.stringify(g.buffs ?? [])).toContain('Bloodmoon');
  });
});

describe("one cap for the engine and the text (R-GRIFF-TEXT-01)", () => {
  it('once by default, twice with Griff\'s Nest', () => {
    const p = CARD_INDEX['b2_griff']!.effects.find((e) => e.do === 'handSummonOnTribeDeath')!.params;
    expect(handSummonOnDeathCap(p, false)).toBe(1);
    expect(handSummonOnDeathCap(p, true)).toBe(2);
  });
  it('combat caps on the shared function, and the card text prints from it', () => {
    const sim = readFileSync(join(__dirname, '../../core/src/combat/simulate.ts'), 'utf8');
    expect(sim).toMatch(/const cap = handSummonOnDeathCap\(eff\.params, !!modsFor\(side\)\.runeGriffsNest\)/);
    const text = readFileSync(join(__dirname, '../../ui/src/cardText.ts'), 'utf8');
    expect(text).toMatch(/handSummonOnDeathCap\(eff\.params, griffsNest\)/);
  });
});
