import { ALE_IDS, type CardDef, type Tribe } from '@game/core';
import { NEUTRAL } from './cards/set1/neutral';
import { BEASTS } from './cards/set1/beasts';
import { DRAGONS } from './cards/set1/dragons';
import { UNDEAD } from './cards/set1/undead';
import { MECHS } from './cards/set1/mechs';
import { DEMONS } from './cards/set1/demons';
import { SPELLS } from './cards/set1/spells';
import { TIER7 } from './cards/set1/tier7';
import { SET2_KOBOLDS, SET2_KOBOLDS_LATE } from './cards/set2/kobolds';
import { SET2_DWARVES, SET2_DWARF_TOKENS, SET2_DWARF_RUNE_MINIONS, SET2_DWARVES_LATE, SET2_DWARVES_1125 } from './cards/set2/dwarves';
import { SET2_DEMONS, SET2_DEMONS_LATE, SET2_DEMON_RUNE_MINIONS, SET2_DEMONS_1011 } from './cards/set2/demons';
import { SET2_NEUTRAL } from './cards/set2/neutral';
import { SET2_DRAGONS, SET2_DRAGON_RUNE_MINIONS } from './cards/set2/dragons';
import { SET2_BEASTS, SET2_BEASTS_LATE } from './cards/set2/beasts';
import { SET2_SPELLS, SET2_SPELLS_RETURNED_1202 } from './cards/set2/spells';
import { SET3_CARDS, SET3_DWARVES, SET3_UNDEAD, SET3_NEUTRAL, SET3_SPIRITS, SET3_SPELLS, SET3_DRAGONS } from './cards/set3';
import { SET4_CARDS, SET4_SPELLS } from './cards/set4';
import { SET5_NEW_CARDS } from './cards/set5';
import { SEASON1_FORKS, SEASON1_NEW_CARDS, SEASON1_FORK_OF } from './cards/set6';
import { SEASON1_FORKED_RUNE_IDS, SEASON1_INCLUDED_CASCADES_RUNE_IDS, SEASON1_INCLUDED_UNDEAD_RUNE_IDS } from './runes.set6';
import { DUOS_CARDS } from './cards/duos';

/**
 * SET 3's SHARED SPELL POOL (owner list 2026-08-03: "they will be there no matter what") — the neutral spell
 * toolkit both prior sets draw on, resolved BY ID against the set-1 + set-2 spell lists so a rename there
 * breaks loudly here (the manifest names what it takes, as always). Reward/gift-only spells on the owner's
 * sheet (Copycat, Bloodlust, Implosion, Goldcrafter) are deliberately NOT opted in: they are `token`/`gift`
 * cards, never drawable, and already resolve globally through whatever grants them — set membership would be
 * meaningless for them (the drawable views filter tokens out anyway).
 */
const SET3_SHARED_SPELL_IDS: readonly string[] = [
  // Owner's Set 3 spell sheet (2026-09-10). Nineteen of the 2026-08-03 list left (Spirit Fire, Lantern Light,
  // Crest of the Climb, Quick Sale, Field Maneuvers, Last Stand, Mend, Executioner's Edge, Fleeting Vigor, Layaway,
  // Patch Job, Rallying Offensive, Hoardflame, Pre-emptive Assault, Second Draft, Farseer's Report, Invitation
  // Above, Marked Target, Elevation Ritual) and seven TRIBE spells joined — the set-2 Ruby spells, the Undead
  // pair, On the House. Those seven carry a tribe and only appear when that tribe is a run tribe (`runSpells`).
  // Existing cards are NEVER re-specced from a sheet: the shipped card is the current truth (owner 2026-09-10).
  'apples', 'bulwark', 'emberpouch', 'depositbox', 'sprout', 'summonstone',
  'manafont', 'growth', /* hourglassreserve — archived everywhere 2026-10-07 (owner balance batch) */ 'refreshtexts', 'tribeschoice',
  /* commonground — removed from set 3 by the owner 2026-09-14 */ 'funeralonloan', 'lasso', 'riftsunkcodex', 'shatter', 'staffofguel', 'tribeportal', /* turnabout: archived everywhere 2026-10-10 (owner spell batch) */
  'beyondsummit', 'decoysigil', 'fronttoback', 'goldentouch', 'helpwanted', 'insurancepolicy', 'quickstudy',
  'devour', 'chronostaff', 'corpseboard', 'resonance', /* rivalsreflection: archived everywhere 2026-10-10 (owner balance batch) */ 'sigilkinship', 'spellcart', 'strangerevision', 'weaken', 'powershifter',
  'displacement', 'aresmar', 'perfectvision', 'sparkplug',
  'sp_gamble', // owner add 2026-09-17: the die-roll tier pull joins set 3 (rolls the real die, like the Gambler)
  // …the tribe spells (set 2's Ruby toolkit, set 1's Undead pair, the Dwarves' On the House):
  'rubyshipment', 'facetwright', /* veinstorm: left set 3 2026-10-13 (owner Set 3 batch); still a set-2 spell */ 'rubytransfer', 'lanternofsouls', 'undeadarmy', 'onthehouse',
  // Appended AFTER the tribe spells so no existing position moves (owner add 2026-09-18):
  /* sp_dissipate: archived everywhere 2026-10-10 (owner balance batch); it was the owner add of 2026-09-18 */
  /* sp_picnic: owner add 2026-09-23, LEFT set 3 2026-10-23 (owner: "remove picnic from set 3"); still a set-2 spell and a
     set-4 shared spell, and old set-3 saves and replays resolve it through CARD_INDEX */
];
const SET3_SPELL_SOURCES: readonly CardDef[] = [...SPELLS, ...SET2_SPELLS];
const SET3_SHARED_SPELLS: readonly CardDef[] = SET3_SHARED_SPELL_IDS.map((id) => {
  const def = SET3_SPELL_SOURCES.find((c) => c.id === id);
  if (!def) throw new Error(`SET3_SHARED_SPELL_IDS names '${id}', which no spell list provides`);
  return def;
});

/**
 * SET 4's SHARED SPELL POOL (owner 2026-10-14: "can you add the generic neutral spells to set 4 from set 3 so i can
 * compare"): Set 3's generic NEUTRAL Shop spells, BY REFERENCE (the same ids and defs; Set 3 is unchanged), resolved
 * against Set 3's own spell lists so a rename there breaks loudly here. Left OUT, because Set 4 does not field their
 * tribe or mechanic: the Dwarven Ales (`wo_*`, Rush Order, On the House), the Ruby / Kobold toolkit (Ruby Shipment,
 * Facetwright, Veinstorm, Ruby Transfer), the Undead pair (Lantern of Souls, Undead Army) and the Spirit spell (Crescendo). The Celestial / Starform
 * spells (Star Crash, Black Hole) are no longer Set 3's: they moved here with the Celestials on 2026-10-14 and are
 * Set 4's OWN spells (`SET4_SPELLS`). Order follows Set 3's manifest; appended after Set 4's minions, so no minion
 * position moves.
 */
const SET4_SHARED_SPELL_IDS: readonly string[] = [
  'apples', 'bulwark', 'emberpouch', 'depositbox', 'sprout', 'summonstone',
  'manafont', 'growth', 'refreshtexts', 'tribeschoice',
  'funeralonloan', 'lasso', 'riftsunkcodex', 'shatter', 'staffofguel', 'tribeportal',
  'beyondsummit', 'decoysigil', 'fronttoback', 'goldentouch', 'helpwanted', 'insurancepolicy', 'quickstudy',
  'devour', 'chronostaff', 'corpseboard', 'resonance', 'sigilkinship', 'spellcart', 'strangerevision', 'weaken', 'powershifter',
  'displacement', 'aresmar', 'perfectvision', 'sparkplug',
  'sp_gamble', 'sp_picnic',
  // Set 3's own neutral spells:
  'stellarchorus', 'splitdecision', 'aspectsblessing', 'sharedspirit', 'graverobbery', 'handsoap',
];
const SET4_SHARED_SPELLS: readonly CardDef[] = SET4_SHARED_SPELL_IDS.map((id) => {
  // SET3_SPELL_SOURCES too: Picnic left set 3 on 2026-10-23 but set 4 still shares it.
  const def = [...SET3_SHARED_SPELLS, ...SET3_SPELLS, ...SET3_SPELL_SOURCES].find((c) => c.id === id);
  if (!def) throw new Error(`SET4_SHARED_SPELL_IDS names '${id}', which Set 3's spell lists do not provide`);
  return def;
});

/**
 * Set 2 reuses Set 1's whole neutral spell toolkit — the same drawable spells (Discover, buffs, economy,
 * tempo) that made Set 1's shop interesting — MINUS the handful whose payoff is tied to a tribe Set 2 doesn't
 * field. Every Discover / get-a-minion spell resolves its candidates through `poolOf(state)` filtered by the
 * run's pinned tribes, so in a Set 2 run they automatically pull ONLY Set 2's Kobolds (+ neutral) — no extra
 * wiring. Reward-only spells (`token: true`, e.g. Ossuary Rite) are omitted here: they arrive through their
 * quests, are never drawable, and already resolve globally via `CARD_INDEX`.
 */
const SET2_DROPPED_SPELLS = new Set<string>([
  'lanternofsouls', // "Your Undead get +3 Attack" — no Undead in Set 2
  'undeadarmy', //     "Get 2 copies of a random Undead" — no Undead in Set 2
  'consume', //        "A Demon consumes a Fodder" — no Demon payoff line in Set 2
  'foddertreatment', //"Give a minion's stats to your left-most Demon" — no Demons in Set 2
]);
/** Set 1 Dragons that carry into Set 2. Just Karwind for now — the owner's Set-2 Dragon roster lists it, and
 *  it was re-spec'd in place (Tier 6 4/12) rather than forked, so BOTH sets draw the same card. Filtered out of
 *  `DRAGONS` by id for the same reason the spells are: the set manifest opts cards IN, one list per source. */
const SET1_DRAGONS_IN_SET2: readonly CardDef[] = DRAGONS.filter((d) => d.id === 'karwind');
/** Set 1 Beasts that carry into Set 2 unchanged — the ones whose owner-table spec matches their set-1 card
 *  (2026-07-24). The re-spec'd ones (Kennelmaster, Runic Beetle) and the 15 new Beasts land as their stats /
 *  rulings are confirmed. Same opt-in-by-id pattern as Karwind + the neutral spells. */
const SET1_BEASTS_IN_SET2: readonly CardDef[] = BEASTS.filter((b) =>
  ['seaurchin', 'manasaber', 'kennel', 'beetle', 'grim'].includes(b.id), // grim pulled in 2026-08-12
);
/**
 * Set 1 NEUTRAL minions that carry into Set 2 (owner roster 2026-07-25), plus the Tier-7 neutrals from the same
 * list. Opted in AT THEIR CURRENT STATS — the owner's table listed different tier/stats for seven of them
 * (Buddy Buddy 3/3, Nimbus T4 5/4, Rope Wrangler T5 5/6, Yazzus T7 9/9, Lazarus T7 8/8, Zyff 12/10, and
 * "Jenkins" vs the card's "Jensen & Fi"), and the owner's call was to carry them UNCHANGED rather than re-spec
 * (owner decision 2026-07-25). These are shared definitions, so re-speccing would have rebalanced Set 1 too;
 * the deltas are recorded in the devlog to be applied deliberately if wanted.
 *
 * Same opt-in-by-id pattern as Karwind and the Beasts: the manifest names what it takes, so a new Set-1 neutral
 * never leaks into Set 2 by being added to `NEUTRAL`.
 */
const SET1_NEUTRALS_IN_SET2: readonly CardDef[] = NEUTRAL.filter((c) =>
  [
    'buddy', 'venom', 'arenaheckler', 'nimbus', 'tauntbreaker', 'wayfinder', 'blackbelt',
    'chronos', 'drummer', 'ropewrangler', 'stewardofspells', 'sylus', 'joker', 'yazzus', 'lazarus', // Taurus cut 2026-07-27
    'jenkins',
  ].includes(c.id),
);
/** The Tier-7 neutrals on the same owner roster. Kept separate so they can stay APPENDED last, matching set 1's
 *  ordering rule (declaration order drives seeded pool picks). */
/** Set 1 DEMONS opted into set 2 (owner 2026-07-27). Set 2 grows its own Demon tribe, but Imp Overseer is a
 *  clean fit for its Imp line, so it's shared rather than re-authored. */
const SET1_DEMONS_IN_SET2: readonly CardDef[] = DEMONS.filter((c) => ['impoverseer'].includes(c.id));
const SET1_TIER7_IN_SET2: readonly CardDef[] = TIER7.filter((c) => ['uron', 'salvatore', 'zyff'].includes(c.id));
/** Owner adds 2026-10-07: Jewel (a set-3 Kobold) and Brood Matron (a set-1 Demon) join set 2 as SHARED definitions —
 *  both keep their home set. Opted in by id and APPENDED at the end of set 2's `own`, so every existing set-2 pool
 *  position (seeded picks) stays put. */
const SET3_KOBOLDS_IN_SET2: readonly CardDef[] = SET3_CARDS.filter((c) => c.id === 'k3_jeweler');
/** Pickles (owner 2026-11-25: "add pickles to the outskirts. (keep in the underbelly too)"): a set-3 Kobold shared the way Jewel is, appended last. */
const SET3_PICKLES_IN_SET2: readonly CardDef[] = SET3_CARDS.filter((c) => c.id === 'k3_splitpick');
/** Owner 2026-11-25 ("add alchemist frank, defender, and indy to the outskirts"): three set-3 Neutrals shared the same way, appended last. They
 *  stay in set 3. Frank's Bloodpot, Defender's Tower Shields and Indy's Golden Monkey all resolve by id. */
const SET3_NEUTRALS_IN_SET2: readonly CardDef[] = [...SET3_CARDS, ...SET3_NEUTRAL].filter((c) => ['e3_frank', 'n3_defender', 'n3_indy'].includes(c.id));
const SET1_DEMONS_LATE_IN_SET2: readonly CardDef[] = DEMONS.filter((c) => c.id === 'brood');
/** Owner balance batch 2026-10-10: Striker (a set-3 Dwarf) joins set 2 as a SHARED definition (it stays in set 3), and
 *  set 2 gains two new Tier 6 minions, Drunk Daniel (Dwarf) and Hydraskus (Demon). All three are APPENDED after the
 *  2026-10-07 adds, at the very end of set 2's `own`, so no existing set-2 pool position moves. */
const SET3_DWARVES_IN_SET2: readonly CardDef[] = SET3_DWARVES.filter((c) => c.id === 'dw3_striker');
/**
 * CASCADES (set 5, owner 2026-11-29): the roster first built as an expansion of Set 2, moved to a location of its own the
 * same day (owner: "fix it so the outskirts remains as is and this is for a location called cascades"). Cascades starts from
 * Set 2's pool (`inherits: 'set2'`), so Set 2 itself is untouched.
 *
 * LEAVING: fifteen Set 2 minions are not in Cascades (`excludes`). They stay Set 2 cards.
 */
/** Spells The Outskirts sells that Cascades does not: Pre-emptive Assault (returned to The Outskirts only, owner 2026-12-02). */
const CASCADES_LEFT_SPELL_IDS: readonly string[] = ['preemptive', 'sp_picnic']; // Picnic left 2026-12-11 (owner: "remove picnic from cascades")
const CASCADES_LEFT_IDS: readonly string[] = [
  'b2_beev', 'b2_packstrider', 'b2_beardsley',
  'd2_cinderchef', 'd2_embermouth', 'd2_riverdrake', 'd2_roarcollector',
  'k_portsmith', 'k_tunnelcharger',
  'dw_bigbrainbilly', 'dw_sharpshooter', 'dw3_striker', 'dw_aleus', 'dw_foreman',
  'dm_agent', // owner balance 2026-12-15 ("archive appetite agent from cascades and put in soul defiler"): Soul Defiler (dm_curator) left this list
  'dm_leech', // owner balance 2026-12-11 ("archive leech": Cascades only, it stays in The Outskirts)
];
/**
 * JOINING: fifteen existing minions from other sets, SHARED definitions resolved BY ID (a rename breaks loudly here), in
 * the owner's list order, at the head of Cascades' `own` (so right after the inherited Set 2 pool). Every one keeps its
 * home set. Brill (`dw_brill`) is forge-only in Set 2 and BUYABLE here, as it is in Set 3.
 */
const CASCADES_JOINED_IDS: readonly string[] = [
  'd3_choosey', 'd3_morro', 'd3_matriarch', 'd3_vellum',
  'dw3_kegrunner', 'dw3_pourman', 'dw3_championinu', /* dw3_foamguard: left 2026-12-11 (owner: "remove foamguard from cascades") */ 'dw3_valyou', 'dw_brill', 'dw3_tankerchief',
  'k3_porkbelly', 'k3_runespark', 'k_gemgorge',
  'e3_sculptor',
  'dw3_beergutbud', // owner balance 2026-12-11 ("add beer gut bud to cascades"), appended last
];
const CASCADES_JOINED_SOURCES: readonly CardDef[] = [...SET3_DRAGONS, ...SET3_DWARVES, ...SET2_DWARF_RUNE_MINIONS, ...SET3_CARDS];
const CASCADES_JOINED: readonly CardDef[] = CASCADES_JOINED_IDS.map((id) => {
  const def = CASCADES_JOINED_SOURCES.find((c) => c.id === id);
  if (!def) throw new Error(`CASCADES_JOINED_IDS names '${id}', which no source list provides`);
  return def;
});
/**
 * SEASON 1 (set 6, owner 2026-12-21), built from the owner's planner board. LEAVING: the Cascades cards the season drops
 * (they stay Cascades cards). JOINING: cards it brings in from other sets, the Undead above all (The Underbelly's list).
 * Forked cards are excluded through `SEASON1_FORK_OF` and come back as their forks. Spec: `.local/season1/season1.spec.json`.
 */
const SEASON1_LEFT_IDS: readonly string[] = ["impoverseer", "dm_hank", "dm_tormentor", "dm_curator", "dm_feastmaster", "dm_todd", "d2_scrollrunt", "d2_grimoire", "dw_ironlung", "dw_billings", "b2_fetch", "b2_warcolt", "b2_houndmaster", "b2_beastmaster", "b2_derenor", "b2_florida", "n2_gilligan", "k_beggy", "k_geode", "k_stormchaser", "k_lapidary", "k_crownvein"];
const SEASON1_JOINED_IDS: readonly string[] = ["d3_gravus", "deathswarmer", "u3_poochy", "u3_adeptus", "u3_noggin", "knit", "u3_bicyclebob", "deathlesshand", "mumi", "soulsman", "wolvesden", "u3_cagebreaker", "deathsayer", "u3_ems", "profgreg", "u3_robinson", "u3_revenant", "sergeant", "u3_squatimus", "u3_rodrick", "forsakenweaver", "u3_ending", "dw3_salezarsails", "k3_kaura", "lanternofsouls", "sp_overflowingcrypt"];
const SEASON1_JOINED: readonly CardDef[] = SEASON1_JOINED_IDS.flatMap((id) => {
  if (SEASON1_FORK_OF[id]) return []; // it joins as its fork
  const def = [...SET3_UNDEAD, ...UNDEAD, ...SET3_DWARVES, ...SET3_DRAGONS, ...SET3_CARDS, ...SPELLS, ...SET3_SPELLS].find((c) => c.id === id);
  if (!def) throw new Error(`SEASON1_JOINED_IDS names '${id}', which no source list provides`);
  return [def];
});
/** Set 1's drawable neutral spells that carry over into Set 2 (drops the tribe-locked ones + reward tokens). */
const SET1_SPELLS_IN_SET2: readonly CardDef[] = SPELLS.filter((s) => !s.token && !SET2_DROPPED_SPELLS.has(s.id));

/**
 * SET 2 KOBOLDS that carry into SET 3 (owner list 2026-08-28). Eleven of set 2's twenty-three, opted in BY ID
 * — the same manifest pattern Karwind, the set-1 Beasts and the set-1 Neutrals use, so a new set-2 Kobold
 * never leaks into set 3 by being added to `SET2_KOBOLDS`.
 *
 * SHARED definitions, not forks: re-speccing one of these for set 3 would rebalance set 2 with it. If set 3
 * ever wants its own version of a card here, fork it into `cards/set3/` under a new id rather than editing
 * the set-2 card.
 *
 * The owner's list spans T1 → T7 (two T1s, a T2, four T4s, two T5s, a T6, a T7), so it is a curve rather than
 * a slice of the tribe — it plays as a tribe from the first shop.
 *
 * Every one of them is a RUBY card, which needs nothing added here: `ruby` and the Gemheart Golem are
 * `token: true` and live in the global `ALL_CARDS`, so they resolve through `CARD_INDEX` in any set. Set
 * membership only governs what can be DRAWN, and a token is never drawn — it is only reachable through a card
 * that names it. That is exactly the property the set docs call out, and it is why the Ruby engine carries
 * over without set 3 opting into set 2's Ruby spells.
 */
/**
 * The set-2 Kobolds set 3 keeps. SIX, down from the original eleven: the owner's full set-3 Kobold roster
 * (2026-08-30) named nine of them — `k_beggy` and `k_alchemist` (Brisbane) left on that basis (Beggy came back
 * 2026-09-24, owner kobold/dwarf batch) — then
 * `k_deepdelve` (Deepdelve Paragon) and `k_veinbreaker` (Veinbreaker) were each pulled by a later owner call
 * (2026-08-31, 2026-09-01), and `k_chipwick` (Chipwick Prospector) on 2026-09-19 (owner handoff).
 *
 * They are still perfectly good SET 2 cards and are untouched there — leaving a set is not archiving. This
 * list is the only thing that decides whether a set-2 card is drawable in a set-3 run.
 */
const SET2_KOBOLDS_IN_SET3: readonly CardDef[] = SET2_KOBOLDS.filter((c) =>
  [
    /* k_geode: left set 3 2026-10-13 (owner Set 3 batch); still a set-2 card */
    /* k_blazer + k_kobe: left set 3 2026-10-22 (owner Set 3 Kobold pool call, "archive"); both stay set-2 cards and
       resolve globally for old set-3 saves and replays */ 'k_gemheart',
    'k_boulderdash', 'k_kobabyboldies', // Chipwick Prospector left 2026-09-19 (owner handoff); it stays in set 2
    /* k_beggy: back in set 3 2026-09-24, left again 2026-10-13 (owner Set 3 batch); still a set-2 card */
  ].includes(c.id),
);

/**
 * SET 2 DWARVES that carry into SET 3 (owner roster 2026-09-09): fourteen of set 2's Dwarves, opted in BY ID —
 * SHARED definitions, not forks, exactly like the Kobolds above (a re-spec here would rebalance set 2 too; fork
 * into `cards/set3/dwarves.ts` under a new id if set 3 ever wants its own version). Set 2 keeps every one.
 *
 * The set-2 Dwarves NOT on the roster (Orin, Warhorn Captain, Wardkeeper, Auric Runemaster, Anvilshade Smith,
 * Chef Gary Toast, Bucky, Baal, Brill, Exgalloper, Chicken Brawl, High King Mykel, Sharpshooter, Arnold,
 * Kegheart) stay set-2-only by owner confirmation — leaving a set is not archiving. (Chicken Brawl and Arnold were
 * archived everywhere on 2026-10-10.)
 */
const SET2_DWARVES_IN_SET3: readonly CardDef[] = SET2_DWARVES.filter((c) =>
  [
    // Paymaster Pimm, Gangplank, Blade Thrower, Kringle (dw_foreman) and Mountainbond left set 3 on 2026-10-13 (owner
    // Set 3 batch); all five stay set-2 cards. Coinfire, Billings and Lieutenant Thane left set 3 on 2026-10-21 (owner
    // Set 3 Dwarf rework, "archive"); all three stay set-2 cards and resolve globally for old set-3 saves and replays.
    // Doubletap Brewer (dw_brewer) left set 3 on 2026-10-27 (owner Set 3 list: "archive doubletap brewer"); it stays a
    // set-2 card and resolves globally for old set-3 saves and replays.
    'dw_brunni', 'dw_dorrin', 'dw_brakka',
    'dw_edward', 'dw_tapkeeper',
  ].includes(c.id),
);

/**
 * Set 3's OWN Dwarves, less the ones that have left set 3. Striker (`dw3_striker`) left on 2026-10-21 (owner Set 3
 * Dwarf rework, "archive"); its definition stays in `SET3_DWARVES` because set 2 still draws it as a shared card
 * (`SET3_DWARVES_IN_SET2`), and old set-3 saves and replays resolve it through `CARD_INDEX`.
 */
const SET3_DWARVES_IN_SET3: readonly CardDef[] = SET3_DWARVES.filter((c) => c.id !== 'dw3_striker');

/**
 * Set 3's OWN spells, less the ones that have left set 3. Stellar Chorus (`stellarchorus`) left on 2026-10-22 (owner:
 * "archive stellar chorus from set 3"). Its definition stays in `SET3_SPELLS` because set 4 still draws it as a shared
 * spell (`SET4_SHARED_SPELL_IDS` resolves against `SET3_SPELLS`), and old set-3 saves, replays and snapshots resolve it
 * through `CARD_INDEX`.
 */
const SET3_SPELLS_IN_SET3: readonly CardDef[] = SET3_SPELLS.filter((c) => c.id !== 'stellarchorus');

/**
 * DWARF KING, BRILL joins set 3's Dwarf pool as a BUYABLE Tier 6 (owner 2026-10-21: "add dwarf king brill to set 3's
 * dwarf pool, archive the rune from set 3"). It was a forge-only `token` granted by Rune of the High King; it is now
 * drawable, so `dw_brill` is no longer a token, and set 2 (where it stays forge-only) drops it from its manifest so
 * set 2's Shop can never offer it. Set 2's Rune of the High King still grants it there through `CARD_INDEX`.
 */
const SET2_BRILL_IN_SET3: readonly CardDef[] = SET2_DWARF_RUNE_MINIONS.filter((c) => c.id === 'dw_brill');
/** Set 2's rune-granted Dwarves, less Brill (above): set 2 keeps them forge-only. */
const SET2_DWARF_RUNE_MINIONS_IN_SET2: readonly CardDef[] = SET2_DWARF_RUNE_MINIONS.filter((c) => c.id !== 'dw_brill');

/**
 * The DWARVEN ALES carry into set 3 unchanged (owner 2026-09-09: "the same"). They are drawable set-2 Shop
 * spells rather than tokens, so — unlike the Ruby — they DO need set membership: `grantRandomAle` and the Keg
 * draw from `poolOf(state).spells`, and a set without them would hand out nothing. Resolved by id against
 * `ALE_IDS`, the engine's own list, so the two cannot disagree.
 */
const SET2_ALES_IN_SET3: readonly CardDef[] = SET2_SPELLS.filter((c) => ALE_IDS.includes(c.id));

/**
 * SET 1 UNDEAD that carry into SET 3 (owner roster 2026-09-09): ten of set 1's Undead (eleven until Pillager left on
 * 2026-09-18 — owner balance pass; it stays in set 1 and as a rune reward), opted in BY ID — shared
 * definitions. Set 1 is DISABLED, so the four the roster re-specced (Deathswarmer 0/3, Mumi T3 5/2, Sergeant →
 * Sergey, Anubis → "Anubis, Last Gate") were changed in place rather than forked (owner call 2026-09-09).
 * The set-1 Undead NOT on the roster (Sporeling, Karthus, Ryme, Grave Body, Cratering Hulk, Steadfast Champion,
 * Gravewarden, Crypt Scribe, Watcher, Graverobber, Bone Taxer, Crypt Broker, Gravetwin) stay out by owner
 * confirmation. Wolves Den joined on 2026-09-10 (owner ask) — its Crypt Wolves are tokens, so they resolve from the
 * global index without a manifest entry. Anubis (set 1's TIER7 list) was on the roster until 2026-10-13 (owner Set 3 batch).
 */
const SET1_UNDEAD_IN_SET3: readonly CardDef[] = [
  ...UNDEAD.filter((c) => [
    'deathswarmer', 'knit', 'deathlesshand', 'mumi', 'soulsman', 'deathsayer', 'profgreg',
    'sergeant', 'forsakenweaver', 'wolvesden',
  ].includes(c.id)),
  // Anubis, Last Gate left set 3 on 2026-10-13 (owner Set 3 batch); it stays a set-1 Tier 7 and resolves globally.
];

/**
 * NEUTRALS that carry into SET 3 (owner roster 2026-09-09) — opted in BY ID from set 1 and set 2, SHARED
 * definitions like every other carry-over (a re-spec here would rebalance the source set; set 3's own version
 * of a card would be a FORK in `cards/set3/neutral.ts` under a new id — Yazzus was the first, until the owner
 * made the fork THE Yazzus for every set on 2026-09-16).
 *
 * Owner rulings on the roster: Bellringer Voss, Wayfinder, Black Belt Brian and Steward of Spells keep their
 * CURRENT stats (the sheet's numbers were stale); Sylus and Drakko are renamed for every set (display only,
 * ids unchanged); Blaster is restored from the archive as a set-3 card (`cards/set3/neutral.ts`).
 * Salvatore McKlusky and Anubis live in set 1's TIER7 list, hence the second filter.
 */
/** Yazzus in set 3 — the one shared `yazzus` (owner 2026-09-16: no legacy / new split), kept OUT of the roster
 *  list below so it can stay at the slot its set-3 fork occupied in the manifest (declaration order drives
 *  seeded pool picks). */
const YAZZUS_IN_SET3: readonly CardDef[] = NEUTRAL.filter((c) => c.id === 'yazzus');
const SET1_NEUTRALS_IN_SET3: readonly CardDef[] = [
  // Tauntbreaker left set 3 on 2026-09-18 (owner handoff); it stays in set 1 / set 2 and resolves globally.
  ...NEUTRAL.filter((c) => [
    'venom', 'arenaheckler', 'wayfinder', 'blackbelt', 'jenkins', 'sylus', 'drummer', 'chronos',
    'stewardofspells', 'joker',
  ].includes(c.id)),
  ...TIER7.filter((c) => c.id === 'salvatore'),
];
/**
 * SET 2 DRAGONS that carry into SET 3 (owner Set 3 Dragon batch 2, 2026-10-15: "add Chorus Drake, Flutterbutter and
 * Transcendant to Set 3's Dragons"). Opted in BY ID, SHARED definitions (set 2 is untouched). Appended after Set 3's own
 * Dragons in the manifest, so no earlier Set 3 position moves.
 */
const SET2_DRAGONS_IN_SET3: readonly CardDef[] = SET2_DRAGONS.filter((c) =>
  ['d2_chorus', 'd2_flutterdrake', 'd2_transcendence'].includes(c.id),
);
const SET2_NEUTRALS_IN_SET3: readonly CardDef[] = SET2_NEUTRAL.filter((c) =>
  ['k_pouchpincher', 'n2_spellsword', 'n2_bellringer', 'n2_paragon'].includes(c.id),
);

/**
 * ── Card sets ──────────────────────────────────────────────────────────────────────────────────────────
 *
 * A **set** is the pool of cards a run can draw from. Sets are built in parallel and switched live, exactly
 * like `RIFTS` in `sim/config.ts`: add an entry, flip `enabled`, ship. **At most one set is active at a
 * time** (the first `enabled` entry, in declaration order), and — the load-bearing part — the active set is
 * **snapshotted onto each run at creation** (`RunState.setId`), so a saved or replayed run keeps the pool it
 * was played under even after the global switch flips. Runtime code reads `RunState.setId` via `poolOf()`,
 * **never the live registry**. Same "pin what actually happened" philosophy as rifts and pinned opponents.
 *
 * ## What a set contains
 *
 * Only the **drawable** cards: buyable minions and tavern spells. Tokens and enemy filler stay global
 * (`ALL_CARDS` / `CARD_INDEX` remain the union of every card that has ever existed) because they are never
 * drawn — they are only reachable *through* a card that names them. A set-2 token can't leak into set 1
 * because no set-1 card references it. This keeps manifests small and means adding a token is never a
 * set-membership decision.
 *
 * `CARD_INDEX` staying global is also what makes this affordable: ~500 id→def lookups across the codebase
 * need no set awareness at all. Only the ~20 *pool* sites do.
 *
 * ## Composition — how overlap works
 *
 * A set is `inherits` (another set's pool) − `excludes` + `own` (its new cards), resolved **in that order**.
 * That order is deliberate: `own` appends at the END, so a set adding cards never disturbs the inherited
 * prefix. Overlap costs nothing — set 2 inherits set 1 and drops what it doesn't want.
 *
 * ## Determinism — read this before editing a set
 *
 * Shop draws are `rng.int(pool.length)` over a filtered view of the resolved list, so **a set's pool ORDER
 * AND SIZE are load-bearing**. Changing a set's own cards changes that set's seeds — which was already true
 * of the flat pool before sets existed, and is unavoidable while content is in flux.
 *
 * What sets DO buy you is **isolation**: because set 2's cards live in its own `own` list appended after
 * set 1's, **building set 2 cannot perturb set 1's seeds**. That is the whole point of the split, and it is
 * why set 2's cards must go in `cards/set2/` rather than being appended to the set-1 tribe files.
 *
 * ## Adding a set
 *
 * 1. `packages/content/src/cards/set2/*.ts` — the new cards (own files, so parallel work never collides).
 * 2. An entry here: `inherits` what you want to keep, `excludes` what you don't, `own` the new cards.
 * 3. Flip `enabled` when it goes live (and `false` on the old one — first-enabled-wins, so leaving both on
 *    silently keeps the earlier one).
 *
 * Quests, runes and heroes are NOT set-scoped yet — they have their own toggles. `SetDef` has room to grow
 * those fields when a set needs its own.
 */
export type SetId = 'set1' | 'set2' | 'set3' | 'set4' | 'set5' | 'set6' | 'set7' | 'set8' | 'set9';

/** A SEASON: the places live together, sharing one card list (R-SEASON-01). Filters in the Career page read it. */
export type SeasonId = 0 | 1;

export interface SetDef {
  id: SetId;
  /** Display name — shown wherever the active set is surfaced. */
  name: string;
  /** The LOCATION this set is played at, as players read it (owner 2026-11-24: "instead of Set 2 it would now be The
   *  Outskirts"). Absent = it has none yet, so nothing offers it as a place to play. */
  location?: string;
  /** The SEASON this set's games belong to (R-SEASON-01). Absent = it was never part of one (a dev set). */
  season?: SeasonId;
  /** ONLY ITS OWN TRIBES (R-SEASON-01): drop every inherited card whose tribes are all missing from `tribes`, so three
   *  places can share one season's list and each deal only its own five. Neutral cards stay; a dual-type card stays when
   *  either tribe is here (the `inRunTribes` rule). Order is kept. Absent = the whole inherited list. */
  tribeGated?: boolean;
  /** One-line blurb for banners / tooltips. */
  blurb: string;
  /** The on/off switch. `false` retires the set for NEW runs; in-flight runs keep their pinned copy. */
  enabled: boolean;
  /** Inherit another set's resolved drawable pool as this set's prefix (the overlap). */
  inherits?: SetId;
  /** Card ids to drop from the inherited pool. Ignored for ids this set doesn't inherit. */
  excludes?: readonly string[];
  /** This set's OWN cards, in declaration order, appended after the inherited pool. */
  own: readonly CardDef[];
  /** The playable tribes a run pinned to this set draws from (`selectRunTribes` picks the run's active tribes
   *  from this roster; neutral glue is always available on top). This is the per-set tribe scoping: set 1's
   *  five founding tribes, set 2's Kobolds. Keeping it on the set is what stops a set-2 tribe (`kobold`) from
   *  ever appearing in a set-1 run — the run's `tribes` are chosen from the PINNED set's roster only. */
  tribes: readonly Tribe[];
  /**
   * RULES LIKE (owner 2026-11-29, Cascades): the set whose SET-GATED RULES this set follows. A set is a card pool; a lot
   * else is gated by set id (a rune's or a run-level quest's `sets`, whether Ancients are offered). A set that is "another set's rules with a different roster" names that set here, and
   * every such gate is read through `rulesSetOf` / `gatedIn` / `runeOfferedIn` below, so nothing has to list it.
   * Absent = its own rules. NOT inherited: the card pool (that is `inherits`), recorded opponents, guides, the
   * strength reference, and anything that records which set a run was played in (`RunState.setId`, snapshots,
   * reports, achievements): those keep the set's own id. The full list: docs/card-sets.md.
   */
  rulesLike?: SetId;
  /** This set's own corrections to the rune pool `rulesLike` gives it, by rune id: `include` offers a rune its
   *  `sets` would not, `exclude` withholds one it would. Read only by `runeOfferedIn`. */
  runes?: { include?: readonly string[]; exclude?: readonly string[] };
  /**
   * SNAPSHOT FALLBACK (owner 2026-12-12, Cascades): "use the outskirts snapshots from bronze and favor all cascades
   * snapshots > them so it quickly phases out". A new Location has no recorded games of its own yet. A table of this
   * set seats its OWN recorded games first: those of the player's rank as any set does, then, while seats are left, its
   * other games, the closest to that rank first (owner 2026-12-14). Only then does it fill with recorded games of
   * `setId` that fit the `rank` medal's matchmaking band, then generated seats. So the fill fades out by itself as the
   * set's own games arrive; the entry can stay. Recorded games are NOT inherited any other way (`rulesLike` does not),
   * and the other direction never happens: a table of `setId` is never served this set's games. Read by
   * `snapshotFallbackOf`.
   */
  snapshotFallback?: { setId: SetId; rank: 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' };
  /**
   * BORROW (owner 2026-12-22, R-SEASON-04): "seat that location's own games first, then backfill with the newest games
   * from anywhere else. I'd only borrow boards whose tribes exist at that location." A table of this set seats its OWN
   * recorded games first (as `snapshotFallback` does), then the NEWEST recorded games of the SAME SEASON's other places
   * (`borrowSourcesOf`; owner 2026-12-22: at launch opponents are generated, never older sets' games) whose every board
   * holds only cards of this set's tribes (`runFitsPlace`, checked per game), then generated seats. Never both this
   * and `snapshotFallback`.
   */
  borrowsNewest?: boolean;
}

/**
 * SET FORKS (rune roster handoff 2026-09-14, rule 7): a card a RUNE grants by id resolves to the pinned set's FORK
 * of that card when one exists, so a rune never puts two indistinguishable outcomes of one name on the table.
 * Only the GRANT path consults this — a card already in a run's pool is never rewritten.
 *
 * Currently EMPTY. Its one entry (`set3: { yazzus: 'n3_yazzus' }`) went when the owner unified Yazzus into a
 * single card (2026-09-16 — the fork became the permanent `yazzus`; the old id resolves via `LEGACY_CARD_IDS`).
 * The mechanism stays for the next set that genuinely needs a fork.
 */
export const SET_FORKS: Partial<Record<SetId, Readonly<Record<string, string>>>> = { set6: SEASON1_FORK_OF };
/** The id a rune / quest grant should actually deliver in `setId`. */
export const forkedCardId = (setId: SetId, cardId: string): string => {
  for (const s of rulesChainOf(setId)) { const f = SET_FORKS[s]?.[cardId]; if (f) return f; }
  return cardId;
};

/** Season 1's rune corrections, shared by the season's card list and its three places. */
const SEASON1_RUNES: NonNullable<SetDef['runes']> = {
  include: ['rune_efficient_tooling', 'rune_overcharge', ...SEASON1_INCLUDED_UNDEAD_RUNE_IDS, ...SEASON1_INCLUDED_CASCADES_RUNE_IDS],
  exclude: ['rune_zoo', 'rune_sharpened_mugs', ...SEASON1_FORKED_RUNE_IDS], // + the runes the season forks (`runes.set6.ts`)
};
/**
 * ONE PLACE OF SEASON 1 (owner 2026-12-22, R-SEASON-01): "make three locations that share the same cards, each with its
 * own five tribes." The cards, forks, runes and rules are `set6`'s; only the tribes, the name and the set id differ. The
 * id is what keeps the places' recorded games, strength scores and stats apart: everything is already filed by set id.
 * `withoutRunes`: runes that need TWO tribes and so do nothing here (a rune's `tribes` gate asks for any one of them).
 * `season1Places.test.ts` fails when a rune, card or quest offered at a place names a tribe that is not there.
 * LIVE, all three together, since Season 1 opened; `set5` (Season 0's Cascades) went off in the same change (docs/season-1.md).
 */
const season1Place = (id: SetId, location: string, tribes: readonly Tribe[], withoutRunes: readonly string[]): SetDef => ({
  id, name: 'Season 1', location, season: 1, blurb: 'One of the three places of Season 1.', enabled: true,
  tribes, tribeGated: true, rulesLike: 'set6', runes: { include: SEASON1_RUNES.include!, exclude: [...SEASON1_RUNES.exclude!, ...withoutRunes] }, inherits: 'set6', own: [], borrowsNewest: true,
});

export const SETS: Record<SetId, SetDef> = {
  set1: {
    id: 'set1',
    name: 'Set 1',
    location: 'Scrapyard',
    blurb: 'The founding collection.',
    enabled: false, // set 2 went live 2026-07-31 — first-enabled-wins, so this must flip off
    tribes: ['beast', 'dragon', 'undead', 'mech', 'demon'], // the five founding playable tribes
    // Declaration order is preserved EXACTLY as the pre-sets flat pool was assembled (neutral, beasts,
    // dragons, undead, mechs, demons, spells), so every existing seed replays identically.
    // TIER7 is APPENDED last on purpose: declaration order drives seeded pool picks, and every Tier 7 card
    // filters out of any `tier <= state.tier` pool below 7, so appending leaves existing seeds identical.
    own: [...NEUTRAL, ...BEASTS, ...DRAGONS, ...UNDEAD, ...MECHS, ...DEMONS, ...SPELLS, ...TIER7],
  },
  set2: {
    id: 'set2',
    name: 'Set 2',
    location: 'The Outskirts',
    blurb: 'In development.',
    enabled: false, // live 2026-07-31 to the Cascades release (owner 2026-12-14); first-enabled-wins, so this has been off since
    tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], // Kobolds (Ruby) + Dragons (spell recursion) + Beasts + Demons + Dwarves (Gold/Ale)
    // Starts EMPTY and opts cards IN (owner call 2026-07-19) — set 2 is being authored externally and
    // dropped in, so an explicit `own` list is the manifest. Add `inherits: 'set1'` (+ `excludes`) instead
    // if you'd rather start from set 1 and trim; both compose, and `own` always appends last.
    // Kobolds (this set's minions) + Set 1's carried-over neutral spell toolkit + Set 2's own Ruby spells.
    own: [...SET2_KOBOLDS, ...SET2_DWARVES, ...SET2_DRAGONS, ...SET1_DRAGONS_IN_SET2, ...SET2_BEASTS, ...SET1_BEASTS_IN_SET2, ...SET2_DEMONS, ...SET1_DEMONS_IN_SET2, ...SET2_NEUTRAL, ...SET1_NEUTRALS_IN_SET2, ...SET1_SPELLS_IN_SET2, ...SET2_SPELLS, ...SET1_TIER7_IN_SET2, ...SET2_DWARF_TOKENS, ...SET2_DWARF_RUNE_MINIONS_IN_SET2, ...SET2_DRAGON_RUNE_MINIONS, ...SET3_KOBOLDS_IN_SET2, ...SET1_DEMONS_LATE_IN_SET2, ...SET3_DWARVES_IN_SET2, ...SET2_DWARVES_LATE, ...SET2_DEMONS_LATE, ...SET2_DEMON_RUNE_MINIONS, ...SET2_DEMONS_1011, ...SET2_BEASTS_LATE, ...SET2_KOBOLDS_LATE, ...SET2_DWARVES_1125, ...SET3_PICKLES_IN_SET2, ...SET3_NEUTRALS_IN_SET2, ...SET2_SPELLS_RETURNED_1202], // → packages/content/src/cards/set2/*.ts (WIP). Pre-emptive Assault returned 2026-12-02, appended last. The two cross-set adds (2026-10-07) and the 2026-10-10 adds (Striker, Drunk Daniel, Hydraskus, then the rune-only Ruinous Lord, then Gasket and Rad Rachel) are APPENDED so no existing set-2 position moves.
  },
  set3: {
    id: 'set3',
    name: 'Set 3',
    location: 'The Underbelly',
    blurb: 'In development.',
    // NEVER flip this on while `own` is empty: `activeSet()` is first-enabled-wins in declaration order, so
    // enabling an empty set ahead of a real one would put every NEW run on an empty pool. Play it in the
    // Scene Builder instead — its set picker offers disabled sets on purpose, precisely for this.
    enabled: false,
    // `selectRunTribes` picks a run's active tribes from this list, so a tribe absent here can never be a
    // run's tribe no matter how many of its cards the pool holds — which is why adding the Kobolds (2026-08-28)
    // meant adding 'kobold' in the same breath.
    // Dwarves joined 2026-09-09 (Gold / Ale / "gains Attack"); Undead the same day (Rise / Echo / overflow). Spirit is
    // set 3's BRAND-NEW tribe (owner 2026-09-09). Celestial was too, until the 2026-10-14 swap (owner: "move celestials
    // to set 4 along with their runes etc. remove them from set 3. move our current set 4 dragons to set 3."): the
    // Celestials left for Set 4 and the Whisper Dragons arrived from it.
    tribes: ['kobold', 'dwarf', 'undead', 'spirit', 'dragon'],
    // Starts EMPTY and opts cards IN, the same manifest pattern set 2 uses. Add `inherits: 'set2'` (+
    // `excludes`) instead if set 3 should start from set 2's pool and trim; both compose, and `own` always
    // appends last so adding cards never disturbs an inherited prefix.
    // Set 3's own cards first, then the carried-over Kobolds, then the shared neutral spell toolkit — spells
    // appended LAST so growing the minion roster never disturbs spell positions (the same ordering discipline
    // as the other sets), and new minions appended after the existing ones for the same reason.
    // Then the Dwarves (2026-09-09): set 3's own first, then the carried set-2 ones — APPENDED after the Kobolds
    // rather than folded into `SET3_CARDS`, so the Kobolds' positions never moved. The Ales are spells and go
    // last with the other spells.
    // Then the Undead (2026-09-09): set 3's own, then the carried set-1 ones — appended after the Dwarves, spells still last.
    // Then the NEUTRALS (2026-09-09): set 3's own (Blaster, Splitboon…), then Yazzus — the ONE shared Yazzus
    // (2026-09-16) sits exactly where its set-3 fork used to, so set-3 pool order (seeded picks) never moved —
    // then the carried set-1 and set-2 ones.
    // Then the SPIRITS (2026-09-09): a brand-new tribe, all set 3's own — appended after the Neutrals.
    // Then the WHISPER DRAGONS (2026-10-14, from Set 4), in the slot the Celestials held (appended 2026-09-11, moved to
    // Set 4 the same day the Dragons arrived), so every earlier minion keeps its position. Their Whispers (Tome,
    // Runebind) are granted Gift-class spells and stay OUT of the manifest. Then (2026-10-15) the three carried Set 2 Dragons.
    own: [...SET3_CARDS, ...SET2_KOBOLDS_IN_SET3, ...SET3_DWARVES_IN_SET3, ...SET2_DWARVES_IN_SET3, ...SET2_BRILL_IN_SET3, ...SET3_UNDEAD, ...SET1_UNDEAD_IN_SET3, ...SET3_NEUTRAL, ...YAZZUS_IN_SET3, ...SET1_NEUTRALS_IN_SET3, ...SET2_NEUTRALS_IN_SET3, ...SET3_SPIRITS, ...SET3_DRAGONS, ...SET2_DRAGONS_IN_SET3, ...SET3_SHARED_SPELLS, ...SET2_ALES_IN_SET3, ...SET3_SPELLS_IN_SET3], // set 3's OWN spells last, after the shared toolkit + Ales (2026-09-10); Stellar Chorus left 2026-10-22 // → packages/content/src/cards/set3/*.ts
  },
  set4: {
    id: 'set4',
    name: 'Set 4',
    location: 'Rune Barriers',
    blurb: 'In development.',
    // A SCAFFOLD (owner 2026-10-13), started the way Set 3 was: selectable in the Scene Builder's set picker (which
    // offers disabled sets on purpose), NEVER the active set. `activeSet()` is first-enabled-wins in declaration
    // order, so flipping this on would move every NEW run onto an unfinished pool.
    enabled: false,
    // The self-damage Beasts and, since the 2026-10-14 swap, the Celestials (from Set 3). The Whisper Dragons it started
    // with moved to Set 3 in the same swap. More join as their rosters land.
    tribes: ['beast', 'celestial'],
    // Opts cards IN, the manifest pattern sets 2 and 3 use. Append new cards; never insert (pool order seeds the shop).
    own: [...SET4_CARDS, ...SET4_SHARED_SPELLS, ...SET4_SPELLS], // → packages/content/src/cards/set4/*.ts (Beasts, then the Celestials + Starform), then Set 3's generic neutral spells by reference (owner 2026-10-14), then Set 4's own Celestial spells
  },
  set5: {
    id: 'set5',
    name: 'Set 5',
    location: 'Cascades',
    season: 0,
    blurb: 'In development.',
    // Live from 2026-12-14 (Season 0) until Season 1's three places (set7, set8, set9) opened. Runs already in flight
    // keep the set they were created on (`poolOf`).
    enabled: false,
    tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], // Set 2's five
    // "The Outskirts' rules with a different roster": Set 2's runes, run-level quests, Ancients and every other
    // set-gated rule, through `rulesLike`. Its own rune corrections: no Zoo (Beardsley is not here), and the two
    // Equipment runes that are otherwise Set 3's (Cascades has Equip minions). The runes built for this roster carry
    // `sets: ['set5']` themselves.
    rulesLike: 'set2',
    runes: {
      include: ['rune_efficient_tooling', 'rune_overcharge'], // Empty Hands left with the Amplified state (archived 2026-12-10)
      exclude: ['rune_zoo', 'rune_sharpened_mugs'], // Sharpened Mugs (2026-12-10) is The Outskirts' Sharpened; Cascades has its own
    },
    // Set 2's pool, less the fifteen leavers, then the fifteen joiners, then the new cards one batch at a time
    // (`cards/set5/`). Append only: pool order seeds the Shop.
    inherits: 'set2',
    // No recorded Cascades games yet: fill with The Outskirts' Bronze games until there are (owner 2026-12-12).
    snapshotFallback: { setId: 'set2', rank: 'Bronze' },
    excludes: [...CASCADES_LEFT_IDS, ...CASCADES_LEFT_SPELL_IDS],
    own: [...CASCADES_JOINED, ...SET5_NEW_CARDS],
  },
  set6: {
    id: 'set6',
    name: 'Season 1',
    location: 'Season 1', // the whole card list, six tribes: a dev table. Players get the three places below
    blurb: 'In development.',
    // Never live itself: the three places below are, and each live set is rolled for a new game (`liveSetFor`).
    enabled: false,
    tribes: ['beast', 'demon', 'dragon', 'dwarf', 'kobold', 'undead'], // a run draws five of the six
    rulesLike: 'set2',
    runes: SEASON1_RUNES,
    inherits: 'set5',
    excludes: [...SEASON1_LEFT_IDS, ...Object.keys(SEASON1_FORK_OF)],
    own: [...SEASON1_JOINED, ...SEASON1_FORKS, ...SEASON1_NEW_CARDS],
  },
  // SEASON 1'S THREE PLACES (owner's tribe picture, 2026-12-22). `set6` above stays the season's one card list.
  set7: season1Place('set7', 'Cascades', ['beast', 'demon', 'dragon', 'dwarf', 'kobold'], ['rune_grim_toast']),
  set8: season1Place('set8', 'The Sunken Archive', ['beast', 'demon', 'dragon', 'kobold', 'undead'], ['rune_grim_toast']),
  set9: season1Place('set9', 'The Emberforge', ['demon', 'dragon', 'dwarf', 'kobold', 'undead'], ['rune_uninvited_guests']),
};

/** The sets a place may BORROW recorded games from (R-SEASON-04): its season's other places, never an older set. */
export const borrowSourcesOf = (setId: SetId): SetId[] =>
  (SETS[setId]?.borrowsNewest ? Object.values(SETS).filter((s) => s.id !== setId && s.borrowsNewest && s.season === SETS[setId].season).map((s) => s.id) : []);

/** The set whose recorded games fill a table of `setId` after its own (`SetDef.snapshotFallback`), or null. */
export const snapshotFallbackOf = (setId: SetId | undefined | null): NonNullable<SetDef['snapshotFallback']> | null =>
  (setId ? SETS[setId]?.snapshotFallback : null) ?? null;

/** The set whose set-gated RULES `setId` follows in the end: itself, unless its def names another (`SetDef.rulesLike`). */
export const rulesSetOf = (setId: SetId): SetId => { const c = rulesChainOf(setId); return c[c.length - 1]!; };

/** `setId`, then the set it follows, then the set THAT follows (a Season 1 place → `set6` → `set2`). */
export function rulesChainOf(setId: SetId): readonly SetId[] {
  const hit = rulesChains.get(setId);
  if (hit) return hit;
  const chain: SetId[] = [setId];
  for (let next = SETS[setId]?.rulesLike; next && !chain.includes(next); next = SETS[next]?.rulesLike) chain.push(next);
  rulesChains.set(setId, chain);
  return chain;
}
const rulesChains = new Map<SetId, readonly SetId[]>();

/**
 * THE ONE READER of a `sets` gate (a rune's, a run-level quest's, anything shaped "the sets that offer this").
 * Absent = every set. Otherwise the set must be listed, or a set whose rules it follows must be (`rulesLike`):
 * Cascades is offered everything Set 2 is. Something built for Cascades alone lists `'set5'`, which Set 2 does not
 * follow, so it never reaches Set 2.
 */
export function gatedIn(sets: readonly string[] | undefined, setId: SetId): boolean {
  return !sets || rulesChainOf(setId).some((s) => sets.includes(s));
}

/**
 * Whether a run in `setId` can be offered this rune, by set alone (the tribe, Duos and hero filters are the
 * caller's). `gatedIn` on the rune's `sets`, then the set's own `runes.include` / `runes.exclude`. Every forge,
 * Compendium, preload and balance tool reads this, so a set's rune pool is decided in one place.
 */
export function runeOfferedIn(rune: { id?: string; sets?: readonly string[]; tribes?: readonly string[] }, setId: SetId): boolean {
  const def = SETS[setId];
  // A Season 1 place (`tribeGated`) has no rune of a tribe it lacks, in the forge, a random grant or the Compendium.
  if (def?.tribeGated && rune.tribes?.length && !rune.tribes.some((t) => (def.tribes as readonly string[]).includes(t))) return false;
  const own = def?.runes;
  if (rune.id !== undefined && own?.exclude?.includes(rune.id)) return false;
  if (rune.id !== undefined && own?.include?.includes(rune.id)) return true;
  return gatedIn(rune.sets, setId);
}

/** A set's name as PLAYERS read it: its location, else its internal name (R-LOCATION-10). */
export const setPlaceName = (d: SetDef): string => d.location ?? d.name;

/** The same name in a LIST of sets, where two seasons can hold one place (Cascades): the later one says its season. */
export function setListName(d: SetDef): string {
  const first = Object.values(SETS).find((x) => setPlaceName(x) === setPlaceName(d));
  return first && first.id !== d.id ? `${setPlaceName(d)} (${d.name})` : setPlaceName(d);
}

/** Every set a new game can be played at right now, in registry order (R-SEASON-02): one today, three in Season 1. The
 *  game's own one is `liveSetFor(seed)` in @game/sim. Never empty (`set1` when all are off). */
export function liveSets(): SetDef[] {
  const on = Object.values(SETS).filter((s) => s.enabled);
  return on.length > 0 ? on : [SETS.set1];
}

/** The set a NEW run should adopt — the first enabled entry, or `set1` if somebody disabled them all.
 *  Deterministic (depends only on the registry's `enabled` flags). With several places live at once this is only "the
 *  first of them": anything about ONE game reads `liveSetFor(seed)` or the run's pinned `setId` instead (R-SEASON-02). */
export function activeSet(): SetDef {
  return liveSets()[0]!;
}

/** A set's resolved, ORDERED drawable pool, split the way the draw sites want it. */
export interface CardPool {
  setId: SetId;
  /** Every drawable card in the set, in resolution order. */
  all: readonly CardDef[];
  /** Shop-offerable minions (excludes tokens + spells). */
  buyable: readonly CardDef[];
  /** Tavern spells (excludes reward-only `token` spells), matching the old SPELL_CARDS rule. */
  spells: readonly CardDef[];
}

const resolved = new Map<SetId, CardPool>();

/** Resolve (and memoize) a set's pool. Pure + deterministic: same registry → same order, every time. */
export function poolFor(setId: SetId): CardPool {
  const hit = resolved.get(setId);
  if (hit) return hit;
  const def = SETS[setId] ?? SETS.set1;
  const seen = new Set<string>();
  const all: CardDef[] = [];
  const here = new Set<string>(def.tribes);
  const push = (c: CardDef): void => {
    if (def.tribeGated && c.tribe !== 'neutral' && !here.has(c.tribe) && !(c.tribe2 && here.has(c.tribe2))) return;
    if (seen.has(c.id)) return; // a set can inherit AND redeclare an id; first wins, order stays stable
    seen.add(c.id);
    all.push(c);
  };
  if (def.inherits && def.inherits !== def.id) {
    const drop = new Set(def.excludes ?? []);
    for (const c of poolFor(def.inherits).all) if (!drop.has(c.id)) push(c);
  }
  for (const c of def.own) push(c);
  const pool: CardPool = {
    setId: def.id,
    all,
    buyable: all.filter((c) => !c.token && !c.spell),
    spells: all.filter((c) => c.spell && !c.token),
  };
  resolved.set(setId, pool);
  return pool;
}

/**
 * A DUOS run's pool (owner design 2026-10-30, R-DUOS-CARDS-01): the set's own pool, then every Duos-only card
 * (`cards/duos/`) whose tribe is one of the set's tribes, APPENDED in `DUOS_CARDS` order, so the set's own positions
 * never move. Neutrals and spells join every set. Membership is BY TRIBE, never by a set list (owner 2026-10-30: "this
 * is for set 2 right now. but cards that sit in tribes in both will carry into set 3/4 etc"). A dual-type card joins
 * when either of its tribes is in the set. The run's own tribe roll then narrows it like every other card
 * (`inRunTribes`). Pure + memoized; the ONE place a Duos pool is built (the client run, replays, the Worker).
 */
export function duosPoolFor(setId: SetId): CardPool {
  const hit = resolvedDuos.get(setId);
  if (hit) return hit;
  const base = poolFor(setId);
  const def = SETS[setId] ?? SETS.set1;
  const tribes = new Set<string>(def.tribes);
  const fits = (c: CardDef): boolean =>
    c.tribe === 'neutral' || tribes.has(c.tribe) || (!!c.tribe2 && tribes.has(c.tribe2));
  const seen = new Set(base.all.map((c) => c.id));
  const all = [...base.all, ...DUOS_CARDS.filter((c) => fits(c) && !seen.has(c.id))];
  const pool: CardPool = {
    setId: base.setId,
    all,
    buyable: all.filter((c) => !c.token && !c.spell),
    spells: all.filter((c) => c.spell && !c.token),
  };
  resolvedDuos.set(setId, pool);
  return pool;
}
const resolvedDuos = new Map<SetId, CardPool>();
export { DUOS_CARDS };
