import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type QuestCombatMods } from '@game/core';
import { CARD_INDEX, RUNE_INDEX } from '@game/content';
import { runeLiveStateOfRun, runeLiveStateOfSnapshot, parseRuneLiveState } from './runeLiveState';
import { createRun, reduce, type RunState } from './index';

/**
 * RUNE OF THE RETURNING PACK — "Whenever you summon 5 Beasts in combat, get a random Beast." (owner 2026-12-03, was 6).
 *
 * The owner asked for a COUNTER on it. The engine already paid on every Nth Beast summon; what it lacked was a meter the
 * player could see. The count now rides the combat log as a `runeMeter` event emitted at the ONE place the rune counts
 * (simulate's summon chokepoint), so the badge and tooltip read the engine's own number, beat by beat.
 */

type Meter = Extract<CombatEvent, { type: 'runeMeter' }>;
const meters = (evs: readonly CombatEvent[], side: 'player' | 'enemy' = 'player'): Meter[] =>
  evs.filter((e): e is Meter => e.type === 'runeMeter' && e.side === side && e.flag === 'runeReturningPack');
const fires = (evs: readonly CombatEvent[], side: 'player' | 'enemy' = 'player'): number =>
  evs.filter((e) => e.type === 'questTrigger' && e.flag === 'runeReturningPack' && e.side === side).length;

/** Gilded Mama Pups (Deathrattle: four Pups) against a wall that kills one a swing. Four of them plus Mirror March's
 *  Start of Combat copy summon exactly 15 Beasts in this fight. */
const mamas = (n: number): BoardMinion[] =>
  Array.from({ length: n }, (_, i) => ({ cardId: 'pack', attack: 3, health: 2, sourceUid: `p${i}`, keywords: [], golden: true }));
const wall = (): BoardMinion[] =>
  Array.from({ length: 7 }, (_, i) => ({ cardId: 'sandbag', attack: 50, health: 4000, sourceUid: `e${i}`, keywords: [] }));
/** Both sides are real Tier 6 Beast runs: a random-Beast grant draws from a side's own Tier-capped, tribe-gated pool, so a
 *  side set up differently would differ in what it CAN be granted, not in how the rune behaves. */
const TRIBES = ['beast', 'dragon', 'demon', 'kobold', 'dwarf'] as const;
const fight = (player: BoardMinion[], mods: QuestCombatMods, enemy: BoardMinion[] = wall(), enemyMods?: QuestCombatMods) =>
  simulate(player, enemy, makeRng(7), CARD_INDEX,
    combatSide({ tier: 6, tribes: [...TRIBES], questMods: mods }), combatSide({ tier: 6, tribes: [...TRIBES], ...(enemyMods ? { questMods: enemyMods } : {}) }));
/** The meter a run of `n` Beast summons must show: 1..4 then 0 on every 5th, never 5. */
const cyclic = (n: number): number[] => Array.from({ length: n }, (_, i) => (i + 1) % 5);
const PACK: QuestCombatMods = { runeReturningPack: 5, runeMirrorMarch: true };

describe('Rune of the Returning Pack: data (owner 2026-12-03)', () => {
  it('reads "Whenever you summon 5 Beasts" and arms a threshold of 5', () => {
    const r = RUNE_INDEX['rune_returning_pack']!;
    expect(r.text).toBe('Whenever you summon **5 Beasts** in combat, get a random **Beast**.');
    expect(r.reward).toEqual({ kind: 'combatFlag', flag: 'runeReturningPack', amount: 5 });
  });
});

describe('Rune of the Returning Pack: the live meter (owner ask 2026-12-03)', () => {
  it('ticks on every Beast summon and pays at 5, 10 and 15 in one combat, resetting to 0 each time', () => {
    const r = fight(mamas(4), PACK);
    const counts = meters(r.events).map((e) => e.count);
    expect(counts, 'one tick per Beast summoned, 0 on each payout beat (never holds full)')
      .toEqual([1, 2, 3, 4, 0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 0]);
    expect(meters(r.events).every((e) => e.per === 5), 'the tick carries the held threshold').toBe(true);
    expect(fires(r.events), 'three payouts in one fight').toBe(3);
    expect(r.playerHandGrants ?? [], 'one random Beast per payout').toHaveLength(3);
    for (const id of r.playerHandGrants ?? []) {
      const c = CARD_INDEX[id]!;
      expect(c.tribe === 'beast' || c.tribe2 === 'beast' || !!c.universalTribe, `${id} is a Beast`).toBe(true);
    }
  });

  it('every tick sits on the step of the summon that moved it, right after it', () => {
    const r = fight(mamas(4), PACK);
    for (const m of meters(r.events)) {
      const i = r.events.indexOf(m);
      const prev = r.events.slice(0, i).reverse().find((e) => e.type === 'summon' && e.side === 'player');
      expect(prev, 'a summon precedes each tick').toBeTruthy();
      expect(prev!.step).toBe(m.step);
    }
  });

  it('two copies pay 2 Beasts per payout on the same 5-summon meter', () => {
    // (The extra grant draws RNG, so the fight itself can play out differently: assert the rule, not the transcript.)
    const two = fight(mamas(4), { ...PACK, flagCopies: { runeReturningPack: 2 } });
    const counts = meters(two.events).map((e) => e.count);
    expect(counts, 'the threshold does not change with copies').toEqual(cyclic(counts.length));
    expect(fires(two.events), 'it paid at least twice').toBeGreaterThanOrEqual(2);
    expect(fires(two.events)).toBe(Math.floor(counts.length / 5));
    expect(two.playerHandGrants ?? [], 'two Beasts per payout').toHaveLength(2 * fires(two.events));
  });

  it('resets between combats: each fight starts the count from 0', () => {
    const a = fight(mamas(3), PACK);
    const b = fight(mamas(3), PACK);
    expect(meters(a.events).at(-1)!.count, 'the first fight ends part way').toBeGreaterThan(0);
    expect(meters(b.events)[0]!.count, 'the next fight starts again at 1').toBe(1);
    // And the run carries nothing home: outside combat the rune reads 0 of its threshold.
    const s = reduce({ ...createRun(3, 'runesmith'), wave: 7, tier: 6, phase: 'recruit', embers: 40, runeforgeOffer: ['rune_returning_pack'] } as RunState,
      { type: 'buyRune', index: 0 }) as RunState;
    expect(runeLiveStateOfRun(s).returningPack).toEqual({ count: 0, per: 5 });
  });

  it('a non-Beast summon does not tick', () => {
    const r = fight([{ cardId: 'sandbag', attack: 3, health: 3, sourceUid: 'n', keywords: [] }], PACK);
    expect(r.events.some((e) => e.type === 'summon' && e.side === 'player'), 'Mirror March did summon').toBe(true);
    expect(meters(r.events)).toEqual([]);
    expect(fires(r.events)).toBe(0);
  });

  it('an All-types minion ticks', () => {
    expect(CARD_INDEX['n2_standardbearer']!.universalTribe).toBe(true);
    const r = fight([{ cardId: 'n2_standardbearer', attack: 3, health: 5, sourceUid: 'u', keywords: [] }], PACK);
    expect(meters(r.events).map((e) => e.count)[0]).toBe(1);
  });

  it('a dual-tribe Beast (Undead/Beast) ticks', () => {
    expect(CARD_INDEX['wolvesden']!.tribe2).toBe('beast');
    const r = fight([{ cardId: 'wolvesden', attack: 3, health: 3, sourceUid: 'w', keywords: [] }], PACK);
    expect(meters(r.events).map((e) => e.count)[0]).toBe(1);
  });

  it('both sides meter AND pay identically: the event logged and the Beast in that side\'s own hand grants (R-SYMMETRY-01)', () => {
    // The same board and rune, once as the player and once as the enemy (a recorded seat holding the rune).
    const asPlayer = fight(mamas(4), PACK);
    const asEnemy = fight(wall(), {}, mamas(4), PACK);
    for (const [r, side, grants] of [
      [asPlayer, 'player', asPlayer.playerHandGrants ?? []],
      [asEnemy, 'enemy', asEnemy.enemyCarry?.handGrants ?? []],
    ] as const) {
      const counts = meters(r.events, side).map((e) => e.count);
      expect(counts.length, `${side}: it counted`).toBeGreaterThanOrEqual(10);
      expect(counts, `${side}: 1..4 then 0`).toEqual(cyclic(counts.length));
      const paid = fires(r.events, side);
      expect(paid, `${side}: one payout per 5`).toBe(Math.floor(counts.length / 5));
      const toHand = r.events.filter((e) => e.type === 'toHand' && e.side === side);
      expect(toHand, `${side}: a toHand per payout`).toHaveLength(paid);
      expect([...grants], `${side}: the Beasts land in that side's hand grants`).toEqual(toHand.map((e) => (e as { cardId: string }).cardId));
      for (const id of grants) {
        const c = CARD_INDEX[id]!;
        expect(c.tribe === 'beast' || c.tribe2 === 'beast' || !!c.universalTribe, `${side}: ${id} is a Beast`).toBe(true);
      }
      expect(meters(r.events, side === 'player' ? 'enemy' : 'player'), 'the other side never ticks').toEqual([]);
    }
  });
});

describe('Rune of the Returning Pack: live state off a snapshot and a stored record', () => {
  it('a captured board reads 0 of its own threshold (the count is combat-local)', () => {
    expect(runeLiveStateOfSnapshot({ questMods: { runeReturningPack: 5 } }).returningPack).toEqual({ count: 0, per: 5 });
    expect(runeLiveStateOfSnapshot({ questMods: {} }).returningPack).toBeUndefined();
  });
  it('a stored record parses defensively', () => {
    expect(parseRuneLiveState({ returningPack: { count: 3, per: 5 } })?.returningPack).toEqual({ count: 3, per: 5 });
    expect(parseRuneLiveState({ returningPack: { count: 9, per: 5 } })?.returningPack, 'never holds full').toEqual({ count: 4, per: 5 });
    expect(parseRuneLiveState({ returningPack: { count: 'x', per: 5 } })).toBeUndefined();
  });
});

describe('Rune of Grave Refreshment: the same live meter (2026-12-03)', () => {
  type Gm = Extract<CombatEvent, { type: 'runeMeter' }>;
  const graves = (evs: readonly CombatEvent[], side: 'player' | 'enemy' = 'player'): number[] =>
    evs.filter((e): e is Gm => e.type === 'runeMeter' && e.side === side && e.flag === 'runeGraveRefreshment').map((e) => e.count);
  const GRAVE: QuestCombatMods = { runeGraveRefreshment: 2, runeMirrorMarch: true };
  const cyc2 = (n: number): number[] => Array.from({ length: n }, (_, i) => (i + 1) % 2);

  it('ticks on every friendly Echo and pays a free refresh on each 2nd, resetting to 0', () => {
    // Five Mama Pups die (four plus Mirror March's copy): five Echoes.
    const r = fight(mamas(4), GRAVE);
    expect(graves(r.events)).toEqual([1, 0, 1, 0, 1]);
    expect(r.events.filter((e) => e.type === 'questTrigger' && e.flag === 'runeGraveRefreshment' && e.side === 'player')).toHaveLength(2);
    expect(r.playerFreeRolls).toBe(2);
  });

  it('two copies bank 2 refreshes per payout on the same meter', () => {
    const r = fight(mamas(4), { ...GRAVE, flagCopies: { runeGraveRefreshment: 2 } });
    expect(graves(r.events)).toEqual([1, 0, 1, 0, 1]);
    expect(r.playerFreeRolls).toBe(4);
  });

  it('resets between combats', () => {
    expect(graves(fight(mamas(4), GRAVE).events).at(-1)).toBe(1);
    expect(graves(fight(mamas(4), GRAVE).events)[0], 'the next fight starts again').toBe(1);
  });

  it('a minion with no Echo does not tick', () => {
    expect(graves(fight([{ cardId: 'sandbag', attack: 3, health: 3, sourceUid: 'n', keywords: [] }], GRAVE).events)).toEqual([]);
  });

  it('the enemy side meters like the player side', () => {
    const counts = graves(fight(wall(), {}, mamas(4), GRAVE).events, 'enemy');
    expect(counts.length).toBeGreaterThanOrEqual(2);
    expect(counts).toEqual(cyc2(counts.length));
  });

  it('live state: 0 of the held threshold off a run, a snapshot and a stored record', () => {
    expect(runeLiveStateOfSnapshot({ questMods: { runeGraveRefreshment: 2 } }).graveRefreshment).toEqual({ count: 0, per: 2 });
    expect(parseRuneLiveState({ graveRefreshment: { count: 1, per: 2 } })?.graveRefreshment).toEqual({ count: 1, per: 2 });
    const s = reduce({ ...createRun(3, 'runesmith'), wave: 7, tier: 6, phase: 'recruit', embers: 40, runeforgeOffer: ['rune_grave_refreshment'] } as RunState,
      { type: 'buyRune', index: 0 }) as RunState;
    expect(runeLiveStateOfRun(s).graveRefreshment).toEqual({ count: 0, per: 2 });
  });
});
