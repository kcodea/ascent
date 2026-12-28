import type { RuneDef } from '@game/core';
import { SEASON1_FORK_PREFIX } from './cards/set6/fork';

/**
 * SEASON 1 RUNE FORKS (set 6, owner planner board 2026-12-21, dev only). A rune the season changes is a FORK, the way
 * its cards are: a deep copy of the shipped rune under the id `s6_<base id>`, gated to `sets: ['set6']`, with the
 * season's numbers and text. Set 6 withholds the base through its own `runes.exclude` (sets.ts), so the base keeps
 * shipping untouched everywhere else. A fork stays in its base's forge (Basic or Epic), appended by `runes.ts` to the array
 * its base lives in, unless its patch names `epic` itself (Night Watch: Epic -> Basic).
 *
 * Built from the base arrays `runes.ts` passes in (this module never imports `runes.ts`, so there is no import cycle).
 */
const PATCHES: Readonly<Record<string, Partial<RuneDef>>> = {
  // DISPLAY CASE: Market Tormentor (left-most slot too) -> Contract Butcher (your minions too). It names the season's
  // Butcher (`s6_dm_butcher`) outright: the rune only exists in set 6.
  rune_display_case: {
    text: 'Get a **Contract Butcher**. Repeat at **Start of Turn**. They buff your minions, too.',
    previewCards: ['s6_dm_butcher'],
    reward: { kind: 'multi', rewards: [{ kind: 'recurringGrant', cards: ['s6_dm_butcher'] }, { kind: 'runeButcherBoard' }] },
  },
  // SELLER'S MARKET: +6/+8 per Sell -> +4/+4.
  rune_sellers_market: {
    text: 'Whenever you **Sell** a minion, give your minions **+4/+4**.',
    reward: { kind: 'runeSellersMarket', attack: 4, health: 4 },
  },
  // MENAGERIE: five fixed tribes -> one of each of the game's tribes, so it is never short (owner 2026-12-21: "this rune should
  // always be present and should always include the 5 tribes in that game"). No `tribes`: every game can be offered it.
  // `liveRuneText` prints the game's tribes by name.
  rune_menagerie_set2: {
    tribes: undefined,
    text: 'Get a random minion of **each type in this game**.',
    reward: { kind: 'grant', eachRunTribe: true },
  },
  // Cost changes only (the planner's rune frame): Attacking Gems 3 -> 4, Conductor 3 -> 4, Unbroken Vein 4 -> 5.
  rune_attacking_gems: { cost: 4 },
  rune_conductor: { cost: 4 },
  rune_unbroken_vein: { cost: 5 },
  // ── Second planner pass (owner 2026-12-21: "add the changes that we committed to the season 1 branch") ──
  // Cost only.
  rune_food_chain: { cost: 3 },
  rune_shared_pour: { cost: 1 },
  rune_pack_tactics: { cost: 3 },
  rune_overflow: { cost: 5 },
  rune_open_appetite: { cost: 2 },
  rune_twilight: { cost: 2 },
  // Text only (the rule is the shipped one).
  rune_body_counting: { text: 'Whenever **6** friendly minions die, get a random **Undead** minion.' },
  // Rule changes. `season1: true` arms the shipped flag under its Season 1 rule (`core/src/season1Runes.ts`).
  rune_deep_pockets: {
    text: 'Whenever you spend **10 Gold**, get a random **Dwarf**.',
    reward: { kind: 'runeThreshold', meter: 'gold', per: 10, grantRandomTribe: 'dwarf' },
  },
  rune_high_king: {
    text: 'Get a **Dwarf King, Brill**.',
    previewCards: ['s6_dw_brill'],
    reward: { kind: 'grant', cards: ['dw_brill'] },
  },
  rune_echoed_arrival: {
    text: 'The **first Echo** minion you play each turn triggers its **Echo** when played.',
    reward: { kind: 'runeEchoedArrival', per: 1, firstEachTurn: true },
  },
  rune_golden_handshake: {
    text: 'When you **Gild** a minion, give your minions **+3/+2** and improve this.',
    reward: { kind: 'combatFlag', flag: 'runeGoldenHandshake', season1: true },
  },
  rune_bastion: {
    text: '**Start of Combat:** give your 2 left-most minions **Ward**. If they have **Ward**, upgrade it to **Resilient Ward**.',
    reward: { kind: 'combatFlag', flag: 'runeBastion', season1: true },
  },
  rune_bulwark_line: {
    text: 'When a minion loses **Ward**, give another friendly minion **Ward**. (3 times per turn.)',
    reward: { kind: 'combatFlag', flag: 'runeBulwarkLine', season1: true },
  },
  rune_warm_up: {
    text: 'Your minions gain **Rally:** gain **1 Gold** next turn.',
    reward: { kind: 'combatFlag', flag: 'runeWarmUp', season1: true },
  },
  rune_grave_tithe: {
    text: 'Whenever a minion **Rises**, gain **1 Gold** next turn.',
    reward: { kind: 'combatFlag', flag: 'runeGraveTithe', season1: true },
  },
  rune_gravedigger: {
    text: 'After you destroy a friendly minion in the **Shop phase**, give your **Undead +3/+4**.',
    reward: { kind: 'combatFlag', flag: 'runeGravedigger', season1: true },
  },
  rune_night_watch: {
    epic: undefined, // Epic -> Basic in Season 1 (owner 2026-12-24); the Set 3 rune stays Epic
    cost: 2,
    text: '**Start of Combat:** give all friendly **Spear Wardens Rise**.',
    reward: { kind: 'combatFlag', flag: 'runeNightWatch', season1: true },
  },
  rune_requiem: {
    text: 'Whenever your **Undead Aura** improves, give your **Undead +1/+1** permanently.',
    reward: { kind: 'combatFlag', flag: 'runeRequiem', season1: true },
  },
  rune_second_wind: {
    text: 'After a friendly minion **Rises**, give your minions **+3/+2** permanently.',
    reward: { kind: 'combatFlag', flag: 'runeSecondWind', season1: true },
  },
  // ── Third planner pass (owner 2026-12-22: "bake the location planner into the season 1 branch") ──
  rune_five_banners: {
    cost: 2,
    text: '**End of Turn:** give a minion of **each type +5/+5**.',
    reward: { kind: 'runeFiveBanners', health: 5 },
  },
  rune_strange_caravan: {
    text: '**End of Turn:** get a random minion from a type you **do not control**.',
    reward: { kind: 'runeStrangeCaravan', endOfTurn: true },
  },
  rune_trade_in: {
    text: 'When you **Sell 3** minions, your next card purchase is **free**. (Once per turn.)',
    reward: { kind: 'runeTradeIn', sells: 3 },
  },
};

/** The season's BRAND-NEW runes (owner planner board 2026-12-21). `epic` puts one in the Epic forge. */
const NEW_RUNES: readonly RuneDef[] = [
  {
    id: 's6_rune_aggressive', tribes: ['beast'], name: 'Aggressive', cost: 2, sets: ['set6'],
    text: 'When a friendly **Beast** attacks, deal **1** damage to it and give it **+3/+3**, twice.',
    reward: { kind: 'combatFlag', flag: 'runeAggressive' },
  },
  {
    id: 's6_rune_armored_hide', tribes: ['beast'], name: 'Armored Hide', cost: 2, sets: ['set6'],
    text: 'When a friendly **Beast** takes damage, give it **+2/+2**.',
    reward: { kind: 'combatFlag', flag: 'runeArmoredHide' },
  },
  {
    id: 's6_rune_fated', name: 'Fated', cost: 3, sets: ['set6'],
    text: 'Whenever you cast a **Shop Spell**, give a minion of each type **+2/+3**.',
    reward: { kind: 'combatFlag', flag: 'runeFated' },
  },
  {
    // The Discover opens on the pick (`applyQuestReward`); every Shop spell Discovered while it is held arrives cast twice.
    id: 's6_rune_discoverability', name: 'Discoverability', cost: 2, epic: true, sets: ['set6'],
    text: '**Discover** a **Shop Spell**. **Discovered Shop Spells** cast **twice**.',
    reward: { kind: 'combatFlag', flag: 'runeDiscoverability' },
  },
  {
    // Shop-only: what a helpful Refresh does is sim/src/helpfulRefresh.ts.
    id: 's6_rune_smart_refreshes', name: 'Smart Refreshes', cost: 1, epic: true, sets: ['set6'],
    text: 'Your **Refreshes** are occasionally helpful.',
    reward: { kind: 'combatFlag', flag: 'runeSmartRefreshes' },
  },
  {
    id: 's6_rune_insatiability', tribes: ['demon'], name: 'Insatiability', cost: 6, epic: true, sets: ['set6'],
    text: 'Get a **Devour Soul**. Your **Devour Souls** give their stats to an extra friendly minion.',
    previewCards: ['devour'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['devour'] }, { kind: 'combatFlag', flag: 'runeInsatiability' }] },
  },
  {
    id: 's6_rune_grevlin_inc', tribes: ['demon'], name: 'Grevlin Incorporated', cost: 5, epic: true, sets: ['set6'],
    text: 'Get a **Grevlin & Co.** They only require **2** sold minions to activate.',
    previewCards: ['dm_grevlin'],
    reward: { kind: 'multi', rewards: [{ kind: 'grant', cards: ['dm_grevlin'] }, { kind: 'combatFlag', flag: 'runeGrevlinInc' }] },
  },
  {
    id: 's6_rune_grim_fate', tribes: ['beast'], name: 'Grim Fate', cost: 3, epic: true, sets: ['set6'],
    text: 'Get a **Grim** with **Rise**.',
    previewCards: ['s6_grim'],
    reward: { kind: 'grant', cards: ['grim'], grantKeywords: ['R'] },
  },
  {
    id: 's6_rune_horned_up', tribes: ['beast'], name: 'Horned Up', cost: 1, epic: true, sets: ['set6'],
    text: 'When a friendly **Beast** attacks, give all friendly and summoned **Beasts +3 Attack**.',
    reward: { kind: 'combatFlag', flag: 'runeHornedUp' },
  },
  // ── Third planner pass (owner 2026-12-22). Five of them hand over a minion only its rune gives (`token`). ──
  {
    id: 's6_rune_everything', name: 'Everything', cost: 3, epic: true, sets: ['set6'],
    text: 'Get an **Everything**.',
    previewCards: ['s6_n_everything'],
    reward: { kind: 'grant', cards: ['s6_n_everything'] },
  },
  {
    id: 's6_rune_elder_shrieker', name: 'Elder Shrieker', cost: 3, epic: true, sets: ['set6'],
    text: 'Get an **Elder Shrieker**.',
    previewCards: ['s6_eldershrieker'],
    reward: { kind: 'grant', cards: ['s6_eldershrieker'] },
  },
  {
    id: 's6_rune_wick', name: 'Wick', cost: 4, epic: true, sets: ['set6'],
    text: 'Get a **Wick**.',
    previewCards: ['s6_n_wick'],
    reward: { kind: 'grant', cards: ['s6_n_wick'] },
  },
  {
    id: 's6_rune_ngin1', name: 'N-Gin 1', cost: 4, epic: true, sets: ['set6'],
    text: 'Get an **N-Gin 1**.',
    previewCards: ['s6_n_ngin1'],
    reward: { kind: 'grant', cards: ['s6_n_ngin1'] },
  },
  {
    id: 's6_rune_recycler', name: 'Recycler', cost: 3, sets: ['set6'],
    text: 'Get a **Recycler**.',
    previewCards: ['s6_recycler'],
    reward: { kind: 'grant', cards: ['s6_recycler'] },
  },
  {
    // Golden Bell's shape: THIS copy gives no Triple Reward. The base id resolves to the season's Fatecarver.
    id: 's6_rune_carved_fate', name: 'Carved Fate', cost: 3, epic: true, sets: ['set6'],
    text: 'Get a **Gilded Fatecarver**. It does not grant a **Triple Reward**.',
    previewCards: ['s6_n2_fatecarver', 'discoverspell'],
    reward: { kind: 'grant', grantGolden: ['n2_fatecarver'], noTripleReward: true },
  },
  {
    // Hoardflame's shape: one now and one each turn, and every Great Pot casts twice.
    id: 's6_rune_s_tier_pot', name: 'S Tier Pot', cost: 2, epic: true, sets: ['set6'],
    text: 'Get a **Great Pot**. Repeat at **Start of Turn**. They cast **twice** this game.',
    previewCards: ['greatpot'],
    reward: { kind: 'multi', rewards: [{ kind: 'recurringGrant', cards: ['greatpot'] }, { kind: 'runeSpellDouble', spellId: 'greatpot' }] },
  },
  {
    id: 's6_rune_carnegie_hall', name: 'Carnegie Hall', cost: 2, epic: true, sets: ['set6'],
    text: 'Whenever you buy **3** cards, get a **Symphony**.',
    previewCards: ['s6_n_symphony'],
    reward: { kind: 'runeThreshold', meter: 'cardsBought', per: 3, grantCards: ['s6_n_symphony'] },
  },
];

/** Cascades runes the season keeps as they are (owner planner 2026-12-22): gated to set 5, so set 6 includes them by id. */
export const SEASON1_INCLUDED_CASCADES_RUNE_IDS: readonly string[] = [
  'rune_roost', 'rune_pawn_ticket', 'rune_sharpened', 'rune_loose_change', 'rune_questie', 'rune_sleight_of_hand', 'rune_bounty_board', 'rune_tool_belt',
];

/**
 * THE UNDERBELLY'S UNDEAD RUNES, on in Season 1 (owner 2026-12-21: "Turn on the undead runes for season 1 that aren't spirit
 * related"). Without them an Undead board's guaranteed Basic slot was always Pillaging. Left out because they carry the Spirit
 * tribe: Menagerie (set 3), Pallbearer, Haunted Hand. The defs stay as they are (`sets`): set 6 includes them by id.
 */
export const SEASON1_UNDEAD_RUNE_IDS: readonly string[] = [
  // Basic
  'rune_warden', 'rune_basic_undead', 'rune_last_rites', 'rune_crowded_crypt', 'rune_body_counting',
  'rune_lantern_keeper', 'rune_wake', 'rune_second_wind', 'rune_soul_toll', 'rune_gravedigger',
  'rune_shallow_graves', 'rune_grave_tithe', 'rune_dead_weight', 'rune_rank_and_file', 'rune_bone_pile',
  'rune_gem_crypt',
  // Epic
  'rune_spearline', 'rune_soul_taxes', 'rune_final_gate', 'rune_epic_undead', 'rune_endless_march',
  'rune_soul_furnace', 'rune_restless', 'rune_open_grave', 'rune_second_burial', 'rune_night_watch', 'rune_requiem',
  'rune_undying_legion', 'rune_grim_toast',
];

/** The season's changed Undead runes come back as their forks, so they leave the include-by-id list. */
export const SEASON1_INCLUDED_UNDEAD_RUNE_IDS: readonly string[] = SEASON1_UNDEAD_RUNE_IDS.filter((id) => !(id in PATCHES));

/** The base rune ids the season forks: set 6's `runes.exclude` withholds each one. */
export const SEASON1_FORKED_RUNE_IDS: readonly string[] = Object.keys(PATCHES);

const forkRune = (base: RuneDef): RuneDef => ({
  ...(structuredClone(base) as RuneDef),
  ...structuredClone(PATCHES[base.id]!),
  id: `${SEASON1_FORK_PREFIX}${base.id}`,
  sets: ['set6'],
});

/** The forks of the runes in `basic` and in `epic`, each in its base's forge unless the patch moves it, then the season's new runes. Throws if a patched base is missing. */
export function season1RuneForks(basic: readonly RuneDef[], epic: readonly RuneDef[]): { basic: RuneDef[]; epic: RuneDef[] } {
  const out = { basic: [] as RuneDef[], epic: [] as RuneDef[] };
  for (const id of SEASON1_FORKED_RUNE_IDS) {
    const b = basic.find((r) => r.id === id);
    const e = epic.find((r) => r.id === id);
    if (!b && !e) throw new Error(`Season 1 forks a rune '${id}' that neither forge provides`);
    const base = (b ?? e)!;
    const patch = PATCHES[id]!;
    out[('epic' in patch ? patch.epic : !!e) ? 'epic' : 'basic'].push(forkRune(base));
  }
  for (const r of NEW_RUNES) out[r.epic ? 'epic' : 'basic'].push(structuredClone(r) as RuneDef);
  return out;
}
