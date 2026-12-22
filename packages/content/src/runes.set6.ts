import type { RuneDef } from '@game/core';
import { SEASON1_FORK_PREFIX } from './cards/set6/fork';

/**
 * SEASON 1 RUNE FORKS (set 6, owner planner board 2026-12-21, dev only). A rune the season changes is a FORK, the way
 * its cards are: a deep copy of the shipped rune under the id `s6_<base id>`, gated to `sets: ['set6']`, with the
 * season's numbers and text. Set 6 withholds the base through its own `runes.exclude` (sets.ts), so the base keeps
 * shipping untouched everywhere else. A fork stays in its base's forge (Basic or Epic): `runes.ts` appends each one to
 * the same array its base lives in.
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
};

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

/** The base rune ids the season forks: set 6's `runes.exclude` withholds each one. */
export const SEASON1_FORKED_RUNE_IDS: readonly string[] = Object.keys(PATCHES);

const forkRune = (base: RuneDef): RuneDef => ({
  ...(structuredClone(base) as RuneDef),
  ...structuredClone(PATCHES[base.id]!),
  id: `${SEASON1_FORK_PREFIX}${base.id}`,
  sets: ['set6'],
});

/** The forks of the runes in `basic` and in `epic`, each list in its base's forge. Throws if a patched base is missing. */
export function season1RuneForks(basic: readonly RuneDef[], epic: readonly RuneDef[]): { basic: RuneDef[]; epic: RuneDef[] } {
  const out = { basic: [] as RuneDef[], epic: [] as RuneDef[] };
  for (const id of SEASON1_FORKED_RUNE_IDS) {
    const b = basic.find((r) => r.id === id);
    const e = epic.find((r) => r.id === id);
    if (!b && !e) throw new Error(`Season 1 forks a rune '${id}' that neither forge provides`);
    if (b) out.basic.push(forkRune(b));
    if (e) out.epic.push(forkRune(e));
  }
  return out;
}
