import { describe, it, expect } from 'vitest';
import { ALE_IDS, type CardDef } from '@game/core';
import { CARD_INDEX, EQUIPMENT_INDEX, EPIC_RUNES, RUNES, SETS, poolFor } from './index';

/**
 * THE OUTSKIRTS ROSTER, PHASE 1 (owner roster plan 2026-11-29): fifteen minions leave set 2, fifteen existing minions
 * from other sets join it (appended last), one rune leaves and three join. Leaving a set is not archiving: every id
 * still resolves through `CARD_INDEX`.
 */
const LEFT = [
  'b2_beev', 'b2_packstrider', 'b2_beardsley',
  'd2_cinderchef', 'd2_embermouth', 'd2_riverdrake', 'd2_roarcollector',
  'k_portsmith', 'k_tunnelcharger',
  'dw_bigbrainbilly', 'dw_sharpshooter', 'dw3_striker', 'dw_aleus', 'dw_foreman',
  'dm_curator',
] as const;
const JOINED = [
  'd3_choosey', 'd3_morro', 'd3_matriarch', 'd3_vellum',
  'dw3_kegrunner', 'dw3_pourman', 'dw3_championinu', 'dw3_foamguard', 'dw3_valyou', 'dw_brill', 'dw3_tankerchief',
  'k3_porkbelly', 'k3_runespark', 'k_gemgorge',
  'e3_sculptor',
] as const;

const set2 = poolFor('set2');
const buyable = set2.buyable.map((c) => c.id);
/** A card counts for a tribe through either of its types (Cavern Fiend is a Kobold AND a Demon). */
const inTribe = (c: CardDef, t: string): boolean => c.tribe === t || c.tribe2 === t;
const curve = (cards: readonly CardDef[]): number[] => [1, 2, 3, 4, 5, 6, 7].map((t) => cards.filter((c) => c.tier === t).length);

describe('Outskirts roster phase 1: set 2 membership', () => {
  it('the fifteen that left are not buyable in set 2, and still resolve by id', () => {
    for (const id of LEFT) {
      expect(buyable, id).not.toContain(id);
      expect(set2.all.map((c) => c.id), id).not.toContain(id);
      expect(CARD_INDEX[id], `${id} still resolves`).toBeDefined();
      expect(CARD_INDEX[id]!.token, `${id} was not turned into a token`).toBeFalsy();
    }
  });

  it('the fifteen that joined are buyable in set 2, appended last in the owner order', () => {
    for (const id of JOINED) expect(buyable, id).toContain(id);
    expect(set2.all.slice(-JOINED.length).map((c) => c.id)).toEqual([...JOINED]);
    expect(buyable).toHaveLength(new Set(buyable).size); // no card is offered twice
  });

  it('every joiner keeps its home set (a shared definition, not a move)', () => {
    const set3 = poolFor('set3').buyable.map((c) => c.id);
    for (const id of JOINED) expect(set3, id).toContain(id);
    // The leavers set 3 never held stay out of it; Striker left set 3 on 2026-10-21 and is now in no set.
    for (const id of LEFT) expect(set3, id).not.toContain(id);
  });

  it('pins the set 2 buyable counts per tribe and the tier curves', () => {
    expect(buyable).toHaveLength(152);
    expect(set2.spells).toHaveLength(69);
    const count = Object.fromEntries([...SETS.set2.tribes, 'neutral'].map((t) => [t, set2.buyable.filter((c) => inTribe(c, t)).length]));
    // Dual types count for both: Cavern Fiend (Kobold + Demon) and the one Dwarf + Kobold.
    expect(count).toEqual({ kobold: 26, dragon: 25, beast: 22, demon: 24, dwarf: 27, neutral: 30 });
    const curves = Object.fromEntries([...SETS.set2.tribes, 'neutral'].map((t) => [t, curve(set2.buyable.filter((c) => inTribe(c, t)))]));
    expect(curves).toEqual({
      //        T1 T2 T3 T4 T5 T6 T7
      kobold: [2, 2, 5, 6, 4, 5, 2],
      dragon: [0, 2, 5, 6, 6, 4, 2],
      beast: [1, 3, 3, 4, 6, 4, 1],
      demon: [2, 3, 4, 5, 4, 5, 1],
      dwarf: [2, 2, 5, 4, 6, 6, 2],
      neutral: [2, 3, 4, 7, 7, 3, 4],
    });
    expect(curve(set2.buyable)).toEqual([9, 15, 26, 32, 33, 25, 12]);
  });

  it('the joiners need nothing set 2 lacks', () => {
    // The three Equip minions name an Equipment that exists (the registry is global, never set-scoped).
    for (const [id, eq] of [['d3_vellum', 'royal_edict'], ['dw3_pourman', 'pourmans_keg'], ['e3_sculptor', 'titan_hammer']] as const) {
      expect(CARD_INDEX[id]!.effects.find((e) => e.on === 'equip')?.params, id).toMatchObject({ equipmentId: eq });
      expect(EQUIPMENT_INDEX[eq], eq).toBeDefined();
    }
    // Pourman's Keg draws its Ale from the run's own spell pool: set 2 sells the Ales.
    for (const ale of ALE_IDS) expect(set2.spells.map((c) => c.id), ale).toContain(ale);
    // The four set-3 Dragons use no Whisper system: none grants or casts a Whisper, none is a Whisper.
    for (const id of ['d3_choosey', 'd3_morro', 'd3_matriarch', 'd3_vellum']) {
      const d = CARD_INDEX[id]!;
      expect(d.whisper, id).toBeFalsy();
      expect(JSON.stringify(d.effects), id).not.toMatch(/[Ww]hisper|w4_/);
    }
    // Picky Dragon casts Tribes Choice, a spell set 2 sells.
    expect(set2.spells.map((c) => c.id)).toContain('tribeschoice');
    // Cavern Fiend is a Kobold and a Demon, both set 2 tribes.
    expect([CARD_INDEX['k_gemgorge']!.tribe, CARD_INDEX['k_gemgorge']!.tribe2]).toEqual(['kobold', 'demon']);
    expect(SETS.set2.tribes).toEqual(expect.arrayContaining(['kobold', 'demon']));
  });
});

describe('Outskirts roster phase 1: runes', () => {
  const rune = (id: string) => [...RUNES, ...EPIC_RUNES].find((r) => r.id === id)!;
  const offered = (id: string, set: 'set2' | 'set3'): boolean => { const s = rune(id).sets; return !s || s.includes(set); };

  it('Zoo leaves set 2 without being deleted', () => {
    expect(rune('rune_zoo')).toBeDefined();
    expect(offered('rune_zoo', 'set2')).toBe(false);
  });

  it('Efficient Tooling, Overcharge and Empty Hands are offered in set 2 and stay in set 3', () => {
    for (const id of ['rune_efficient_tooling', 'rune_overcharge', 'rune_empty_hands']) {
      expect(offered(id, 'set2'), id).toBe(true);
      expect(offered(id, 'set3'), id).toBe(true);
    }
  });

  it('Empty Hands has Equip minions to Discover in set 2', () => {
    const equip = set2.buyable.filter((c) => c.effects.some((e) => e.on === 'equip')).map((c) => c.id).sort();
    expect(equip).toEqual(['d3_vellum', 'dw3_pourman', 'e3_frank', 'e3_sculptor']);
  });
});
