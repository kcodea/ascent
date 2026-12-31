/**
 * LIVEWIRE IN COMBAT (R-LIVEWIRE-COMBAT-01, Casey 2026-12-31: "picky did not trigger livewire in combat").
 * "Whenever you cast a Shop spell, cast a Ruby on this and 2 other random minions" hears a Shop spell cast in a fight by
 * any caster. The caster here is the real one from the report: Picky Dragon, whose Rally casts Tribes Choice.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CARD_INDEX, poolFor } from '@game/content';

const LW = 's6_k3_runespark';
const LW3 = 'k3_runespark';
const PICKY = 's6_d3_choosey';
const KOBOLD = 'k3_dealski';
const bm = (cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => ({
  cardId, attack: 0, health: 900, keywords: [...CARD_INDEX[cardId]!.keywords], golden: false, sourceUid: cardId, ...over,
} as BoardMinion);
const wall = (over: Partial<BoardMinion> = {}): BoardMinion => bm('sandbag', over);
const pool = (set: 'set3' | 'set6' = 'set6') => poolFor(set).all.map((c) => c.id);
const side = (poolIds = pool()) => combatSide({ tier: 6, poolIds });
const fight = (mine: BoardMinion[], theirs: BoardMinion[] = [wall()], opts: { mine?: string[]; seed?: number } = {}) =>
  simulate(mine, theirs, makeRng(opts.seed ?? 5), CARD_INDEX, side(opts.mine), side());
type Fight = ReturnType<typeof fight>;
type Buff = Extract<CombatEvent, { type: 'buff' }>;
const uidOf = (r: Fight, cardId: string): string => [...r.initial.player, ...r.initial.enemy].find((m) => m.cardId === cardId)!.uid;
/** The Ruby landings a Livewire cast, grouped per Shop spell cast (each `sc` of Tribes Choice opens a group). */
const perCast = (r: Fight, lw: string): Buff[][] => {
  const groups: Buff[][] = [];
  for (const e of r.events) {
    if (e.type === 'sc' && e.spellId === 'tribeschoice') groups.push([]);
    else if (e.type === 'buff' && e.source === lw) (groups.at(-1) ?? (groups.push([]), groups[0]!)).push(e);
  }
  return groups;
};

describe('Livewire hears a Shop spell cast in combat', () => {
  it('Picky Dragon\'s Tribes Choice: one Ruby on Livewire and one on each of 2 OTHER minions, every swing', () => {
    const r = fight([bm(PICKY, { attack: 1 }), bm(LW), wall(), wall(), wall()]);
    const lw = uidOf(r, LW);
    const casts = perCast(r, lw);
    expect(casts.length, 'Picky cast it').toBeGreaterThan(0);
    for (const c of casts) {
      expect(c.every((b) => b.ruby), 'real Rubies').toBe(true);
      expect(c.map((b) => [b.attack, b.health])).toEqual([[1, 1], [1, 1], [1, 1]]);
      expect(c[0]!.target, 'the printed Ruby on this').toBe(lw);
      expect(new Set(c.map((b) => b.target)).size, '3 different minions').toBe(3);
    }
  });

  it('a Gilded Livewire casts 2 Rubies on each', () => {
    const r = fight([bm(PICKY, { attack: 1 }), bm(LW, { golden: true }), wall(), wall()]);
    const casts = perCast(r, uidOf(r, LW));
    expect(casts.length).toBeGreaterThan(0);
    for (const c of casts) expect(c.map((b) => [b.attack, b.health])).toEqual([[2, 2], [2, 2], [2, 2]]);
  });

  it('a Gilded Picky casts twice, so Livewire answers twice', () => {
    const one = fight([bm(PICKY, { attack: 1 }), bm(LW), wall(), wall()]);
    const two = fight([bm(PICKY, { attack: 1, golden: true }), bm(LW), wall(), wall()]);
    const perSwing = (r: Fight) => perCast(r, uidOf(r, LW)).flat().length / r.events.filter((e) => e.type === 'attack' && e.attacker === uidOf(r, PICKY)).length;
    expect(perSwing(one)).toBe(3);
    expect(perSwing(two)).toBe(6);
  });

  it('with no other minion than Picky, only the two of them get one', () => {
    const r = fight([bm(PICKY, { attack: 1 }), bm(LW)]);
    for (const c of perCast(r, uidOf(r, LW))) expect(c.map((b) => b.target).sort()).toEqual([uidOf(r, LW), uidOf(r, PICKY)].sort());
  });

  it('the older Livewire picks only Kobolds', () => {
    const r = fight([bm('d3_choosey', { attack: 1 }), bm(LW3), wall(), bm(KOBOLD)], [wall()], { mine: pool('set3') });
    const casts = perCast(r, uidOf(r, LW3));
    expect(casts.length).toBeGreaterThan(0);
    for (const c of casts) expect(new Set(c.map((b) => b.target))).toEqual(new Set([uidOf(r, LW3), uidOf(r, KOBOLD)]));
  });

  it('a spell that is not a Shop spell, and an enemy\'s cast, do nothing', () => {
    const generic = fight([bm(PICKY, { attack: 1 }), bm(LW), wall()], [wall()], { mine: pool().filter((id) => id !== 'tribeschoice') });
    expect(generic.events.some((e) => e.type === 'sc' && e.spellId === 'tribeschoice'), 'still cast').toBe(true);
    expect(perCast(generic, uidOf(generic, LW)).flat()).toEqual([]);
    const enemy = fight([bm(LW), wall()], [bm(PICKY, { attack: 1 }), bm(KOBOLD), wall()]);
    expect(enemy.events.some((e) => e.type === 'sc' && e.spellId === 'tribeschoice'), 'the enemy cast it').toBe(true);
    expect(perCast(enemy, uidOf(enemy, LW)).flat()).toEqual([]);
  });

  it('works the same on the enemy side, and the same seed gives the same fight', () => {
    const r = fight([wall()], [bm(PICKY, { attack: 1 }), bm(LW), wall(), wall()]);
    expect(perCast(r, uidOf(r, LW)).flat().length).toBeGreaterThan(0);
    expect(JSON.stringify(fight([bm(PICKY, { attack: 1 }), bm(LW), wall(), wall()]).events))
      .toBe(JSON.stringify(fight([bm(PICKY, { attack: 1 }), bm(LW), wall(), wall()]).events));
  });

  it('the Rubies last for the fight, as every combat Ruby does', () => {
    const r = fight([bm(PICKY, { attack: 1 }), bm(LW), wall(), wall()]);
    expect((r.playerPermaBuffs ?? []).filter((p) => p.sourceUid === LW)).toEqual([]);
  });

  it('Forsaken Mage counts the spell AND each of the Rubies (Casey 2026-12-31): 4 casts, +16 Undead Aura a swing', () => {
    const MAGE = 'forsakenweaver';
    const auraPerSwing = (mine: BoardMinion[]): number => {
      const r = fight(mine);
      const mage = uidOf(r, MAGE);
      const swings = r.events.filter((e) => e.type === 'attack' && e.attacker === uidOf(r, PICKY)).length;
      expect(swings).toBeGreaterThan(0);
      return r.events.filter((e): e is Buff => e.type === 'buff' && e.target === mage && !e.ruby).reduce((n, e) => n + e.attack, 0) / swings;
    };
    expect(auraPerSwing([bm(PICKY, { attack: 1 }), bm(KOBOLD), bm(MAGE)]), 'Picky alone: 1 cast').toBe(4);
    expect(auraPerSwing([bm(PICKY, { attack: 1 }), bm(KOBOLD), bm(LW), bm(MAGE)]), 'with Livewire: 1 spell + 3 Rubies').toBe(16);
  });
});
