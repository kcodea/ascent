/**
 * SET 3 RUNE CUTS (owner 2026-09-24). Runes cut from Set 3's Runeforge ONLY: each keeps every other set it was in,
 * stays in its RUNES / EPIC_RUNES pool (never archived) and still resolves through RUNE_INDEX, so a run pinned to
 * any set, including an in-flight or replayed Set 3 run that already owns one, keeps working.
 *
 * Two lists: the owner's NAMED cuts (by tribe), and every rune whose `tribes` gate names only tribes Set 3 does not
 * field (Dragon, Beast, Demon/Imp, Mech). The tribal ones were already unreachable in a Set 3 run through the tribe
 * gate; the `sets` scope now says so in the data too.
 */
import { describe, expect, it } from 'vitest';
import { EPIC_RUNES, RUNES, RUNE_INDEX, SETS, type SetId } from '@game/content';
import type { Tribe } from '@game/core';
import { runeforgePool } from './reducer';
import { SET3_REVIEW_JOINED, withSet3 } from './set3ReviewJoined';
import { createRun, type RunState } from './index';

/** The owner's named cuts → the sets each is still offered in afterwards. Grave Orbit and Full Hand were
 *  Set-3-only runes, so the cut left them in no set — and the owner then ARCHIVED both the same day ("remove
 *  them"), so they are pinned in ownerRulings0924.test.ts, not here. */
const NAMED: Record<string, readonly SetId[]> = {
  // ARCHIVED everywhere 2026-10-07 (owner balance batch), so they left this list: Contraband, Gemcutting, Redirection,
  // Ruby Shrapnel, Shifting Facets, Last Call, the Chef (and the Last Word from TRIBAL below). balanceBatch1007.test.ts pins them.
  // Kobolds
  rune_facetwright: ['set2'], rune_lapidary: ['set2'], rune_unbroken_vein: ['set2'],
  // Dwarves ("mykel" is Rune of Mykel, id rune_brisbane)
  rune_shared_pour: ['set2'], rune_baal: ['set2'],
  rune_brisbane: ['set2'], rune_runic_exchange: ['set2'],
  // Undead
  rune_pillaging: ['set1', 'set2'], rune_rising_graves: ['set1'], rune_soul_taxes: ['set1'], /* left set 2 on 2026-11-23 (owner) */
  // Other
  rune_aftershocks: ['set1', 'set2'],
};

/** Runes gated to tribes outside Set 3, which were unscoped (every set) before the cut. */
const TRIBAL = [
  'rune_summoning', 'rune_brood', 'rune_hoardcalling', 'rune_ashen_payroll', 'rune_runic_hoard',
  'rune_burrow', 'rune_glider', 'rune_drake_skull', 'rune_ancient_expenditure', 'rune_clockwork_promotion',
  'rune_night_market', 'rune_muckbroker', 'rune_draconic_curiosity', 'rune_dragons_pantry', 'rune_returning_pack',
  'rune_broodpit', 'rune_stormcalling', 'rune_scales', 'rune_first_claws', 'rune_finality', 'rune_cinder_ledger',
  'rune_wild_hunt', 'rune_food_chain', 'rune_chimerus', 'rune_refreshments', 'rune_dragonscale', 'rune_savagery',
  'rune_foundry', 'rune_ancient_den', 'rune_ancestral_roar', 'rune_delayed_duplication', /* rune_ascension: NEUTRAL since 2026-10-07 (owner), still set 1 + 2 */
  'rune_bottomless_portrait',
];

const CUT = [...Object.keys(NAMED), ...TRIBAL];
const SET3_TRIBES_AT_CUT: readonly string[] = ['kobold', 'dwarf', 'undead', 'spirit', 'celestial'];
const isEpic = (id: string): boolean => EPIC_RUNES.some((r) => r.id === id);

/** Every rune the forge could offer a run of this set: both forges, every tribe the set fields rolled in,
 *  across a few heroes so the hero-conditional Wishbone cannot hide anything. */
function offerable(setId: SetId, tribes: readonly Tribe[] = SETS[setId].tribes): Set<string> {
  const ids = new Set<string>();
  for (const hero of ['warden', 'runesmith']) {
    for (const epic of [false, true]) {
      const s = { ...createRun(7, hero, 'ascent', undefined, setId), tribes: [...tribes], ownedRunes: [], runeforgeEpic: epic || undefined } as RunState;
      for (const id of runeforgePool(s)) ids.add(id);
    }
  }
  return ids;
}

describe('Set 3 rune cuts (owner 2026-09-24)', () => {
  it('every cut rune still exists in its pool and resolves through RUNE_INDEX (never archived)', () => {
    for (const id of CUT) {
      expect(RUNE_INDEX[id], id).toBeDefined();
      expect([...RUNES, ...EPIC_RUNES].some((r) => r.id === id), `${id} is still a live rune def`).toBe(true);
    }
  });

  it('no cut rune is scoped to set 3, and none can be offered at a Set 3 Runeforge, even with every tribe rolled', () => {
    // Every tribe in the game, not just Set 3's: the `sets` scope must hold on its own, not only via the tribe gate.
    const everyTribe: Tribe[] = ['beast', 'dragon', 'undead', 'mech', 'demon', 'kobold', 'dwarf', 'spirit', 'celestial'];
    const s3 = offerable('set3', everyTribe);
    // The owner's Set 3 rune review board (2026-11-23) brought some cuts BACK; they are pinned in set3RuneReview.test.ts.
    for (const id of CUT.filter((x) => !SET3_REVIEW_JOINED.includes(x))) {
      expect(RUNE_INDEX[id]!.sets, `${id} is scoped`).toBeDefined();
      expect(RUNE_INDEX[id]!.sets!.includes('set3'), `${id} left set 3`).toBe(false);
      expect(s3.has(id), `${id} offered in a Set 3 run`).toBe(false);
    }
  });

  it('the named cuts are still offered in every other set they belonged to', () => {
    const pools = { set1: offerable('set1'), set2: offerable('set2') };
    for (const [id, sets] of Object.entries(NAMED)) {
      expect([...(RUNE_INDEX[id]!.sets ?? [])].sort(), id).toEqual([...withSet3(id, sets)!].sort());
      // The tribe gate still applies: Pillaging and Soul Taxes keep their set 2 scope, but set 2 fields no Undead.
      const tribes = RUNE_INDEX[id]!.tribes;
      for (const set of sets) {
        if (tribes && !tribes.some((t) => SETS[set].tribes.includes(t))) continue;
        expect(pools[set as 'set1' | 'set2'].has(id), `${id} offered in ${set}`).toBe(true);
      }
    }
  });

  it('the tribal cuts stay offered in set 1 and set 2 when their tribe is rolled', () => {
    const pools = { set1: offerable('set1'), set2: offerable('set2') };
    for (const id of TRIBAL) {
      expect([...RUNE_INDEX[id]!.sets!].sort(), id).toEqual(withSet3(id, ['set1', 'set2']));
      const tribes = RUNE_INDEX[id]!.tribes!;
      // Pinned to Set 3's tribes AT THE CUT (2026-09-24). Dragon joined Set 3 on 2026-10-14 (owner swap), so the cut
      // Dragon runes now name a Set 3 tribe; whether any of them RETURN to Set 3 is an open owner call (they stay cut).
      expect(tribes.some((t) => SET3_TRIBES_AT_CUT.includes(t)), `${id} names only non-Set-3 tribes`).toBe(false);
      for (const set of ['set1', 'set2'] as const) {
        if (tribes.some((t) => SETS[set].tribes.includes(t))) expect(pools[set].has(id), `${id} offered in ${set}`).toBe(true);
      }
    }
  });

  it('no rune left in Set 3 is gated only to tribes Set 3 does not field', () => {
    for (const r of [...RUNES, ...EPIC_RUNES]) {
      if (r.sets && !r.sets.includes('set3')) continue;
      if (!r.tribes?.length) continue;
      expect(r.tribes.some((t) => SETS.set3.tribes.includes(t)), `${r.id} (${r.tribes.join(', ')}) is still in set 3`).toBe(true);
    }
  });

  it('the Set 3 static pool counts: 91 Basic / 83 Epic (owner Set 3 rune list 2026-09-25: 84 / 79 after Engraving Gems moved Epic → Basic, then rune batch 3 +7 / +4; was 119 / 108)', () => {
    const inS3 = (arr: typeof RUNES) => arr.filter((r) => !r.duos && (!r.sets || r.sets.includes('set3'))); // Duos-only runes are a Duos forge's, not the static pool
    expect(inS3(RUNES)).toHaveLength(155); // 156 → 155 on 2026-12-10 (Amplification archived: the Amplified state shelved); 155 → 156 on 2026-11-23 (Wizened Gems); 153 → 155 on 2026-11-23 (Set 3 new Spirit runes, Basic: Last Dance, Welcome Party); 110 → 115 on 2026-11-23 (Set 3 Undead new-concept runes, Basic +5); 110 → 112 on 2026-11-23 (Set 3 new hybrid runes, Basic: Gem Whispers, Brewed Whispers); + the owner Set 3 rune review board 2026-11-23: +36 Basic (110 → 146); 109 → 110 on 2026-10-23 (Set 3 Dwarf rune, Basic: Last Call); 106 → 109 on 2026-10-22 (Set 3 Kobold runes, Basic); 95 → 106 on 2026-10-21 (Set 3 Dragon runes, Basic); 107 → 95 on 2026-10-14 (owner swap: 10 Celestial Basics moved to Set 4, Soul Script + Star Tap parked);  109 → 107 on 2026-10-13 (owner Set 3 batch: Red Storm archived, Living Geode left set 3); 107 → 109 on 2026-09-27 (design pass tranche 5); 102 → 107 on 2026-09-27 (design pass tranche 4); 97 → 102 on 2026-09-27 (design pass tranche 3); 92 → 97 on 2026-09-27 (design pass tranche 2); 87 → 92 on 2026-09-27 (design pass tranche 1); 91 → 87 on 2026-09-27 (design pass tranche 0: −7 cut, +3 restored); 84 → 91 on 2026-09-25 (Set 3 rune batch 3); 83 → 84 on 2026-09-25: Engraving Gems moved Epic → Basic (owner); 119 → 83 on 2026-09-25 (set3RuneList.test.ts pins the exact ids)
    expect(inS3(EPIC_RUNES)).toHaveLength(134); // 136 → 134 on 2026-12-10 (Grand Workshop, Empty Hands archived); 134 → 136 on 2026-11-23 (Furlboggen, Huntsman); 131 → 134 on 2026-11-23 (Set 3 new Spirit runes, Epic: Bonfire, Kindred Rally, Deep Slumber); 94 → 98 on 2026-11-23 (Set 3 Undead new-concept runes, Epic +4); 94 → 95 on 2026-11-23 (Set 3 new hybrid runes, Epic: Haunted Hand); + the owner Set 3 rune review board 2026-11-23: +32 Epic (94 → 126); 93 → 94 on 2026-10-23 (Set 3 Dwarf rune, Epic: Return Customers); 91 → 93 on 2026-10-22 (Set 3 Kobold runes, Epic); 87 → 91 on 2026-10-21 (Set 3 Dragon runes, Epic B: four Whisper Epics); 80 → 87 on 2026-10-21 (Set 3 Dragon runes, Epic A); 81 → 80 on 2026-10-21 (Rune of the High King left set 3: Brill is buyable there); 93 → 81 on 2026-10-14 (owner swap: 10 Celestial Epics moved to Set 4, Gem Star + Festival Circuit parked); 94 → 93 on 2026-10-13 (Storming Veins archived, owner Set 3 batch); 95 → 94 on 2026-10-07 (Profit Sharing archived everywhere); 94 → 95 on 2026-10-03 (Rune of Drakko); 93 → 94 on 2026-09-27 (design pass tranche 5); 90 → 93 on 2026-09-27 (design pass tranche 4); 88 → 90 on 2026-09-27 (design pass tranche 3); 85 → 88 on 2026-09-27 (design pass tranche 2); 82 → 85 on 2026-09-27 (design pass tranche 1); 83 → 82 on 2026-09-27 (design pass tranche 0: −3 cut, +2 restored); 79 → 83 on 2026-09-25 (Set 3 rune batch 3); 80 → 79 on 2026-09-25: Engraving Gems moved Epic → Basic (owner); 108 → 80 on 2026-09-25
    // 26/28 → 25/27 on 2026-09-24: Full Hand (Basic) and Grave Orbit (Epic) left the cut list for the archive
    // 25/27 → 20/23 on 2026-10-07: eight cut runes archived everywhere (5 Basic, 3 Epic) and Ascension (Epic) made neutral
    // 20/23 → 21/22 on 2026-12-10: a cut rune moved Epic → Basic (owner batch, R-RUNES-1210-01)
    expect(CUT.filter((id) => !isEpic(id))).toHaveLength(21);
    expect(CUT.filter(isEpic)).toHaveLength(22);
  });
});
