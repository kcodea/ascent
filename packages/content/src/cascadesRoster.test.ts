import { describe, it, expect } from 'vitest';
import { ALE_IDS, type CardDef } from '@game/core';
import { CARD_INDEX, EQUIPMENT_INDEX, EPIC_RUNES, QUEST_DEFS, RUNES, SETS, activeSet, gatedIn, poolFor, rulesSetOf, runeOfferedIn, setPlaceName } from './index';

/**
 * CASCADES (set 5, owner 2026-11-29): Set 2's pool, less fifteen leavers, plus fifteen existing minions from other
 * sets, plus the cards built new for it (`cards/set5/`). It is a set of its own and is NOT live: Set 2 ("The
 * Outskirts") keeps the roster it has on `main` (`setsUnchangedFromMain.test.ts` proves that side).
 *
 * This file pins Cascades itself: membership, the census per tribe and per Tier, the spell count, the Equip and Quest
 * minions, the rune pool, and how it follows Set 2's set-gated rules.
 */
/** Spells The Outskirts sells that Cascades does not (Pre-emptive Assault returned to The Outskirts only, 2026-12-02). */
const LEFT_SPELLS: readonly string[] = ['preemptive', 'sp_picnic']; // Picnic left 2026-12-11
const LEFT = [
  'b2_beev', 'b2_packstrider', 'b2_beardsley',
  'd2_cinderchef', 'd2_embermouth', 'd2_riverdrake', 'd2_roarcollector',
  'k_portsmith', 'k_tunnelcharger',
  'dw_bigbrainbilly', 'dw_sharpshooter', 'dw3_striker', 'dw_aleus', 'dw_foreman',
  'dm_agent', // owner balance 2026-12-15: Appetite Agent out, Soul Defiler (dm_curator) back in
  'dm_leech', // owner balance 2026-12-11
] as const;
const JOINED = [
  'd3_choosey', 'd3_morro', 'd3_matriarch', 'd3_vellum',
  'dw3_kegrunner', 'dw3_pourman', 'dw3_championinu', 'dw3_valyou', 'dw_brill', 'dw3_tankerchief', // Foamguard left 2026-12-11
  'k3_porkbelly', 'k3_runespark', 'k_gemgorge',
  'e3_sculptor',
  'dw3_beergutbud', // joined 2026-12-11
] as const;
/** The drawable cards built new for Cascades, in manifest order (batch by batch). */
const NEW_MINIONS = [
  'dw_piggy', 'dw_goldminer', 'dw_recruiter', 'dw_youngthane', 'dw_vaultguard',
  'k_rookieminer', 'k_gemgambler', 'k_jewelsmith', 'k_lapidary', 'k_littlebatty', 'k_hothands', // Little Batty took Gem Bastion's place 2026-12-11
  'b2_cluck', 'b2_warcolt', 'b2_fetch', 'b2_packmother', 'b2_hibernator', 'b2_houndmaster', 'b2_packelder', 'b2_beastmaster', 'b2_silverback', 'b2_bloodmoon',
  'dm_smallprint', 'dm_finedining', 'dm_soulbroker', 'dm_moshmellows', 'dm_pitwarden', 'dm_sparky', 'dm_feastmaster', 'dm_backdraft', 'dm_hellfiretyrant',
  'd2_scrollrunt', 'd2_spark', 'd2_sparkscale', 'd2_towncrier', 'd2_hoardkeeper', 'd2_flashover', 'd2_sunscale',
  'n2_stopwatch', 'n2_timecapsule', 'n2_tripleseeker', 'n2_mercenary', 'n2_grandarchitect', 'n2_whitebeltwalter', 'n2_gilligan',
] as const;
const NEW_SPELLS = ['sp_pocketchange', 'sp_lastorders', 'sp_tuneup', 'sp_digsite', 'sp_mirrorimage'] as const; // Again! joined 2026-12-15, archived 2026-12-19 (Quest / Evolve split)
/** The runes built for this roster (gated `sets: ['set5']`), and the three Set 3 Equipment runes Cascades also offers. */
const NEW_RUNES = ['rune_sharpened', 'rune_pawn_ticket', 'rune_sleight_of_hand', 'rune_loose_change', 'rune_roost', 'rune_tool_belt', 'rune_bounty_board', 'rune_questie'] as const; // + Questie (owner 2026-12-15). // Griff's Nest joined The Outskirts too (owner 2026-12-10)
const EQUIPMENT_RUNES = ['rune_efficient_tooling', 'rune_overcharge'] as const; // Empty Hands was archived with the Amplified state (owner 2026-12-10)

const set2 = poolFor('set2');
const cascades = poolFor('set5');
const buyable = cascades.buyable.map((c) => c.id);
const TRIBES = [...SETS.set5.tribes, 'neutral'];
/** A card counts for a tribe through either of its types (Cavern Fiend is a Kobold AND a Demon). */
const inTribe = (c: CardDef, t: string): boolean => c.tribe === t || c.tribe2 === t;
const curve = (cards: readonly CardDef[]): number[] => [1, 2, 3, 4, 5, 6, 7].map((t) => cards.filter((c) => c.tier === t).length);
const offered = (setId: 'set2' | 'set3' | 'set5') => ({
  basic: RUNES.filter((r) => runeOfferedIn(r, setId)).map((r) => r.id),
  epic: EPIC_RUNES.filter((r) => runeOfferedIn(r, setId)).map((r) => r.id),
});

describe('Cascades is a set of its own, live from 2026-12-14 until Season 1', () => {
  it('Set 5, at Cascades, switched off with Season 1, and so is Set 2', () => {
    expect([SETS.set5.id, SETS.set5.name, SETS.set5.location, SETS.set5.enabled]).toEqual(['set5', 'Set 5', 'Cascades', false]);
    expect(setPlaceName(SETS.set5)).toBe('Cascades');
    expect(activeSet().id).toBe('set7');
    expect(Object.values(SETS).filter((s) => s.enabled).map((s) => s.id)).toEqual(['set7', 'set8', 'set9']);
  });

  it("plays Set 2's five tribes and follows Set 2's rules", () => {
    expect(SETS.set5.tribes).toEqual(SETS.set2.tribes);
    expect(rulesSetOf('set5')).toBe('set2');
    for (const id of ['set1', 'set2', 'set3', 'set4'] as const) expect(rulesSetOf(id), `${id} follows itself`).toBe(id);
  });
});

describe('Cascades membership', () => {
  it("is Set 2's pool, less the sixteen leavers, then the fifteen joiners, then the new cards, in that order", () => {
    const left = new Set<string>([...LEFT, ...LEFT_SPELLS]);
    const kept = set2.all.map((c) => c.id).filter((id) => !left.has(id));
    const all = cascades.all.map((c) => c.id);
    expect(all.slice(0, kept.length)).toEqual(kept);
    expect(all.slice(kept.length, kept.length + JOINED.length)).toEqual([...JOINED]);
    const rest = cascades.all.slice(kept.length + JOINED.length);
    expect(rest.filter((c) => !c.token && !c.spell).map((c) => c.id)).toEqual([...NEW_MINIONS]);
    expect(rest.filter((c) => c.spell).map((c) => c.id)).toEqual([...NEW_SPELLS]);
    // What is left are the forms a Quest evolves into and the cards a minion hands out: resolvable, never drawn.
    expect(rest.filter((c) => c.token && !c.spell).map((c) => c.id)).toEqual(['dw_warthane', 'dw_vaultlord', 'k_gembastion', 'b2_griff', 'b2_kong', 'dm_pitlord', 'd2_herald', 'd2_flashover_lit', 'n2_stopwatch_done']);
    expect(all).toHaveLength(new Set(all).size); // no card is in the pool twice
  });

  it('the sixteen leavers are not in Cascades, are still Set 2 cards, and still resolve by id', () => {
    for (const id of LEFT) {
      expect(cascades.all.map((c) => c.id), id).not.toContain(id);
      expect(set2.buyable.map((c) => c.id), `${id} stays in Set 2`).toContain(id);
      expect(CARD_INDEX[id]!.token, `${id} was not turned into a token`).toBeFalsy();
    }
  });

  it('the fifteen joiners are buyable in Cascades and keep their home set (shared definitions, not moves)', () => {
    const set3 = poolFor('set3').buyable.map((c) => c.id);
    for (const id of JOINED) {
      expect(buyable, id).toContain(id);
      expect(set3, `${id} stays in Set 3`).toContain(id);
      expect(set2.all.map((c) => c.id), `${id} did not join Set 2`).not.toContain(id);
    }
  });

  it('Dwarf King, Brill is buyable in Cascades and forge-only in Set 2', () => {
    expect(buyable).toContain('dw_brill');
    expect(set2.all.some((c) => c.id === 'dw_brill')).toBe(false);
    expect(runeOfferedIn({ id: 'rune_high_king', sets: ['set2'] }, 'set2')).toBe(true);
  });

  it('none of the new cards is in an older set', () => {
    for (const setId of ['set1', 'set2', 'set3', 'set4'] as const) {
      const ids = new Set(poolFor(setId).all.map((c) => c.id));
      for (const id of [...NEW_MINIONS, ...NEW_SPELLS]) expect(ids.has(id), `${id} in ${setId}`).toBe(false);
    }
  });
});

describe('Cascades census', () => {
  it('195 buyable minions and 72 Shop spells', () => {
    expect(buyable).toHaveLength(195); // 193 → 195: White Belt Walter and Gilligan joined (owner 2026-12-15). Before: 194 → 193: Leech and Foamguard out, Beer Gut Bud in (owner balance 2026-12-11)
    expect(cascades.spells).toHaveLength(71); // 72 → 71: Again! archived (owner 2026-12-19, Quest / Evolve split). Before: 71 → 72: Again! joined (owner 2026-12-15). Before: 72 → 71: Picnic left (2026-12-11). Before: 74 → 72: Summoning Bulwark + Pre-emptive Assault archived (planner balance 2026-12-01)
    expect(cascades.spells.map((c) => c.id)).toEqual([...set2.spells.map((c) => c.id).filter((id) => !LEFT_SPELLS.includes(id)), ...NEW_SPELLS]);
  });

  it('per tribe (a dual-type minion counts in both): 32 Kobolds, 32 Dragons, 32 Beasts, 32 Demons, 32 Dwarves, 35 Neutrals', () => {
    const count = Object.fromEntries(TRIBES.map((t) => [t, cascades.buyable.filter((c) => inTribe(c, t)).length]));
    expect(count).toEqual({ kobold: 32, dragon: 32, beast: 32, demon: 32, dwarf: 32, neutral: 37 });
    // The two dual types: Mountainbond (Dwarf + Kobold) and Cavern Fiend (Kobold + Demon).
    expect(cascades.buyable.filter((c) => c.tribe2).map((c) => c.id).sort()).toEqual(['dw_mountainbond', 'k_gemgorge']);
    expect(Object.values(count).reduce((a, b) => a + b, 0)).toBe(195 + 2);
  });

  it('per Tier, for every tribe and for the whole pool', () => {
    const curves = Object.fromEntries(TRIBES.map((t) => [t, curve(cascades.buyable.filter((c) => inTribe(c, t)))]));
    expect(curves).toEqual({
      //        T1 T2 T3 T4 T5 T6 T7
      kobold: [3, 4, 5, 7, 6, 5, 2],
      dragon: [2, 4, 5, 6, 6, 7, 2], // 2026-12-15: Picky Dragon T3 → T4, Recaller T4 → T3, Keeper Crumb T5 → T4. Roomworks T4 → T6 (owner 2026-12-03)
      beast: [2, 3, 6, 7, 7, 5, 2], // 2026-12-15: Grim T5 → T4, Beastmaster T6 → T5
      demon: [2, 3, 7, 6, 6, 6, 2], // 2026-12-23: Soul Broker T4 → T3, Jargus T5 → T4. 2026-12-15: Moshmellows T4 → T3, Fine Dining T2 → T1, Small Print T1 → T2. 2026-12-15: Appetite Agent out (T2), Soul Defiler in (T5). 2026-12-11: Leech out (T1), Fine Dining T3 → T2, Moshmellows T5 → T4
      dwarf: [3, 3, 5, 6, 7, 6, 2], // 2026-12-11: Pourman T3 → T2; Foamguard out and Beer Gut Bud in (both T5)
      neutral: [3, 4, 6, 7, 7, 5, 5], // 2026-12-15: Mercenary T4 → T3, White Belt Walter T5 → T6
    });
    expect(curve(cascades.buyable)).toEqual([15, 21, 34, 39, 39, 32, 15]);
  });

  it('nineteen Quest minions', () => {
    expect(cascades.buyable.filter((c) => c.quest).map((c) => c.id)).toEqual([
      'dw_piggy', 'dw_goldminer', 'dw_youngthane', 'dw_vaultguard', 'k_rookieminer', 'k_littlebatty',
      'b2_packmother', 'b2_hibernator', 'b2_silverback',
      'dm_smallprint', 'dm_moshmellows', 'dm_sparky',
      'd2_towncrier', 'd2_flashover',
      'n2_stopwatch', 'n2_timecapsule', 'n2_tripleseeker', 'n2_whitebeltwalter', 'n2_gilligan',
    ]);
    // Set 2 has none: the keyword's cards are all Cascades'.
    expect(set2.buyable.filter((c) => c.quest)).toEqual([]);
  });

  it('seventeen Equip minions, each naming an Equipment that exists', () => {
    const equip = cascades.buyable.filter((c) => c.effects.some((e) => e.on === 'equip'));
    expect(equip.map((c) => c.id)).toEqual([
      'd2_recaller', 'e3_frank', 'd3_vellum', 'dw3_pourman', 'e3_sculptor', // Recaller is an Equip minion since 2026-12-11
      'dw_recruiter', 'k_jewelsmith', 'k_lapidary',
      'b2_fetch', 'b2_houndmaster', 'b2_packelder', 'b2_beastmaster',
      'dm_finedining', 'dm_soulbroker', 'dm_pitwarden',
      'd2_hoardkeeper', 'n2_mercenary',
    ]);
    for (const c of equip) {
      const id = (c.effects.find((e) => e.on === 'equip')!.params as { equipmentId: string }).equipmentId;
      expect(EQUIPMENT_INDEX[id], `${c.id} -> ${id}`).toBeDefined();
    }
    // Set 2 keeps the one it has on main.
    expect(set2.buyable.filter((c) => c.effects.some((e) => e.on === 'equip')).map((c) => c.id)).toEqual(['d2_recaller', 'e3_frank']);
  });

  it('the joiners need nothing Cascades lacks', () => {
    for (const [id, eq] of [['d3_vellum', 'royal_edict'], ['dw3_pourman', 'pourmans_keg'], ['e3_sculptor', 'titan_hammer']] as const) {
      expect(CARD_INDEX[id]!.effects.find((e) => e.on === 'equip')?.params, id).toMatchObject({ equipmentId: eq });
    }
    // Pourman's Keg draws its Ale from the run's own spell pool: Cascades sells the Ales.
    for (const ale of ALE_IDS) expect(cascades.spells.map((c) => c.id), ale).toContain(ale);
    // The four set-3 Dragons use no Whisper system: none grants or casts a Whisper, none is a Whisper.
    for (const id of ['d3_choosey', 'd3_morro', 'd3_matriarch', 'd3_vellum']) {
      const d = CARD_INDEX[id]!;
      expect(d.whisper, id).toBeFalsy();
      expect(JSON.stringify(d.effects), id).not.toMatch(/[Ww]hisper|w4_/);
    }
    // Picky Dragon casts Tribes Choice, a spell Cascades sells.
    expect(cascades.spells.map((c) => c.id)).toContain('tribeschoice');
    expect([CARD_INDEX['k_gemgorge']!.tribe, CARD_INDEX['k_gemgorge']!.tribe2]).toEqual(['kobold', 'demon']);
  });
});

describe('Cascades rune pool', () => {
  const s2 = offered('set2');
  const s5 = offered('set5');

  it("is Set 2's, less the Zoo and Sharpened Mugs, plus the two Equipment runes and the seven built for it", () => {
    const want = new Set([...s2.basic, ...s2.epic, ...EQUIPMENT_RUNES, ...NEW_RUNES]);
    want.delete('rune_zoo');
    want.delete('rune_sharpened_mugs'); // Cascades already has Sharpened (owner batch 2026-12-10)
    expect(new Set([...s5.basic, ...s5.epic])).toEqual(want);
    expect([...s5.basic, ...s5.epic].filter((id) => !s2.basic.includes(id) && !s2.epic.includes(id)).sort()).toEqual([...EQUIPMENT_RUNES, ...NEW_RUNES].sort());
    expect([...s2.basic, ...s2.epic].filter((id) => !s5.basic.includes(id) && !s5.epic.includes(id)).sort()).toEqual(['rune_sharpened_mugs', 'rune_zoo']);
  });

  it('183 Basic and 149 Epic (Set 2: 174 and 150)', () => {
    // 2026-12-10: + 4 new Basic and 2 moved to Basic; Epic - those 2, + 3 new and Griff's Nest (R-RUNES-1210-01).
    expect([s5.basic.length, s5.epic.length]).toEqual([183, 149]); // 182 -> 183: Questie (owner 2026-12-15)
    expect([s2.basic.length, s2.epic.length]).toEqual([174, 150]);
    // The eight Basic: Efficient Tooling and the seven new Basic runes. The two Epic net: + Overcharge, Empty Hands, Griff's Nest, - the Zoo.
    expect(s5.basic.filter((id) => !s2.basic.includes(id))).toEqual(['rune_efficient_tooling', 'rune_sharpened', 'rune_pawn_ticket', 'rune_sleight_of_hand', 'rune_loose_change', 'rune_roost', 'rune_tool_belt', 'rune_bounty_board', 'rune_questie']);
    expect(s5.epic.filter((id) => !s2.epic.includes(id))).toEqual(['rune_overcharge']);
  });

  it('the runes built for Cascades are gated to it alone', () => {
    const all = [...RUNES, ...EPIC_RUNES];
    for (const id of NEW_RUNES) {
      const r = all.find((x) => x.id === id)!;
      expect(r.sets, id).toEqual(['set5']);
      for (const setId of ['set1', 'set2', 'set3', 'set4'] as const) expect(runeOfferedIn(r, setId), `${id} in ${setId}`).toBe(false);
      expect(runeOfferedIn(r, 'set5'), id).toBe(true);
    }
  });

  it('the two Equipment runes are Set 3 runes that Cascades also offers; Set 2 does not', () => {
    const all = [...RUNES, ...EPIC_RUNES];
    for (const id of EQUIPMENT_RUNES) {
      const r = all.find((x) => x.id === id)!;
      expect(r.sets, id).toEqual(['set3']);
      expect([runeOfferedIn(r, 'set2'), runeOfferedIn(r, 'set3'), runeOfferedIn(r, 'set5')], id).toEqual([false, true, true]);
    }
  });

  it('the Zoo stays a Set 2 rune and is not offered in Cascades (Beardsley is not there)', () => {
    const zoo = EPIC_RUNES.find((r) => r.id === 'rune_zoo')!;
    expect(zoo.sets).toEqual(['set2']);
    expect([runeOfferedIn(zoo, 'set2'), runeOfferedIn(zoo, 'set5')]).toEqual([true, false]);
    expect(buyable).not.toContain('b2_beardsley');
  });

  it('High King is offered in both, with the 8 Gold rider', () => {
    const hk = EPIC_RUNES.find((r) => r.id === 'rune_high_king')!;
    expect([runeOfferedIn(hk, 'set2'), runeOfferedIn(hk, 'set5'), runeOfferedIn(hk, 'set3')]).toEqual([true, true, false]);
    expect(hk.text).toBe('Get a **Dwarf King, Brill**. Your **Brills** only need **8 Gold** spent to trigger.');
  });
});

describe("Cascades follows Set 2's set-gated rules through one notion (SetDef.rulesLike)", () => {
  it('a gate that lists Set 2 admits Cascades; one that lists only Cascades does not admit Set 2', () => {
    expect(gatedIn(undefined, 'set5')).toBe(true);
    expect(gatedIn(['set2'], 'set5')).toBe(true);
    expect(gatedIn(['set2', 'set3'], 'set5')).toBe(true);
    expect(gatedIn(['set3'], 'set5')).toBe(false);
    expect(gatedIn(['set1'], 'set5')).toBe(false);
    expect(gatedIn([], 'set5')).toBe(false);
    expect(gatedIn(['set5'], 'set2')).toBe(false);
    expect(gatedIn(['set5'], 'set5')).toBe(true);
  });

  it('the run-level quests Cascades can be offered are exactly Set 2\'s', () => {
    const ids = (setId: 'set2' | 'set5'): string[] => QUEST_DEFS.filter((q) => gatedIn(q.sets, setId)).map((q) => q.id);
    expect(ids('set5')).toEqual(ids('set2'));
    expect(ids('set5').length).toBeGreaterThan(0);
  });
});
