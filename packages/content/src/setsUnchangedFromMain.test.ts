import { describe, expect, it } from 'vitest';
import { ALL_CARDS, CARD_INDEX, EPIC_RUNES, RUNES, RUNE_INDEX, SETS, activeSet, poolFor, runeOfferedIn, type SetId } from './index';
import { fingerprintPools, type PoolFingerprint } from './setPoolFingerprint.testkit';
import fixture from './fixtures/originMainPools.json';

/**
 * THE CASCADES SPLIT, PROVEN (owner 2026-11-29: "fix it so the outskirts remains as is and this is for a location
 * called cascades", then "the changes for minions in the cascades and outskirts should take the changes made here").
 *
 * `fixtures/originMainPools.json` is the fingerprint of a CLEAN `origin/main` tree (its `source` names the commit),
 * written by `packages/tools/src/set-pool-fixture.ts`: every set's pool (ids in order), every set's rune ids, and a
 * hash of every card def in the global index. This test takes the same fingerprint of the working tree and asserts
 * that Sets 1 to 4 are what `main` has, with two NAMED exceptions and nothing else.
 *
 * If this fails because `main` itself moved a pool (a merge), regenerate the fixture from `origin/main`, never from a
 * branch, and never widen the allow-lists to make it pass.
 */

/** The thirteen existing cards the owner changed for every set (shared defs, one design each). */
const CHANGED_CARDS: Readonly<Record<string, string>> = {
  packleader: 'Pack Leader: the text says Shop phase, not Recruit phase (owner 2026-12-21)',
  guel: 'Guel: the text says Shop phase, not Recruit phase (owner 2026-12-21)',
  dm_curator: 'Soul Defiler: casts Staff of Guel only (owner 2026-12-10)',
  dm_velvet: 'Big Huggies: Echo gets 1 Staff of Guel (owner 2026-12-10)',
  dm_jumbo: 'Enigma: +4/+5 for the turn (owner 2026-12-10)',
  b2_florida: 'Vicious: +3/+4, improving by +3/+4 each Beast',
  b2_tort: 'Tort: Ward, Avenge (5)',
  b2_derenor: 'Derenor: every 5 minions played (owner 2026-12-15; was bought)',
  n2_fatecarver: 'Fatecarver: +7/+7 (owner 2026-12-15)',
  k3_splitpick: 'Pickles: Tier 3, 3/4',
  u3_bicyclebob: 'Bicycle Bob: +2/+2 (owner planner 2026-12-28); the text says permanently (owner 2026-12-24)',
  u3_ems: 'EMS: Gilded, its Deathfibrillator is used twice a turn and costs 1 less (owner 2026-12-24)',
  devour: 'Devour Soul: destroys the minion (a real death), text to match (owner 2026-12-26)',
  knit: 'Spear Warden: a Gilded one gets +8/+4 per death (owner 2026-12-24)',
  k_faultline: 'Scrapper: Tier 2, 4/1, Rubies +1 Attack (owner planner 2026-12-23)',
  k_veinbreaker: 'Cave Cutter: the second branch gets 2 Special Rubies',
  b2_dawnclaw: 'Dawnclaw: both adjacent Shouts',
  k_gemgorge: 'Cavern Fiend: Consumes a random Shop minion',
  d3_matriarch: 'Matriarch: +4 Health',
  // dw3_pourman: Tier 3 from 2026-11-29 to 2026-12-11, then back to the Tier 2 main's fixture has (owner balance 2026-12-11).
  dw3_valyou: 'Valyou: Tier 6',
  grim: 'Grim: improves with Spell Power; Tier 4, +6/+5 (owner 2026-12-15)',
  beetle: 'Runic Beetle: Rise and +2/+1 (was +1/+1); the second option is Flurry and +3 Attack again since 2026-12-11',
  // The owner's planner balance plan of 2026-12-01 (one design each, every set):
  d2_cinderchef: 'Cinderchef: Rally +1/+1, repeat for each Shop spell',
  k_candleconduit: 'Candle Conduit: 8/7, Rubies on 2 Kobolds (Gilded 2 each)',
  dw_brisbane: 'High King Mykel: every 5 Shop spells',
  greatpot: 'Great Pot: double spell power',
  // Owner balance 2026-12-02:
  n2_conductor: 'Conductor: Shout +2/+2, improve step +2/+2 (Gilded doubles both)',
  d2_roomworks: 'Roomworks: Tier 6, 6/8 (owner 2026-12-03)',
  // The owner's planner balance plan of 2026-12-02:
  k_portsmith: 'Portsmith: 3/8, Avenge (3) give your Rubies +2/+1',
  // Owner bug 2026-12-03 ("tower shields are not getting shop spell buffs", R-HANDSPELL-SHOPBUFF-01):
  tower_shield: 'Tower Shield: a card-minted Shop spell, not a Gift (takes spell power)',
  clue: 'Clue: a card-minted Shop spell, not a Gift',
  // Owner ruling 2026-12-03 (R-VOSS-ARMED-01): the armed text.
  n2_bellringer: 'Bellringer Voss: arms, then copies while armed',
  // Owner ruling 2026-12-03, the same armed rule for every End of Turn cadence minion:
  frontdrake: 'Frontdrake: arms, then grants while armed',
  moneymaker: 'Money Maker: arms, then grants while armed',
  b2_stonehorn: 'Stonehorn Archivist: arms, then copies while armed',
  // Owner 2026-12-06: "Change wolvie to be different beast so it cannot give another wolvie rise" (R-ECHOKW-01).
  b2_wolvie: 'Wolvie: never gives another Wolvie Rise',
  // Owner 2026-12-06: "second draft should not be able to target recaller" (R-RECALLER-SECONDDRAFT-01).
  seconddraft: 'Second Draft: can never target Recaller',
  // Owner balance 2026-12-10: "queen morro - change it to shop spells cast an additional time".
  // The Outskirts balance pass (owner 2026-12-10, R-BALANCE-1210-01):
  b2_petah: 'Petah: 3 Beasts +2/+2, improving every 3 Shop spells',
  d2_ascendant: 'Skybounder: renamed, Tier 3, 2/6',
  d2_broodfire: 'Broodfire: Shout, other Dragons +2/+2 (owner 2026-12-15; was +3/+3)',
  d2_roarcollector: 'Roarcollector: Rally, get a Help Wanted',
  dm_hungerling: 'Demon Horse: +4/+4',
  dm_ruinouslord: 'Ruinous Lord: +2/+2',
  dw_aleus: 'Aleus: +4/+4',
  dw_coinfire: 'Coinfire: +2/+2, 3/6 (owner planner 2026-12-23; 2026-12-10: +3/+1)',
  dw_brewer: 'Doubletap Brewer: 4/3 (owner planner 2026-12-23)',
  dw_gangplank: 'Gangplank: 4/5, +3/+2 (owner planner 2026-12-23)',
  dw_kegheart: 'Kegheart Dwarf: +6/+3',
  lazarus: 'Lazarus: All types, text',
  n2_muckslinger: 'Muckslinger: Discover a Shout minion',
  n2_muster: 'Muster General: 4/4 Trooper, +4/+4',
  n2_trooper: 'Trooper: 4/4',
  n2_wanderer: 'Ancient Wanderer: +2/+2',
  n2_paragon: 'Paragon: +3/+3 and improves by +3/+3 every Rally, for the whole game (owner 2026-12-14; was a flat +5/+5)',
  tauntbreaker: 'Tauntbreaker: 8/2, no Pummel',
  d3_morro: 'Queen Morro: Shop spells cast an additional time in combat (owner 2026-12-11; 2026-12-10: in the Shop)',
  // Owner balance 2026-12-11, every set:
  d2_orivax: 'Orivax: Shouts trigger 1 additional time (was 2)',
  d2_recaller: 'Recaller: Equip Recollection (1), was a Shout; Tier 3, 3/3 since 2026-12-15 (was Tier 4, 3/4)',
  d3_vellum: 'Vellum: Royal Edict, the next Shop spell casts twice (was the next 3 spells)',
  // Owner balance 2026-12-15, every set:
  growth: 'Growth: +1/+1 (was +2/+2)',
  taragosa: 'Taragosa: its cast of Growth carries the same +1/+1',
  d3_choosey: 'Picky Dragon: Tier 4, 4/5 (was Tier 3, 3/4)',
  d2_herzog: 'Vaultkeeper: +1/+1 per Dragon played, improving +1/+1 every 4 spells (was +2/+2 and +2/+2)',
  // Owner 2026-12-21: "doesn't allow targeting shop but also does not say friendly on the card" (R-TEXT-TARGETFRIENDLY-01).
  aresmar: 'Eyes of Aresmar: text says "a friendly" minion (it never targeted the Shop)',
  laststand: 'Last Stand: text says "a friendly minion"',
  executionersedge: 'Executioner\'s Edge: text says "a friendly minion"',
  fieldmaneuvers: 'Field Maneuvers: text says "a friendly minion"',
  sp_flutter: 'Flutter: text says "a friendly minion"',
  'warding-ruby': 'Warding Ruby: text says "a friendly minion"',
  'splintered-ruby': 'Splintered Ruby: text says "a friendly minion"',
  'dark-ruby': 'Dark Ruby: text says "a friendly minion"',
};
/** Cards the owner ARCHIVED after the fixture was taken (planner balance plan 2026-12-01: "ARCHIVE from Spells"). They
 *  leave every pool and stay resolvable by id, so they are dropped from main's pools before the comparison. */
const ARCHIVED_SINCE: ReadonlySet<string> = new Set([
  'summoningbulwark',
  // Owner 2026-12-10 ("drop the amplified effect for now ... archive any cards/minions/runes that amplify equipment"):
  'n3_calibration', 'n3_agnus',
]);
/** Runes the owner ARCHIVED after the fixture was taken (2026-12-10, the Amplified state shelved). They leave every
 *  forge and stay resolvable by id, so they are dropped from main's rune lists before the comparison. */
const ARCHIVED_RUNES_SINCE: ReadonlySet<string> = new Set(['rune_amplification', 'rune_grand_workshop', 'rune_empty_hands']);
/** Archived with the same plan, then RETURNED to The Outskirts only (owner 2026-12-02): it left Scrapyard and sits at the
 *  END of Set 2's pool (appended, so no other position moves). */
const RETURNED_TO_OUTSKIRTS: readonly string[] = ['preemptive'];
/** The one rune change that is not tied to a location: its DEF changed, its set membership did not. Named here so the
 *  exception is on the record; the id-list comparison below needs no carve-out for it. */
const CHANGED_RUNES: readonly string[] = ['rune_high_king'];
/** Runes ADDED or MOVED after the fixture was taken (owner 2026-12-10, R-RUNES-1210-01). Delayed Duplication and
 *  Ascension moved Epic to Basic (appended, every set they are offered in); the rest are new Set 2 runes, appended. */
const MOVED_TO_BASIC: readonly string[] = ['rune_delayed_duplication', 'rune_ascension'];
const NEW_BASIC_SET2: readonly string[] = ['rune_earthquaking', 'rune_walk_the_plank', 'rune_orchestra', 'rune_good_boy'];
const NEW_EPIC_SET2: readonly string[] = ['rune_griffs_nest', 'rune_mama_drake', 'rune_sharpened_mugs', 'rune_symphony'];

const MAIN = fixture as PoolFingerprint;
const MAIN_SETS = ['set1', 'set2', 'set3', 'set4'] as const;

const now = fingerprintPools({
  source: 'working tree',
  setIds: Object.keys(SETS),
  poolIds: (id) => poolFor(id as SetId).all.map((c) => c.id),
  runeIds: (id) => ({
    basic: RUNES.filter((r) => runeOfferedIn(r, id as SetId)).map((r) => r.id),
    epic: EPIC_RUNES.filter((r) => runeOfferedIn(r, id as SetId)).map((r) => r.id),
  }),
  cards: ALL_CARDS,
});

describe('Sets 1 to 4 are what origin/main has (the Cascades split)', () => {
  it('Pre-emptive Assault is back in The Outskirts only, as its last card', () => {
    for (const id of RETURNED_TO_OUTSKIRTS) {
      expect(poolFor('set2').all.at(-1)?.id, id).toBe(id);
      for (const set of Object.keys(SETS)) if (set !== 'set2') expect(poolFor(set as SetId).all.some((c) => c.id === id), `${id} in ${set}`).toBe(false);
    }
  });

  it('the archived-since runes are archived for real (resolvable, in no forge)', () => {
    const live = new Set([...RUNES, ...EPIC_RUNES].map((r) => r.id));
    for (const id of ARCHIVED_RUNES_SINCE) {
      expect(RUNE_INDEX[id], id).toBeDefined();
      expect(live.has(id), id).toBe(false);
    }
  });

  it('the archived-since ids are archived for real (resolvable, in no pool)', () => {
    for (const id of ARCHIVED_SINCE) {
      expect(CARD_INDEX[id], id).toBeDefined();
      for (const set of Object.keys(SETS)) expect(poolFor(set as SetId).all.some((c) => c.id === id), `${id} in ${set}`).toBe(false);
    }
  });

  it('the fixture is main\'s four sets', () => {
    expect(Object.keys(MAIN.sets)).toEqual([...MAIN_SETS]);
    expect(MAIN.source).toMatch(/^origin\/main [0-9a-f]{7,}$/);
  });

  for (const id of MAIN_SETS) {
    it(`${id}: the same card ids in the same order`, () => {
      const want = MAIN.sets[id]!.pool.filter((c) => !ARCHIVED_SINCE.has(c) && !RETURNED_TO_OUTSKIRTS.includes(c));
      if (id === 'set2') want.push(...RETURNED_TO_OUTSKIRTS);
      expect(now.sets[id]!.pool).toEqual(want);
    });
    it(`${id}: the same Basic and Epic rune ids in the same order`, () => {
      const main = MAIN.sets[id]!;
      const moved = MOVED_TO_BASIC.filter((r) => main.epicRunes.includes(r));
      const drop = (r: string): boolean => !ARCHIVED_RUNES_SINCE.has(r) && !moved.includes(r);
      const added = new Set(id === 'set2' ? [...NEW_BASIC_SET2, ...NEW_EPIC_SET2] : []);
      // Order is main's; the moved and new runes are compared as sets on top, so where a new def sits is not pinned.
      expect(now.sets[id]!.basicRunes.filter((r) => !moved.includes(r) && !added.has(r))).toEqual(main.basicRunes.filter(drop));
      expect(now.sets[id]!.epicRunes.filter((r) => !added.has(r))).toEqual(main.epicRunes.filter(drop));
      expect(now.sets[id]!.basicRunes.filter((r) => moved.includes(r) || added.has(r)).sort()).toEqual([...moved, ...(id === 'set2' ? NEW_BASIC_SET2 : [])].sort());
      expect(now.sets[id]!.epicRunes.filter((r) => added.has(r)).sort()).toEqual(id === 'set2' ? [...NEW_EPIC_SET2].sort() : []);
    });
  }

  it('every card def main has is unchanged, except exactly the named owner changes', () => {
    const missing = Object.keys(MAIN.defs).filter((id) => !CARD_INDEX[id]);
    expect(missing, 'a card main has no longer resolves').toEqual([]);
    const changed = Object.keys(MAIN.defs).filter((id) => now.defs[id] !== MAIN.defs[id]).sort();
    expect(changed).toEqual(Object.keys(CHANGED_CARDS).sort());
  });

  it('the allow-lists name real things', () => {
    for (const id of Object.keys(CHANGED_CARDS)) expect(CARD_INDEX[id], id).toBeDefined();
    const runeIds = new Set([...RUNES, ...EPIC_RUNES].map((r) => r.id));
    for (const id of CHANGED_RUNES) expect(runeIds.has(id), id).toBe(true);
    // High King is where it was: a Set 2 Epic, in the same slot.
    expect(now.sets.set2!.epicRunes.indexOf('rune_high_king')).toBe(MAIN.sets.set2!.epicRunes.indexOf('rune_high_king'));
    expect(EPIC_RUNES.find((r) => r.id === 'rune_high_king')!.text).toBe('Get a **Dwarf King, Brill**. Your **Brills** only need **8 Gold** spent to trigger.');
  });

  it('the live sets are Season 1\'s, and Cascades adds no card to an older set', () => {
    expect(activeSet().id).toBe('set7');
    expect(SETS.set2.enabled).toBe(false);
    const older = new Set(MAIN_SETS.flatMap((id) => now.sets[id]!.pool));
    const added = Object.keys(now.defs).filter((id) => !(id in MAIN.defs));
    expect(added.filter((id) => older.has(id))).toEqual([]);
  });
});
