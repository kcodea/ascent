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

  it('the fifteen that joined are buyable in set 2, one block in the owner order, with only the new Outskirts 32 cards after it', () => {
    for (const id of JOINED) expect(buyable, id).toContain(id);
    const ids = set2.all.map((c) => c.id);
    const at = ids.indexOf(JOINED[0]);
    expect(ids.slice(at, at + JOINED.length)).toEqual([...JOINED]);
    // Phase 2 (the four new-card batches, 2026-11-29) appended after the joiners: 50 minions (42 buyable, 8 tokens: the
    // rune-only bodies and the forms a card becomes) and 5 Shop spells. Every one is a set 2 native id.
    const after = set2.all.slice(at + JOINED.length);
    expect(after).toHaveLength(55);
    expect(after.filter((c) => !c.spell && !c.token)).toHaveLength(42);
    expect(after.filter((c) => !c.spell && c.token)).toHaveLength(8);
    expect(after.filter((c) => c.spell)).toHaveLength(5);
    for (const c of after) expect(c.id, c.id).toMatch(/^(dw|k|b2|dm|d2|n2|sp)_/);
    expect(buyable).toHaveLength(new Set(buyable).size); // no card is offered twice
  });

  it('every joiner keeps its home set (a shared definition, not a move)', () => {
    const set3 = poolFor('set3').buyable.map((c) => c.id);
    for (const id of JOINED) expect(set3, id).toContain(id);
    // The leavers set 3 never held stay out of it; Striker left set 3 on 2026-10-21 and is now in no set.
    for (const id of LEFT) expect(set3, id).not.toContain(id);
  });

  it('pins the set 2 buyable counts per tribe and the tier curves', () => {
    // Phase 1 left 152 buyable minions and 69 spells; phase 2 (the four new-card batches, same day) added 42 buyable
    // minions and 5 Shop spells: 194 and 74.
    expect(buyable).toHaveLength(194);
    expect(set2.spells).toHaveLength(74);
    const count = Object.fromEntries([...SETS.set2.tribes, 'neutral'].map((t) => [t, set2.buyable.filter((c) => inTribe(c, t)).length]));
    // Dual types count for both: Cavern Fiend (Kobold + Demon) and the one Dwarf + Kobold (Mountain Bond). The six rows
    // sum to 196 = 194 + those two.
    expect(count).toEqual({ kobold: 32, dragon: 32, beast: 32, demon: 33, dwarf: 32, neutral: 35 });
    const curves = Object.fromEntries([...SETS.set2.tribes, 'neutral'].map((t) => [t, curve(set2.buyable.filter((c) => inTribe(c, t)))]));
    expect(curves).toEqual({
      //        T1 T2 T3 T4 T5 T6 T7
      kobold: [3, 3, 6, 7, 6, 5, 2],
      dragon: [2, 4, 5, 6, 7, 6, 2],
      beast: [2, 3, 6, 6, 7, 6, 2],
      demon: [3, 3, 5, 6, 7, 7, 2],
      dwarf: [3, 2, 6, 6, 7, 6, 2],
      neutral: [3, 4, 5, 8, 7, 3, 5],
    });
    expect(curve(set2.buyable)).toEqual([16, 19, 33, 39, 41, 31, 15]);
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
    // The four of phase 1, plus the twelve Equip minions of the new-card batches (phase 2).
    expect(equip).toEqual([
      'b2_beastmaster', 'b2_fetch', 'b2_houndmaster', 'b2_packelder', 'd2_hoardkeeper', 'd3_vellum', 'dm_finedining', 'dm_pitwarden',
      'dm_soulbroker', 'dw3_pourman', 'dw_recruiter', 'e3_frank', 'e3_sculptor', 'k_jewelsmith', 'k_lapidary', 'n2_mercenary',
    ]);
  });
});
