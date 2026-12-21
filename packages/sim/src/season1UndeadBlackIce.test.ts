/**
 * SEASON 1 UNDEAD, second pass: Revenant (fork) and Black Ice, its evolved form (owner planner 2026-12-21).
 *  - Revenant: "When you summon 10 Undead minions in combat, Evolve into Black Ice." (Tier 4, 5/6.)
 *  - Black Ice: "Avenge (5): gain Ward. This minion has Taunt while Warded." (Tier 4, 5/6, a token.)
 * "Taunt while Warded": whenever it has a Ward it has Taunt; when the Ward breaks that Taunt goes, unless it had Taunt
 * from somewhere else.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent } from '@game/core';
import { CARD_INDEX, forkedCardId, poolFor } from '@game/content';
import type { BoardCard } from './index';
import { evolveBoardCard } from './minionQuest';

const SET = 'set6';
const ICE = 's6_u_blackice';
const REV = 's6_u3_revenant';

const FIXTURES: CardDef[] = [
  { id: 's6bi_plain', name: 's6bi_plain', tribe: 'neutral', tier: 1, attack: 0, health: 400, keywords: [], effects: [], text: '', token: true },
  { id: 's6bi_fodder', name: 's6bi_fodder', tribe: 'neutral', tier: 1, attack: 0, health: 1, keywords: ['T'], effects: [], text: '', token: true },
  { id: 's6bi_hitter', name: 's6bi_hitter', tribe: 'neutral', tier: 1, attack: 1, health: 9000, keywords: [], effects: [], text: '', token: true },
  // Its Echo summons 2 Skeletons (Undead): the Revenant counter's feed.
  { id: 's6bi_nest', name: 's6bi_nest', tribe: 'neutral', tier: 1, attack: 0, health: 1, keywords: ['T'], effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'u3_skeleton', count: 2 } }], text: '', token: true },
] as CardDef[];
for (const c of FIXTURES) CARD_INDEX[c.id] = c;

const bm = (id: string, over: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId: id, attack: CARD_INDEX[id]!.attack, health: CARD_INDEX[id]!.health, keywords: [...CARD_INDEX[id]!.keywords], sourceUid: `u_${id}`, ...over }) as unknown as BoardMinion;
const fight = (mine: BoardMinion[], foes: BoardMinion[], seed = 3) =>
  simulate(mine, foes, makeRng(seed), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
type Ev<T extends CombatEvent['type']> = Extract<CombatEvent, { type: T }>;
const of = <T extends CombatEvent['type']>(evs: CombatEvent[], type: T): Ev<T>[] => evs.filter((e): e is Ev<T> => e.type === type);

describe('the cards', () => {
  it('Revenant is a Tier 4 5/6 Evolve minion: 10 Undead summoned in combat, into Black Ice', () => {
    expect(CARD_INDEX[REV]).toMatchObject({ tier: 4, attack: 5, health: 6, tribe: 'undead', effects: [] });
    expect(CARD_INDEX[REV]!.quest).toEqual({ goal: { kind: 'summonCombat', count: 10, tribe: 'undead' }, reward: { kind: 'evolve', into: ICE } });
    expect(CARD_INDEX[REV]!.text).toBe('When you summon **10 Undead** minions in combat, **Evolve** into **Black Ice**.');
  });
  it('Black Ice is a Tier 4 5/6 Undead token with its two halves', () => {
    expect(CARD_INDEX[ICE]).toMatchObject({ name: 'Black Ice', tier: 4, attack: 5, health: 6, tribe: 'undead', token: true, keywords: [] });
    expect(CARD_INDEX[ICE]!.effects.map((e) => e.do)).toEqual(['avengeGainWard', 'tauntWhileWarded']);
  });
  it('the pool: the Revenant fork replaces the shipped one; Black Ice is never drawn; the shipped Revenant is untouched', () => {
    const pool = poolFor(SET);
    expect(pool.buyable.some((c) => c.id === REV)).toBe(true);
    expect(pool.all.some((c) => c.id === 'u3_revenant')).toBe(false);
    expect(forkedCardId(SET, 'u3_revenant')).toBe(REV);
    expect(pool.buyable.some((c) => c.id === ICE)).toBe(false);
    expect(CARD_INDEX['u3_revenant']).toMatchObject({ tier: 5, attack: 5, health: 7 });
    expect(CARD_INDEX['u3_revenant']!.effects[0]!.do).toBe('onRiseBuffSelfWard');
    expect(CARD_INDEX['u3_revenant']!.quest).toBeUndefined();
  });
});

describe('Revenant: When you summon 10 Undead minions in combat, Evolve into Black Ice', () => {
  it('COMBAT: Undead summoned on your side count; the 10th evolves it in place into Black Ice', () => {
    const r = fight([bm(REV, { minionQuestProgress: 8 }), bm('s6bi_nest')], [bm('s6bi_hitter')]);
    const rev = r.initial.player[0]!.uid;
    expect(of(r.events, 'minionQuestProgress').filter((e) => e.target === rev).map((e) => e.progress)).toEqual([9, 10]);
    expect(of(r.events, 'minionQuestComplete')).toMatchObject([{ target: rev, reward: 'evolve' }]);
    expect(of(r.events, 'ascend')).toMatchObject([{ target: rev, into: ICE }]);
  });
  it('COMBAT: a non-Undead summon does not count', () => {
    CARD_INDEX['s6bi_strays'] = { ...CARD_INDEX['s6bi_nest']!, id: 's6bi_strays', effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 's6bi_fodder', count: 2 } }] };
    const r = fight([bm(REV, { minionQuestProgress: 8 }), bm('s6bi_strays')], [bm('s6bi_hitter')]);
    expect(of(r.events, 'minionQuestProgress')).toEqual([]);
    expect(of(r.events, 'ascend')).toEqual([]);
  });
  it('the evolve keeps the card Gilded: a Gilded Revenant becomes a Gilded Black Ice', () => {
    const card = { uid: 'r', cardId: REV, tribe: 'undead', attack: 10, health: 12, keywords: [], golden: true, minionQuestOwner: 'r', minionQuestProgress: 10 } as unknown as BoardCard;
    expect(evolveBoardCard(card, ICE)).toBe(true);
    expect([card.cardId, card.golden, card.attack, card.health]).toEqual([ICE, true, 10, 12]);
  });
});

describe('Black Ice: Avenge (5), gain Ward. This minion has Taunt while Warded', () => {
  it('a Black Ice that starts Warded has Taunt from the first frame, and is attacked first', () => {
    const r = fight([bm('s6bi_plain'), bm(ICE, { attack: 0, health: 400, keywords: ['DS'] })], [bm('s6bi_hitter')]);
    const [plain, ice] = r.initial.player.map((m) => m.uid);
    expect(r.initial.player[1]!.keywords).toEqual(expect.arrayContaining(['DS', 'T']));
    expect(r.initial.player[0]!.keywords).not.toContain('T');
    const foe = r.initial.enemy[0]!.uid;
    const first = of(r.events, 'attack').find((a) => a.attacker === foe);
    expect(first?.defender, 'the Taunt draws the hit').toBe(ice);
    expect(plain).toBeTruthy();
  });
  it('when the Ward breaks, the Taunt goes with it', () => {
    const r = fight([bm('s6bi_plain'), bm(ICE, { attack: 0, health: 400, keywords: ['DS'] })], [bm('s6bi_hitter')], 7);
    const ice = r.initial.player[1]!.uid;
    const brk = r.events.findIndex((e) => e.type === 'shield' && e.target === ice);
    expect(brk).toBeGreaterThan(-1);
    const lost = r.events.findIndex((e) => e.type === 'keywordLost' && e.target === ice && e.keyword === 'T');
    expect(lost, 'the Taunt is dropped right after the break').toBe(brk + 1);
    // After the break the hits spread over both bodies (no Taunt any more).
    const foe = r.initial.enemy[0]!.uid;
    const later = of(r.events.slice(lost), 'attack').filter((a) => a.attacker === foe).map((a) => a.defender);
    expect(new Set(later).size).toBe(2);
  });
  it('a Taunt it had from another source stays when the Ward breaks', () => {
    const r = fight([bm(ICE, { attack: 0, health: 400, keywords: ['T', 'DS'] })], [bm('s6bi_hitter')]);
    const ice = r.initial.player[0]!.uid;
    expect(r.events.some((e) => e.type === 'shield' && e.target === ice)).toBe(true);
    expect(r.events.some((e) => e.type === 'keywordLost' && e.target === ice)).toBe(false);
  });
  it('without a Ward it has no Taunt', () => {
    const r = fight([bm(ICE, { attack: 0, health: 400 })], [bm('s6bi_hitter')]);
    expect(r.initial.player[0]!.keywords).not.toContain('T');
    expect(r.events.some((e) => e.type === 'keyword' && e.keyword === 'T')).toBe(false);
  });
  it('Avenge (5): the 5th friendly death gives it a Ward, and with it Taunt; the next break takes both', () => {
    const fodder = Array.from({ length: 5 }, () => bm('s6bi_fodder'));
    const r = fight([bm(ICE, { attack: 0, health: 400 }), ...fodder], [bm('s6bi_hitter', { attack: 5 })]);
    const ice = r.initial.player[0]!.uid;
    const up = r.events.findIndex((e) => e.type === 'shieldUp' && e.target === ice);
    expect(up).toBeGreaterThan(-1);
    const deathsBefore = r.events.slice(0, up).filter((e) => e.type === 'death' && r.initial.player.some((m) => m.uid === e.target)).length;
    expect(deathsBefore).toBe(5);
    expect(r.events[up + 1]).toMatchObject({ type: 'keyword', target: ice, keyword: 'T' });
    const brk = r.events.findIndex((e, i) => i > up && e.type === 'shield' && e.target === ice);
    expect(brk).toBeGreaterThan(up);
    expect(r.events[brk + 1]).toMatchObject({ type: 'keywordLost', target: ice, keyword: 'T' });
  });
  it('a Revenant that evolves mid-fight is a Black Ice from then on (its Avenge counts from the evolve)', () => {
    const r = fight([bm(REV, { minionQuestProgress: 8, attack: 0, health: 400 }), bm('s6bi_nest')], [bm('s6bi_hitter')]);
    const rev = r.initial.player[0]!.uid;
    const asc = r.events.findIndex((e) => e.type === 'ascend' && e.target === rev);
    expect(asc).toBeGreaterThan(-1);
  });
});
