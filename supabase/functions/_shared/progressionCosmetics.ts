// GENERATED from packages/progression/src/cosmetics.ts by `npm run progression:shared`. DO NOT EDIT.
// Edit the source, re-run the script, and commit both; sharedArtifact.test.ts fails CI when they drift.
// Deno module (the submit-progression Edge Function imports it); the repo's tsc/eslint skip supabase/**.
/**
 * ACCOUNT PROGRESSION: the COSMETIC CATALOG and the crate roll (2026-09-28, handoff §5 / §6.5 / §13).
 *
 * Every level grants one sealed crate (Level 1: the Welcome Crate on enrollment). The reward is chosen when the
 * crate is OPENED, never when it is earned, so a banked crate benefits from later catalog additions. A crate never
 * gives an item the player already owns; when nothing eligible is left the crate stays sealed (`pool_exhausted`),
 * never converted to anything. Earn only: no purchases, keys, currency or rerolls.
 *
 * THIS FILE IS THE CATALOG AS DATA. It is shaped for every category in handoff §5.3 (announcer, hero skin, minion
 * skin, title, hero attack, board, music). `title` shipped first (owner 2026-09-27: "let's just do 15 titles to
 * start"); `hero_skin` and `minion_skin` joined on 2026-09-28 (the first two of each). The rest are switched off
 * here AND in the SQL seed, so the owner's art slots in later as new rows plus a flag flip, with no schema change.
 *
 * CODE IS THE SOURCE OF TRUTH (owner 2026-09-28: "yeah let's do option 2 then to make it automated when i add
 * skins"). The database copy is written by `sync_cosmetic_catalog` from `catalogSyncPayload()` (below), which the
 * `progression-inventory` Edge Function runs on its first request per cold start. Add an item here, or set
 * `active: false`, then `npm run progression:shared`, merge and deploy that one function: no SQL. An item REMOVED
 * from this file is marked inactive in the database, never deleted.
 *
 * THE KILL SWITCH (owner 2026-09-28: "we need to have the ability to remove any rewards from the game if we want
 * to"). An item with `active: false`, or any item of a category with `enabled: false`, is RETIRED: it leaves the
 * crate pool, the Collection hides it, and every renderer falls back to default art even when a player has it
 * equipped or an old snapshot names it (`isCosmeticLive`). The owner's EMERGENCY switch is the database's
 * `admin_off` column (one SQL line; the sync never touches it), which the client reads as part of the server's
 * catalog state (`setServerCatalogState`). Ownership is never deleted, so flipping either back restores the item
 * exactly as it was. The one-liners are in docs/devlog/2026-09-28-skins-v1.md.
 *
 * THE SQL COPY. The database controls eligibility and ownership: `cosmetic_categories` + `cosmetic_catalog` are
 * seeded from this file by the 2026-09-28 migration, and `progression_crate_pick` (2026-09-29) carries the rarity odds as
 * constants.
 * `sqlParity.test.ts` parses the seed and the constants back out of the migration and fails CI on any drift.
 * Display names live only here (ids are permanent; a rename is a one-line client change).
 *
 * DEPENDENCY-FREE: generated verbatim into supabase/functions/_shared/progressionCosmetics.ts for the Deno Edge
 * Functions (`npm run progression:shared`).
 */

// ── Categories, rarities, weights ─────────────────────────────────────────────────────────────────────────

export const COSMETIC_CATEGORIES = ['announcer', 'hero_skin', 'minion_skin', 'title', 'hero_attack', 'board', 'music', 'portrait_frame', 'emote', 'card_plate'] as const;
export type CosmeticCategory = typeof COSMETIC_CATEGORIES[number];

/** The CRATE ladder: the rarities a crate can roll, most common first. SECRET is not on it (see below). */
export const COSMETIC_RARITIES = ['common', 'rare', 'epic', 'legendary', 'ancient'] as const;
export type CrateRarity = typeof COSMETIC_RARITIES[number];
/**
 * SECRET (owner 2026-10-27: "wont it have its own category as \"Secret\"? we can make it Red, over Ancient. Should ONLY
 * show up once you unlock it"): a rarity ranked ABOVE Ancient that no crate ever rolls. A Secret item comes only from
 * an achievement, and the Collection hides it entirely until you own it.
 */
export const SECRET_RARITY = 'secret' as const;
export type CosmeticRarity = CrateRarity | typeof SECRET_RARITY;
/** Every rarity, most common first, Secret last (the display order; crates use COSMETIC_RARITIES). */
export const ALL_COSMETIC_RARITIES: readonly CosmeticRarity[] = [...COSMETIC_RARITIES, SECRET_RARITY];
export const isSecretRarity = (r: CosmeticRarity): boolean => r === SECRET_RARITY;

/**
 * THE PUBLISHED CRATE ODDS, in percent (sum 100). A crate first rolls a rarity at these fixed odds, then picks an
 * unowned item of that rarity (owner 2026-09-29: "go to C", then "make it 50/30/15/5 though"). They never move as
 * items are added, so they are safe to show players. The ONE copy in TS; `progression_crate_pick` in
 * supabase/migrations/2026-10-02-ancient-rarity.sql carries them as constants, and sqlParity.test.ts
 * fails CI on any drift. Rarity is presentation and pacing, never power.
 * ANCIENT (owner 2026-10-02: "i added a new rarity -> Ancient. can you wire that up so we can have skins that are of
 * ancient rarity? these will be a 3% drop rate") ranks ABOVE Legendary; the odds moved 50/30/15/5 -> 35/31/22/9/3.
 */
export const CRATE_RARITY_ODDS: Readonly<Record<CrateRarity, number>> = Object.freeze({ common: 35, rare: 31, epic: 22, legendary: 9, ancient: 3 });

/** Player-facing rarity labels. */
export const RARITY_LABELS: Readonly<Record<CosmeticRarity, string>> = Object.freeze({ common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', ancient: 'Ancient', secret: 'Secret' });

export interface CosmeticCategoryDef {
  id: CosmeticCategory;
  /** Player-facing section name (Collection). */
  label: string;
  /** Handoff §5.4 category weight. KEPT FOR LATER, UNUSED BY THE ROLL since 2026-09-29 (owner: "yeah equal chance": every
   *  item inside a rolled rarity is equally likely). Still synced to the database with the catalog. */
  weight: number;
  /** The feature flag: a disabled category never drops from a crate and is hidden in the Collection. */
  enabled: boolean;
  /** What an item of this category targets: nothing (one global slot), a hero id, or a card id. */
  target: 'global' | 'hero' | 'card';
}

export const COSMETIC_CATEGORY_DEFS: Readonly<Record<CosmeticCategory, CosmeticCategoryDef>> = Object.freeze({
  announcer:   { id: 'announcer',   label: 'Announcers',        weight: 10, enabled: true,  target: 'global' },
  hero_skin:   { id: 'hero_skin',   label: 'Heroes',            weight: 20, enabled: true,  target: 'hero' },
  minion_skin: { id: 'minion_skin', label: 'Minions',           weight: 35, enabled: true,  target: 'card' },
  title:       { id: 'title',       label: 'Titles',            weight: 10, enabled: true,  target: 'global' },
  // Owner 2026-09-28: "the new blast attack is going to be a cosmetic unlock, not a new default". Live since then.
  hero_attack: { id: 'hero_attack', label: 'Attack Animations', weight: 15, enabled: true,  target: 'global' },
  board:       { id: 'board',       label: 'Boards',            weight: 5,  enabled: false, target: 'global' },
  music:       { id: 'music',       label: 'Music',             weight: 5,  enabled: false, target: 'global' },
  // Owner 2026-10-01: "we're adding portrait skins ... we want this to replace the default portrait png when a skin is
  // applied." The ring around YOUR hero portrait, account-wide (any hero). Weight 10 like titles (kept for later: the
  // roll has ignored category weights since roll version 3).
  portrait_frame: { id: 'portrait_frame', label: 'Portrait Frames', weight: 10, enabled: true, target: 'global' },
  // Owner 2026-10-13: "Emotes are a new COSMETIC type in Collections". A painted speech bubble your hero says in a game,
  // seen by you and by the players who meet your recorded run. Account-wide (no hero or card target); the loadout
  // holds EIGHT of them since 2026-10-22 (four before), one row per menu position (`EMOTE_SLOT_COUNT`). Weight 10 like
  // titles (kept for later).
  emote:       { id: 'emote',       label: 'Emotes',            weight: 10, enabled: true,  target: 'global' },
  // Owner 2026-10-14: "i want to test a new cosmetic: card plates", then "Turn Aquarium Rocks into a real equippable card
  // plate cosmetic". The plate behind YOUR minion cards, account-wide, seen by the players you meet. Weight 10 like
  // titles (kept for later).
  card_plate:  { id: 'card_plate',  label: 'Card Plates',       weight: 10, enabled: true,  target: 'global' },
});

/**
 * Bump when the roll changes (odds, weights, fallback). Stored on every opened crate.
 * 1 = one weighted draw over every eligible item (rarity weight x category weight), 2026-09-28.
 * 2 = FIXED rarity odds first, then an item within that rarity (category weights), 2026-09-29.
 * 3 = FIXED rarity odds first, then an EQUAL chance for every eligible item of that rarity, 2026-09-29.
 * 4 = version 3 with FIVE rarities (Ancient above Legendary) at 35/31/22/9/3, 2026-10-02.
 * 5 = rarity floor + optional category focus; floor common with no focus is version 4 draw for draw (2026-10-18, Aether).
 *   The tiered pick lives in `crateShop.ts`; `open_crate` and `buy_crate` in `2026-10-18-aether.sql` stamp it.
 */
export const CRATE_ROLL_VERSION = 5;

// ── The catalog ───────────────────────────────────────────────────────────────────────────────────────────

/** How an item is acquired. Exactly one source per item (handoff §5.2); only `crate` items ever drop. A `starter`
 *  item (owner 2026-10-13, the first four emotes) is owned by EVERY player from the start, signed in or not: it is
 *  never stored as an ownership row, never drops, and the equip SQL treats it as owned (`isStarterCosmetic`). */
export type CosmeticAcquisition =
  | { type: 'crate' }
  | { type: 'starter' }
  | { type: 'level_milestone'; level: number }
  | { type: 'achievement'; id: string }
  | { type: 'event'; id: string };

export interface CosmeticDef {
  /** PERMANENT. Never reuse or rename an id; rename the `name` instead. */
  id: string;
  category: CosmeticCategory;
  /** Player-facing. */
  name: string;
  rarity: CosmeticRarity;
  /** Hero / minion skins: the stable hero id or card id (never a display name). */
  target?: { type: 'hero' | 'card'; id: string };
  acquisition: CosmeticAcquisition;
  /** Asset keys → paths (the owner's art slots in here). Titles are text and need none. A hero attack names the
   *  animation it plays in `style` (a style this client does not know plays Classic). */
  assets: Readonly<Record<string, string>>;
  /** False = retired: never acquired again, never removed from an owner. */
  active: boolean;
  /**
   * A COLLECTION this item belongs to (owner 2026-10-27), e.g. the Plushie Beast skins. Owning every ACTIVE member of a
   * collection completes the achievement whose id IS the collection id and grants that achievement's reward. The server
   * keeps the count (`cosmetic_catalog.collection_id`, 2026-11-03-secret-plushie-plate.sql), so a new member joins on the next
   * catalog sync; a player who already completed it keeps it.
   */
  collection?: string;
  /**
   * The STYLE PACKS this item belongs to (pack economy spec section 5): a style pack's guaranteed 5th card is drawn from
   * the items that name its look id here (`STYLE_PACK_IDS` in `packShop.ts`). Absent = in no style pack. Membership is
   * the owner's content; the server reads it from the catalog sync.
   */
  packStyles?: readonly string[];
  /**
   * A TITLE's themed look (owner ask 2026-11-20: "make the new titles more exciting/fun looking based on their tribes or
   * whatever unlocks them"). Presentation only: the client paints `TitleBadge` in this theme. It never reaches the server
   * (`catalogSyncPayload` names its fields), so adding or changing one needs no deploy.
   */
  look?: TitleLookKey;
}

/** The themed title looks (`CosmeticDef.look`). Tribe looks name their tribe; the rest name what the feat is about. */
export type TitleLookKey =
  | 'dwarf' | 'demon' | 'spirit' | 'dragon' | 'beast' | 'undead' | 'kobold' | 'celestial'
  | 'coin' | 'steel' | 'royal' | 'jester' | 'lemon' | 'rook' | 'birthday' | 'exodia' | 'trackpad';
export const TITLE_LOOK_KEYS: readonly TitleLookKey[] = Object.freeze([
  'dwarf', 'demon', 'spirit', 'dragon', 'beast', 'undead', 'kobold', 'celestial', 'coin', 'steel', 'royal', 'jester', 'lemon', 'rook', 'birthday', 'exodia', 'trackpad',
] as const);

/** Owner 2026-09-27: the MVP's Level 2 title. A level milestone, so it is never in the crate pool. */
export const ALPHA_TESTER_TITLE_ID = 'alpha_tester';

const title = (id: string, name: string, rarity: CosmeticRarity): CosmeticDef =>
  ({ id, category: 'title', name, rarity, acquisition: { type: 'crate' }, assets: {}, active: true });

/**
 * A SKIN: one item that replaces the art of ONE hero (`hero_skin`) or ONE card (`minion_skin`), by stable id.
 * `assets.art` is the key of the in-repo art (`packages/ui/src/art/skins/<key>.webp`); `assets.master` is the
 * owner's master filename under `C:/Game Assets/Ascent Art/Skins/`, which is how `npm run art:wire` attributes
 * the file (strict, never guessed).
 */
const skin = (id: string, category: 'hero_skin' | 'minion_skin', name: string, rarity: CosmeticRarity, targetId: string, master: string): CosmeticDef =>
  ({ id, category, name, rarity, target: { type: category === 'hero_skin' ? 'hero' : 'card', id: targetId }, acquisition: { type: 'crate' }, assets: { art: id, master }, active: true });

/**
 * A HERO ATTACK: one account-wide item (target `global`, no hero or card) that changes how YOUR hero lands the
 * post-combat blow, seen by you and by the player you hit. `assets.style` is the animation id the client plays.
 */
const heroAttack = (id: string, name: string, rarity: CosmeticRarity, style: string): CosmeticDef =>
  ({ id, category: 'hero_attack', name, rarity, acquisition: { type: 'crate' }, assets: { style }, active: true });

/**
 * A PORTRAIT FRAME (owner 2026-10-01: "we're adding portrait skins ... we want this to replace the default portrait png
 * when a skin is applied"). One account-wide item (target `global`) that replaces the ring around YOUR hero portrait on
 * every surface, seen by you and, through "Show opponent cosmetics", by the players you meet. `assets.art` is the key
 * of the in-repo ring (`packages/ui/src/art/frames/skins/<key>.webp`, measured + written by `npm run art:frames`);
 * `assets.master` is the owner's master under `C:/Game Assets/Ascent Art/Skins/Portraits/`.
 */
const portraitFrame = (id: string, name: string, rarity: CosmeticRarity, master: string): CosmeticDef =>
  ({ id, category: 'portrait_frame', name, rarity, acquisition: { type: 'crate' }, assets: { art: id, master }, active: true });

/**
 * AN ANNOUNCER (owner 2026-10-11: "i want to create a new announcer voice - the current one is the default. this will
 * be offered as a reward in collections"). One account-wide item (target `global`) that swaps the voice calling YOUR
 * games; only you hear it, so it never rides a run snapshot. `assets.pack` is the folder its clips live in
 * (`apps/web/public/announcer/<pack>/<line>.mp3`): one file per default line, same file names. No item equipped = the
 * default announcer.
 */
const announcer = (id: string, name: string, rarity: CosmeticRarity, pack: string): CosmeticDef =>
  ({ id, category: 'announcer', name, rarity, acquisition: { type: 'crate' }, assets: { pack }, active: true });

/**
 * AN EMOTE (owner 2026-10-13: "Emotes are a new COSMETIC type in Collections ... Unlock source: crates, plus starter
 * emotes everyone owns"). One account-wide item: a painted speech bubble that pops beside your hero portrait when you
 * use it in a game (right-click your portrait). `assets.art` is the key of the in-repo bubble
 * (`packages/ui/src/art/emotes/<key>.webp`); `assets.master` is the owner's master under
 * `C:/Game Assets/Ascent Art/Emotes/`. Since 2026-10-15 every emote is a CRATE drop (owner: "remove all emotes as
 * 'given' and put them in various loot tiers between rare and legendary") except ONE starter, Zen Brian (owner, the
 * same day: "give all players the zen brian emote"), which every player owns from the start.
 */
const emote = (id: string, name: string, rarity: CosmeticRarity, master: string, acquisition: CosmeticAcquisition = { type: 'crate' }): CosmeticDef =>
  ({ id, category: 'emote', name, rarity, acquisition, assets: { art: id, master }, active: true });

/**
 * A CARD PLATE (owner 2026-10-14: "Turn Aquarium Rocks into a real equippable card plate cosmetic, with its own
 * darkening settings, and leave the standard plates untouched"). One account-wide item (target `global`) that replaces
 * the plate behind every one of YOUR minion cards, whatever its tribe ("replace all plates"), seen by you and, through
 * "Show opponent cosmetics", by the players you meet. Never on a GILDED card ("nothing should ever changed for gilded
 * cards"). `assets.art` is the key of the in-repo plate (`apps/web/public/frames/plates/<key>.webp`, same 800x1244
 * body as the standard plates); its text-panel darkening lives beside the art in `packages/ui/src/cardPlate/`.
 * `assets.master` is the owner's master in `Reference Art/Card Backplates/` (owner 2026-10-15: "in this folder will be
 * where I provide all the custom backplates that you can unlock from opening chests ... every other one should be a
 * legendary reward unless explicitly specified"; Standard.png and Gilded.png there are the base plates, not rewards).
 */
const cardPlate = (id: string, name: string, rarity: CosmeticRarity, master: string): CosmeticDef =>
  ({ id, category: 'card_plate', name, rarity, acquisition: { type: 'crate' }, assets: { art: id, master }, active: true });

/**
 * HERO TITLES (owner 2026-09-29: "the hero's title is granted at 3 wins with a hero, then the mastery of that title is
 * after 10 wins with that hero. the master title should be a golden plate and embroidered text"). Two items per
 * playable hero, both ACHIEVEMENT-sourced (never in a crate):
 *   `title_hero_<id>`         the hero's title, from `hero.<id>.titled` (3 Ranked 1sts). Epic; the normal title look.
 *   `title_hero_<id>_master`  the SAME name in the master look, from `hero.<id>.mastery` (10). The look was the golden
 *                            plate until the owner picked the glowing gradient pill on 2026-10-28 (TitleBadge).
 * The master UPGRADES the title in place: it supersedes the base one everywhere a player picks or sees their titles
 * (`titleShelf`), the settlement swaps a worn base title for its master the moment it is earned, and every renderer
 * paints a master title in the master look (`isMasterTitle`).
 *
 * Names follow the owner's pattern (Warden "Warded", Gambler "Gambling Addict", Albus "Albus Student"); the rest come
 * from the 2026-09-28 achievements design pass. One per playable hero, in `ACHIEVEMENT_HEROES` order (achievements.ts;
 * cosmetics.test.ts fails CI when they drift). This file stays the dependency-free leaf, so the list lives here.
 */
export const HERO_TITLE_NAMES: ReadonlyArray<readonly [heroId: string, title: string]> = Object.freeze([
  ['warden', 'Warded'], ['indy', 'Masterworker'], ['myra', 'Going Once'], ['soren', 'Reclaimed'], ['nadja', 'Wishing Well'],
  ['cassen', 'On Commission'], ['drakko', 'Drum Major'], ['robin', 'Merry Outlaw'], ['darah', 'Switcheroo'], ['risen', 'Risen Again'],
  ['gildmaster', 'Gildwright'], ['discodan', 'Groovy'], ['brackus', 'Summit Seeker'], ['baggerben', 'All In'], ['hermithank', 'Penny Pincher'],
  ['runesmith', 'Runecarver'], ['runeguard', 'Runebound'], ['tiff', 'Wyrmcaller'], // re-activated 2026-10-01, Tiff 2026-12-29; placeholder names for the owner
  ['repete', 'Deja Vu'], ['gorr', 'Four Peater'], ['kindness', 'Kind Soul'], ['merrin', 'Pocket Mage'], ['tobin', 'Tall Tales'], ['nexus', 'Piece by Piece'] /* added 2026-12-29; placeholder names */, ['gambler', 'Gambling Addict'],
  ['xerox', 'Paper Jam'], ['frank', 'Bargain Hunter'],
  ['pete', 'Top Banana'], ['flint', 'Company Man'], ['vale', 'Ambassador'], // re-enabled 2026-10-15; placeholder names for the owner
  ['quillen', 'Archivist'], ['hunch', 'Bookworm'], ['emeraldwarden', 'Vanguard'],
  ['underdweller', 'Soulkeeper'], ['albus', 'Albus Student'], ['flash', 'Speedrunner'], ['midas', 'Midas Touched'], ['juggler', 'Juggling Act'], ['membrance', 'Total Recall'], ['bram', 'Compound Interest'],
  ['cia', 'High Roller'], ['odelle', 'Curator'], ['harlan', 'Hostile Takeover'] /* back 2026-12-29; placeholder names */, ['keshi', 'Crownbearer'], ['rayse', 'Thornbound'], ['gorun', 'Bladesworn'], ['cindara', 'Hoardkeeper'] /* re-activated 2026-12-05; placeholder name */, ['fibbsy', 'Gem Dealer'] /* back 2026-12-29; placeholder name */, ['mimic', 'Not a Mimic'],
  ['rossler', 'Heartthrob'], // added 2026-12-03; placeholder name for the owner
] as const);

/** The catalog id of a hero's title, and of its master version. Permanent. */
export const heroTitleId = (heroId: string): string => `title_hero_${heroId}`;
export const heroMasterTitleId = (heroId: string): string => `title_hero_${heroId}_master`;

export const HERO_TITLE_COSMETICS: readonly CosmeticDef[] = Object.freeze(HERO_TITLE_NAMES.flatMap(([heroId, name]): CosmeticDef[] => [
  { id: heroTitleId(heroId), category: 'title', name, rarity: 'epic', acquisition: { type: 'achievement', id: `hero.${heroId}.titled` }, assets: {}, active: true },
  { id: heroMasterTitleId(heroId), category: 'title', name, rarity: 'legendary', acquisition: { type: 'achievement', id: `hero.${heroId}.mastery` }, assets: {}, active: true },
]));

/**
 * SECRET TITLES (owner 2026-11-20: "50 new SECRET titles, each earned by an in-game feat"; the v2 names and bars came the
 * same day). One Secret-rarity title per hidden achievement in achievements.ts (`SECRET_ACHIEVEMENTS`): never in a crate,
 * and hidden in the Collection until owned (every Secret item is). The key is the title's name in snake case: the title
 * id is `title_secret_<key>` and the achievement that grants it `secret.<key>`, both permanent once deployed. Names are
 * the owner's v2 list, except five that swap Gold or Golden for Gilded or Gilt (the catalog bans ranked medal words):
 * Gilded Horns, Gilded Ghost, Gilded Scales, Gilded Hour, Gilt Digger; and three that another name already holds (names
 * are unique across achievements and the catalog): Bargain Hunter -> Deal Hunter and Speedrunner -> Fast Track (hero
 * titles), Untouchable -> The Untouchable (a Combat achievement). Grouped by theme, which is also the title's look
 * (`CosmeticDef.look`): the tribe for a tribe feat (Hungry Hippo eats like a Demon, Rubies are the Kobold engine, Nest
 * Egg is a Dragon's hoard), Celestial for the Spell trio (the spell tribe), else what the feat is about: Gold and the
 * Shop (coin), a combat feat (steel), the lobby and placement (royal), a silly or self-imposed challenge (jester). This
 * file stays the dependency-free leaf, so the names live here.
 */
const SECRET_TITLE_TABLE: ReadonlyArray<readonly [key: string, title: string, look: TitleLookKey]> = Object.freeze([
  // Dwarf
  ['king_brills_jester', "King Brill's Jester", 'dwarf'], ['bling_beard', 'Bling Beard', 'dwarf'], ['drunken_hero', 'Drunken Hero', 'dwarf'],
  ['effin_rich', 'Effin Rich', 'dwarf'], ['the_paymaster', 'The Paymaster', 'dwarf'], ['dwarven', 'Dwarven', 'dwarf'],
  // Demon
  ['imp_lord', 'Imp Lord', 'demon'], ['hungry_hippo', 'Hungry Hippo', 'demon'], ['gilded_horns', 'Gilded Horns', 'demon'],
  ['big_red', 'Big Red', 'demon'], ['all_you_can_eat', 'All You Can Eat', 'demon'], ['swarm_season', 'Swarm Season', 'demon'],
  ['hellfire', 'Hellfire', 'demon'],
  // Spirit
  ['ghost_town', 'Ghost Town', 'spirit'], ['gilded_ghost', 'Gilded Ghost', 'spirit'], ['party_animal', 'Party Animal', 'spirit'],
  ['hand_me_downs', 'Hand Me Downs', 'spirit'], ['spirit_guide', 'Spirit Guide', 'spirit'], ['poltergeist', 'Poltergeist', 'spirit'],
  // Dragon
  ['dragon_rider', 'Dragon Rider', 'dragon'], ['nest_egg', 'Nest Egg', 'dragon'], ['gilded_scales', 'Gilded Scales', 'dragon'],
  ['loudmouth', 'Loudmouth', 'dragon'], ['big_brain', 'Big Brain', 'dragon'], ['flamethrower', 'Flamethrower', 'dragon'],
  ['big_lizard', 'Big Lizard', 'dragon'],
  // Beast
  ['zookeeper', 'Zookeeper', 'beast'], ['fat_cats', 'Fat Cats', 'beast'], ['king_of_the_jungle', 'King of the Jungle', 'beast'],
  ['call_of_the_wild', 'Call of the Wild', 'beast'], ['let_the_dogs_out', 'Let the Dogs Out', 'beast'], ['apex_predator', 'Apex Predator', 'beast'],
  // Undead
  ['back_again', 'Back Again', 'undead'], ['bling_bones', 'Bling Bones', 'undead'], ['wont_stay_dead', "Won't Stay Dead", 'undead'],
  ['skeleton_crew', 'Skeleton Crew', 'undead'], ['grim_reaper', 'Grim Reaper', 'undead'], ['graveyard_shift', 'Graveyard Shift', 'undead'],
  // Kobold
  ['tunnel_rat', 'Tunnel Rat', 'kobold'], ['ruby_rich', 'Ruby Rich', 'kobold'], ['gilt_digger', 'Gilt Digger', 'kobold'],
  ['mother_lode', 'Mother Lode', 'kobold'], ['babysitter', 'Babysitter', 'kobold'], ['crown_jewels', 'Crown Jewels', 'kobold'],
  ['small_but_mighty', 'Small but Mighty', 'kobold'],
  // Celestial
  ['starstruck', 'Starstruck', 'celestial'], ['spellbound', 'Spellbound', 'celestial'], ['gilded_hour', 'Gilded Hour', 'celestial'],
  ['supernova', 'Supernova', 'celestial'], ['space_cadet', 'Space Cadet', 'celestial'], ['superstar', 'Superstar', 'celestial'],
  ['stargazer', 'Stargazer', 'celestial'],
  // Spell (owner v2: a new group). Celestial is the spell tribe, so the trio wears its look.
  ['spell_slinger', 'Spell Slinger', 'celestial'], ['hocus_pocus', 'Hocus Pocus', 'celestial'], ['yazzus_himself', 'Yazzus Himself', 'celestial'],
  // Coin (Gold, the Shop, Gilding)
  ['window_shopper', 'Window Shopper', 'coin'], ['no_rerolls', 'No Rerolls', 'coin'], ['money_to_burn', 'Money to Burn', 'coin'],
  ['buyers_remorse', "Buyer's Remorse", 'coin'], ['cheapskate', 'Cheapskate', 'coin'], ['fast_track', 'Fast Track', 'coin'],
  ['late_bloomer', 'Late Bloomer', 'coin'], ['flat_broke', 'Flat Broke', 'coin'], ['deal_hunter', 'Deal Hunter', 'coin'],
  ['midas_touch', 'Midas Touch', 'coin'], ['triple_threat', 'Triple Threat', 'coin'],
  // Steel (combat)
  ['by_a_hair', 'By a Hair', 'steel'], ['comeback_kid', 'Comeback Kid', 'steel'], ['overkill', 'Overkill', 'steel'],
  ['glass_cannon', 'Glass Cannon', 'steel'], ['brick_wall', 'Brick Wall', 'steel'], ['echo_chamber', 'Echo Chamber', 'steel'],
  ['hype_man', 'Hype Man', 'steel'], ['unkillable', 'Unkillable', 'steel'], ['shouting_match', 'Shouting Match', 'steel'],
  ['absolute_unit', 'Absolute Unit', 'steel'], ['gym_rat', 'Gym Rat', 'steel'],
  // Royal (lobby and placement)
  ['mixed_company', 'Mixed Company', 'royal'], ['cockroach', 'Cockroach', 'royal'], ['never_bested', 'Never Bested', 'royal'],
  ['the_untouchable', 'The Untouchable', 'royal'], ['regicide', 'Regicide', 'royal'], ['headsman', 'Headsman', 'royal'],
  ['fashionably_late', 'Fashionably Late', 'royal'], ['photo_finish', 'Photo Finish', 'royal'],
  // Jester (silly)
  ['agree_to_disagree', 'Agree to Disagree', 'jester'], ['committed_to_the_bit', 'Committed to the Bit', 'jester'], ['tier_one_hero', 'Tier One Hero', 'jester'],
  ['empty_handed', 'Empty Handed', 'jester'], ['pacifist', 'Pacifist', 'jester'], ['hoarder', 'Hoarder', 'jester'],
] as const);
/** Each secret title's key and name, in display order. */
export const SECRET_TITLE_NAMES: ReadonlyArray<readonly [key: string, title: string]> = Object.freeze(SECRET_TITLE_TABLE.map(([k, n]) => [k, n] as const));
/** Each secret title's themed look (owner ask 2026-11-20), by key. */
export const SECRET_TITLE_LOOKS: Readonly<Record<string, TitleLookKey>> = Object.freeze(Object.fromEntries(SECRET_TITLE_TABLE.map(([k, , l]) => [k, l])));
/**
 * THE 100 WINS TITLE (owner 2026-11-20: "add a title for 100 wins called Ascenteerianologist"). The reward for the visible
 * `career.firsts.100` achievement (Warlord, finish 1st in 100 Ranked games). Not a secret: Ancient, the highest crate
 * rarity's look, but never in a crate (an achievement reward). Permanent id.
 */
export const FIRSTS_100_TITLE_ID = 'title_ascenteerianologist';
/**
 * GAME BREAKER (owner 2026-11-25: "add a unique title not earnable called Game Breaker. it should be yellow and green with
 * a lemon leaf eclipsing the corner"). A GIFT title: no chest, level or achievement grants it, only an ownership row
 * handed to one account (R-PROG-GIFT-01, R-PROG-TITLE-GIFT-01). Secret, so nobody else's Collection shows it. Permanent id.
 */
export const GAME_BREAKER_TITLE_ID = 'title_game_breaker';
/**
 * GAME BREAKER, THE ROOK (owner 2026-11-29: "Create a new game breaker title with a rook chest piece flair, and grant it to
 * Rooks"). A second gift title with the same name and its own look: a chess rook where the lemon has its leaf
 * (R-PROG-TITLE-GIFT-02). Gift only, Secret. Permanent id.
 */
export const GAME_BREAKER_ROOK_TITLE_ID = 'title_game_breaker_rook';
/**
 * HAPPY BIRTHDAY (owner 2026-11-30: "Create a happy birthday title for shadow lynx and gift it to him"). A gift title
 * with its own look: a party pill with confetti and one lit candle over the corner (R-PROG-TITLE-GIFT-03). Gift only,
 * Secret. Permanent id.
 */
export const HAPPY_BIRTHDAY_TITLE_ID = 'title_happy_birthday';
/**
 * EXODIA (owner 2026-12-05: "create an EXODIA title and gift it to rooks, make it really cool and unique"). A gift title
 * with its own look: an obsidian pill with a gold rim and a five-seal medallion whose seals ignite one by one until the
 * core flares and a wave of gold crosses the name (R-PROG-TITLE-GIFT-04). Gift only, Secret. Permanent id.
 */
export const EXODIA_TITLE_ID = 'title_exodia';
/**
 * TRACKPAD MASTER (owner 2026-12-10: "create a title for aimster -> Trackpad Master", "and gift it to her"). A gift title
 * with its own look: a brushed aluminium pill with a glass trackpad on the right end, a cursor that glides across it and
 * a tap ripple where it stops (R-PROG-TITLE-GIFT-05). Gift only, Secret. Permanent id.
 */
export const TRACKPAD_MASTER_TITLE_ID = 'title_trackpad_master';
/** The `event` acquisition of an item that is only ever handed to an account. */
export const GIFT_EVENT_ID = 'gift';
/** A secret title's catalog id, and the hidden achievement that grants it. Permanent. */
export const secretTitleId = (key: string): string => `title_secret_${key}`;
export const secretAchievementId = (key: string): string => `secret.${key}`;
export const SECRET_TITLE_COSMETICS: readonly CosmeticDef[] = Object.freeze(SECRET_TITLE_NAMES.map(([key, name]): CosmeticDef => (
  { id: secretTitleId(key), category: 'title', name, rarity: SECRET_RARITY, acquisition: { type: 'achievement', id: secretAchievementId(key) }, assets: {}, active: true, ...(SECRET_TITLE_LOOKS[key] ? { look: SECRET_TITLE_LOOKS[key] } : {}) }
)));

/** A title's themed look key, or null (an unknown id, a non-title, or a title with no theme). */
export const titleLookKeyOf = (id: string | null | undefined): TitleLookKey | null => {
  const c = cosmeticOf(id);
  return c?.category === 'title' ? c.look ?? null : null;
};

/**
 * THE PLUSHIE BEAST COLLECTION (owner 2026-10-27: "i want this to be a secrete unlock that the players are given once
 * they unlock every Plushie Beast cosmetic"). Every Plushie skin of a Beast. Owning them all completes the
 * `collection.plushie_beasts` achievement, which grants the Secret Plushie Plate. A new Plushie Beast skin goes in
 * this list (cosmetics.test.ts fails a "Plushie" minion skin left out).
 */
export const PLUSHIE_BEASTS_COLLECTION_ID = 'collection.plushie_beasts';
export const PLUSHIE_PLATE_ID = 'plate_plushie';
export const PLUSHIE_BEAST_SKIN_IDS: readonly string[] = Object.freeze([
  'skin_hawkus_1', 'skin_oona_2', 'skin_manasaber_1', 'skin_tort_1', 'skin_trex_1', 'skin_florida_1', 'skin_mammoth_1',
  'skin_dawnclaw_4', 'skin_echohorn_2', 'skin_solaris_1', 'skin_beetle_1', 'skin_elderhorn_1', 'skin_grim_1', 'skin_spots_2',
  'skin_beardsley_1', 'skin_beev_1', 'skin_sunmane_1', 'skin_bullseye_1', 'skin_packstrider_1', 'skin_wolvie_1',
  'skin_kennel_2', 'skin_raven_1', 'skin_seaurchin_3', 'skin_armadiyo_1',
]);
const COLLECTION_OF: ReadonlyMap<string, string> = new Map(PLUSHIE_BEAST_SKIN_IDS.map((id) => [id, PLUSHIE_BEASTS_COLLECTION_ID]));
/**
 * THE STYLE PACK MEMBERS (owner 2026-12-04: the themed packs "are not available in the shop ... that should not be the
 * case", then "Yes, tag them"). A style pack (`STYLE_PACK_IDS` in packs.ts) is on the shelf only while at least one item
 * names it in `CosmeticDef.packStyles` (R-PROG-PACK-01), and until now no item did, so all eleven were hidden. This table
 * is that membership, by style; `withCollections` (below) folds it into each item's `packStyles`.
 *
 * Seeded 2026-12-04 from the items' display names (every active, crate-sourced item whose name says its style: "8 Bit",
 * "Voxel", "Low Poly" / "Poly", "Sketch", "Encore", "Crayon", "Sci-Fi" / "Cyber", "Plushie", "Scribble", "Stained Glass" /
 * "Cathedral"; Sports is the volleyball skin and the basketball and baseball attacks). It is DATA from here on: a new
 * skin of a style joins by adding its id here, and an id is never inferred from a name at run time (names are
 * placeholders the owner renames; ids are permanent). packStyleMembers.test.ts pins every id to a real, active,
 * crate-sourced item and every style to at least one member.
 */
export const PACK_STYLE_MEMBERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'themed-scribble': [
    'skin_crownvein_1',
    'skin_drunkdaniel_1',
    'skin_gourmand_3',
    'skin_humphry_1',
    'skin_kobabyboldies_1',
    'skin_shepherd_2',
    'skin_spellkeeper_1',
    'skin_tapkeeper_2',
    'skin_velvet_1',
  ],
  'themed-plushie': [
    'skin_armadiyo_1',
    'skin_beardsley_1',
    'skin_beetle_1',
    'skin_beev_1',
    'skin_bullseye_1',
    'skin_dawnclaw_4',
    'skin_dorrin_2',
    'skin_echohorn_2',
    'skin_elderhorn_1',
    'skin_florida_1',
    'skin_grim_1',
    'skin_hawkus_1',
    'skin_kennel_2',
    'skin_mammoth_1',
    'skin_manasaber_1',
    'skin_oona_2',
    'skin_packstrider_1',
    'skin_raven_1',
    'skin_seaurchin_3',
    'skin_solaris_1',
    'skin_spots_2',
    'skin_sunmane_1',
    'skin_tort_1',
    'skin_trex_1',
    'skin_wolvie_1',
  ],
  'themed-8bit': [
    'frame_8_bit_cyber',
    'frame_8_bit_electric',
    'frame_8_bit_jade_energy',
    'frame_8_bit_pearl',
    'frame_8_bit_ruby',
    'frame_8_bit_water',
    'plate_8_bit_arcane',
    'plate_8_bit_earth',
    'plate_8_bit_flame',
    'plate_8_bit_frost',
    'plate_8_bit_standard',
    'plate_8_bit_storm',
    'plate_8_bit_void',
    'skin_agent_3',
    'skin_alchemist_6',
    'skin_arenaheckler_3',
    'skin_baggerben_3',
    'skin_beardsley_2',
    'skin_beggy_2',
    'skin_bigbrainbilly_4',
    'skin_blazer_2',
    'skin_bram_2',
    'skin_brewer_4',
    'skin_bullseye_3',
    'skin_butcher_3',
    'skin_chef_2',
    'skin_chipwick_6',
    'skin_chronicler_5',
    'skin_cia_3',
    'skin_cindara_1',
    'skin_cinderchef_3',
    'skin_conductor_3',
    'skin_dawnclaw_5',
    'skin_deepdelve_4',
    'skin_deepvein_3',
    'skin_discodan_3',
    'skin_echohorn_4',
    'skin_edward_2',
    'skin_elderhorn_5',
    'skin_emeraldwarden_3',
    'skin_flint_2',
    'skin_flutterdrake_2',
    'skin_frank_5',
    'skin_gangplank_4',
    'skin_gasket_4',
    'skin_gildmaster_2',
    'skin_grim_2',
    'skin_hunch_2',
    'skin_hydraskus_2',
    'skin_jeweler_2',
    'skin_karwind_4',
    'skin_keshi_3',
    'skin_kobabyboldies_5',
    'skin_leech_2',
    'skin_malphas_5',
    'skin_membrance_3',
    'skin_mirrorwing_4',
    'skin_nadja_3',
    'skin_nimbus_5',
    'skin_orin_2',
    'skin_orivax_6',
    'skin_packstrider_4',
    'skin_pete_2',
    'skin_pimm_5',
    'skin_pouchpincher_6',
    'skin_quillen_2',
    'skin_risen_4',
    'skin_robin_5',
    'skin_ropewrangler_3',
    'skin_rossler_2',
    'skin_runemaster_3',
    'skin_solaris_3',
    'skin_spellsword_6',
    'skin_sylus_4',
    'skin_vale_2',
    'skin_warden_4',
    'skin_warflame_5',
    'skin_wolvie_4',
    'skin_yazzus_6',
  ],
  'themed-voxel': [
    'skin_alchemist_3',
    'skin_anvilshade_2',
    'skin_beetle_2',
    'skin_beggy_3',
    'skin_brakka_1',
    'skin_brood_3',
    'skin_brunni_4',
    'skin_buddy_4',
    'skin_chronos_5',
    'skin_crownvein_2',
    'skin_dawnclaw_6',
    'skin_elderhorn_2',
    'skin_embermouth_2',
    'skin_flamebeat_2',
    'skin_florida_2',
    'skin_gemline_3',
    'skin_geode_3',
    'skin_glutton_4',
    'skin_grimoire_2',
    'skin_grobbus_4',
    'skin_herzog_3',
    'skin_impoverseer_3',
    'skin_joker_3',
    'skin_knocked_3',
    'skin_lastlight_4',
    'skin_malphas_2',
    'skin_manasaber_2',
    'skin_mirrorwing_2',
    'skin_oona_3',
    'skin_orivax_2',
    'skin_pimm_3',
    'skin_pouchpincher_2',
    'skin_recaller_4',
    'skin_scalechanter_4',
    'skin_sharpshooter_2',
    'skin_stormchaser_2',
    'skin_striker_3',
    'skin_todd_2',
    'skin_trex_2',
    'skin_tunnelcharger_1',
    'skin_warflame_2',
    'skin_wayfinder_4',
    'skin_yazzus_5',
  ],
  'themed-low-poly': [
    'skin_alchemist_7',
    'skin_baggerben_2',
    'skin_beev_3',
    'skin_billings_3',
    'skin_blazer_1',
    'skin_boulderdash_3',
    'skin_broodfire_3',
    'skin_buddy_5',
    'skin_chipwick_7',
    'skin_chorus_5',
    'skin_chronos_2',
    'skin_coinfire_4',
    'skin_curator_5',
    'skin_darah_4',
    'skin_discodan_2',
    'skin_dorrin_3',
    'skin_drakko_1',
    'skin_elderhorn_6',
    'skin_embermouth_4',
    'skin_emeraldwarden_2',
    'skin_fatecarver_3',
    'skin_faultline_2',
    'skin_flash_3',
    'skin_flutterdrake_1',
    'skin_gambler_3',
    'skin_gemstorm_4',
    'skin_gildmaster_1',
    'skin_grimoire_1',
    'skin_hank_3',
    'skin_hermithank_4',
    'skin_herzog_1',
    'skin_hungerling_4',
    'skin_indy_3',
    'skin_ironlung_3',
    'skin_juggler_2',
    'skin_kennel_3',
    'skin_knocked_6',
    'skin_lastlight_2',
    'skin_malphas_1',
    'skin_malphas_6',
    'skin_manasaber_4',
    'skin_midas_7',
    'skin_mountainbond_5',
    'skin_orin_4',
    'skin_orivax_7',
    'skin_pete_1',
    'skin_pouchpincher_7',
    'skin_priestess_5',
    'skin_radrachel_3',
    'skin_raven_3',
    'skin_repete_1',
    'skin_robin_4',
    'skin_runemaster_4',
    'skin_salvatore_2',
    'skin_shrieker_3',
    'skin_soren_4',
    'skin_spots_4',
    'skin_stewardofspells_2',
    'skin_tormentor_4',
    'skin_tort_2',
    'skin_transcendence_5',
    'skin_tunnelcharger_3',
    'skin_vale_1',
    'skin_veinbreaker_2',
    'skin_venom_3',
    'skin_warden_3',
    'skin_xerox_3',
  ],
  'themed-sketchbook': [
    'skin_alchemist_4',
    'skin_beggy_4',
    'skin_bellringer_3',
    'skin_blackbelt_4',
    'skin_blazingkeeper_4',
    'skin_brackus_4',
    'skin_brewer_3',
    'skin_broodfire_2',
    'skin_buddy_3',
    'skin_bullseye_2',
    'skin_butcher_2',
    'skin_chronicler_4',
    'skin_cinderchef_2',
    'skin_coinfire_3',
    'skin_darah_5',
    'skin_drakko_2',
    'skin_drummer_4',
    'skin_echohorn_5',
    'skin_elderhorn_3',
    'skin_fatecarver_2',
    'skin_felspikes_3',
    'skin_flint_3',
    'skin_foreman_4',
    'skin_gambler_4',
    'skin_gasket_3',
    'skin_gemheart_2',
    'skin_gemstorm_3',
    'skin_gildmaster_3',
    'skin_gorr_3',
    'skin_gorun_3',
    'skin_grevlin_3',
    'skin_grimoire_3',
    'skin_hank_2',
    'skin_hermithank_5',
    'skin_hunch_3',
    'skin_indy_4',
    'skin_jenkins_3',
    'skin_kindness_2',
    'skin_knocked_4',
    'skin_malphas_3',
    'skin_mammoth_2',
    'skin_manasaber_3',
    'skin_merrin_5',
    'skin_mimic_2',
    'skin_mountainbond_4',
    'skin_nadja_4',
    'skin_orivax_3',
    'skin_pimm_4',
    'skin_portsmith_2',
    'skin_pouchpincher_3',
    'skin_priestess_6',
    'skin_rayse_5',
    'skin_runemaster_1',
    'skin_spellsword_3',
    'skin_spots_3',
    'skin_striker_4',
    'skin_trex_3',
    'skin_tunnelcharger_2',
    'skin_underdweller_2',
    'skin_vale_3',
    'skin_venom_2',
    'skin_voicekeeper_2',
    'skin_xerox_4',
  ],
  'themed-encore': [
    'skin_agent_2',
    'skin_alchemist_5',
    'skin_beev_2',
    'skin_billings_2',
    'skin_blackbelt_5',
    'skin_brakka_5',
    'skin_chipwick_5',
    'skin_chorus_4',
    'skin_curator_4',
    'skin_deepdelve_3',
    'skin_drunkdaniel_2',
    'skin_elderhorn_4',
    'skin_embermouth_3',
    'skin_flamebeat_3',
    'skin_gemheart_3',
    'skin_geode_4',
    'skin_hawkus_2',
    'skin_joker_4',
    'skin_knocked_5',
    'skin_kobabyboldies_4',
    'skin_malphas_4',
    'skin_mirrorwing_3',
    'skin_orin_3',
    'skin_orivax_5',
    'skin_packstrider_3',
    'skin_pouchpincher_5',
    'skin_raven_2',
    'skin_ropewrangler_4',
    'skin_scalefeather_3',
    'skin_solaris_2',
    'skin_spellsword_5',
    'skin_standardbearer_2',
    'skin_stormchaser_3',
    'skin_striker_5',
    'skin_todd_3',
    'skin_tormentor_3',
    'skin_uron_2',
    'skin_wardkeeper_3',
    'skin_warflame_4',
    'skin_wolvie_3',
  ],
  'themed-crayon': [
    'skin_albus_3',
    'skin_beetle_3',
    'skin_bigbrainbilly_3',
    'skin_brunni_5',
    'skin_cassen_2',
    'skin_chipwick_4',
    'skin_chosenfiend_3',
    'skin_cindy_1',
    'skin_darah_3',
    'skin_deepdelve_2',
    'skin_flash_2',
    'skin_gambler_2',
    'skin_gorr_2',
    'skin_gorun_2',
    'skin_hermithank_3',
    'skin_indy_2',
    'skin_juggler_1',
    'skin_jumbo_2',
    'skin_karwind_3',
    'skin_kindness_1',
    'skin_kobe_2',
    'skin_lastlight_5',
    'skin_magician_1',
    'skin_merrin_4',
    'skin_midas_6',
    'skin_mimic_1',
    'skin_orivax_4',
    'skin_packstrider_2',
    'skin_pouchpincher_4',
    'skin_priestess_4',
    'skin_radrachel_2',
    'skin_rayse_4',
    'skin_runemaster_2',
    'skin_spellsword_4',
    'skin_transcendence_4',
    'skin_underdweller_1',
    'skin_warflame_3',
    'skin_wolvie_2',
    'skin_xerox_2',
    'skin_zyff_2',
  ],
  'themed-sports': [
    'attack_baseball',
    'attack_basketball',
    'attack_pong',
    'attack_soccer',
    'attack_wrestle',
    'skin_agent_4',
    'skin_albus_1',
    'skin_alchemist_8',
    'skin_armadiyo_2',
    'skin_bladethrower_3',
    'skin_blazer_3',
    'skin_brewer_2',
    'skin_brood_4',
    'skin_chronicler_3',
    'skin_cinderchef_1',
    'skin_darah_1',
    'skin_deepvein_4',
    'skin_edward_3',
    'skin_embermouth_5',
    'skin_gemstorm_5',
    'skin_grimoire_4',
    'skin_grobbus_5',
    'skin_ironlung_2',
    'skin_jeweler_3',
    'skin_joker_5',
    'skin_jumbo_3',
    'skin_knocked_1',
    'skin_leech_3',
    'skin_mammoth_3',
    'skin_manasaber_5',
    'skin_midas_2',
    'skin_mirrorwing_5',
    'skin_nimbus_6',
    'skin_orin_5',
    'skin_orivax_8',
    'skin_paragon_1',
    'skin_pouchpincher_8',
    'skin_riverdrake_2',
    'skin_runemaster_5',
    'skin_salvatore_3',
    'skin_seaurchin_4',
    'skin_spots_5',
    'skin_standardbearer_3',
    'skin_striker_6',
    'skin_sylus_1',
    'skin_sylus_2',
    'skin_wayfinder_1',
  ],
  'themed-stained-glass': [
    'frame_stained_glass',
    'plate_stained_glass',
    'skin_albus_4',
    'skin_alchemist_9',
    'skin_armadiyo_3',
    'skin_assembler_2',
    'skin_beggy_5',
    'skin_bigbrainbilly_5',
    'skin_blazingkeeper_5',
    'skin_broodfire_4',
    'skin_brunni_2',
    'skin_buddy_6',
    'skin_cassen_3',
    'skin_cindara_2',
    'skin_cinderchef_4',
    'skin_conductor_4',
    'skin_crownvein_3',
    'skin_darah_6',
    'skin_deepdelve_5',
    'skin_deepvein_5',
    'skin_discodan_4',
    'skin_drakko_3',
    'skin_elderhorn_7',
    'skin_felspikes_4',
    'skin_florida_3',
    'skin_foreman_5',
    'skin_frank_6',
    'skin_gangplank_5',
    'skin_gildmaster_4',
    'skin_gorr_4',
    'skin_gourmand_4',
    'skin_grobbus_6',
    'skin_hermithank_6',
    'skin_hydraskus_3',
    'skin_impoverseer_4',
    'skin_jenkins_4',
    'skin_kennel_4',
    'skin_kindness_3',
    'skin_lastlight_3',
    'skin_leech_4',
    'skin_merrin_6',
    'skin_midas_8',
    'skin_nadja_5',
    'skin_orivax_9',
    'skin_packstrider_5',
    'skin_pimm_6',
    'skin_pouchpincher_9',
    'skin_priestess_7',
    'skin_rayse_6',
    'skin_risen_5',
    'skin_roomworks_3',
    'skin_rossler_3',
    'skin_runemaster_6',
    'skin_scalechanter_5',
    'skin_seaurchin_5',
    'skin_sharpshooter_3',
    'skin_stormchaser_4',
    'skin_sunmane_2',
    'skin_tapkeeper_4',
    'skin_tauntbreaker_3',
    'skin_underdweller_3',
    'skin_warflame_6',
    'skin_xerox_5',
    'skin_zyff_3',
  ],
  'themed-scifi': [
    'skin_alchemist_10',
    'skin_anvilshade_3',
    'skin_arenaheckler_4',
    'skin_armadiyo_4',
    'skin_assembler_3',
    'skin_beardsley_3',
    'skin_beggy_6',
    'skin_blazingkeeper_3',
    'skin_buddy_7',
    'skin_coinfire_5',
    'skin_conductor_5',
    'skin_dorrin_4',
    'skin_elderhorn_8',
    'skin_embermouth_6',
    'skin_faultline_3',
    'skin_felspikes_5',
    'skin_flutterdrake_3',
    'skin_gemstorm_6',
    'skin_grevlin_4',
    'skin_hank_4',
    'skin_hungerling_5',
    'skin_ironlung_4',
    'skin_joker_6',
    'skin_leech_5',
    'skin_malphas_7',
    'skin_manasaber_6',
    'skin_mirrorwing_6',
    'skin_mountainbond_3',
    'skin_orivax_10',
    'skin_paragon_2',
    'skin_pimm_7',
    'skin_portsmith_3',
    'skin_pouchpincher_10',
    'skin_scalechanter_6',
    'skin_shrieker_4',
    'skin_solaris_4',
    'skin_thane_4',
    'skin_tort_3',
    'skin_trex_4',
    'skin_tunnelcharger_4',
    'skin_uron_3',
    'skin_warflame_7',
  ],
  'themed-watercolor': [
    'skin_aleus_1',
    'skin_beetle_4',
    'skin_beev_4',
    'skin_blazer_4',
    'skin_bullseye_4',
    'skin_butcher_4',
    'skin_candleconduit_1',
    'skin_chef_3',
    'skin_defender_1',
    'skin_derenor_1',
    'skin_drunkdaniel_3',
    'skin_e3frank_1',
    'skin_faultline_4',
    'skin_grim_3',
    'skin_hawkus_3',
    'skin_humphry_2',
    'skin_kobe_3',
    'skin_n3indy_1',
    'skin_paragon_3',
    'skin_reflektion_1',
    'skin_riverdrake_3',
    'skin_roarcollector_2',
    'skin_shepherd_3',
    'skin_spellkeeper_2',
    'skin_splitpick_1',
    'skin_stewardofspells_3',
    'skin_sunmane_3',
    'skin_veinbreaker_3',
    'skin_velvet_2',
    'skin_voicekeeper_3',
  ],
  'themed-chibi': [
    'skin_agent_5',
    'skin_albus_2',
    'skin_aleus_2',
    'skin_arenaheckler_5',
    'skin_assembler_4',
    'skin_baggerben_1',
    'skin_beardsley_4',
    'skin_bigbrainbilly_6',
    'skin_billings_4',
    'skin_brackus_3',
    'skin_broodfire_5',
    'skin_bullseye_5',
    'skin_butcher_5',
    'skin_cassen_1',
    'skin_chronicler_6',
    'skin_cinderchef_5',
    'skin_conductor_6',
    'skin_deepvein_6',
    'skin_discodan_1',
    'skin_echohorn_6',
    'skin_fatecarver_4',
    'skin_felspikes_6',
    'skin_flash_1',
    'skin_flint_1',
    'skin_frank_4',
    'skin_gambler_1',
    'skin_gasket_5',
    'skin_geode_5',
    'skin_gorr_1',
    'skin_gorun_1',
    'skin_grim_4',
    'skin_hermithank_2',
    'skin_hydraskus_4',
    'skin_impoverseer_5',
    'skin_jumbo_4',
    'skin_karwind_5',
    'skin_lastlight_6',
    'skin_membrance_2',
    'skin_merrin_3',
    'skin_nimbus_7',
    'skin_orivax_11',
    'skin_portsmith_4',
    'skin_rayse_3',
    'skin_reflektion_2',
    'skin_risen_3',
    'skin_rossler_1',
    'skin_salvatore_4',
    'skin_scalefeather_4',
    'skin_sharpshooter_4',
    'skin_soren_3',
    'skin_stewardofspells_4',
    'skin_stormchaser_5',
    'skin_tauntbreaker_4',
    'skin_tormentor_5',
    'skin_trex_5',
    'skin_tunnelcharger_5',
    'skin_veinbreaker_4',
    'skin_warden_2',
    'skin_warflame_8',
    'skin_xerox_1',
  ],
  'themed-32bit': [
    'skin_bigbrainbilly_7',
    'skin_boulderdash_4',
    'skin_brackus_5',
    'skin_brood_5',
    'skin_bullseye_6',
    'skin_cassen_4',
    'skin_crownvein_4',
    'skin_darah_7',
    'skin_dorrin_5',
    'skin_flutterdrake_4',
    'skin_gemheart_4',
    'skin_gemline_4',
    'skin_hermithank_7',
    'skin_hunch_4',
    'skin_hungerling_6',
    'skin_impoverseer_6',
    'skin_indy_5',
    'skin_lastlight_7',
    'skin_membrance_4',
    'skin_merrin_7',
    'skin_nadja_6',
    'skin_nimbus_8',
    'skin_quillen_3',
    'skin_repete_2',
    'skin_risen_6',
    'skin_roarcollector_3',
    'skin_seaurchin_6',
    'skin_spots_6',
    'skin_sylus_5',
    'skin_tauntbreaker_5',
    'skin_todd_4',
    'skin_underdweller_4',
    'skin_voicekeeper_4',
    'skin_wolvie_5',
  ],
  // Owner 2026-12-22: the first style pack with a portrait frame and card plates of its own set in it.
  'themed-holiday': [
    'frame_winter_wreath',
    'plate_gingerbread',
    'plate_yule_garland',
    'skin_alchemist_11',
    'skin_armadiyo_5',
    'skin_backdraft_1',
    'skin_beergutbud_1',
    'skin_beetle_5',
    'skin_beggy_7',
    'skin_brackus_6',
    'skin_cassen_5',
    'skin_championinu_1',
    'skin_cia_4',
    'skin_cindy_2',
    'skin_coinfire_6',
    'skin_conductor_7',
    'skin_deepdelve_6',
    'skin_deepvein_7',
    'skin_drakko_4',
    'skin_edward_4',
    'skin_feastmaster_1',
    'skin_felspikes_7',
    'skin_flint_4',
    'skin_frank_7',
    'skin_gambler_5',
    'skin_gemheart_5',
    'skin_gemline_5',
    'skin_gildmaster_5',
    'skin_gorr_5',
    'skin_gorun_4',
    'skin_grim_5',
    'skin_hermithank_8',
    'skin_hungerling_7',
    'skin_hydraskus_5',
    'skin_jeweler_4',
    'skin_jumbo_5',
    'skin_kindness_4',
    'skin_magician_2',
    'skin_malphas_8',
    'skin_membrance_5',
    'skin_mimic_3',
    'skin_mountainbond_6',
    'skin_myra_2',
    'skin_nadja_7',
    'skin_oona_4',
    'skin_packmother_1',
    'skin_pitwarden_1',
    'skin_porkbelly_1',
    'skin_pouchpincher_11',
    'skin_pourman_1',
    'skin_recruiter_1',
    'skin_repete_3',
    'skin_rookieminer_1',
    'skin_rossler_4',
    'skin_sculptor_1',
    'skin_silverback_1',
    'skin_stewardofspells_5',
    'skin_sunmane_4',
    'skin_timecapsule_1',
    'skin_towncrier_1',
    'skin_velvet_3',
    'skin_wayfinder_5',
    'skin_whitebeltwalter_1',
  ],
});

/** Item id -> the style packs it belongs to, from `PACK_STYLE_MEMBERS` (above), in STYLE_PACK_IDS order. */
const PACK_STYLES_OF: ReadonlyMap<string, readonly string[]> = ((): Map<string, string[]> => {
  const m = new Map<string, string[]>();
  for (const [style, ids] of Object.entries(PACK_STYLE_MEMBERS)) for (const id of ids) m.set(id, [...(m.get(id) ?? []), style]);
  return m;
})();
/** Folds the collections and the style-pack membership into the item defs (both are tables keyed by id). */
const withCollections = (items: CosmeticDef[]): CosmeticDef[] =>
  items.map((c) => {
    const styles = PACK_STYLES_OF.get(c.id);
    const withColl = COLLECTION_OF.has(c.id) ? { ...c, collection: COLLECTION_OF.get(c.id)! } : c;
    return styles ? { ...withColl, packStyles: Object.freeze([...styles]) } : withColl;
  });

/**
 * THE LAUNCH CATALOG. Owner 2026-09-27: "let's just do 15 titles to start." 7 Common, 5 Rare, 2 Epic,
 * 1 Legendary. Names are placeholders for the owner to rename (ids stay).
 */
export const COSMETICS: readonly CosmeticDef[] = Object.freeze(withCollections([
  { id: ALPHA_TESTER_TITLE_ID, category: 'title', name: 'Alpha Tester', rarity: 'rare', acquisition: { type: 'level_milestone', level: 2 }, assets: {}, active: true },
  title('title_wanderer', 'Wanderer', 'common'),
  title('title_rune_reader', 'Rune Reader', 'common'),
  title('title_coin_counter', 'Coin Counter', 'common'),
  title('title_lantern_bearer', 'Lantern Bearer', 'common'),
  title('title_hearthkeeper', 'Hearthkeeper', 'common'),
  title('title_warband_captain', 'Warband Captain', 'common'),
  title('title_board_builder', 'Board Builder', 'common'),
  title('title_stormcaller', 'Stormcaller', 'rare'),
  title('title_star_chaser', 'Star Chaser', 'rare'),
  title('title_grave_whisperer', 'Grave Whisperer', 'rare'),
  title('title_ironbeard', 'Ironbeard', 'rare'),
  title('title_spiritbound', 'Spiritbound', 'rare'),
  title('title_kingbreaker', 'Kingbreaker', 'epic'),
  title('title_voice_of_the_deep', 'Voice of the Deep', 'epic'),
  title('title_the_unbroken', 'The Unbroken', 'legendary'),
  // Titles batch 2 (owner 2026-11-11: "Add the following Ancient title: Banana. add the following legendary titles:
  // Beastmaster, Dwarven Warlord, Leader of the Pack, Doom, Gem-stoned, Dragonborn, Re-Blarted"). Crate drops like the
  // launch fifteen; they reach the server through the catalog sync, not the crates file's seed.
  title('title_banana', 'Banana', 'ancient'),
  title('title_beastmaster', 'Beastmaster', 'legendary'),
  title('title_dwarven_warlord', 'Dwarven Warlord', 'legendary'),
  title('title_leader_of_the_pack', 'Leader of the Pack', 'legendary'),
  title('title_doom', 'Doom', 'legendary'),
  title('title_gem_stoned', 'Gem-stoned', 'legendary'),
  title('title_dragonborn', 'Dragonborn', 'legendary'),
  title('title_re_blarted', 'Re-Blarted', 'legendary'),
  // SKIN RARITY COMES FROM THE ART FOLDER (owner 2026-10-01: "i also put all these skins into rarity folders which is
  // how i'll do it from now on"). Each master sits in C:/Game Assets/Ascent Art/Skins/<Minion|Hero> Skins/<Rarity>/,
  // and that folder is the rarity; a suffix in the filename ("SkinRare") is stale and ignored. skinRarityFolders.test.ts
  // checks every entry against the folder when the art is on disk. The per-batch rarity notes below are history.
  // SKINS (owner 2026-09-28: "let's use these 2 black belt brian skins as our first 2 skin concepts" and "these 2
  // hero skins as our first 2 hero skin concepts"). Names and rarities are placeholders for the owner to rename.
  // Owner 2026-09-28 renamed the masters by rarity (Skin1 -> SkinRare, Skin2 -> SkinEpic; same art) and added a
  // Legendary: "i added a legendary black belt brian skin and renaemd skins to match their rarity". The name is a
  // placeholder for the owner to rename.
  skin('skin_blackbelt_1', 'minion_skin', 'Sheriff Brian', 'common', 'blackbelt', 'BlackBeltBrianSkinRare.png'),
  skin('skin_blackbelt_2', 'minion_skin', 'Glitch Brian', 'epic', 'blackbelt', 'BlackBeltBrianSkinEpic.png'),
  skin('skin_blackbelt_3', 'minion_skin', 'Grandmaster Brian', 'legendary', 'blackbelt', 'BlackBeltBrianSkinLegendary.png'),
  // Owner 2026-09-28: "put the bellringer voss skin in too". Epic per the owner's filename; the name is a placeholder.
  skin('skin_bellringer_1', 'minion_skin', 'Clocktower Voss', 'epic', 'n2_bellringer', 'BellringerVossSkinEpic.png'),
  // Batch 2. Owner 2026-09-28: "i added some skins here: can you wire those up now?" (Skins/Minion Skins). Rarity per
  // the owner's filenames; every name is a placeholder for the owner to rename (the ids stay). Drakko is the MINION
  // (card id drummer), not the hero. The Steward of Spells master is named "SpellSteward".
  skin('skin_blackbelt_4', 'minion_skin', 'Sketchbook Brian', 'rare', 'blackbelt', 'BlackBeltBrianCommonSkin.png'),
  skin('skin_drummer_1', 'minion_skin', 'Rock Star Drakko', 'epic', 'drummer', 'DrakkoSkinRare.png'),
  skin('skin_drummer_2', 'minion_skin', 'Crowd Surf Drakko', 'rare', 'drummer', 'DrakkoSkinEpic.png'),
  skin('skin_drummer_3', 'minion_skin', 'Cashier Drakko', 'legendary', 'drummer', 'DrakkoSkinEpic2.png'),
  skin('skin_jenkins_1', 'minion_skin', 'Joyride Jensen & Fi', 'common', 'jenkins', 'JensenAndFiSkinRare.png'),
  skin('skin_joker_1', 'minion_skin', 'Lounge Act Joker', 'rare', 'joker', 'MysteriousJokerSkinRare.png'),
  skin('skin_nimbus_1', 'minion_skin', 'Storm Front Nimbus', 'rare', 'nimbus', 'NimbusSkinRare.png'),
  skin('skin_paragon_1', 'minion_skin', 'Superfan Paragon', 'rare', 'n2_paragon', 'ParagonSkinRare.png'),
  skin('skin_stewardofspells_1', 'minion_skin', 'Potion Stand Steward', 'common', 'stewardofspells', 'SpellStewardSkinEpic.png'),
  skin('skin_sylus_1', 'minion_skin', 'Slam Dunk Sylus', 'epic', 'sylus', 'SylusSkinRare.png'),
  // ANCIENT (owner 2026-10-02 moved this one from Legendary to the new Ancient rarity; owned copies stay owned).
  skin('skin_sylus_2', 'minion_skin', 'Tee Time Sylus', 'ancient', 'sylus', 'SylusSkinLegendary.png'),
  skin('skin_venom_1', 'minion_skin', 'Candy Cane Venom', 'legendary', 'venom', 'VenomSkinEpic.png'),
  skin('skin_zyff_1', 'minion_skin', 'Double Agent Zyff', 'common', 'zyff', 'ZyffSkinRare.png'),
  // Batch 3. Owner 2026-09-29: "added a few more hero and minion skins - i want to name them appropriately and then
  // decide rarities". Rarities are the owner's; names are matched to the art. King Oona is the Set 2 card (b2_oona).
  skin('skin_oona_1', 'minion_skin', 'Rooks Oona', 'epic', 'b2_oona', 'RooksOona.png'),
  skin('skin_sylus_3', 'minion_skin', 'Stencil Sylus', 'rare', 'sylus', 'StencilSylus.png'),
  skin('skin_seaurchin_1', 'minion_skin', 'Mace Urchin', 'epic', 'seaurchin', 'MaceUrchin.png'),
  skin('skin_buddy_1', 'minion_skin', 'Magician Buddy Buddy', 'legendary', 'buddy', 'MagicianBuddyBuddyEpic.png'),
  // Batch 4. Owner 2026-09-30: "can you wire all the new skins that i added to the folder". Rarity from the filename
  // suffix; the two minion masters with none (Prophet Pimm, Sketch Drakko) took the owner's random draw between Common
  // and Epic. Names come from the filenames; the "<Character>Skin<Rarity>" masters were named from the art. Scalefeather
  // is the card d2_chronicler (d2_scalefeather is Mushy); Lavish Date is Cheap Date (k_pouchpincher); Edward is Edward
  // Keg-hands; Orin is Oathshield Orin. Chimerus (the Dragon quest reward) and Baal (forged by the Rune of Baal) are
  // token-flagged because the Shop never offers them, but they are real minions a player puts on the board.
  skin('skin_arnold_1', 'minion_skin', 'Beefy Arnold', 'common', 'dw_arnold', 'BeefyArnoldCommon.png'),
  skin('skin_recaller_1', 'minion_skin', 'Blown Glass Recaller', 'rare', 'd2_recaller', 'BlownGlassRecallerEpic.png'),
  skin('skin_recaller_2', 'minion_skin', 'Magma Recaller', 'epic', 'd2_recaller', 'MagmaRecallerRare.png'),
  skin('skin_recaller_3', 'minion_skin', 'Starform Recaller', 'common', 'd2_recaller', 'StarformRecallerRare.png'),
  skin('skin_pimm_1', 'minion_skin', 'Bouncer Pimm', 'common', 'dw_pimm', 'BouncerPimmRare.png'),
  skin('skin_pimm_2', 'minion_skin', 'Prophet Pimm', 'legendary', 'dw_pimm', 'ProphetPimm.png'),
  skin('skin_chimerus_1', 'minion_skin', 'Crimson Chimerus', 'rare', 'chimerus', 'ChimerusSkinRare.png'),
  skin('skin_chronicler_1', 'minion_skin', 'Chrome Scalefeather', 'legendary', 'd2_chronicler', 'ChromeScalefeatherRare.png'),
  skin('skin_chronicler_2', 'minion_skin', 'Mecha Scalefeather', 'common', 'd2_chronicler', 'MechaScalefeatherEpic.png'),
  // ANCIENT (owner 2026-10-02 moved this one from Legendary to the new Ancient rarity; owned copies stay owned).
  skin('skin_edward_1', 'minion_skin', 'Edward Colada Hands', 'ancient', 'dw_edward', 'EdwardColadaHandsLegendary.png'),
  skin('skin_baal_1', 'minion_skin', 'Epic Baal', 'rare', 'dw_baal', 'EpicBaalRare.png'),
  skin('skin_pouchpincher_1', 'minion_skin', 'Lavish Date', 'common', 'k_pouchpincher', 'LavishDateEpic.png'),
  skin('skin_buddy_2', 'minion_skin', 'Portal Buddy', 'legendary', 'buddy', 'PortalBuddyLegendary.png'),
  skin('skin_buddy_3', 'minion_skin', 'Sketch Buddy', 'epic', 'buddy', 'SketchBuddyLegendary.png'),
  skin('skin_drummer_4', 'minion_skin', 'Sketch Drakko', 'epic', 'drummer', 'SketchDrakko.png'),
  skin('skin_orin_1', 'minion_skin', 'Thor Orin', 'epic', 'dw_orin', 'ThorOrinEpic.png'),
  // Batch 5. Owner 2026-09-30: "i added more skins". Names come from the filenames; three over the 20-character cap
  // were shortened (Lightblade Sword, Soul Surf Wayfinder, Hexhunter Wardkeeper). Rarities are the owner's random draw
  // between Common and Epic. Spellsword is Coppercoat Spellsword (n2_spellsword), Butcher is Contract Butcher
  // (dm_butcher), Chorusdrake is Chorus Drake (d2_chorus), Scalefeather is d2_chronicler.
  skin('skin_nimbus_2', 'minion_skin', 'Cotton Candy Nimbus', 'legendary', 'nimbus', 'CottonCandyNimbus.png'),
  skin('skin_nimbus_3', 'minion_skin', 'Dark Nimbus', 'epic', 'nimbus', 'DarkNimbus.jpg'),
  skin('skin_nimbus_4', 'minion_skin', 'Smog Nimbus', 'rare', 'nimbus', 'SmogNimbus.png'),
  skin('skin_spellsword_1', 'minion_skin', 'Lightblade Sword', 'rare', 'n2_spellsword', 'LightbladeSpellsword.png'),
  skin('skin_chronicler_3', 'minion_skin', 'Mascot Scalefeather', 'rare', 'd2_chronicler', 'MascotScalefeather.png'),
  skin('skin_joker_2', 'minion_skin', 'Mime Joker', 'rare', 'joker', 'MimeJoker.png'),
  skin('skin_butcher_1', 'minion_skin', 'Pastry Chef Butcher', 'epic', 'dm_butcher', 'PastryChefButcher.png'),
  skin('skin_chorus_1', 'minion_skin', 'Quartet Chorusdrake', 'rare', 'd2_chorus', 'QuartetChorusdrake.jpg'),
  skin('skin_wayfinder_1', 'minion_skin', 'Soul Surf Wayfinder', 'common', 'wayfinder', 'SoulSurferWayfinder.png'),
  skin('skin_seaurchin_2', 'minion_skin', 'Star Urchin', 'rare', 'seaurchin', 'StarUrchin.png'),
  skin('skin_wardkeeper_1', 'minion_skin', 'Hexhunter Wardkeeper', 'common', 'dw_wardkeeper', 'WitchHunterWardkeeper.png'),
  // Batch 6. Owner 2026-10-01: "i added a bunch of art/portrait arts etc, can you make sure all get added". Rarity is
  // the folder each master sits in. Names come from the filenames; two over the 20-character cap were shortened
  // (Amber/Static Deepvein, Sea Dragon Wayfinder). Deepvein Tender is k_deepvein. The three "Commander" masters are
  // Commander Warpath (d2_blazingkeeper): CyberneticWarpath names it, and Frost/Nature Commander are recolours of
  // Warpath's own art (the winged dragon with the sun staff), not Commander Impala (the Set 1 imp).
  skin('skin_deepvein_1', 'minion_skin', 'Amber Deepvein', 'common', 'k_deepvein', 'AmberDeepveinTender.png'),
  skin('skin_deepvein_2', 'minion_skin', 'Static Deepvein', 'common', 'k_deepvein', 'StaticDeepveinTender.png'),
  skin('skin_wardkeeper_2', 'minion_skin', 'Frost Wardkeeper', 'common', 'dw_wardkeeper', 'FrostWardkeeper.png'),
  skin('skin_wayfinder_2', 'minion_skin', 'Infernal Wayfinder', 'common', 'wayfinder', 'InfernalWayfinder.png'),
  skin('skin_wayfinder_3', 'minion_skin', 'Sea Dragon Wayfinder', 'rare', 'wayfinder', 'WaterdragonWayfinder.png'),
  skin('skin_spellsword_2', 'minion_skin', 'Timeworn Spellsword', 'rare', 'n2_spellsword', 'TimewornSpellsword.png'),
  skin('skin_blazingkeeper_1', 'minion_skin', 'Frost Commander', 'rare', 'd2_blazingkeeper', 'FrostCommander.png'),
  skin('skin_blazingkeeper_2', 'minion_skin', 'Nature Commander', 'epic', 'd2_blazingkeeper', 'NatureCommander.png'),
  skin('skin_blazingkeeper_3', 'minion_skin', 'Cybernetic Warpath', 'legendary', 'd2_blazingkeeper', 'CyberneticWarpath.png'),
  skin('skin_albus_1', 'hero_skin', 'Surf Day Albus', 'epic', 'albus', 'Albus1.png'),
  skin('skin_warden_1', 'hero_skin', 'Bath Day Warden', 'epic', 'warden', 'Warden1.png'),
  skin('skin_frank_1', 'hero_skin', 'Armourer Frank', 'common', 'frank', 'ArmourerFrank.png'),
  // Batch 4 hero skins (owner 2026-09-30). Ayse is the hero cia, Braum is bram. The eight masters with no rarity in
  // the name took the owner's random draw between Common and Epic.
  skin('skin_cia_1', 'hero_skin', 'Waitress Ayse', 'common', 'cia', 'AyseSkinCommon.png'),
  skin('skin_cia_2', 'hero_skin', 'Raptor Rider Ayse', 'common', 'cia', 'AyseSkinRare.png'),
  skin('skin_frank_2', 'hero_skin', 'Black Friday Frank', 'epic', 'frank', 'BlackFridayFrank.jpg'),
  skin('skin_frank_3', 'hero_skin', 'Coaster Frank', 'common', 'frank', 'CoasterFrank.png'),
  skin('skin_bram_1', 'hero_skin', 'Treasure Hoard Braum', 'rare', 'bram', 'BraumSkinRare.png'),
  // Skins batch 8 (owner 2026-10-03): the owner moved DarahSkinEpic and HunchSkinRare into Hero Skins/Ancient/; the
  // folder is the rarity, so both are Ancient now (owned copies stay owned, R-PROG-SKINS-11).
  skin('skin_darah_1', 'hero_skin', 'Leg Day Darah', 'ancient', 'darah', 'DarahSkinEpic.png'),
  skin('skin_darah_2', 'hero_skin', 'Rose Vortex Darah', 'rare', 'darah', 'DarahSkinRare.png'),
  skin('skin_emeraldwarden_1', 'hero_skin', 'Birdsong Emerald', 'epic', 'emeraldwarden', 'EmeraldWardenSkinRare.png'),
  skin('skin_hunch_1', 'hero_skin', 'Dance Night Hunch', 'ancient', 'hunch', 'HunchSkinRare.png'),
  skin('skin_keshi_1', 'hero_skin', 'Keshi the Cityguard', 'common', 'keshi', 'KeshiTheCityguard.png'),
  skin('skin_keshi_2', 'hero_skin', 'Pop Star Keshi', 'epic', 'keshi', 'PopStarKeshi.png'),
  skin('skin_soren_1', 'hero_skin', 'King Soren', 'epic', 'soren', 'KingSorenEpic.png'),
  skin('skin_soren_2', 'hero_skin', 'Mastered Soren', 'legendary', 'soren', 'MasteredSoren.png'),
  skin('skin_brackus_1', 'hero_skin', 'Master Brakkus', 'legendary', 'brackus', 'MasterBrakkus.png'),
  skin('skin_brackus_2', 'hero_skin', 'Young Brakkus', 'common', 'brackus', 'YoungBrakkus.png'),
  skin('skin_robin_1', 'hero_skin', 'Ninja Robin', 'rare', 'robin', 'NinjaRobin.png'),
  // Batch 5 hero skin (owner 2026-09-30: "i added more skins"). Rare by the owner's random draw.
  skin('skin_indy_1', 'hero_skin', 'Influencer Indy', 'epic', 'indy', 'InfluencerIndy.png'),
  // Batch 7 hero skins (owner 2026-10-01: "i added a bunch of art/portrait arts etc, can you make sure all get added").
  // Rarity = the Hero Skins rarity folder. IronGuardian is the Guardian hero (id runeguard, re-activated 2026-10-01).
  skin('skin_merrin_1', 'hero_skin', 'Goth Merrin', 'epic', 'merrin', 'GothMerrin.png'),
  skin('skin_runeguard_1', 'hero_skin', 'Iron Guardian', 'epic', 'runeguard', 'IronGuardian.png'),
  skin('skin_robin_2', 'hero_skin', 'Robin Hood', 'rare', 'robin', 'RobinHood.png'),
  // Skins batch 8 (owner 2026-10-03: "ive also added many skins to the game's collections. can you add those all in").
  // Rarity = the Hero Skins rarity folder. Names come from the filenames. LordOfDeath and LordCallen are Lord of the
  // Risen (id risen): both wear his crown, his purple-and-gold armour and his blue-flame sword (checked against the
  // hero art). Young Tradesman is the Tradesman (id hermithank); Auctioneer Sweeney is the Auctioneer (id myra).
  skin('skin_hermithank_1', 'hero_skin', 'Young Tradesman', 'rare', 'hermithank', 'YoungTradesman.png'),
  skin('skin_quillen_1', 'hero_skin', 'Author Quillen', 'legendary', 'quillen', 'AuthorQuillen.png'),
  skin('skin_rayse_1', 'hero_skin', 'Goth Rayse', 'legendary', 'rayse', 'GothRayse.png'),
  skin('skin_risen_1', 'hero_skin', 'Lord of Death', 'legendary', 'risen', 'LordOfDeath.png'),
  skin('skin_midas_1', 'hero_skin', 'Midas and Melon', 'legendary', 'midas', 'Midas and Melon.png'),
  skin('skin_myra_1', 'hero_skin', 'Auctioneer Sweeney', 'ancient', 'myra', 'AuctioneerSweeney.png'),
  skin('skin_nadja_1', 'hero_skin', 'Goth Nadja', 'ancient', 'nadja', 'GothNadja.png'),
  skin('skin_risen_2', 'hero_skin', 'Lord Callen', 'ancient', 'risen', 'LordCallen.png'),
  skin('skin_merrin_2', 'hero_skin', 'Merrin Sweeney', 'ancient', 'merrin', 'MerrinSweeney.png'),
  skin('skin_nadja_2', 'hero_skin', 'Nadja Sweeney', 'ancient', 'nadja', 'NadjaSweeney.png'),
  skin('skin_rayse_2', 'hero_skin', 'Rayse Sweeney', 'ancient', 'rayse', 'RayseSweeney.png'),
  // Skins batch 9 (owner 2026-10-07: "yes add the new art to the catalog"). Rarity = the Minion Skins rarity folder
  // (both in Rare/). Names come from the filenames. Both are Chorus Drake (d2_chorus), matched by the art: the same
  // three stacked singing heads, ring of music notes, chest gem and pose as the card's own art, repainted (a sandstone
  // canyon dragon; a storm-blue lightning dragon). Chorus Drake's third and fourth skins after Quartet Chorusdrake.
  skin('skin_chorus_2', 'minion_skin', 'Canyon Drake', 'rare', 'd2_chorus', 'Canyon Drake.png'),
  skin('skin_chorus_3', 'minion_skin', 'Thunderchorus Drake', 'rare', 'd2_chorus', 'Thunderchorus Drake.png'),
  // Owner balance batch 2026-10-10: Fatecarver's Choose One is gone, so its second-branch ALT ART ("keep as a skin") became
  // a Fatecarver skin. The art was already in the repo (`art/minions/n2_fatecarver2.webp`, moved to `art/skins/`); the
  // master is the alt in the Set 2 Neutral folder, NOT a Skins rarity folder, so the rarity is a builder's pick (Rare)
  // for the owner to confirm, and the name is a placeholder for the owner to rename (the id stays).
  skin('skin_fatecarver_1', 'minion_skin', 'Astral Fatecarver', 'rare', 'n2_fatecarver', 'FatecarverAlt.png'),
  // Skins batch 10 (owner 2026-10-21: "i added various skins/collections items. can you find them and wire them up?").
  // Rarity = the Hero / Minion Skins rarity folder each master sits in (R-PROG-SKINS-11); names are the filenames,
  // humanized. Targets matched by the art and the name: Mac and Melon Midas (Midas with a cat and a dog on a couch) is
  // NEW art, not a re-export of Midas and Melon (lawnmower). Mushy is the card id d2_scalefeather. The master
  // GoldenKennelmaster.png ships as "Gilded Kennelmaster": item names may not use "Golden" (the ranked medal / golden
  // card word, see the player-text test), so the name is a placeholder for the owner to rename (the id stays).
  skin('skin_midas_2', 'hero_skin', 'Golf Midas', 'rare', 'midas', 'GolfMidas.png'),
  skin('skin_midas_3', 'hero_skin', 'Morning Midas', 'rare', 'midas', 'MorningMidas.png'),
  skin('skin_midas_4', 'hero_skin', 'Amputee Midas', 'epic', 'midas', 'AmputeeMidas.png'),
  skin('skin_midas_5', 'hero_skin', 'Mac and Melon Midas', 'epic', 'midas', 'MacandMelonMidas.png'),
  skin('skin_runesmith_1', 'hero_skin', 'Birthday Runesmith', 'epic', 'runesmith', 'BirthdayRunesmith.png'),
  skin('skin_robin_3', 'hero_skin', 'Gambling Robin', 'epic', 'robin', 'GamblingRobin.png'),
  skin('skin_membrance_1', 'hero_skin', 'Memory Membrance', 'epic', 'membrance', 'MemoryMembrance.png'),
  skin('skin_anvilshade_1', 'minion_skin', 'Anvilshade', 'rare', 'dw_anvilshade', 'Anvilshade.png'),
  skin('skin_bellringer_2', 'minion_skin', 'Liberty Voss', 'rare', 'n2_bellringer', 'LibertyVoss.png'),
  skin('skin_radrachel_1', 'minion_skin', 'Metal Rachel', 'rare', 'dm_radrachel', 'MetalRachel.png'),
  skin('skin_scalefeather_1', 'minion_skin', 'Mushy River', 'rare', 'd2_scalefeather', 'MushyPee.png'),
  skin('skin_scalefeather_2', 'minion_skin', 'Cosmic Mushy', 'epic', 'd2_scalefeather', 'CosmicMushy.png'),
  skin('skin_kennel_1', 'minion_skin', 'Gilded Kennelmaster', 'epic', 'kennel', 'GoldenKennelmaster.png'),
  skin('skin_jenkins_2', 'minion_skin', 'Jensen & Fi Sky', 'epic', 'jenkins', 'JensenFiSky.png'),
  // Skins batch 11 (owner 2026-10-26: "i just added a ton of new images to the art folder ... IMPORT them into
  // collections"). Twenty-two minion skins, nearly all Set 2 Beasts: a toy-plushie line and element / fun spins.
  // Rarity = the Minion Skins rarity folder each master sits in (R-PROG-SKINS-11); names are the filenames, humanized,
  // with the spelling tidied (Plushy -> Plushie for one line, Dawnclaww -> Dawnclaw, Viscious -> Vicious after the
  // card, Snowwyhorn -> Snowyhorn). Targets matched by the art: Frostclaw, Stoneclaw and Pinata Claw are Dawnclaw;
  // Stormhorn and Snowyhorn are Echohorn; Plushie Panther is Void Panther (manasaber); Plushie Wooly is Wooly
  // (b2_mammoth); Plushie Vicious is Vicious (b2_florida); Voidworks and Cyborg Roomworks are Roomworks.
  skin('skin_hawkus_1', 'minion_skin', 'Plushie Hawkus', 'common', 'b2_hawkus', 'Plushie Hawkus.png'),
  skin('skin_oona_2', 'minion_skin', 'Plushie Oona', 'common', 'b2_oona', 'Plushie Oona.png'),
  skin('skin_manasaber_1', 'minion_skin', 'Plushie Panther', 'common', 'manasaber', 'Plushie Panther.png'),
  skin('skin_tort_1', 'minion_skin', 'Plushie Tort', 'common', 'b2_tort', 'Plushie Tort.png'),
  skin('skin_roomworks_1', 'minion_skin', 'Cyborg Roomworks', 'rare', 'd2_roomworks', 'Cyborg Roomworks.png'),
  skin('skin_roomworks_2', 'minion_skin', 'Voidworks', 'rare', 'd2_roomworks', 'Voidworks.png'),
  skin('skin_dawnclaw_1', 'minion_skin', 'Frostclaw', 'rare', 'b2_dawnclaw', 'Frostclaw.png'),
  skin('skin_dawnclaw_2', 'minion_skin', 'Stoneclaw', 'rare', 'b2_dawnclaw', 'Stoneclaw.png'),
  skin('skin_trex_1', 'minion_skin', 'Plushie T-Rex', 'rare', 'b2_trex', 'Plushie T-Rex.png'),
  skin('skin_florida_1', 'minion_skin', 'Plushie Vicious', 'rare', 'b2_florida', 'Plushie Viscious.png'),
  skin('skin_mammoth_1', 'minion_skin', 'Plushie Wooly', 'rare', 'b2_mammoth', 'Plushie Wooly.png'),
  skin('skin_spots_1', 'minion_skin', 'Solar Spots', 'rare', 'b2_spots', 'Solar Spots.png'),
  skin('skin_echohorn_1', 'minion_skin', 'Stormhorn', 'rare', 'b2_echohorn', 'Stormhorn.png'),
  skin('skin_dawnclaw_3', 'minion_skin', 'Pinata Claw', 'epic', 'b2_dawnclaw', 'PinataClaw.png'),
  skin('skin_dawnclaw_4', 'minion_skin', 'Plushie Dawnclaw', 'epic', 'b2_dawnclaw', 'Plushie Dawnclaww.png'),
  skin('skin_echohorn_2', 'minion_skin', 'Plushie Echohorn', 'epic', 'b2_echohorn', 'Plushie Echohorn.png'),
  skin('skin_echohorn_3', 'minion_skin', 'Snowyhorn', 'epic', 'b2_echohorn', 'Snowwyhorn.png'),
  skin('skin_solaris_1', 'minion_skin', 'Plushie Solaris', 'epic', 'b2_solaris', 'Plushy Solaris.png'),
  skin('skin_beetle_1', 'minion_skin', 'Plushie Beetle', 'legendary', 'beetle', 'Plushie Beetle.png'),
  skin('skin_elderhorn_1', 'minion_skin', 'Plushie Elderhorn', 'legendary', 'b2_elderhorn', 'Plushie Elderhorn.png'),
  skin('skin_grim_1', 'minion_skin', 'Plushie Grim', 'legendary', 'grim', 'Plushie Grim.png'),
  skin('skin_spots_2', 'minion_skin', 'Plushie Spots', 'legendary', 'b2_spots', 'Plushy Spots.png'),
  // Skins batch 12 (owner 2026-10-27: "i just added new cosmetic plushie versions of all of those remaining beasts").
  // Nine more Plushies, finishing the Set 2 Beast line except Armadiyo (no master yet). Rarity = the folder.
  skin('skin_beardsley_1', 'minion_skin', 'Plushie Beardsley', 'common', 'b2_beardsley', 'Plushie Beardsley.png'),
  skin('skin_beev_1', 'minion_skin', 'Plushie Beev', 'common', 'b2_beev', 'Plushie Beev.png'),
  skin('skin_sunmane_1', 'minion_skin', 'Plushie Sunmane', 'common', 'b2_sunmane', 'Plushie Sunmane.png'),
  skin('skin_bullseye_1', 'minion_skin', 'Plushie Bullseye', 'rare', 'b2_bullseye', 'Plushie Bullseye.png'),
  skin('skin_packstrider_1', 'minion_skin', 'Plushie Packstrider', 'rare', 'b2_packstrider', 'Plushie Packstrider.png'),
  skin('skin_wolvie_1', 'minion_skin', 'Plushie Wolvie', 'rare', 'b2_wolvie', 'Plushie Wolvie.png'),
  skin('skin_kennel_2', 'minion_skin', 'Plushie Kennelmaster', 'epic', 'kennel', 'Plushie Kennelmaster.png'),
  skin('skin_raven_1', 'minion_skin', 'Plushie Raven', 'legendary', 'b2_raven', 'Plushie Raven.png'),
  skin('skin_seaurchin_3', 'minion_skin', 'Plushie Sea Urchin', 'legendary', 'seaurchin', 'Plushie Sea Urchin.png'),
  // Skins batch 13 (owner 2026-10-27: "ive added a lot of new skins to the collection via the folder"). Twenty-nine skins
  // for the most-bought cards that had none, plus Plushie Armadiyo (the 24th Set 2 Plushie Beast). Rarity = the folder.
  // Names are the filenames with Gaurdian / Sharpsooter tidied. Renamed for the catalog's name rules: Gold Rush Prospector ->
  // Frontier Prospector (no medal words), Stained Glass Lastlight -> Cathedral Lastlight and Low Poly Flutterbutter -> Poly
  // Flutterbutter (20 characters max), and 'Lego Tapkeeper.png' ships as Brick Tapkeeper (a brand name).
  skin('skin_chipwick_1', 'minion_skin', 'Frontier Prospector', 'common', 'k_chipwick', 'Gold Rush Prospector.png'),
  skin('skin_chipwick_2', 'minion_skin', 'Star Prospector', 'common', 'k_chipwick', 'Star Prospector.png'),
  skin('skin_lastlight_1', 'minion_skin', 'Anime Lastlight', 'common', 'n2_lastlight', 'Anime Lastlight.png'),
  skin('skin_chronos_1', 'minion_skin', 'Cuckoo Chronos', 'common', 'chronos', 'Cuckoo Chronos.png'),
  skin('skin_tapkeeper_1', 'minion_skin', 'Tiki Tapkeeper', 'common', 'dw_tapkeeper', 'Tiki Tapkeeper.png'),
  skin('skin_tormentor_1', 'minion_skin', 'Puppet Tormentor', 'common', 'dm_tormentor', 'Puppet Tormentor.png'),
  skin('skin_gourmand_1', 'minion_skin', 'Jello Blart', 'common', 'dm_gourmand', 'Jello Blart.png'),
  skin('skin_chipwick_3', 'minion_skin', 'Blocky Prospector', 'rare', 'k_chipwick', 'Blocky Prospector.png'),
  skin('skin_armadiyo_1', 'minion_skin', 'Plushie Armadiyo', 'rare', 'b2_armadiyo', 'Plushie Armadiyo.png'),
  skin('skin_blazer_1', 'minion_skin', 'Low Poly Blazer', 'rare', 'k_blazer', 'Low Poly Blazer.png'),
  skin('skin_grimoire_1', 'minion_skin', 'Low Poly Grimoire', 'rare', 'd2_grimoire', 'Low Poly Grimoire.png'),
  skin('skin_lastlight_2', 'minion_skin', 'Low Poly Lastlight', 'rare', 'n2_lastlight', 'Low Poly Lastlight.png'),
  skin('skin_geode_1', 'minion_skin', 'Glass Guardian', 'rare', 'k_geode', 'Glass Gaurdian.png'),
  skin('skin_tormentor_2', 'minion_skin', 'Shadow Tormentor', 'rare', 'dm_tormentor', 'Shadow Tormentor.png'),
  skin('skin_gourmand_2', 'minion_skin', 'Mall Bob', 'rare', 'dm_gourmand', 'Mall Bob.png'),
  skin('skin_lastlight_3', 'minion_skin', 'Cathedral Lastlight', 'epic', 'n2_lastlight', 'Stained Glass Lastlight.png'),
  skin('skin_flutterdrake_1', 'minion_skin', 'Poly Flutterbutter', 'epic', 'd2_flutterdrake', 'Low Poly Flutterbutter.png'),
  skin('skin_hank_1', 'minion_skin', 'Blox Hank', 'epic', 'dm_hank', 'Blox Hank.png'),
  skin('skin_sharpshooter_1', 'minion_skin', 'Ghillie Sharpshooter', 'epic', 'dw_sharpshooter', 'Ghillie Sharpsooter.png'),
  skin('skin_chronos_2', 'minion_skin', 'Low Poly Chronos', 'epic', 'chronos', 'Low Poly Chronos.png'),
  skin('skin_veinbreaker_1', 'minion_skin', 'Clay Cave Cutter', 'epic', 'k_veinbreaker', 'Clay Cave Cutter.png'),
  skin('skin_jeweler_1', 'minion_skin', 'Bedazzled Jewel', 'epic', 'k3_jeweler', 'Bedazzled Jewel.png'),
  skin('skin_spellkeeper_1', 'minion_skin', 'Scribble Warden', 'epic', 'd2_spellkeeper', 'Scribble Warden.png'),
  skin('skin_chronos_3', 'minion_skin', 'Deja Vu Chronos', 'legendary', 'chronos', 'Deja Vu Chronos.png'),
  skin('skin_geode_2', 'minion_skin', 'Pet Rock Guardian', 'legendary', 'k_geode', 'Pet Rock Guardian.png'),
  skin('skin_tapkeeper_2', 'minion_skin', 'Scribble Tapkeeper', 'legendary', 'dw_tapkeeper', 'Scribble Tapkeeper.png'),
  skin('skin_gourmand_3', 'minion_skin', 'Scribbled Bob', 'legendary', 'dm_gourmand', 'Scribbled Bob.png'),
  skin('skin_chronos_4', 'minion_skin', 'Blueprint Chronos', 'ancient', 'chronos', 'Blueprint Chronos.png'),
  skin('skin_tapkeeper_3', 'minion_skin', 'Brick Tapkeeper', 'ancient', 'dw_tapkeeper', 'Lego Tapkeeper.png'),
  // Skins batch 14 (owner 2026-11-02: "i added new cosmetics to the minions folder"). Eight skins for Set 2 shop minions
  // that had none, most in the crayon Scribble style of Scribbled Bob. Rarity = the folder. 'Scribble Drunk Daniel.png'
  // ships as Scribble Daniel (20 characters max); 'Serverchef.png' is the tennis Cinderchef.
  skin('skin_kobabyboldies_1', 'minion_skin', 'Scribble Kobebes', 'common', 'k_kobabyboldies', 'Scribble Kobebes.png'),
  skin('skin_kobabyboldies_2', 'minion_skin', 'Treasure Kobebes', 'rare', 'k_kobabyboldies', 'Treasure Kobebes.png'),
  skin('skin_todd_1', 'minion_skin', 'Gargoyle Todd', 'rare', 'dm_todd', 'Gargoyle Todd.png'),
  skin('skin_velvet_1', 'minion_skin', 'Scribble Big Huggies', 'rare', 'dm_velvet', 'Scribble Big Huggies.png'),
  skin('skin_humphry_1', 'minion_skin', 'Scribble Humphry', 'rare', 'd2_humphry', 'Scribble Humphry.png'),
  skin('skin_cinderchef_1', 'minion_skin', 'Serverchef', 'rare', 'd2_cinderchef', 'Serverchef.png'),
  skin('skin_chef_1', 'minion_skin', 'Toast Gary Toast', 'rare', 'dw_chef', 'Toast Gary Toast.png'),
  skin('skin_drunkdaniel_1', 'minion_skin', 'Scribble Daniel', 'epic', 'dw_drunkdaniel', 'Scribble Drunk Daniel.png'),
  // Skins batch 15 (owner 2026-11-11: "ok i added a bunch of cosmetics to the asscent art folder"). Fifty-eight first skins
  // for Set 2 Kobolds, Dwarves and Dragons, made from the Set 2 skin prompt sheet. Rarity = the folder. Four ship under a
  // name that differs from the file: '1960s Candy Assembler.png' as 60s Candy Assembler, 'Glowstick Party Crasher.png' as
  // Glowstick Crasher and 'Solar Sailor Gangplank.png' as Solar Gangplank (20 characters max), 'Samauri Striker.png' as
  // Samurai Striker (spelling). 'Recordkeeper.png' is Vaultkeeper, 'Dunebreaker.png' is Earthbreaker, 'Ice Whelp.png' is
  // Ember Whelp, the two Throwers are Blade Thrower and the two Warhorns are Warhorn Captain (matched from the art).
  skin('skin_assembler_1', 'minion_skin', '60s Candy Assembler', 'common', 'k_assembler', '1960s Candy Assembler.png'),
  skin('skin_tunnelcharger_1', 'minion_skin', 'Voxel Tunneller', 'common', 'k_tunnelcharger', 'Voxel Tunneller.png'),
  skin('skin_portsmith_1', 'minion_skin', 'Runegate Portsmith', 'common', 'k_portsmith', 'Runegate Portsmith.png'),
  skin('skin_alchemist_1', 'minion_skin', 'Vintage Brisbane', 'common', 'k_alchemist', 'Vintage Brisbane.png'),
  skin('skin_bigbrainbilly_1', 'minion_skin', 'Galaxy Brain Billy', 'common', 'dw_bigbrainbilly', 'Galaxy Brain Billy.png'),
  skin('skin_bigbrainbilly_2', 'minion_skin', 'Chalkboard Billy', 'common', 'dw_bigbrainbilly', 'Chalkboard Billy.png'),
  skin('skin_striker_1', 'minion_skin', 'Itamae Striker', 'common', 'dw3_striker', 'Itamae Striker.png'),
  skin('skin_coinfire_1', 'minion_skin', 'Arcade Coinfire', 'common', 'dw_coinfire', 'Arcade Coinfire.png'),
  skin('skin_ironlung_1', 'minion_skin', 'Woodland Warhorn', 'common', 'dw_ironlung', 'Woodland Warhorn.png'),
  skin('skin_bladethrower_1', 'minion_skin', 'Lightdisk Thrower', 'common', 'dw_bladethrower', 'Lightdisk Thrower.png'),
  skin('skin_bladethrower_2', 'minion_skin', 'Pizza Thrower', 'common', 'dw_bladethrower', 'Pizza Thrower.png'),
  skin('skin_brakka_1', 'minion_skin', 'Voxel Brakka', 'common', 'dw_brakka', 'Voxel Brakka.png'),
  skin('skin_brakka_2', 'minion_skin', 'Impslayer Brakka', 'common', 'dw_brakka', 'Impslayer Brakka.png'),
  skin('skin_foreman_1', 'minion_skin', 'Lighthouse Kringle', 'common', 'dw_foreman', 'Lighthouse Kringle.png'),
  skin('skin_foreman_2', 'minion_skin', 'Kristmas Kringle', 'common', 'dw_foreman', 'Kristmas Kringle.png'),
  skin('skin_thane_1', 'minion_skin', 'Safe Thane', 'common', 'dw_thane', 'Safe Thane.png'),
  skin('skin_mountainbond_1', 'minion_skin', 'Carved Mountainbond', 'common', 'dw_mountainbond', 'Carved Mountainbond.png'),
  skin('skin_scalechanter_1', 'minion_skin', 'Bonsai Earthbreaker', 'common', 'd2_scalechanter', 'Bonsai Earthbreaker.png'),
  skin('skin_stormchaser_1', 'minion_skin', 'Weather Storm Chaser', 'rare', 'k_stormchaser', 'Weather Storm Chaser.png'),
  skin('skin_gemheart_1', 'minion_skin', 'Marble Gemcarver', 'rare', 'k_gemheart', 'Marble Gemcarver.png'),
  skin('skin_deepdelve_1', 'minion_skin', 'Precious Delvey', 'rare', 'k_deepdelve', 'Precious Delvey.png'),
  skin('skin_gemstorm_1', 'minion_skin', 'Glowstick Crasher', 'rare', 'k_gemstorm', 'Glowstick Party Crasher.png'),
  skin('skin_gemstorm_2', 'minion_skin', 'Pinata Party Crasher', 'rare', 'k_gemstorm', 'Pinata Party Crasher.png'),
  skin('skin_alchemist_2', 'minion_skin', 'Hazmat Brisbane', 'rare', 'k_alchemist', 'Hazmat Brisbane.png'),
  skin('skin_ironlung_2', 'minion_skin', 'Superfan Warhorn', 'rare', 'dw_ironlung', 'Superfan Warhorn.png'),
  skin('skin_coinfire_2', 'minion_skin', 'Dealer Coinfire', 'rare', 'dw_coinfire', 'Dealer Coinfire.png'),
  skin('skin_gangplank_1', 'minion_skin', 'Bathtime Gangplank', 'rare', 'dw_gangplank', 'Bathtime Gangplank.png'),
  skin('skin_dorrin_1', 'minion_skin', 'Metalhead Gastrid', 'rare', 'dw_dorrin', 'Metalhead Gastrid.png'),
  skin('skin_brakka_3', 'minion_skin', 'Timber Brakka', 'rare', 'dw_brakka', 'Timber Brakka.png'),
  skin('skin_foreman_3', 'minion_skin', 'Charcoal Kringle', 'rare', 'dw_foreman', 'Charcoal Kringle.png'),
  skin('skin_thane_2', 'minion_skin', 'Chesspiece Thane', 'rare', 'dw_thane', 'Chesspiece Thane.png'),
  skin('skin_mountainbond_2', 'minion_skin', 'Molten Mountainbond', 'rare', 'dw_mountainbond', 'Molten Mountainbond.png'),
  skin('skin_herzog_1', 'minion_skin', 'Low Poly Vaultkeeper', 'rare', 'd2_herzog', 'Low Poly Vaultkeeper.png'),
  skin('skin_scalechanter_2', 'minion_skin', 'Dozer Earthbreaker', 'rare', 'd2_scalechanter', 'Dozer Earthbreaker.png'),
  skin('skin_boulderdash_1', 'minion_skin', 'Mecha Boulderdash', 'epic', 'k_boulderdash', 'Mecha Boulderdash.png'),
  skin('skin_kobe_1', 'minion_skin', 'Toonstar Kobe', 'epic', 'k_kobe', 'Toonstar Kobe.png'),
  skin('skin_gemline_1', 'minion_skin', 'Aurora Gemling', 'epic', 'k_gemline', 'Aurora Gemling.png'),
  skin('skin_gemline_2', 'minion_skin', 'Origami Gemling', 'epic', 'k_gemline', 'Origami Gemling.png'),
  skin('skin_crownvein_1', 'minion_skin', 'Scribble Crownvein', 'epic', 'k_crownvein', 'Scribble Crownvein.png'),
  skin('skin_striker_2', 'minion_skin', 'Samurai Striker', 'epic', 'dw3_striker', 'Samauri Striker.png'),
  skin('skin_brunni_1', 'minion_skin', 'Poolside Brunni', 'epic', 'dw_brunni', 'Poolside Brunni.png'),
  skin('skin_brunni_2', 'minion_skin', 'Stained Glass Brunni', 'epic', 'dw_brunni', 'Stained Glass Brunni.png'),
  skin('skin_brunni_3', 'minion_skin', 'Don Brunni', 'epic', 'dw_brunni', 'Don Brunni.png'),
  skin('skin_gangplank_2', 'minion_skin', 'Solar Gangplank', 'epic', 'dw_gangplank', 'Solar Sailor Gangplank.png'),
  skin('skin_gangplank_3', 'minion_skin', 'Tattoo Gangplank', 'epic', 'dw_gangplank', 'Tattoo Gangplank.png'),
  skin('skin_brakka_4', 'minion_skin', 'Frostborn Brakka', 'epic', 'dw_brakka', 'Frostborn Brakka.png'),
  skin('skin_brewer_1', 'minion_skin', 'Beach Babe Brewer', 'epic', 'dw_brewer', 'Beach Babe Brewer.png'),
  skin('skin_thane_3', 'minion_skin', 'Ronin Thane', 'epic', 'dw_thane', 'Ronin Thane.png'),
  skin('skin_herzog_2', 'minion_skin', 'Recordkeeper', 'epic', 'd2_herzog', 'Recordkeeper.png'),
  skin('skin_embermouth_1', 'minion_skin', 'Ice Whelp', 'epic', 'd2_embermouth', 'Ice Whelp.png'),
  skin('skin_broodfire_1', 'minion_skin', 'Lavalamp Broodfire', 'epic', 'd2_broodfire', 'Lavalamp Broodfire.png'),
  skin('skin_riverdrake_1', 'minion_skin', 'Floaty Riverback', 'epic', 'd2_riverdrake', 'Floaty Riverback.png'),
  skin('skin_dorrin_2', 'minion_skin', 'Plushie Gastrid', 'legendary', 'dw_dorrin', 'Plushie Gastrid.png'),
  skin('skin_brewer_2', 'minion_skin', 'Boxing Brewer', 'legendary', 'dw_brewer', 'Boxing Brewer.png'),
  skin('skin_billings_1', 'minion_skin', 'Excel-ent Billings', 'legendary', 'dw_billings', 'Excel-ent Billings.png'),
  skin('skin_mountainbond_3', 'minion_skin', 'Cyber Mountainbond', 'legendary', 'dw_mountainbond', 'Cyber Mountainbond.png'),
  skin('skin_mirrorwing_1', 'minion_skin', 'Bubble Mirrorwing', 'legendary', 'd2_mirrorwing', 'Bubble Mirrorwing.png'),
  skin('skin_scalechanter_3', 'minion_skin', 'Dunebreaker', 'legendary', 'd2_scalechanter', 'Dunebreaker.png'),
  // Skins batch 16 (owner 2026-11-11: "added more cosmetics. please add them all"). Fifty-five first skins for the Set 2
  // Demons, Neutrals and Dragons that still had none, made from the Set 2 skin prompt sheet. Rarity = the folder. Eight
  // ship under a shorter name than the file (20 characters max): Action Transcendant, Bonaparte Flamus, Ceremonial Bearer, Whack-a-Mole
  // Breaker, Pastoral Shepherd, Friendship Horse, Keyboard Warrior, Comic Wrangler. 'Bug Collector.png' is Roarcollector
  // and the two Chompers are Chipper (the prompt sheet's Bug Catcher Roarcollector, Kaiju Chipper, Cookie Chipper).
  skin('skin_transcendence_1', 'minion_skin', 'Action Transcendant', 'common', 'd2_transcendence', 'Actionstar Transcendant.png'),
  skin('skin_warflame_1', 'minion_skin', 'Bonaparte Flamus', 'common', 'd2_warflame', 'Bonaparte Captain Flamus.png'),
  skin('skin_knocked_1', 'minion_skin', 'Boxer Knocked', 'common', 'dm_knocked', 'Boxer Knocked.png'),
  skin('skin_roarcollector_1', 'minion_skin', 'Bug Collector', 'common', 'd2_roarcollector', 'Bug Collector.png'),
  skin('skin_hungerling_1', 'minion_skin', 'Carnival Demon Horse', 'common', 'dm_hungerling', 'Carnival Demon Horse.png'),
  skin('skin_standardbearer_1', 'minion_skin', 'Ceremonial Bearer', 'common', 'n2_standardbearer', 'Ceremonial Standard Bearer.png'),
  skin('skin_chosenfiend_1', 'minion_skin', 'Here is Axeman', 'common', 'dm_chosenfiend', 'Here is Axeman.png'),
  skin('skin_grobbus_1', 'minion_skin', 'Holo Grobbus', 'common', 'dm_grobbus', 'Holo Grobbus.png'),
  skin('skin_shrieker_1', 'minion_skin', 'Home Alone Shrieker', 'common', 'd2_shrieker', 'Home Alone Shrieker.png'),
  skin('skin_grevlin_1', 'minion_skin', 'Infomercial Grevlin', 'common', 'dm_grevlin', 'Infomercial Grevlin.png'),
  skin('skin_leech_1', 'minion_skin', 'Jungle Leech', 'common', 'dm_leech', 'Jungle Leech.png'),
  skin('skin_malphas_1', 'minion_skin', 'Poly Malphas', 'common', 'dm_malphas', 'Poly Malphas.png'),
  skin('skin_felspikes_1', 'minion_skin', 'Puffer Spike', 'common', 'dm_felspikes', 'Puffer Spike.png'),
  skin('skin_brood_1', 'minion_skin', 'Queen Bee Matron', 'common', 'brood', 'Queen Bee Matron.png'),
  skin('skin_grevlin_2', 'minion_skin', 'Salesman Grevlin', 'common', 'dm_grevlin', 'Salesman Grevlin.png'),
  skin('skin_gasket_1', 'minion_skin', 'Steamworks Gasket', 'common', 'dm_gasket', 'Steamworks Gasket.png'),
  skin('skin_flamebeat_1', 'minion_skin', 'Taiko Flamebeat', 'common', 'd2_flamebeat', 'Taiko Flamebeat.png'),
  skin('skin_tauntbreaker_1', 'minion_skin', 'Whack-a-Mole Breaker', 'common', 'tauntbreaker', 'Whack-a-Mole Tauntbreaker.png'),
  skin('skin_brood_2', 'minion_skin', 'Alien Queen Matron', 'rare', 'brood', 'Alien Queen Matron.png'),
  skin('skin_ropewrangler_1', 'minion_skin', 'Bebop Wrangler', 'rare', 'ropewrangler', 'Bebop Wrangler.png'),
  skin('skin_felspikes_2', 'minion_skin', 'Cactus Spike', 'rare', 'dm_felspikes', 'Cactus Spike.png'),
  skin('skin_grobbus_2', 'minion_skin', 'Chrome Grobbus', 'rare', 'dm_grobbus', 'Chrome Grobbus.png'),
  skin('skin_hydraskus_1', 'minion_skin', 'Colossal Hydraskus', 'rare', 'dm_hydraskus', 'Colossal Hydraskus.png'),
  skin('skin_agent_1', 'minion_skin', 'Double O Agent', 'rare', 'dm_agent', 'Double O Agent.png'),
  skin('skin_curator_1', 'minion_skin', 'Fire Eater Defiler', 'rare', 'dm_curator', 'Fire Eater Defiler.png'),
  skin('skin_arenaheckler_1', 'minion_skin', 'Foam Finger Heckler', 'rare', 'arenaheckler', 'Foam Finger Heckler.png'),
  skin('skin_knocked_2', 'minion_skin', 'Hammock Knocked', 'rare', 'dm_knocked', 'Hammock Knocked.png'),
  skin('skin_transcendence_2', 'minion_skin', 'Ink Transcendant', 'rare', 'd2_transcendence', 'Ink Transcendant.png'),
  skin('skin_jumbo_1', 'minion_skin', 'Jelly Enigma', 'rare', 'dm_jumbo', 'Jelly Enigma.png'),
  skin('skin_glutton_1', 'minion_skin', 'Kaiju Chomper', 'rare', 'dm_glutton', 'Kaiju Chomper.png'),
  skin('skin_impoverseer_1', 'minion_skin', 'Lifeguard Overseer', 'rare', 'impoverseer', 'Lifeguard Overseer.png'),
  skin('skin_impoverseer_2', 'minion_skin', 'Mech Overseer', 'rare', 'impoverseer', 'Mech Overseer.png'),
  skin('skin_karwind_1', 'minion_skin', 'Origami Karwind', 'rare', 'karwind', 'Origami Karwind.png'),
  skin('skin_shepherd_1', 'minion_skin', 'Pastoral Shepherd', 'rare', 'dm_shepherd', 'Pastoral Legion Shepherd.png'),
  skin('skin_gasket_2', 'minion_skin', 'Proton Gasket', 'rare', 'dm_gasket', 'Proton Gasket.png'),
  skin('skin_glutton_2', 'minion_skin', 'Retro Game Chipper', 'rare', 'dm_glutton', 'Retro Game Chipper.png'),
  skin('skin_hungerling_2', 'minion_skin', 'Rider Demonhorse', 'rare', 'dm_hungerling', 'Rider Demonhorse.png'),
  skin('skin_curator_2', 'minion_skin', 'Sea Witch Defiler', 'rare', 'dm_curator', 'Sea Witch Defiler.png'),
  skin('skin_conductor_1', 'minion_skin', "Sorcerer's Conductor", 'rare', 'n2_conductor', "Sorcerer's Conductor.png"),
  skin('skin_glutton_3', 'minion_skin', 'Cookie Chomper', 'epic', 'dm_glutton', 'Cookie Chomper.png'),
  skin('skin_conductor_2', 'minion_skin', 'DJ Conductor', 'epic', 'n2_conductor', 'DJ Conductor.png'),
  skin('skin_hungerling_3', 'minion_skin', 'Friendship Horse', 'epic', 'dm_hungerling', 'Friendship Demon Horse.png'),
  skin('skin_arenaheckler_2', 'minion_skin', 'Keyboard Warrior', 'epic', 'arenaheckler', 'Keyboard Warrior Heckler.png'),
  skin('skin_tauntbreaker_2', 'minion_skin', 'Knit Tauntbreaker', 'epic', 'tauntbreaker', 'Knit Tauntbreaker.png'),
  skin('skin_grobbus_3', 'minion_skin', 'Lich Grobbus', 'epic', 'dm_grobbus', 'Lich Grobbus.png'),
  skin('skin_curator_3', 'minion_skin', 'Pop Star Defiler', 'epic', 'dm_curator', 'Pop Star Defiler.png'),
  skin('skin_karwind_2', 'minion_skin', 'Powerup Karwind', 'epic', 'karwind', 'Powerup Karwind.png'),
  skin('skin_transcendence_3', 'minion_skin', 'Powerup Transcendant', 'epic', 'd2_transcendence', 'Powerup Transcendant.png'),
  skin('skin_orivax_1', 'minion_skin', 'Purple Reign Orivax', 'epic', 'd2_orivax', 'Purple Reign Orivax.png'),
  skin('skin_shepherd_2', 'minion_skin', 'Scribble Legion', 'epic', 'dm_shepherd', 'Scribble Legion.png'),
  skin('skin_chosenfiend_2', 'minion_skin', 'Timber Axeman', 'epic', 'dm_chosenfiend', 'Timber Axeman.png'),
  skin('skin_ropewrangler_2', 'minion_skin', 'Comic Wrangler', 'epic', 'ropewrangler', 'Vintage Comic Wrangler.png'),
  skin('skin_orivax_2', 'minion_skin', 'Voxel Orivax', 'epic', 'd2_orivax', 'Voxel Orivax.png'),
  skin('skin_shrieker_2', 'minion_skin', 'Wraith Shrieker', 'epic', 'd2_shrieker', 'Wraith Shrieker.png'),
  skin('skin_voicekeeper_1', 'minion_skin', 'Baby Voicekeeper', 'ancient', 'd2_voicekeeper', 'Baby Voicekeeper.png'),
  // Skins batch 17 (owner 2026-11-12: "i added the final units"). First skins for Yazzus, Salvatore McKlusky and Uron.
  // Rarity = the folder. 'Monster Hunter Salvator.png' ships as Hunter Salvatore (20 characters max, and the card's spelling).
  skin('skin_yazzus_1', 'minion_skin', 'Mystic Arts Yazzus', 'common', 'yazzus', 'Mystic Arts Yazzus.png'),
  skin('skin_yazzus_2', 'minion_skin', 'Mystic Yazzus', 'rare', 'yazzus', 'Mystic Yazzus.png'),
  skin('skin_yazzus_3', 'minion_skin', 'Celestial Yazzus', 'epic', 'yazzus', 'Celestial Yazzus.png'),
  skin('skin_salvatore_1', 'minion_skin', 'Hunter Salvatore', 'epic', 'salvatore', 'Monster Hunter Salvator.png'),
  skin('skin_uron_1', 'minion_skin', 'Captain Uron', 'legendary', 'uron', 'Captain Uron.png'),
  // Skins batch 18 (owner 2026-11-12: "i added more minion and card plate cosmetics"). First skins for Beggy and Scrapper,
  // and the 8 Bit set. Rarity = the folder. '8 bit Beggy.png' ships as 8 Bit Beggy (capital B, like the others) and
  // 'Retro Game Boulderdash.png' as Retro Boulderdash (20 characters max).
  skin('skin_beggy_1', 'minion_skin', 'Storybook Beggy', 'common', 'k_beggy', 'Storybook Beggy.png'),
  skin('skin_faultline_1', 'minion_skin', 'Graffiti Scrapper', 'rare', 'k_faultline', 'Graffiti Scrapper.png'),
  skin('skin_beggy_2', 'minion_skin', '8 Bit Beggy', 'epic', 'k_beggy', '8 bit Beggy.png'),
  skin('skin_dawnclaw_5', 'minion_skin', '8 Bit Dawnclaw', 'epic', 'b2_dawnclaw', '8 Bit Dawnclaw.png'),
  skin('skin_orin_2', 'minion_skin', '8 Bit Orin', 'epic', 'dw_orin', '8 Bit Orin.png'),
  skin('skin_yazzus_4', 'minion_skin', 'Blown Glass Yazzus', 'epic', 'yazzus', 'Blown Glass Yazzus.png'),
  skin('skin_boulderdash_2', 'minion_skin', 'Retro Boulderdash', 'epic', 'k_boulderdash', 'Retro Game Boulderdash.png'),
  skin('skin_echohorn_4', 'minion_skin', '8 Bit Echohorn', 'legendary', 'b2_echohorn', '8 Bit Echohorn.png'),
  skin('skin_sylus_4', 'minion_skin', '8 Bit Sylus', 'legendary', 'sylus', '8 Bit Sylus.png'),
  // Skins batch 19 (owner 2026-11-12: "added a few more"): one more 8 Bit skin. Rarity = the folder.
  skin('skin_ropewrangler_3', 'minion_skin', '8 Bit Wrangler', 'legendary', 'ropewrangler', '8 Bit Wrangler.png'),
  // Skins batch 21 (owner 2026-11-13: "i just added Dad Kobebe to the ancient minion skin folder. add this to the game").
  skin('skin_kobabyboldies_3', 'minion_skin', 'Dad Kobebe', 'ancient', 'k_kobabyboldies', 'Dad Kobebe.png'),
  // Skins batch 22, the Voxel set (owner 2026-11-27: "here are the 40 voxel skins for the voxel pack"). Forty Set 2 minions
  // picked evenly over tribes and tiers. Rarity follows the tavern tier (owner 2026-11-27: "Follow tavern tier"): T1-2
  // Common, T3-4 Rare, T5-6 Epic, T7 Legendary. Names over 20 characters drop a word (Voxel Brisbane, Voxel Flamebeat).
  skin('skin_beggy_3', 'minion_skin', 'Voxel Beggy', 'common', 'k_beggy', 'Voxel Beggy.png'),
  skin('skin_buddy_4', 'minion_skin', 'Voxel Buddy Buddy', 'common', 'buddy', 'Voxel Buddy Buddy.png'),
  skin('skin_pouchpincher_2', 'minion_skin', 'Voxel Cheap Date', 'common', 'k_pouchpincher', 'Voxel Cheap Date.png'),
  skin('skin_embermouth_2', 'minion_skin', 'Voxel Ember Whelp', 'common', 'd2_embermouth', 'Voxel Ember Whelp.png'),
  skin('skin_geode_3', 'minion_skin', 'Voxel Geode Guardian', 'common', 'k_geode', 'Voxel Geode Guardian.png'),
  skin('skin_knocked_3', 'minion_skin', 'Voxel Knocked', 'common', 'dm_knocked', 'Voxel Knocked.png'),
  skin('skin_mirrorwing_2', 'minion_skin', 'Voxel Mirrorwing', 'common', 'd2_mirrorwing', 'Voxel Mirrorwing.png'),
  skin('skin_impoverseer_3', 'minion_skin', 'Voxel Overseer', 'common', 'impoverseer', 'Voxel Overseer.png'),
  skin('skin_pimm_3', 'minion_skin', 'Voxel Paymaster Pimm', 'common', 'dw_pimm', 'Voxel Paymaster Pimm.png'),
  skin('skin_striker_3', 'minion_skin', 'Voxel Striker', 'common', 'dw3_striker', 'Voxel Striker.png'),
  skin('skin_trex_2', 'minion_skin', 'Voxel T-Rex', 'common', 'b2_trex', 'Voxel T-Rex.png'),
  skin('skin_manasaber_2', 'minion_skin', 'Voxel Void Panther', 'common', 'manasaber', 'Voxel Void Panther.png'),
  skin('skin_brood_3', 'minion_skin', 'Voxel Brood Matron', 'rare', 'brood', 'Voxel Brood Matron.png'),
  skin('skin_brunni_4', 'minion_skin', 'Voxel Brunni', 'rare', 'dw_brunni', 'Voxel Brunni.png'),
  skin('skin_dawnclaw_6', 'minion_skin', 'Voxel Dawnclaw', 'rare', 'b2_dawnclaw', 'Voxel Dawnclaw.png'),
  skin('skin_scalechanter_4', 'minion_skin', 'Voxel Earthbreaker', 'rare', 'd2_scalechanter', 'Voxel Earthbreaker.png'),
  skin('skin_gemline_3', 'minion_skin', 'Voxel Gemling', 'rare', 'k_gemline', 'Voxel Gemling.png'),
  skin('skin_grobbus_4', 'minion_skin', 'Voxel Grobbus', 'rare', 'dm_grobbus', 'Voxel Grobbus.png'),
  skin('skin_lastlight_4', 'minion_skin', 'Voxel Lastlight', 'rare', 'n2_lastlight', 'Voxel Lastlight.png'),
  skin('skin_recaller_4', 'minion_skin', 'Voxel Recaller', 'rare', 'd2_recaller', 'Voxel Recaller.png'),
  skin('skin_beetle_2', 'minion_skin', 'Voxel Runic Beetle', 'rare', 'beetle', 'Voxel Runic Beetle.png'),
  skin('skin_sharpshooter_2', 'minion_skin', 'Voxel Sharpshooter', 'rare', 'dw_sharpshooter', 'Voxel Sharpshooter.png'),
  skin('skin_stormchaser_2', 'minion_skin', 'Voxel Storm Chaser', 'rare', 'k_stormchaser', 'Voxel Storm Chaser.png'),
  skin('skin_wayfinder_4', 'minion_skin', 'Voxel Wayfinder', 'rare', 'wayfinder', 'Voxel Wayfinder.png'),
  skin('skin_anvilshade_2', 'minion_skin', 'Voxel Anvilshade', 'epic', 'dw_anvilshade', 'Voxel Anvilshade.png'),
  skin('skin_warflame_2', 'minion_skin', 'Voxel Captain Flamus', 'epic', 'd2_warflame', 'Voxel Captain Flamus.png'),
  skin('skin_glutton_4', 'minion_skin', 'Voxel Chipper', 'epic', 'dm_glutton', 'Voxel Chipper.png'),
  skin('skin_chronos_5', 'minion_skin', 'Voxel Chronos', 'epic', 'chronos', 'Voxel Chronos.png'),
  skin('skin_crownvein_2', 'minion_skin', 'Voxel Crownvein', 'epic', 'k_crownvein', 'Voxel Crownvein.png'),
  skin('skin_flamebeat_2', 'minion_skin', 'Voxel Flamebeat', 'epic', 'd2_flamebeat', 'Voxel Flamebeat.png'),
  skin('skin_grimoire_2', 'minion_skin', 'Voxel Grimoire', 'epic', 'd2_grimoire', 'Voxel Grimoire.png'),
  skin('skin_joker_3', 'minion_skin', 'Voxel Joker', 'epic', 'joker', 'Voxel Joker.png'),
  skin('skin_oona_3', 'minion_skin', 'Voxel King Oona', 'epic', 'b2_oona', 'Voxel King Oona.png'),
  skin('skin_todd_2', 'minion_skin', 'Voxel Todd', 'epic', 'dm_todd', 'Voxel Todd.png'),
  skin('skin_herzog_3', 'minion_skin', 'Voxel Vaultkeeper', 'epic', 'd2_herzog', 'Voxel Vaultkeeper.png'),
  skin('skin_florida_2', 'minion_skin', 'Voxel Vicious', 'epic', 'b2_florida', 'Voxel Vicious.png'),
  skin('skin_alchemist_3', 'minion_skin', 'Voxel Brisbane', 'legendary', 'k_alchemist', 'Voxel Brisbane.png'),
  skin('skin_elderhorn_2', 'minion_skin', 'Voxel Elderhorn', 'legendary', 'b2_elderhorn', 'Voxel Elderhorn.png'),
  skin('skin_malphas_2', 'minion_skin', 'Voxel Malphas', 'legendary', 'dm_malphas', 'Voxel Malphas.png'),
  skin('skin_yazzus_5', 'minion_skin', 'Voxel Yazzus', 'legendary', 'yazzus', 'Voxel Yazzus.png'),
  // Skins batch 23, the Sketchbook set (owner 2026-11-27: "ok i created all 40 skins for the sketchbook pack"). Same pick
  // and the same tier-to-rarity rule as batch 22. Named "Sketch <minion>"; names over 20 characters drop a word.
  skin('skin_beggy_4', 'minion_skin', 'Sketch Beggy', 'common', 'k_beggy', 'Sketch Beggy.png'),
  skin('skin_broodfire_2', 'minion_skin', 'Sketch Broodfire', 'common', 'd2_broodfire', 'Sketch Broodfire.png'),
  skin('skin_pouchpincher_3', 'minion_skin', 'Sketch Cheap Date', 'common', 'k_pouchpincher', 'Sketch Cheap Date.png'),
  skin('skin_cinderchef_2', 'minion_skin', 'Sketch Cinderchef', 'common', 'd2_cinderchef', 'Sketch Cinderchef.png'),
  skin('skin_hank_2', 'minion_skin', 'Sketch Hank', 'common', 'dm_hank', 'Sketch Hank.png'),
  skin('skin_knocked_4', 'minion_skin', 'Sketch Knocked', 'common', 'dm_knocked', 'Sketch Knocked.png'),
  skin('skin_pimm_4', 'minion_skin', 'Sketch Pimm', 'common', 'dw_pimm', 'Sketch Pimm.png'),
  skin('skin_spellsword_3', 'minion_skin', 'Sketch Spellsword', 'common', 'n2_spellsword', 'Sketch Spellsword.png'),
  skin('skin_striker_4', 'minion_skin', 'Sketch Striker', 'common', 'dw3_striker', 'Sketch Striker.png'),
  skin('skin_trex_3', 'minion_skin', 'Sketch T-Rex', 'common', 'b2_trex', 'Sketch T-Rex.png'),
  skin('skin_manasaber_3', 'minion_skin', 'Sketch Void Panther', 'common', 'manasaber', 'Sketch Void Panther.png'),
  skin('skin_brewer_3', 'minion_skin', 'Sketch Brewer', 'rare', 'dw_brewer', 'Sketch Brewer.png'),
  skin('skin_bullseye_2', 'minion_skin', 'Sketch Bullseye', 'rare', 'b2_bullseye', 'Sketch Bullseye.png'),
  skin('skin_butcher_2', 'minion_skin', 'Sketch Butcher', 'rare', 'dm_butcher', 'Sketch Butcher.png'),
  skin('skin_coinfire_3', 'minion_skin', 'Sketch Coinfire', 'rare', 'dw_coinfire', 'Sketch Coinfire.png'),
  skin('skin_echohorn_5', 'minion_skin', 'Sketch Echohorn', 'rare', 'b2_echohorn', 'Sketch Echohorn.png'),
  skin('skin_gasket_3', 'minion_skin', 'Sketch Gasket', 'rare', 'dm_gasket', 'Sketch Gasket.png'),
  skin('skin_gemheart_2', 'minion_skin', 'Sketch Gem Carver', 'rare', 'k_gemheart', 'Sketch Gem Carver.png'),
  skin('skin_chronicler_4', 'minion_skin', 'Sketch Scalefeather', 'rare', 'd2_chronicler', 'Sketch Scalefeather.png'),
  skin('skin_tunnelcharger_2', 'minion_skin', 'Sketch Tunneller Rik', 'rare', 'k_tunnelcharger', 'Sketch Tunneller Rik.png'),
  skin('skin_venom_2', 'minion_skin', 'Sketch Venom', 'rare', 'venom', 'Sketch Venom.png'),
  skin('skin_voicekeeper_2', 'minion_skin', 'Sketch Voicekeeper', 'rare', 'd2_voicekeeper', 'Sketch Voicekeeper.png'),
  skin('skin_bellringer_3', 'minion_skin', 'Sketch Voss', 'rare', 'n2_bellringer', 'Sketch Voss.png'),
  skin('skin_fatecarver_2', 'minion_skin', 'Sketch Fatecarver', 'epic', 'n2_fatecarver', 'Sketch Fatecarver.png'),
  skin('skin_felspikes_3', 'minion_skin', 'Sketch Fel Spikes', 'epic', 'dm_felspikes', 'Sketch Fel Spikes.png'),
  skin('skin_grevlin_3', 'minion_skin', 'Sketch Grevlin & Co', 'epic', 'dm_grevlin', 'Sketch Grevlin & Co.png'),
  skin('skin_grimoire_3', 'minion_skin', 'Sketch Grimoire', 'epic', 'd2_grimoire', 'Sketch Grimoire.png'),
  skin('skin_jenkins_3', 'minion_skin', 'Sketch Jensen & Fi', 'epic', 'jenkins', 'Sketch Jensen & Fi.png'),
  skin('skin_foreman_4', 'minion_skin', 'Sketch Kringle', 'epic', 'dw_foreman', 'Sketch Kringle.png'),
  skin('skin_mountainbond_4', 'minion_skin', 'Sketch Mountainbond', 'epic', 'dw_mountainbond', 'Sketch Mountainbond.png'),
  skin('skin_gemstorm_3', 'minion_skin', 'Sketch Party Crasher', 'epic', 'k_gemstorm', 'Sketch Party Crasher.png'),
  skin('skin_portsmith_2', 'minion_skin', 'Sketch Portsmith', 'epic', 'k_portsmith', 'Sketch Portsmith.png'),
  skin('skin_spots_3', 'minion_skin', 'Sketch Spots', 'epic', 'b2_spots', 'Sketch Spots.png'),
  skin('skin_blazingkeeper_4', 'minion_skin', 'Sketch Warpath', 'epic', 'd2_blazingkeeper', 'Sketch Warpath.png'),
  skin('skin_mammoth_2', 'minion_skin', 'Sketch Wooly', 'epic', 'b2_mammoth', 'Sketch Wooly.png'),
  skin('skin_alchemist_4', 'minion_skin', 'Sketch Brisbane', 'legendary', 'k_alchemist', 'Sketch Brisbane.png'),
  skin('skin_elderhorn_3', 'minion_skin', 'Sketch Elderhorn', 'legendary', 'b2_elderhorn', 'Sketch Elderhorn.png'),
  skin('skin_malphas_3', 'minion_skin', 'Sketch Malphas', 'legendary', 'dm_malphas', 'Sketch Malphas.png'),
  skin('skin_orivax_3', 'minion_skin', 'Sketch Orivax', 'legendary', 'd2_orivax', 'Sketch Orivax.png'),
  skin('skin_runemaster_1', 'minion_skin', 'Sketch Runemaster', 'legendary', 'dw_runemaster', 'Sketch Runemaster.png'),
  // Skins batch 24, the Crayon set (owner 2026-11-27: "i just provided the crayon set"; "Yes, same PR"). Twenty Set 2 minions
  // drawn like a child's wax-crayon picture. Same pick and tier-to-rarity rule as batch 22. Named "Crayon <minion>" (the
  // older crayon skins keep their Scribble names); Crayon Brain Billy and Crayon Flamus drop a word (20 characters max).
  skin('skin_bigbrainbilly_3', 'minion_skin', 'Crayon Brain Billy', 'common', 'dw_bigbrainbilly', 'Crayon Brain Billy.png'),
  skin('skin_pouchpincher_4', 'minion_skin', 'Crayon Cheap Date', 'common', 'k_pouchpincher', 'Crayon Cheap Date.png'),
  skin('skin_packstrider_2', 'minion_skin', 'Crayon Packstrider', 'common', 'b2_packstrider', 'Crayon Packstrider.png'),
  skin('skin_chipwick_4', 'minion_skin', 'Crayon Prospector', 'common', 'k_chipwick', 'Crayon Prospector.png'),
  skin('skin_spellsword_4', 'minion_skin', 'Crayon Spellsword', 'common', 'n2_spellsword', 'Crayon Spellsword.png'),
  skin('skin_wolvie_2', 'minion_skin', 'Crayon Wolvie', 'common', 'b2_wolvie', 'Crayon Wolvie.png'),
  skin('skin_chosenfiend_3', 'minion_skin', 'Crayon Axeman', 'rare', 'dm_chosenfiend', 'Crayon Axeman.png'),
  skin('skin_brunni_5', 'minion_skin', 'Crayon Brunni', 'rare', 'dw_brunni', 'Crayon Brunni.png'),
  skin('skin_kobe_2', 'minion_skin', 'Crayon Kobe', 'rare', 'k_kobe', 'Crayon Kobe.png'),
  skin('skin_lastlight_5', 'minion_skin', 'Crayon Lastlight', 'rare', 'n2_lastlight', 'Crayon Lastlight.png'),
  skin('skin_beetle_3', 'minion_skin', 'Crayon Runic Beetle', 'rare', 'beetle', 'Crayon Runic Beetle.png'),
  skin('skin_transcendence_4', 'minion_skin', 'Crayon Transcendant', 'rare', 'd2_transcendence', 'Crayon Transcendant.png'),
  skin('skin_deepdelve_2', 'minion_skin', 'Crayon Delvey', 'epic', 'k_deepdelve', 'Crayon Delvey.png'),
  skin('skin_jumbo_2', 'minion_skin', 'Crayon Enigma', 'epic', 'dm_jumbo', 'Crayon Enigma.png'),
  skin('skin_warflame_3', 'minion_skin', 'Crayon Flamus', 'epic', 'd2_warflame', 'Crayon Flamus.png'),
  skin('skin_karwind_3', 'minion_skin', 'Crayon Karwind', 'epic', 'karwind', 'Crayon Karwind.png'),
  skin('skin_radrachel_2', 'minion_skin', 'Crayon Rad Rachel', 'epic', 'dm_radrachel', 'Crayon Rad Rachel.png'),
  skin('skin_orivax_4', 'minion_skin', 'Crayon Orivax', 'legendary', 'd2_orivax', 'Crayon Orivax.png'),
  skin('skin_runemaster_2', 'minion_skin', 'Crayon Runemaster', 'legendary', 'dw_runemaster', 'Crayon Runemaster.png'),
  skin('skin_zyff_2', 'minion_skin', 'Crayon Zyff', 'legendary', 'zyff', 'Crayon Zyff.png'),
  // Skins batch 25, the Encore set (owner 2026-11-27: "here is the art for the encore pack"). Forty Set 2 minions, same pick and tier-to-rarity
  // rule as batch 22. Named "Encore <minion>"; names over 20 characters drop a word.
  skin('skin_agent_2', 'minion_skin', 'Encore Agent', 'common', 'dm_agent', 'Encore Agent.png'),
  skin('skin_pouchpincher_5', 'minion_skin', 'Encore Cheap Date', 'common', 'k_pouchpincher', 'Encore Cheap Date.png'),
  skin('skin_embermouth_3', 'minion_skin', 'Encore Ember Whelp', 'common', 'd2_embermouth', 'Encore Ember Whelp.png'),
  skin('skin_geode_4', 'minion_skin', 'Encore Guardian', 'common', 'k_geode', 'Encore Guardian.png'),
  skin('skin_knocked_5', 'minion_skin', 'Encore Knocked', 'common', 'dm_knocked', 'Encore Knocked.png'),
  skin('skin_mirrorwing_3', 'minion_skin', 'Encore Mirrorwing', 'common', 'd2_mirrorwing', 'Encore Mirrorwing.png'),
  skin('skin_orin_3', 'minion_skin', 'Encore Orin', 'common', 'dw_orin', 'Encore Orin.png'),
  skin('skin_packstrider_3', 'minion_skin', 'Encore Packstrider', 'common', 'b2_packstrider', 'Encore Packstrider.png'),
  skin('skin_chipwick_5', 'minion_skin', 'Encore Prospector', 'common', 'k_chipwick', 'Encore Prospector.png'),
  skin('skin_spellsword_5', 'minion_skin', 'Encore Spellsword', 'common', 'n2_spellsword', 'Encore Spellsword.png'),
  skin('skin_striker_5', 'minion_skin', 'Encore Striker', 'common', 'dw3_striker', 'Encore Striker.png'),
  skin('skin_wolvie_3', 'minion_skin', 'Encore Wolvie', 'common', 'b2_wolvie', 'Encore Wolvie.png'),
  skin('skin_standardbearer_2', 'minion_skin', 'Encore Bearer', 'rare', 'n2_standardbearer', 'Encore Bearer.png'),
  skin('skin_beev_2', 'minion_skin', 'Encore Beev', 'rare', 'b2_beev', 'Encore Beev.png'),
  skin('skin_brakka_5', 'minion_skin', 'Encore Brakka', 'rare', 'dw_brakka', 'Encore Brakka.png'),
  skin('skin_chorus_4', 'minion_skin', 'Encore Chorus Drake', 'rare', 'd2_chorus', 'Encore Chorus Drake.png'),
  skin('skin_gemheart_3', 'minion_skin', 'Encore Gem Carver', 'rare', 'k_gemheart', 'Encore Gem Carver.png'),
  skin('skin_scalefeather_3', 'minion_skin', 'Encore Mushy', 'rare', 'd2_scalefeather', 'Encore Mushy.png'),
  skin('skin_raven_2', 'minion_skin', 'Encore Raven', 'rare', 'b2_raven', 'Encore Raven.png'),
  skin('skin_ropewrangler_4', 'minion_skin', 'Encore Rope Wrangler', 'rare', 'ropewrangler', 'Encore Rope Wrangler.png'),
  skin('skin_stormchaser_3', 'minion_skin', 'Encore Storm Chaser', 'rare', 'k_stormchaser', 'Encore Storm Chaser.png'),
  skin('skin_tormentor_3', 'minion_skin', 'Encore Tormentor', 'rare', 'dm_tormentor', 'Encore Tormentor.png'),
  skin('skin_wardkeeper_3', 'minion_skin', 'Encore Wardkeeper', 'rare', 'dw_wardkeeper', 'Encore Wardkeeper.png'),
  skin('skin_billings_2', 'minion_skin', 'Encore Billings', 'epic', 'dw_billings', 'Encore Billings.png'),
  skin('skin_blackbelt_5', 'minion_skin', 'Encore Brian', 'epic', 'blackbelt', 'Encore Brian.png'),
  skin('skin_deepdelve_3', 'minion_skin', 'Encore Delvey', 'epic', 'k_deepdelve', 'Encore Delvey.png'),
  skin('skin_drunkdaniel_2', 'minion_skin', 'Encore Drunk Daniel', 'epic', 'dw_drunkdaniel', 'Encore Drunk Daniel.png'),
  skin('skin_flamebeat_3', 'minion_skin', 'Encore Flamebeat', 'epic', 'd2_flamebeat', 'Encore Flamebeat.png'),
  skin('skin_warflame_4', 'minion_skin', 'Encore Flamus', 'epic', 'd2_warflame', 'Encore Flamus.png'),
  skin('skin_hawkus_2', 'minion_skin', 'Encore Hawkus', 'epic', 'b2_hawkus', 'Encore Hawkus.png'),
  skin('skin_joker_4', 'minion_skin', 'Encore Joker', 'epic', 'joker', 'Encore Joker.png'),
  skin('skin_kobabyboldies_4', 'minion_skin', 'Encore Kobebes', 'epic', 'k_kobabyboldies', 'Encore Kobebes.png'),
  skin('skin_solaris_2', 'minion_skin', 'Encore Solaris', 'epic', 'b2_solaris', 'Encore Solaris.png'),
  skin('skin_curator_4', 'minion_skin', 'Encore Soul Defiler', 'epic', 'dm_curator', 'Encore Soul Defiler.png'),
  skin('skin_todd_3', 'minion_skin', 'Encore Todd', 'epic', 'dm_todd', 'Encore Todd.png'),
  skin('skin_alchemist_5', 'minion_skin', 'Encore Brisbane', 'legendary', 'k_alchemist', 'Encore Brisbane.png'),
  skin('skin_elderhorn_4', 'minion_skin', 'Encore Elderhorn', 'legendary', 'b2_elderhorn', 'Encore Elderhorn.png'),
  skin('skin_malphas_4', 'minion_skin', 'Encore Malphas', 'legendary', 'dm_malphas', 'Encore Malphas.png'),
  skin('skin_orivax_5', 'minion_skin', 'Encore Orivax', 'legendary', 'd2_orivax', 'Encore Orivax.png'),
  skin('skin_uron_2', 'minion_skin', 'Encore Uron', 'legendary', 'uron', 'Encore Uron.png'),
  // Skins batch 26, the 8 Bit set (owner 2026-11-27: "and yes add all to the same pr"). Forty Set 2 minions, same pick and tier-to-rarity
  // rule as batch 22. Named "8 Bit <minion>"; names over 20 characters drop a word.
  skin('skin_agent_3', 'minion_skin', '8 Bit Appetite Agent', 'common', 'dm_agent', '8 Bit Appetite Agent.png'),
  skin('skin_bigbrainbilly_4', 'minion_skin', '8 Bit Brain Billy', 'common', 'dw_bigbrainbilly', '8 Bit Brain Billy.png'),
  skin('skin_pouchpincher_6', 'minion_skin', '8 Bit Cheap Date', 'common', 'k_pouchpincher', '8 Bit Cheap Date.png'),
  skin('skin_cinderchef_3', 'minion_skin', '8 Bit Cinderchef', 'common', 'd2_cinderchef', '8 Bit Cinderchef.png'),
  skin('skin_leech_2', 'minion_skin', '8 Bit Leech', 'common', 'dm_leech', '8 Bit Leech.png'),
  skin('skin_mirrorwing_4', 'minion_skin', '8 Bit Mirrorwing', 'common', 'd2_mirrorwing', '8 Bit Mirrorwing.png'),
  skin('skin_packstrider_4', 'minion_skin', '8 Bit Packstrider', 'common', 'b2_packstrider', '8 Bit Packstrider.png'),
  skin('skin_pimm_5', 'minion_skin', '8 Bit Paymaster Pimm', 'common', 'dw_pimm', '8 Bit Paymaster Pimm.png'),
  skin('skin_chipwick_6', 'minion_skin', '8 Bit Prospector', 'common', 'k_chipwick', '8 Bit Prospector.png'),
  skin('skin_deepvein_3', 'minion_skin', '8 Bit Ruby Mender', 'common', 'k_deepvein', '8 Bit Ruby Mender.png'),
  skin('skin_spellsword_6', 'minion_skin', '8 Bit Spellsword', 'common', 'n2_spellsword', '8 Bit Spellsword.png'),
  skin('skin_wolvie_4', 'minion_skin', '8 Bit Wolvie', 'common', 'b2_wolvie', '8 Bit Wolvie.png'),
  skin('skin_arenaheckler_3', 'minion_skin', '8 Bit Arena Heckler', 'rare', 'arenaheckler', '8 Bit Arena Heckler.png'),
  skin('skin_beardsley_2', 'minion_skin', '8 Bit Beardsley', 'rare', 'b2_beardsley', '8 Bit Beardsley.png'),
  skin('skin_blazer_2', 'minion_skin', '8 Bit Blazer', 'rare', 'k_blazer', '8 Bit Blazer.png'),
  skin('skin_brewer_4', 'minion_skin', '8 Bit Brewer', 'rare', 'dw_brewer', '8 Bit Brewer.png'),
  skin('skin_bullseye_3', 'minion_skin', '8 Bit Bullseye', 'rare', 'b2_bullseye', '8 Bit Bullseye.png'),
  skin('skin_butcher_3', 'minion_skin', '8 Bit Butcher', 'rare', 'dm_butcher', '8 Bit Butcher.png'),
  skin('skin_conductor_3', 'minion_skin', '8 Bit Conductor', 'rare', 'n2_conductor', '8 Bit Conductor.png'),
  skin('skin_flutterdrake_2', 'minion_skin', '8 Bit Flutterbutter', 'rare', 'd2_flutterdrake', '8 Bit Flutterbutter.png'),
  skin('skin_gangplank_4', 'minion_skin', '8 Bit Gangplank', 'rare', 'dw_gangplank', '8 Bit Gangplank.png'),
  skin('skin_gasket_4', 'minion_skin', '8 Bit Gasket', 'rare', 'dm_gasket', '8 Bit Gasket.png'),
  skin('skin_jeweler_2', 'minion_skin', '8 Bit Jewel', 'rare', 'k3_jeweler', '8 Bit Jewel.png'),
  skin('skin_chronicler_5', 'minion_skin', '8 Bit Scalefeather', 'rare', 'd2_chronicler', '8 Bit Scalefeather.png'),
  skin('skin_warflame_5', 'minion_skin', '8 Bit Captain Flamus', 'epic', 'd2_warflame', '8 Bit Captain Flamus.png'),
  skin('skin_deepdelve_4', 'minion_skin', '8 Bit Delvey', 'epic', 'k_deepdelve', '8 Bit Delvey.png'),
  skin('skin_chef_2', 'minion_skin', '8 Bit Gary Toast', 'epic', 'dw_chef', '8 Bit Gary Toast.png'),
  skin('skin_grim_2', 'minion_skin', '8 Bit Grim', 'epic', 'grim', '8 Bit Grim.png'),
  skin('skin_hydraskus_2', 'minion_skin', '8 Bit Hydraskus', 'epic', 'dm_hydraskus', '8 Bit Hydraskus.png'),
  skin('skin_karwind_4', 'minion_skin', '8 Bit Karwind', 'epic', 'karwind', '8 Bit Karwind.png'),
  skin('skin_edward_2', 'minion_skin', '8 Bit Keg-hands', 'epic', 'dw_edward', '8 Bit Keg-hands.png'),
  skin('skin_kobabyboldies_5', 'minion_skin', '8 Bit Kobebes', 'epic', 'k_kobabyboldies', '8 Bit Kobebes.png'),
  skin('skin_nimbus_5', 'minion_skin', '8 Bit Nimbus', 'epic', 'nimbus', '8 Bit Nimbus.png'),
  skin('skin_solaris_3', 'minion_skin', '8 Bit Solaris', 'epic', 'b2_solaris', '8 Bit Solaris.png'),
  skin('skin_alchemist_6', 'minion_skin', '8 Bit Brisbane', 'legendary', 'k_alchemist', '8 Bit Brisbane.png'),
  skin('skin_elderhorn_5', 'minion_skin', '8 Bit Elderhorn', 'legendary', 'b2_elderhorn', '8 Bit Elderhorn.png'),
  skin('skin_malphas_5', 'minion_skin', '8 Bit Malphas', 'legendary', 'dm_malphas', '8 Bit Malphas.png'),
  skin('skin_orivax_6', 'minion_skin', '8 Bit Orivax', 'legendary', 'd2_orivax', '8 Bit Orivax.png'),
  skin('skin_runemaster_3', 'minion_skin', '8 Bit Runemaster', 'legendary', 'dw_runemaster', '8 Bit Runemaster.png'),
  skin('skin_yazzus_6', 'minion_skin', '8 Bit Yazzus', 'legendary', 'yazzus', '8 Bit Yazzus.png'),
  // Skins batch 27, the Low Poly set (owner 2026-11-27: "and yes add all to the same pr"). Forty Set 2 minions, same pick and tier-to-rarity
  // rule as batch 22. Named "Low Poly <minion>"; names over 20 characters drop a word.
  skin('skin_broodfire_3', 'minion_skin', 'Low Poly Broodfire', 'common', 'd2_broodfire', 'Low Poly Broodfire.png'),
  skin('skin_buddy_5', 'minion_skin', 'Low Poly Buddy Buddy', 'common', 'buddy', 'Low Poly Buddy Buddy.png'),
  skin('skin_pouchpincher_7', 'minion_skin', 'Low Poly Cheap Date', 'common', 'k_pouchpincher', 'Low Poly Cheap Date.png'),
  skin('skin_embermouth_4', 'minion_skin', 'Low Poly Ember Whelp', 'common', 'd2_embermouth', 'Low Poly Ember Whelp.png'),
  skin('skin_knocked_6', 'minion_skin', 'Low Poly Knocked', 'common', 'dm_knocked', 'Low Poly Knocked.png'),
  skin('skin_chipwick_7', 'minion_skin', 'Low Poly Prospector', 'common', 'k_chipwick', 'Low Poly Prospector.png'),
  skin('skin_faultline_2', 'minion_skin', 'Low Poly Scrapper', 'common', 'k_faultline', 'Low Poly Scrapper.png'),
  skin('skin_kennel_3', 'minion_skin', 'Poly Kennelmaster', 'common', 'kennel', 'Poly Kennelmaster.png'),
  skin('skin_orin_4', 'minion_skin', 'Poly Oathshield Orin', 'common', 'dw_orin', 'Poly Oathshield Orin.png'),
  skin('skin_hank_3', 'minion_skin', 'Poly Right Hand Hank', 'common', 'dm_hank', 'Poly Right Hand Hank.png'),
  skin('skin_manasaber_4', 'minion_skin', 'Poly Void Panther', 'common', 'manasaber', 'Poly Void Panther.png'),
  skin('skin_ironlung_3', 'minion_skin', 'Poly Warhorn Captain', 'common', 'dw_ironlung', 'Poly Warhorn Captain.png'),
  skin('skin_beev_3', 'minion_skin', 'Low Poly Beev', 'rare', 'b2_beev', 'Low Poly Beev.png'),
  skin('skin_veinbreaker_2', 'minion_skin', 'Low Poly Cave Cutter', 'rare', 'k_veinbreaker', 'Low Poly Cave Cutter.png'),
  skin('skin_coinfire_4', 'minion_skin', 'Low Poly Coinfire', 'rare', 'dw_coinfire', 'Low Poly Coinfire.png'),
  skin('skin_hungerling_4', 'minion_skin', 'Low Poly Demon Horse', 'rare', 'dm_hungerling', 'Low Poly Demon Horse.png'),
  skin('skin_raven_3', 'minion_skin', 'Low Poly Raven', 'rare', 'b2_raven', 'Low Poly Raven.png'),
  skin('skin_stewardofspells_2', 'minion_skin', 'Low Poly Steward', 'rare', 'stewardofspells', 'Low Poly Steward.png'),
  skin('skin_tormentor_4', 'minion_skin', 'Low Poly Tormentor', 'rare', 'dm_tormentor', 'Low Poly Tormentor.png'),
  skin('skin_venom_3', 'minion_skin', 'Low Poly Venom', 'rare', 'venom', 'Low Poly Venom.png'),
  skin('skin_dorrin_3', 'minion_skin', 'Poly Baby Gastrid', 'rare', 'dw_dorrin', 'Poly Baby Gastrid.png'),
  skin('skin_chorus_5', 'minion_skin', 'Poly Chorus Drake', 'rare', 'd2_chorus', 'Poly Chorus Drake.png'),
  skin('skin_transcendence_5', 'minion_skin', 'Poly Transcendant', 'rare', 'd2_transcendence', 'Poly Transcendant.png'),
  skin('skin_tunnelcharger_3', 'minion_skin', 'Poly Tunneller Rik', 'rare', 'k_tunnelcharger', 'Poly Tunneller Rik.png'),
  skin('skin_billings_3', 'minion_skin', 'Low Poly Billings', 'epic', 'dw_billings', 'Low Poly Billings.png'),
  skin('skin_boulderdash_3', 'minion_skin', 'Low Poly Boulderdash', 'epic', 'k_boulderdash', 'Low Poly Boulderdash.png'),
  skin('skin_fatecarver_3', 'minion_skin', 'Low Poly Fatecarver', 'epic', 'n2_fatecarver', 'Low Poly Fatecarver.png'),
  skin('skin_radrachel_3', 'minion_skin', 'Low Poly Rad Rachel', 'epic', 'dm_radrachel', 'Low Poly Rad Rachel.png'),
  skin('skin_shrieker_3', 'minion_skin', 'Low Poly Shrieker', 'epic', 'd2_shrieker', 'Low Poly Shrieker.png'),
  skin('skin_spots_4', 'minion_skin', 'Low Poly Spots', 'epic', 'b2_spots', 'Low Poly Spots.png'),
  skin('skin_tort_2', 'minion_skin', 'Low Poly Tort', 'epic', 'b2_tort', 'Low Poly Tort.png'),
  skin('skin_mountainbond_5', 'minion_skin', 'Poly Mountainbond', 'epic', 'dw_mountainbond', 'Poly Mountainbond.png'),
  skin('skin_gemstorm_4', 'minion_skin', 'Poly Party Crasher', 'epic', 'k_gemstorm', 'Poly Party Crasher.png'),
  skin('skin_curator_5', 'minion_skin', 'Poly Soul Defiler', 'epic', 'dm_curator', 'Poly Soul Defiler.png'),
  skin('skin_alchemist_7', 'minion_skin', 'Low Poly Brisbane', 'legendary', 'k_alchemist', 'Low Poly Brisbane.png'),
  skin('skin_elderhorn_6', 'minion_skin', 'Low Poly Elderhorn', 'legendary', 'b2_elderhorn', 'Low Poly Elderhorn.png'),
  skin('skin_malphas_6', 'minion_skin', 'Low Poly Malphas', 'legendary', 'dm_malphas', 'Low Poly Malphas.png'),
  skin('skin_salvatore_2', 'minion_skin', 'Low Poly McKlusky', 'legendary', 'salvatore', 'Low Poly McKlusky.png'),
  skin('skin_orivax_7', 'minion_skin', 'Low Poly Orivax', 'legendary', 'd2_orivax', 'Low Poly Orivax.png'),
  skin('skin_runemaster_4', 'minion_skin', 'Low Poly Runemaster', 'legendary', 'dw_runemaster', 'Low Poly Runemaster.png'),
  // Skins batch 28, the Sports set (owner 2026-11-27: "here is the sports pack skins"). Thirty Set 2 minions, each playing a
  // different sport; same pick and tier-to-rarity rule as batch 22. Named like the earlier sports skins (Golf Midas, Boxing
  // Brewer): the sport, then the minion, dropping a word to stay within 20 characters (Rugby Bearer, Slugger Agent).
  skin('skin_deepvein_4', 'minion_skin', 'Badminton Mender', 'common', 'k_deepvein', 'Badminton Mender.png'),
  skin('skin_striker_6', 'minion_skin', 'Boxing Striker', 'common', 'dw3_striker', 'Boxing Striker.png'),
  skin('skin_leech_3', 'minion_skin', 'Climber Leech', 'common', 'dm_leech', 'Climber Leech.png'),
  skin('skin_orin_5', 'minion_skin', 'Linebacker Orin', 'common', 'dw_orin', 'Linebacker Orin.png'),
  skin('skin_manasaber_5', 'minion_skin', 'Long Jump Panther', 'common', 'manasaber', 'Long Jump Panther.png'),
  skin('skin_pouchpincher_8', 'minion_skin', 'Ping Pong Cheap Date', 'common', 'k_pouchpincher', 'Ping Pong Cheap Date.png'),
  skin('skin_mirrorwing_5', 'minion_skin', 'Skater Mirrorwing', 'common', 'd2_mirrorwing', 'Skater Mirrorwing.png'),
  skin('skin_agent_4', 'minion_skin', 'Slugger Agent', 'common', 'dm_agent', 'Slugger Agent.png'),
  skin('skin_embermouth_5', 'minion_skin', 'Tennis Whelp', 'common', 'd2_embermouth', 'Tennis Whelp.png'),
  skin('skin_bladethrower_3', 'minion_skin', 'Discus Blade Thrower', 'rare', 'dw_bladethrower', 'Discus Blade Thrower.png'),
  skin('skin_grobbus_5', 'minion_skin', 'Hockey Grobbus', 'rare', 'dm_grobbus', 'Hockey Grobbus.png'),
  skin('skin_riverdrake_2', 'minion_skin', 'Kayak Riverback', 'rare', 'd2_riverdrake', 'Kayak Riverback.png'),
  skin('skin_blazer_3', 'minion_skin', 'Motocross Blazer', 'rare', 'k_blazer', 'Motocross Blazer.png'),
  skin('skin_jeweler_3', 'minion_skin', 'Ribbon Jewel', 'rare', 'k3_jeweler', 'Ribbon Jewel.png'),
  skin('skin_standardbearer_3', 'minion_skin', 'Rugby Bearer', 'rare', 'n2_standardbearer', 'Rugby Bearer.png'),
  skin('skin_armadiyo_2', 'minion_skin', 'Skateboard Armadiyo', 'rare', 'b2_armadiyo', 'Skateboard Armadiyo.png'),
  skin('skin_brood_4', 'minion_skin', 'Volleyball Matron', 'rare', 'brood', 'Volleyball Matron.png'),
  skin('skin_seaurchin_4', 'minion_skin', 'Water Polo Urchin', 'rare', 'seaurchin', 'Water Polo Urchin.png'),
  skin('skin_gemstorm_5', 'minion_skin', 'BMX Party Crasher', 'epic', 'k_gemstorm', 'BMX Party Crasher.png'),
  skin('skin_jumbo_3', 'minion_skin', 'Bowling Enigma', 'epic', 'dm_jumbo', 'Bowling Enigma.png'),
  skin('skin_joker_5', 'minion_skin', 'Fencing Joker', 'epic', 'joker', 'Fencing Joker.png'),
  skin('skin_nimbus_6', 'minion_skin', 'Slam Dunk Nimbus', 'epic', 'nimbus', 'Slam Dunk Nimbus.png'),
  skin('skin_mammoth_3', 'minion_skin', 'Snowboard Wooly', 'epic', 'b2_mammoth', 'Snowboard Wooly.png'),
  skin('skin_grimoire_4', 'minion_skin', 'Soccer Grimoire', 'epic', 'd2_grimoire', 'Soccer Grimoire.png'),
  skin('skin_spots_5', 'minion_skin', 'Sprinter Spots', 'epic', 'b2_spots', 'Sprinter Spots.png'),
  skin('skin_edward_3', 'minion_skin', 'Weightlifter Edward', 'epic', 'dw_edward', 'Weightlifter Edward.png'),
  skin('skin_alchemist_8', 'minion_skin', 'Archer Brisbane', 'legendary', 'k_alchemist', 'Archer Brisbane.png'),
  skin('skin_salvatore_3', 'minion_skin', 'Golf McKlusky', 'legendary', 'salvatore', 'Golf McKlusky.png'),
  skin('skin_runemaster_5', 'minion_skin', 'Hammer Runemaster', 'legendary', 'dw_runemaster', 'Hammer Runemaster.png'),
  skin('skin_orivax_8', 'minion_skin', 'Surfer Orivax', 'legendary', 'd2_orivax', 'Surfer Orivax.png'),
  // Skins batch 29, the Stained Glass set (owner 2026-11-27: "here is tehe Stained Glass minions for the stained glass pack").
  // Forty Set 2 minions as cathedral windows; same pick and tier-to-rarity rule as batch 22. Named "Stained Glass <minion>",
  // or "Glass <minion>" (after Glass Guardian) when that keeps the name within 20 characters.
  skin('skin_broodfire_4', 'minion_skin', 'Glass Broodfire', 'common', 'd2_broodfire', 'Glass Broodfire.png'),
  skin('skin_buddy_6', 'minion_skin', 'Glass Buddy Buddy', 'common', 'buddy', 'Glass Buddy Buddy.png'),
  skin('skin_pouchpincher_9', 'minion_skin', 'Glass Cheap Date', 'common', 'k_pouchpincher', 'Glass Cheap Date.png'),
  skin('skin_cinderchef_4', 'minion_skin', 'Glass Cinderchef', 'common', 'd2_cinderchef', 'Glass Cinderchef.png'),
  skin('skin_kennel_4', 'minion_skin', 'Glass Kennelmaster', 'common', 'kennel', 'Glass Kennelmaster.png'),
  skin('skin_impoverseer_4', 'minion_skin', 'Glass Overseer', 'common', 'impoverseer', 'Glass Overseer.png'),
  skin('skin_packstrider_5', 'minion_skin', 'Glass Packstrider', 'common', 'b2_packstrider', 'Glass Packstrider.png'),
  skin('skin_pimm_6', 'minion_skin', 'Glass Paymaster Pimm', 'common', 'dw_pimm', 'Glass Paymaster Pimm.png'),
  skin('skin_deepvein_5', 'minion_skin', 'Glass Ruby Mender', 'common', 'k_deepvein', 'Glass Ruby Mender.png'),
  skin('skin_beggy_5', 'minion_skin', 'Stained Glass Beggy', 'common', 'k_beggy', 'Stained Glass Beggy.png'),
  skin('skin_bigbrainbilly_5', 'minion_skin', 'Stained Glass Billy', 'common', 'dw_bigbrainbilly', 'Stained Glass Billy.png'),
  skin('skin_leech_4', 'minion_skin', 'Stained Glass Leech', 'common', 'dm_leech', 'Stained Glass Leech.png'),
  skin('skin_armadiyo_3', 'minion_skin', 'Glass Armadiyo', 'rare', 'b2_armadiyo', 'Glass Armadiyo.png'),
  skin('skin_assembler_2', 'minion_skin', 'Glass Assembler', 'rare', 'k_assembler', 'Glass Assembler.png'),
  skin('skin_gourmand_4', 'minion_skin', 'Glass Bob Blart', 'rare', 'dm_gourmand', 'Glass Bob Blart.png'),
  skin('skin_conductor_4', 'minion_skin', 'Glass Conductor', 'rare', 'n2_conductor', 'Glass Conductor.png'),
  skin('skin_scalechanter_5', 'minion_skin', 'Glass Earthbreaker', 'rare', 'd2_scalechanter', 'Glass Earthbreaker.png'),
  skin('skin_gangplank_5', 'minion_skin', 'Glass Gangplank', 'rare', 'dw_gangplank', 'Glass Gangplank.png'),
  skin('skin_grobbus_6', 'minion_skin', 'Glass Grobbus', 'rare', 'dm_grobbus', 'Glass Grobbus.png'),
  skin('skin_roomworks_3', 'minion_skin', 'Glass Roomworks', 'rare', 'd2_roomworks', 'Glass Roomworks.png'),
  skin('skin_seaurchin_5', 'minion_skin', 'Glass Sea Urchin', 'rare', 'seaurchin', 'Glass Sea Urchin.png'),
  skin('skin_sharpshooter_3', 'minion_skin', 'Glass Sharpshooter', 'rare', 'dw_sharpshooter', 'Glass Sharpshooter.png'),
  skin('skin_stormchaser_4', 'minion_skin', 'Glass Storm Chaser', 'rare', 'k_stormchaser', 'Glass Storm Chaser.png'),
  skin('skin_tauntbreaker_3', 'minion_skin', 'Glass Tauntbreaker', 'rare', 'tauntbreaker', 'Glass Tauntbreaker.png'),
  skin('skin_warflame_6', 'minion_skin', 'Glass Captain Flamus', 'epic', 'd2_warflame', 'Glass Captain Flamus.png'),
  skin('skin_crownvein_3', 'minion_skin', 'Glass Crownvein', 'epic', 'k_crownvein', 'Glass Crownvein.png'),
  skin('skin_felspikes_4', 'minion_skin', 'Glass Fel Spikes', 'epic', 'dm_felspikes', 'Glass Fel Spikes.png'),
  skin('skin_hydraskus_3', 'minion_skin', 'Glass Hydraskus', 'epic', 'dm_hydraskus', 'Glass Hydraskus.png'),
  skin('skin_jenkins_4', 'minion_skin', 'Glass Jensen & Fi', 'epic', 'jenkins', 'Glass Jensen & Fi.png'),
  skin('skin_foreman_5', 'minion_skin', 'Glass Kringle', 'epic', 'dw_foreman', 'Glass Kringle.png'),
  skin('skin_sunmane_2', 'minion_skin', 'Glass Sunmane', 'epic', 'b2_sunmane', 'Glass Sunmane.png'),
  skin('skin_tapkeeper_4', 'minion_skin', 'Glass Tapkeeper', 'epic', 'dw_tapkeeper', 'Glass Tapkeeper.png'),
  skin('skin_florida_3', 'minion_skin', 'Glass Vicious', 'epic', 'b2_florida', 'Glass Vicious.png'),
  skin('skin_blazingkeeper_5', 'minion_skin', 'Glass Warpath', 'epic', 'd2_blazingkeeper', 'Glass Warpath.png'),
  skin('skin_deepdelve_5', 'minion_skin', 'Stained Glass Delvey', 'epic', 'k_deepdelve', 'Stained Glass Delvey.png'),
  skin('skin_alchemist_9', 'minion_skin', 'Glass Brisbane', 'legendary', 'k_alchemist', 'Glass Brisbane.png'),
  skin('skin_elderhorn_7', 'minion_skin', 'Glass Elderhorn', 'legendary', 'b2_elderhorn', 'Glass Elderhorn.png'),
  skin('skin_runemaster_6', 'minion_skin', 'Glass Runemaster', 'legendary', 'dw_runemaster', 'Glass Runemaster.png'),
  skin('skin_orivax_9', 'minion_skin', 'Stained Glass Orivax', 'legendary', 'd2_orivax', 'Stained Glass Orivax.png'),
  skin('skin_zyff_3', 'minion_skin', 'Stained Glass Zyff', 'legendary', 'zyff', 'Stained Glass Zyff.png'),
  // Skins batch 30, the Sci-Fi set (owner 2026-11-27: "here are the scifi skins pack"). Forty Set 2 minions in sleek sci-fi
  // armour; same pick and tier-to-rarity rule as batch 22. Named "Sci-Fi <minion>", dropping a word to stay within 20 characters.
  skin('skin_beggy_6', 'minion_skin', 'Sci-Fi Beggy', 'common', 'k_beggy', 'Sci-Fi Beggy.png'),
  skin('skin_buddy_7', 'minion_skin', 'Sci-Fi Buddy Buddy', 'common', 'buddy', 'Sci-Fi Buddy Buddy.png'),
  skin('skin_pouchpincher_10', 'minion_skin', 'Sci-Fi Cheap Date', 'common', 'k_pouchpincher', 'Sci-Fi Cheap Date.png'),
  skin('skin_embermouth_6', 'minion_skin', 'Sci-Fi Ember Whelp', 'common', 'd2_embermouth', 'Sci-Fi Ember Whelp.png'),
  skin('skin_hank_4', 'minion_skin', 'Sci-Fi Hank', 'common', 'dm_hank', 'Sci-Fi Hank.png'),
  skin('skin_leech_5', 'minion_skin', 'Sci-Fi Leech', 'common', 'dm_leech', 'Sci-Fi Leech.png'),
  skin('skin_mirrorwing_6', 'minion_skin', 'Sci-Fi Mirrorwing', 'common', 'd2_mirrorwing', 'Sci-Fi Mirrorwing.png'),
  skin('skin_pimm_7', 'minion_skin', 'Sci-Fi Pimm', 'common', 'dw_pimm', 'Sci-Fi Pimm.png'),
  skin('skin_faultline_3', 'minion_skin', 'Sci-Fi Scrapper', 'common', 'k_faultline', 'Sci-Fi Scrapper.png'),
  skin('skin_trex_4', 'minion_skin', 'Sci-Fi T-Rex', 'common', 'b2_trex', 'Sci-Fi T-Rex.png'),
  skin('skin_manasaber_6', 'minion_skin', 'Sci-Fi Void Panther', 'common', 'manasaber', 'Sci-Fi Void Panther.png'),
  skin('skin_ironlung_4', 'minion_skin', 'Sci-Fi Warhorn', 'common', 'dw_ironlung', 'Sci-Fi Warhorn.png'),
  skin('skin_arenaheckler_4', 'minion_skin', 'Sci-Fi Arena Heckler', 'rare', 'arenaheckler', 'Sci-Fi Arena Heckler.png'),
  skin('skin_armadiyo_4', 'minion_skin', 'Sci-Fi Armadiyo', 'rare', 'b2_armadiyo', 'Sci-Fi Armadiyo.png'),
  skin('skin_assembler_3', 'minion_skin', 'Sci-Fi Assembler', 'rare', 'k_assembler', 'Sci-Fi Assembler.png'),
  skin('skin_dorrin_4', 'minion_skin', 'Sci-Fi Baby Gastrid', 'rare', 'dw_dorrin', 'Sci-Fi Baby Gastrid.png'),
  skin('skin_beardsley_3', 'minion_skin', 'Sci-Fi Beardsley', 'rare', 'b2_beardsley', 'Sci-Fi Beardsley.png'),
  skin('skin_coinfire_5', 'minion_skin', 'Sci-Fi Coinfire', 'rare', 'dw_coinfire', 'Sci-Fi Coinfire.png'),
  skin('skin_conductor_5', 'minion_skin', 'Sci-Fi Conductor', 'rare', 'n2_conductor', 'Sci-Fi Conductor.png'),
  skin('skin_hungerling_5', 'minion_skin', 'Sci-Fi Demon Horse', 'rare', 'dm_hungerling', 'Sci-Fi Demon Horse.png'),
  skin('skin_scalechanter_6', 'minion_skin', 'Sci-Fi Earthbreaker', 'rare', 'd2_scalechanter', 'Sci-Fi Earthbreaker.png'),
  skin('skin_flutterdrake_3', 'minion_skin', 'Sci-Fi Flutterbutter', 'rare', 'd2_flutterdrake', 'Sci-Fi Flutterbutter.png'),
  skin('skin_tunnelcharger_4', 'minion_skin', 'Sci-Fi Tunneller Rik', 'rare', 'k_tunnelcharger', 'Sci-Fi Tunneller Rik.png'),
  skin('skin_anvilshade_3', 'minion_skin', 'Sci-Fi Anvilshade', 'epic', 'dw_anvilshade', 'Sci-Fi Anvilshade.png'),
  skin('skin_felspikes_5', 'minion_skin', 'Sci-Fi Fel Spikes', 'epic', 'dm_felspikes', 'Sci-Fi Fel Spikes.png'),
  skin('skin_warflame_7', 'minion_skin', 'Sci-Fi Flamus', 'epic', 'd2_warflame', 'Sci-Fi Flamus.png'),
  skin('skin_grevlin_4', 'minion_skin', 'Sci-Fi Grevlin & Co', 'epic', 'dm_grevlin', 'Sci-Fi Grevlin & Co.png'),
  skin('skin_joker_6', 'minion_skin', 'Sci-Fi Joker', 'epic', 'joker', 'Sci-Fi Joker.png'),
  skin('skin_paragon_2', 'minion_skin', 'Sci-Fi Paragon', 'epic', 'n2_paragon', 'Sci-Fi Paragon.png'),
  skin('skin_gemstorm_6', 'minion_skin', 'Sci-Fi Party Crasher', 'epic', 'k_gemstorm', 'Sci-Fi Party Crasher.png'),
  skin('skin_portsmith_3', 'minion_skin', 'Sci-Fi Portsmith', 'epic', 'k_portsmith', 'Sci-Fi Portsmith.png'),
  skin('skin_shrieker_4', 'minion_skin', 'Sci-Fi Shrieker', 'epic', 'd2_shrieker', 'Sci-Fi Shrieker.png'),
  skin('skin_solaris_4', 'minion_skin', 'Sci-Fi Solaris', 'epic', 'b2_solaris', 'Sci-Fi Solaris.png'),
  skin('skin_thane_4', 'minion_skin', 'Sci-Fi Thane', 'epic', 'dw_thane', 'Sci-Fi Thane.png'),
  skin('skin_tort_3', 'minion_skin', 'Sci-Fi Tort', 'epic', 'b2_tort', 'Sci-Fi Tort.png'),
  skin('skin_alchemist_10', 'minion_skin', 'Sci-Fi Brisbane', 'legendary', 'k_alchemist', 'Sci-Fi Brisbane.png'),
  skin('skin_elderhorn_8', 'minion_skin', 'Sci-Fi Elderhorn', 'legendary', 'b2_elderhorn', 'Sci-Fi Elderhorn.png'),
  skin('skin_malphas_7', 'minion_skin', 'Sci-Fi Malphas', 'legendary', 'dm_malphas', 'Sci-Fi Malphas.png'),
  skin('skin_orivax_10', 'minion_skin', 'Sci-Fi Orivax', 'legendary', 'd2_orivax', 'Sci-Fi Orivax.png'),
  skin('skin_uron_3', 'minion_skin', 'Sci-Fi Uron', 'legendary', 'uron', 'Sci-Fi Uron.png'),
  // Skins batch 31, the Watercolor set (owner 2026-12-06: "here are the 30 units to add to the watercolor set"). The thirty
  // Set 2 minions with the fewest skins, repainted in watercolor, for the Watercolor Pack. Rarity is a spread the owner
  // chose ("Spread like 8 Bit"): 8 Common, 9 Rare, 9 Epic, 4 Legendary, the busiest paintings higher. Named
  // "Watercolor <minion>", dropping a word to stay within 20 characters, or "Aqua <minion>" when even that will not fit.
  skin('skin_reflektion_1', 'minion_skin', 'Aqua Reflektion', 'common', 'k_reflektion', 'Watercolor Reflektion.png'),
  skin('skin_voicekeeper_3', 'minion_skin', 'Aqua Voicekeeper', 'common', 'd2_voicekeeper', 'Watercolor Voicekeeper.png'),
  skin('skin_beetle_4', 'minion_skin', 'Watercolor Beetle', 'common', 'beetle', 'Watercolor Runic Beetle.png'),
  skin('skin_beev_4', 'minion_skin', 'Watercolor Beev', 'common', 'b2_beev', 'Watercolor Beev.png'),
  skin('skin_bullseye_4', 'minion_skin', 'Watercolor Bullseye', 'common', 'b2_bullseye', 'Watercolor Bullseye.png'),
  skin('skin_humphry_2', 'minion_skin', 'Watercolor Humphry', 'common', 'd2_humphry', 'Watercolor Humphry.png'),
  skin('skin_splitpick_1', 'minion_skin', 'Watercolor Pickles', 'common', 'k3_splitpick', 'Watercolor Pickles.png'),
  skin('skin_faultline_4', 'minion_skin', 'Watercolor Scrapper', 'common', 'k_faultline', 'Watercolor Scrapper.png'),
  skin('skin_aleus_1', 'minion_skin', 'Watercolor Aleus', 'rare', 'dw_aleus', 'Watercolor Aleus.png'),
  skin('skin_blazer_4', 'minion_skin', 'Watercolor Blazer', 'rare', 'k_blazer', 'Watercolor Blazer.png'),
  skin('skin_derenor_1', 'minion_skin', 'Watercolor Derenor', 'rare', 'b2_derenor', 'Watercolor Derenor.png'),
  skin('skin_e3frank_1', 'minion_skin', 'Watercolor Frank', 'rare', 'e3_frank', 'Watercolor Alchemist Frank.png'),
  skin('skin_grim_3', 'minion_skin', 'Watercolor Grim', 'rare', 'grim', 'Watercolor Grim.png'),
  skin('skin_velvet_2', 'minion_skin', 'Watercolor Huggies', 'rare', 'dm_velvet', 'Watercolor Big Huggies.png'),
  skin('skin_n3indy_1', 'minion_skin', 'Watercolor Indy', 'rare', 'n3_indy', 'Watercolor Indy.png'),
  skin('skin_stewardofspells_3', 'minion_skin', 'Watercolor Steward', 'rare', 'stewardofspells', 'Watercolor Steward of Spells.png'),
  skin('skin_spellkeeper_2', 'minion_skin', 'Watercolor Warden', 'rare', 'd2_spellkeeper', 'Watercolor Spell Warden.png'),
  skin('skin_roarcollector_2', 'minion_skin', 'Aqua Roarcollector', 'epic', 'd2_roarcollector', 'Watercolor Roarcollector.png'),
  skin('skin_butcher_4', 'minion_skin', 'Watercolor Butcher', 'epic', 'dm_butcher', 'Watercolor Contract Butcher.png'),
  skin('skin_chef_3', 'minion_skin', 'Watercolor Chef Gary', 'epic', 'dw_chef', 'Watercolor Chef Gary Toast.png'),
  skin('skin_candleconduit_1', 'minion_skin', 'Watercolor Conduit', 'epic', 'k_candleconduit', 'Watercolor Candle Conduit.png'),
  skin('skin_veinbreaker_3', 'minion_skin', 'Watercolor Cutter', 'epic', 'k_veinbreaker', 'Watercolor Cave Cutter.png'),
  skin('skin_drunkdaniel_3', 'minion_skin', 'Watercolor Daniel', 'epic', 'dw_drunkdaniel', 'Watercolor Drunk Daniel.png'),
  skin('skin_defender_1', 'minion_skin', 'Watercolor Defender', 'epic', 'n3_defender', 'Watercolor Defender.png'),
  skin('skin_hawkus_3', 'minion_skin', 'Watercolor Hawkus', 'epic', 'b2_hawkus', 'Watercolor Hawkus.png'),
  skin('skin_kobe_3', 'minion_skin', 'Watercolor Kobe', 'epic', 'k_kobe', 'Watercolor Kobe.png'),
  skin('skin_paragon_3', 'minion_skin', 'Watercolor Paragon', 'legendary', 'n2_paragon', 'Watercolor Paragon.png'),
  skin('skin_riverdrake_3', 'minion_skin', 'Watercolor Riverback', 'legendary', 'd2_riverdrake', 'Watercolor Riverback.png'),
  skin('skin_shepherd_3', 'minion_skin', 'Watercolor Shepherd', 'legendary', 'dm_shepherd', 'Watercolor Legion Shepherd.png'),
  skin('skin_sunmane_3', 'minion_skin', 'Watercolor Sunmane', 'legendary', 'b2_sunmane', 'Watercolor Sunmane.png'),
  // Skins batch 32, the Chibi set (owner 2026-12-07: "here are the 40 skins"). Twenty Set 2 minions and twenty heroes,
  // redrawn as chibi, for the Chibi Pack: the first style pack with hero skins. Rarity is the owner-picked scaled spread
  // ("Scaled spread"): 11 Common, 12 Rare, 12 Epic, 5 Legendary across both halves, the busiest paintings higher. Named
  // "Chibi <name>", dropping words to stay within 20 characters and 4 words.
  skin('skin_aleus_2', 'minion_skin', 'Chibi Aleus', 'common', 'dw_aleus', 'Chibi Aleus.png'),
  skin('skin_felspikes_6', 'minion_skin', 'Chibi Fel Spikes', 'common', 'dm_felspikes', 'Chibi Fel Spikes.png'),
  skin('skin_grim_4', 'minion_skin', 'Chibi Grim', 'common', 'grim', 'Chibi Grim.png'),
  skin('skin_lastlight_6', 'minion_skin', 'Chibi Lastlight', 'common', 'n2_lastlight', 'Chibi Lastlight.png'),
  skin('skin_scalefeather_4', 'minion_skin', 'Chibi Mushy', 'common', 'd2_scalefeather', 'Chibi Mushy.png'),
  skin('skin_impoverseer_5', 'minion_skin', 'Chibi Overseer', 'common', 'impoverseer', 'Chibi Overseer.png'),
  skin('skin_reflektion_2', 'minion_skin', 'Chibi Reflektion', 'common', 'k_reflektion', 'Chibi Reflektion.png'),
  skin('skin_salvatore_4', 'minion_skin', 'Chibi Salvatore', 'common', 'salvatore', 'Chibi Salvatore McKlusky.png'),
  skin('skin_billings_4', 'minion_skin', 'Chibi Billings', 'rare', 'dw_billings', 'Chibi Billings.png'),
  skin('skin_conductor_6', 'minion_skin', 'Chibi Conductor', 'rare', 'n2_conductor', 'Chibi Conductor.png'),
  skin('skin_fatecarver_4', 'minion_skin', 'Chibi Fatecarver', 'rare', 'n2_fatecarver', 'Chibi Fatecarver.png'),
  skin('skin_deepvein_6', 'minion_skin', 'Chibi Ruby Mender', 'rare', 'k_deepvein', 'Chibi Ruby Mender.png'),
  skin('skin_chronicler_6', 'minion_skin', 'Chibi Scalefeather', 'rare', 'd2_chronicler', 'Chibi Scalefeather.png'),
  skin('skin_tormentor_5', 'minion_skin', 'Chibi Tormentor', 'rare', 'dm_tormentor', 'Chibi Market Tormentor.png'),
  skin('skin_agent_5', 'minion_skin', 'Chibi Appetite Agent', 'epic', 'dm_agent', 'Chibi Appetite Agent.png'),
  skin('skin_bigbrainbilly_6', 'minion_skin', 'Chibi Big Billy', 'epic', 'dw_bigbrainbilly', 'Chibi Big Brain Billy.png'),
  skin('skin_gasket_5', 'minion_skin', 'Chibi Gasket', 'epic', 'dm_gasket', 'Chibi Gasket.png'),
  skin('skin_stewardofspells_4', 'minion_skin', 'Chibi Steward', 'epic', 'stewardofspells', 'Chibi Steward of Spells.png'),
  skin('skin_assembler_4', 'minion_skin', 'Chibi Assembler', 'legendary', 'k_assembler', 'Chibi Assembler.png'),
  skin('skin_warflame_8', 'minion_skin', 'Chibi Captain Flamus', 'legendary', 'd2_warflame', 'Chibi Captain Flamus.png'),
  skin('skin_cassen_1', 'hero_skin', 'Chibi Cassen', 'common', 'cassen', 'Chibi Cassen.png'),
  skin('skin_rayse_3', 'hero_skin', 'Chibi Rayse', 'common', 'rayse', 'Chibi Rayse.png'),
  skin('skin_rossler_1', 'hero_skin', 'Chibi Rossler', 'common', 'rossler', 'Chibi Rossler.png'),
  skin('skin_brackus_3', 'hero_skin', 'Chibi Brackus', 'rare', 'brackus', 'Chibi Brackus.png'),
  skin('skin_flash_1', 'hero_skin', 'Chibi Flash', 'rare', 'flash', 'Chibi Flash.png'),
  skin('skin_flint_1', 'hero_skin', 'Chibi Foreman Flint', 'rare', 'flint', 'Chibi Foreman Flint.png'),
  skin('skin_gorun_1', 'hero_skin', 'Chibi Gorun', 'rare', 'gorun', 'Chibi Gorun.png'),
  skin('skin_hermithank_2', 'hero_skin', 'Chibi Tradesman', 'rare', 'hermithank', 'Chibi Tradesman.png'),
  skin('skin_xerox_1', 'hero_skin', 'Chibi Xerox', 'rare', 'xerox', 'Chibi Xerox.png'),
  skin('skin_albus_2', 'hero_skin', 'Chibi Albus', 'epic', 'albus', 'Chibi Albus.png'),
  skin('skin_discodan_1', 'hero_skin', 'Chibi Disco Dan', 'epic', 'discodan', 'Chibi Disco Dan.png'),
  skin('skin_gambler_1', 'hero_skin', 'Chibi Gambler', 'epic', 'gambler', 'Chibi Gambler.png'),
  skin('skin_gorr_1', 'hero_skin', 'Chibi Gorr', 'epic', 'gorr', 'Chibi Gorr.png'),
  skin('skin_merrin_3', 'hero_skin', 'Chibi Merrin', 'epic', 'merrin', 'Chibi Merrin.png'),
  skin('skin_baggerben_1', 'hero_skin', 'Chibi Rascal', 'epic', 'baggerben', 'Chibi Rascal.png'),
  skin('skin_soren_3', 'hero_skin', 'Chibi Soren', 'epic', 'soren', 'Chibi Soren.png'),
  skin('skin_warden_2', 'hero_skin', 'Chibi Warden', 'epic', 'warden', 'Chibi Warden.png'),
  skin('skin_frank_4', 'hero_skin', 'Chibi Frantic Frank', 'legendary', 'frank', 'Chibi Frantic Frank.png'),
  skin('skin_membrance_2', 'hero_skin', 'Chibi Membrance', 'legendary', 'membrance', 'Chibi Membrance.png'),
  skin('skin_risen_3', 'hero_skin', 'Chibi Risen', 'legendary', 'risen', 'Chibi Lord of the Risen.png'),
  // Skins batch 20 (owner 2026-11-12: "added some priestess skins in our skins folder"): the first three skins for
  // Skins batch 33, Chibi minions batch 2 (owner 2026-12-07: "add these to the chibi pack"). Twenty more Set 2 minions
  // redrawn as chibi for the Chibi Pack, at batch 32's minion spread: 8 Common, 6 Rare, 4 Epic, 2 Legendary, the busiest
  // paintings higher. Named "Chibi <name>" within 20 characters (Contract Butcher becomes Chibi Butcher).
  skin('skin_arenaheckler_5', 'minion_skin', 'Chibi Arena Heckler', 'common', 'arenaheckler', 'Chibi Arena Heckler.png'),
  skin('skin_beardsley_4', 'minion_skin', 'Chibi Beardsley', 'common', 'b2_beardsley', 'Chibi Beardsley.png'),
  skin('skin_bullseye_5', 'minion_skin', 'Chibi Bullseye', 'common', 'b2_bullseye', 'Chibi Bullseye.png'),
  skin('skin_veinbreaker_4', 'minion_skin', 'Chibi Cave Cutter', 'common', 'k_veinbreaker', 'Chibi Cave Cutter.png'),
  skin('skin_cinderchef_5', 'minion_skin', 'Chibi Cinderchef', 'common', 'd2_cinderchef', 'Chibi Cinderchef.png'),
  skin('skin_portsmith_4', 'minion_skin', 'Chibi Portsmith', 'common', 'k_portsmith', 'Chibi Portsmith.png'),
  skin('skin_sharpshooter_4', 'minion_skin', 'Chibi Sharpshooter', 'common', 'dw_sharpshooter', 'Chibi Sharpshooter.png'),
  skin('skin_trex_5', 'minion_skin', 'Chibi T-Rex', 'common', 'b2_trex', 'Chibi T-Rex.png'),
  skin('skin_broodfire_5', 'minion_skin', 'Chibi Broodfire', 'rare', 'd2_broodfire', 'Chibi Broodfire.png'),
  skin('skin_butcher_5', 'minion_skin', 'Chibi Butcher', 'rare', 'dm_butcher', 'Chibi Contract Butcher.png'),
  skin('skin_jumbo_4', 'minion_skin', 'Chibi Enigma', 'rare', 'dm_jumbo', 'Chibi Enigma.png'),
  skin('skin_nimbus_7', 'minion_skin', 'Chibi Nimbus', 'rare', 'nimbus', 'Chibi Nimbus.png'),
  skin('skin_stormchaser_5', 'minion_skin', 'Chibi Storm Chaser', 'rare', 'k_stormchaser', 'Chibi Storm Chaser.png'),
  skin('skin_tunnelcharger_5', 'minion_skin', 'Chibi Tunneller Rik', 'rare', 'k_tunnelcharger', 'Chibi Tunneller Rik.png'),
  skin('skin_echohorn_6', 'minion_skin', 'Chibi Echohorn', 'epic', 'b2_echohorn', 'Chibi Echohorn.png'),
  skin('skin_geode_5', 'minion_skin', 'Chibi Geode Guardian', 'epic', 'k_geode', 'Chibi Geode Guardian.png'),
  skin('skin_orivax_11', 'minion_skin', 'Chibi Orivax', 'epic', 'd2_orivax', 'Chibi Orivax.png'),
  skin('skin_tauntbreaker_4', 'minion_skin', 'Chibi Tauntbreaker', 'epic', 'tauntbreaker', 'Chibi Tauntbreaker.png'),
  skin('skin_hydraskus_4', 'minion_skin', 'Chibi Hydraskus', 'legendary', 'dm_hydraskus', 'Chibi Hydraskus.png'),
  skin('skin_karwind_5', 'minion_skin', 'Chibi Karwind', 'legendary', 'karwind', 'Chibi Karwind.png'),
  // Skins batch 34, the first style-pack hero skins outside Chibi (owner 2026-12-07: the Crayon, Low Poly, 8 Bit,
  // Sketchbook and Stained Glass hero zips, then "i want all of the hero skins ... we added in this"). A hundred hero skins,
  // twenty per pack, made from the per-pack hero kits. Rarity repeats the Chibi hero spread (R-PROG-SKINS-32) per pack: 3
  // Common, 6 Rare, 8 Epic, 3 Legendary, the busiest paintings higher. Named after each set's minion skins ("Sketch <hero>",
  // "Glass <hero>"), shortened to 20 characters: Poly Emerald Warden, 8 Bit Keshi, 8 Bit Risen, Glass Risen.
  skin('skin_kindness_1', 'hero_skin', 'Crayon Kindness', 'legendary', 'kindness', 'Crayon Kindness.png'),
  skin('skin_midas_6', 'hero_skin', 'Crayon Midas', 'legendary', 'midas', 'Crayon Midas.png'),
  skin('skin_rayse_4', 'hero_skin', 'Crayon Rayse', 'legendary', 'rayse', 'Crayon Rayse.png'),
  skin('skin_albus_3', 'hero_skin', 'Crayon Albus', 'epic', 'albus', 'Crayon Albus.png'),
  skin('skin_darah_3', 'hero_skin', 'Crayon Darah', 'epic', 'darah', 'Crayon Darah.png'),
  skin('skin_gorr_2', 'hero_skin', 'Crayon Gorr', 'epic', 'gorr', 'Crayon Gorr.png'),
  skin('skin_gorun_2', 'hero_skin', 'Crayon Gorun', 'epic', 'gorun', 'Crayon Gorun.png'),
  skin('skin_juggler_1', 'hero_skin', 'Crayon Juggler', 'epic', 'juggler', 'Crayon Juggler.png'),
  skin('skin_merrin_4', 'hero_skin', 'Crayon Merrin', 'epic', 'merrin', 'Crayon Merrin.png'),
  skin('skin_priestess_4', 'hero_skin', 'Crayon Priestess', 'epic', 'priestess', 'Crayon Priestess.png'),
  skin('skin_underdweller_1', 'hero_skin', 'Crayon Underdweller', 'epic', 'underdweller', 'Crayon Underdweller.png'),
  skin('skin_cindy_1', 'hero_skin', 'Crayon Cindy', 'rare', 'cindy', 'Crayon Cindy.png'),
  skin('skin_gambler_2', 'hero_skin', 'Crayon Gambler', 'rare', 'gambler', 'Crayon Gambler.png'),
  skin('skin_indy_2', 'hero_skin', 'Crayon Indy', 'rare', 'indy', 'Crayon Indy.png'),
  skin('skin_magician_1', 'hero_skin', 'Crayon Magician', 'rare', 'magician', 'Crayon Magician.png'),
  skin('skin_mimic_1', 'hero_skin', 'Crayon Mimic', 'rare', 'mimic', 'Crayon Mimic.png'),
  skin('skin_hermithank_3', 'hero_skin', 'Crayon Tradesman', 'rare', 'hermithank', 'Crayon Tradesman.png'),
  skin('skin_cassen_2', 'hero_skin', 'Crayon Cassen', 'common', 'cassen', 'Crayon Cassen.png'),
  skin('skin_flash_2', 'hero_skin', 'Crayon Flash', 'common', 'flash', 'Crayon Flash.png'),
  skin('skin_xerox_2', 'hero_skin', 'Crayon Xerox', 'common', 'xerox', 'Crayon Xerox.png'),
  skin('skin_discodan_2', 'hero_skin', 'Low Poly Disco Dan', 'legendary', 'discodan', 'Low Poly Disco Dan.png'),
  skin('skin_repete_1', 'hero_skin', 'Low Poly Re-Pete', 'legendary', 'repete', 'Low Poly Re-Pete.png'),
  skin('skin_soren_4', 'hero_skin', 'Low Poly Soren', 'legendary', 'soren', 'Low Poly Soren.png'),
  skin('skin_darah_4', 'hero_skin', 'Low Poly Darah', 'epic', 'darah', 'Low Poly Darah.png'),
  skin('skin_drakko_1', 'hero_skin', 'Low Poly Drakko', 'epic', 'drakko', 'Low Poly Drakko.png'),
  skin('skin_vale_1', 'hero_skin', 'Low Poly Emissary', 'epic', 'vale', 'Low Poly Emissary.png'),
  skin('skin_gambler_3', 'hero_skin', 'Low Poly Gambler', 'epic', 'gambler', 'Low Poly Gambler.png'),
  skin('skin_gildmaster_1', 'hero_skin', 'Low Poly Gildmaster', 'epic', 'gildmaster', 'Low Poly Gildmaster.png'),
  skin('skin_juggler_2', 'hero_skin', 'Low Poly Juggler', 'epic', 'juggler', 'Low Poly Juggler.png'),
  skin('skin_priestess_5', 'hero_skin', 'Low Poly Priestess', 'epic', 'priestess', 'Low Poly Priestess.png'),
  skin('skin_warden_3', 'hero_skin', 'Low Poly Warden', 'epic', 'warden', 'Low Poly Warden.png'),
  skin('skin_emeraldwarden_2', 'hero_skin', 'Poly Emerald Warden', 'rare', 'emeraldwarden', 'Low Poly Emerald Warden.png'),
  skin('skin_flash_3', 'hero_skin', 'Low Poly Flash', 'rare', 'flash', 'Low Poly Flash.png'),
  skin('skin_midas_7', 'hero_skin', 'Low Poly Midas', 'rare', 'midas', 'Low Poly Midas.png'),
  skin('skin_pete_1', 'hero_skin', 'Low Poly Pete', 'rare', 'pete', 'Low Poly Pete.png'),
  skin('skin_baggerben_2', 'hero_skin', 'Low Poly Rascal', 'rare', 'baggerben', 'Low Poly Rascal.png'),
  skin('skin_xerox_3', 'hero_skin', 'Low Poly Xerox', 'rare', 'xerox', 'Low Poly Xerox.png'),
  skin('skin_indy_3', 'hero_skin', 'Low Poly Indy', 'common', 'indy', 'Low Poly Indy.png'),
  skin('skin_robin_4', 'hero_skin', 'Low Poly Robin', 'common', 'robin', 'Low Poly Robin.png'),
  skin('skin_hermithank_4', 'hero_skin', 'Low Poly Tradesman', 'common', 'hermithank', 'Low Poly Tradesman.png'),
  skin('skin_risen_4', 'hero_skin', '8 Bit Risen', 'legendary', 'risen', '8 Bit Lord of the Risen.png'),
  skin('skin_membrance_3', 'hero_skin', '8 Bit Membrance', 'legendary', 'membrance', '8 Bit Membrance.png'),
  skin('skin_cia_3', 'hero_skin', '8 Bit Ayse', 'legendary', 'cia', '8 Bit Ayse.png'),
  skin('skin_cindara_1', 'hero_skin', '8 Bit Cindara', 'epic', 'cindara', '8 Bit Cindara.png'),
  skin('skin_bram_2', 'hero_skin', '8 Bit Braum', 'epic', 'bram', '8 Bit Braum.png'),
  skin('skin_discodan_3', 'hero_skin', '8 Bit Disco Dan', 'epic', 'discodan', '8 Bit Disco Dan.png'),
  skin('skin_emeraldwarden_3', 'hero_skin', '8 Bit Emerald Warden', 'epic', 'emeraldwarden', '8 Bit Emerald Warden.png'),
  skin('skin_gildmaster_2', 'hero_skin', '8 Bit Gildmaster', 'epic', 'gildmaster', '8 Bit Gildmaster.png'),
  skin('skin_hunch_2', 'hero_skin', '8 Bit Hunch', 'epic', 'hunch', '8 Bit Hunch.png'),
  skin('skin_keshi_3', 'hero_skin', '8 Bit Keshi', 'epic', 'keshi', '8 Bit Keshi the Protector.png'),
  skin('skin_warden_4', 'hero_skin', '8 Bit Warden', 'epic', 'warden', '8 Bit Warden.png'),
  skin('skin_vale_2', 'hero_skin', '8 Bit Emissary', 'rare', 'vale', '8 Bit Emissary.png'),
  skin('skin_flint_2', 'hero_skin', '8 Bit Foreman Flint', 'rare', 'flint', '8 Bit Foreman Flint.png'),
  skin('skin_frank_5', 'hero_skin', '8 Bit Frantic Frank', 'rare', 'frank', '8 Bit Frantic Frank.png'),
  skin('skin_nadja_3', 'hero_skin', '8 Bit Nadja', 'rare', 'nadja', '8 Bit Nadja.png'),
  skin('skin_quillen_2', 'hero_skin', '8 Bit Quillen', 'rare', 'quillen', '8 Bit Quillen.png'),
  skin('skin_rossler_2', 'hero_skin', '8 Bit Rossler', 'rare', 'rossler', '8 Bit Rossler.png'),
  skin('skin_pete_2', 'hero_skin', '8 Bit Pete', 'common', 'pete', '8 Bit Pete.png'),
  skin('skin_baggerben_3', 'hero_skin', '8 Bit Rascal', 'common', 'baggerben', '8 Bit Rascal.png'),
  skin('skin_robin_5', 'hero_skin', '8 Bit Robin', 'common', 'robin', '8 Bit Robin.png'),
  skin('skin_kindness_2', 'hero_skin', 'Sketch Kindness', 'legendary', 'kindness', 'Sketchbook Kindness.png'),
  skin('skin_gildmaster_3', 'hero_skin', 'Sketch Gildmaster', 'legendary', 'gildmaster', 'Sketchbook Gildmaster.png'),
  skin('skin_priestess_6', 'hero_skin', 'Sketch Priestess', 'legendary', 'priestess', 'Sketchbook Priestess.png'),
  skin('skin_brackus_4', 'hero_skin', 'Sketch Brackus', 'epic', 'brackus', 'Sketchbook Brackus.png'),
  skin('skin_drakko_2', 'hero_skin', 'Sketch Drakko', 'epic', 'drakko', 'Sketchbook Drakko.png'),
  skin('skin_flint_3', 'hero_skin', 'Sketch Foreman Flint', 'epic', 'flint', 'Sketchbook Foreman Flint.png'),
  skin('skin_gorr_3', 'hero_skin', 'Sketch Gorr', 'epic', 'gorr', 'Sketchbook Gorr.png'),
  skin('skin_hunch_3', 'hero_skin', 'Sketch Hunch', 'epic', 'hunch', 'Sketchbook Hunch.png'),
  skin('skin_merrin_5', 'hero_skin', 'Sketch Merrin', 'epic', 'merrin', 'Sketchbook Merrin.png'),
  skin('skin_mimic_2', 'hero_skin', 'Sketch Mimic', 'epic', 'mimic', 'Sketchbook Mimic.png'),
  skin('skin_underdweller_2', 'hero_skin', 'Sketch Underdweller', 'epic', 'underdweller', 'Sketchbook Underdweller.png'),
  skin('skin_darah_5', 'hero_skin', 'Sketch Darah', 'rare', 'darah', 'Sketchbook Darah.png'),
  skin('skin_vale_3', 'hero_skin', 'Sketch Emissary', 'rare', 'vale', 'Sketchbook Emissary.png'),
  skin('skin_gambler_4', 'hero_skin', 'Sketch Gambler', 'rare', 'gambler', 'Sketchbook Gambler.png'),
  skin('skin_gorun_3', 'hero_skin', 'Sketch Gorun', 'rare', 'gorun', 'Sketchbook Gorun.png'),
  skin('skin_nadja_4', 'hero_skin', 'Sketch Nadja', 'rare', 'nadja', 'Sketchbook Nadja.png'),
  skin('skin_rayse_5', 'hero_skin', 'Sketch Rayse', 'rare', 'rayse', 'Sketchbook Rayse.png'),
  skin('skin_indy_4', 'hero_skin', 'Sketch Indy', 'common', 'indy', 'Sketchbook Indy.png'),
  skin('skin_hermithank_5', 'hero_skin', 'Sketch Tradesman', 'common', 'hermithank', 'Sketchbook Tradesman.png'),
  skin('skin_xerox_4', 'hero_skin', 'Sketch Xerox', 'common', 'xerox', 'Sketchbook Xerox.png'),
  skin('skin_gildmaster_4', 'hero_skin', 'Glass Gildmaster', 'legendary', 'gildmaster', 'Stained Glass Gildmaster.png'),
  skin('skin_midas_8', 'hero_skin', 'Glass Midas', 'legendary', 'midas', 'Stained Glass Midas.png'),
  skin('skin_risen_5', 'hero_skin', 'Glass Risen', 'legendary', 'risen', 'Stained Glass Lord of the Risen.png'),
  skin('skin_albus_4', 'hero_skin', 'Glass Albus', 'epic', 'albus', 'Stained Glass Albus.png'),
  skin('skin_cindara_2', 'hero_skin', 'Glass Cindara', 'epic', 'cindara', 'Stained Glass Cindara.png'),
  skin('skin_darah_6', 'hero_skin', 'Glass Darah', 'epic', 'darah', 'Stained Glass Darah.png'),
  skin('skin_discodan_4', 'hero_skin', 'Glass Disco Dan', 'epic', 'discodan', 'Stained Glass Disco Dan.png'),
  skin('skin_kindness_3', 'hero_skin', 'Glass Kindness', 'epic', 'kindness', 'Stained Glass Kindness.png'),
  skin('skin_merrin_6', 'hero_skin', 'Glass Merrin', 'epic', 'merrin', 'Stained Glass Merrin.png'),
  skin('skin_nadja_5', 'hero_skin', 'Glass Nadja', 'epic', 'nadja', 'Stained Glass Nadja.png'),
  skin('skin_priestess_7', 'hero_skin', 'Glass Priestess', 'epic', 'priestess', 'Stained Glass Priestess.png'),
  skin('skin_drakko_3', 'hero_skin', 'Glass Drakko', 'rare', 'drakko', 'Stained Glass Drakko.png'),
  skin('skin_frank_6', 'hero_skin', 'Glass Frantic Frank', 'rare', 'frank', 'Stained Glass Frantic Frank.png'),
  skin('skin_gorr_4', 'hero_skin', 'Glass Gorr', 'rare', 'gorr', 'Stained Glass Gorr.png'),
  skin('skin_rayse_6', 'hero_skin', 'Glass Rayse', 'rare', 'rayse', 'Stained Glass Rayse.png'),
  skin('skin_underdweller_3', 'hero_skin', 'Glass Underdweller', 'rare', 'underdweller', 'Stained Glass Underdweller.png'),
  skin('skin_xerox_5', 'hero_skin', 'Glass Xerox', 'rare', 'xerox', 'Stained Glass Xerox.png'),
  skin('skin_cassen_3', 'hero_skin', 'Glass Cassen', 'common', 'cassen', 'Stained Glass Cassen.png'),
  skin('skin_rossler_3', 'hero_skin', 'Glass Rossler', 'common', 'rossler', 'Stained Glass Rossler.png'),
  skin('skin_hermithank_6', 'hero_skin', 'Glass Tradesman', 'common', 'hermithank', 'Stained Glass Tradesman.png'),
  // Skins batch 35, the 32 Bit set (owner 2026-12-11: "here are the zips for the cards in the PS1 Pack", then "please
  // remove any units that are not in set 2, including heroes"). Twenty-one Set 2 minions and thirteen heroes redrawn as
  // 1997 console models (low polygon counts, a face texture stretched over a blocky head), for the 32 Bit Pack. Rarity is
  // the owner-picked scaled spread ("Scaled spread"): 9 Common, 10 Rare, 10 Epic, 5 Legendary across both halves, the
  // busiest paintings higher. Named "32 Bit <name>" (owner pick), dropping words to stay within 20 characters.
  skin('skin_bullseye_6', 'minion_skin', '32 Bit Bullseye', 'common', 'b2_bullseye', '32 Bit Bullseye.png'),
  skin('skin_flutterdrake_4', 'minion_skin', '32 Bit Flutterbutter', 'common', 'd2_flutterdrake', '32 Bit Flutterbutter.png'),
  skin('skin_impoverseer_6', 'minion_skin', '32 Bit Overseer', 'common', 'impoverseer', '32 Bit Overseer.png'),
  skin('skin_seaurchin_6', 'minion_skin', '32 Bit Sea Urchin', 'common', 'seaurchin', '32 Bit Sea Urchin.png'),
  skin('skin_voicekeeper_4', 'minion_skin', '32 Bit Voicekeeper', 'common', 'd2_voicekeeper', '32 Bit Voicekeeper.png'),
  skin('skin_wolvie_5', 'minion_skin', '32 Bit Wolvie', 'common', 'b2_wolvie', '32 Bit Wolvie.png'),
  skin('skin_dorrin_5', 'minion_skin', '32 Bit Baby Gastrid', 'rare', 'dw_dorrin', '32 Bit Baby Gastrid.png'),
  skin('skin_hungerling_6', 'minion_skin', '32 Bit Demon Horse', 'rare', 'dm_hungerling', '32 Bit Demon Horse.png'),
  skin('skin_lastlight_7', 'minion_skin', '32 Bit Lastlight', 'rare', 'n2_lastlight', '32 Bit Lastlight.png'),
  skin('skin_nimbus_8', 'minion_skin', '32 Bit Nimbus', 'rare', 'nimbus', '32 Bit Nimbus.png'),
  skin('skin_spots_6', 'minion_skin', '32 Bit Spots', 'rare', 'b2_spots', '32 Bit Spots.png'),
  skin('skin_todd_4', 'minion_skin', '32 Bit Todd', 'rare', 'dm_todd', '32 Bit Impossible Todd.png'),
  skin('skin_bigbrainbilly_7', 'minion_skin', '32 Bit Big Billy', 'epic', 'dw_bigbrainbilly', '32 Bit Big Brain Billy.png'),
  skin('skin_crownvein_4', 'minion_skin', '32 Bit Crownvein', 'epic', 'k_crownvein', '32 Bit Crownvein.png'),
  skin('skin_gemheart_4', 'minion_skin', '32 Bit Gem Carver', 'epic', 'k_gemheart', '32 Bit Gem Carver.png'),
  skin('skin_gemline_4', 'minion_skin', '32 Bit Gemling', 'epic', 'k_gemline', '32 Bit Gemling.png'),
  skin('skin_sylus_5', 'minion_skin', '32 Bit Sylus', 'epic', 'sylus', '32 Bit Sylus.png'),
  skin('skin_tauntbreaker_5', 'minion_skin', '32 Bit Tauntbreaker', 'epic', 'tauntbreaker', '32 Bit Tauntbreaker.png'),
  skin('skin_boulderdash_4', 'minion_skin', '32 Bit Boulderdash', 'legendary', 'k_boulderdash', '32 Bit Boulderdash.png'),
  skin('skin_brood_5', 'minion_skin', '32 Bit Brood Matron', 'legendary', 'brood', '32 Bit Brood Matron.png'),
  skin('skin_roarcollector_3', 'minion_skin', '32 Bit Roarcollector', 'legendary', 'd2_roarcollector', '32 Bit Roarcollector.png'),
  skin('skin_cassen_4', 'hero_skin', '32 Bit Cassen', 'common', 'cassen', '32 Bit Cassen.png'),
  skin('skin_indy_5', 'hero_skin', '32 Bit Indy', 'common', 'indy', '32 Bit Indy.png'),
  skin('skin_hermithank_7', 'hero_skin', '32 Bit Tradesman', 'common', 'hermithank', '32 Bit Tradesman.png'),
  skin('skin_darah_7', 'hero_skin', '32 Bit Darah', 'rare', 'darah', '32 Bit Darah.png'),
  skin('skin_hunch_4', 'hero_skin', '32 Bit Hunch', 'rare', 'hunch', '32 Bit Hunch.png'),
  skin('skin_nadja_6', 'hero_skin', '32 Bit Nadja', 'rare', 'nadja', '32 Bit Nadja.png'),
  skin('skin_underdweller_4', 'hero_skin', '32 Bit Underdweller', 'rare', 'underdweller', '32 Bit Underdweller.png'),
  skin('skin_brackus_5', 'hero_skin', '32 Bit Brackus', 'epic', 'brackus', '32 Bit Brackus.png'),
  skin('skin_merrin_7', 'hero_skin', '32 Bit Merrin', 'epic', 'merrin', '32 Bit Merrin.png'),
  skin('skin_quillen_3', 'hero_skin', '32 Bit Quillen', 'epic', 'quillen', '32 Bit Quillen.png'),
  skin('skin_repete_2', 'hero_skin', '32 Bit Re-Pete', 'epic', 'repete', '32 Bit Re-Pete.png'),
  skin('skin_membrance_4', 'hero_skin', '32 Bit Membrance', 'legendary', 'membrance', '32 Bit Membrance.png'),
  skin('skin_risen_6', 'hero_skin', '32 Bit Risen', 'legendary', 'risen', '32 Bit Lord of the Risen.png'),
  // Skins batch 36, the Holiday set (owner 2026-12-22: "we want to make a christmas themed costmetic skin pack for ascent",
  // "20 random christmas / winter themed hero portraits, 40 random minion cosmetics from the Cascades set, 2 card plates, 1
  // portrait frame"). Painted in the game's own style with a new outfit and scene each. Minion rarity follows the tavern
  // tier (1-2 Common, 3-4 Rare, 5-6 Epic, 7 Legendary); the heroes are 3 Common, 6 Rare, 8 Epic, 3 Legendary.
  skin('skin_timecapsule_1', 'minion_skin', 'Advent Capsule', 'common', 'n2_timecapsule', 'Advent Capsule.png'),
  skin('skin_rookieminer_1', 'minion_skin', 'Candy Cane Rookie', 'common', 'k_rookieminer', 'Candy Cane Rookie.png'),
  skin('skin_pourman_1', 'minion_skin', 'Cocoa Pourman', 'common', 'dw3_pourman', 'Cocoa Pourman.png'),
  skin('skin_beggy_7', 'minion_skin', 'Cookie Thief Beggy', 'common', 'k_beggy', 'Cookie Thief Beggy.png'),
  skin('skin_towncrier_1', 'minion_skin', 'Earmuff Earphones', 'common', 'd2_towncrier', 'Earmuff Earphones.png'),
  skin('skin_pouchpincher_11', 'minion_skin', 'Mistletoe Cheap Date', 'common', 'k_pouchpincher', 'Mistletoe Cheap Date.png'),
  skin('skin_deepvein_7', 'minion_skin', 'Sugarplum Mender', 'common', 'k_deepvein', 'Sugarplum Mender.png'),
  skin('skin_conductor_7', 'minion_skin', 'Carol Conductor', 'rare', 'n2_conductor', 'Carol Conductor.png'),
  skin('skin_backdraft_1', 'minion_skin', 'Chimney Backdraft', 'rare', 'dm_backdraft', 'Chimney Backdraft.png'),
  skin('skin_coinfire_6', 'minion_skin', 'Chocolate Coinfire', 'rare', 'dw_coinfire', 'Chocolate Coinfire.png'),
  skin('skin_recruiter_1', 'minion_skin', 'Elf Recruiter', 'rare', 'dw_recruiter', 'Elf Recruiter.png'),
  skin('skin_armadiyo_5', 'minion_skin', 'Gingerbread Armadiyo', 'rare', 'b2_armadiyo', 'Gingerbread Armadiyo.png'),
  skin('skin_stewardofspells_5', 'minion_skin', 'Market Steward', 'rare', 'stewardofspells', 'Market Steward.png'),
  skin('skin_gemline_5', 'minion_skin', 'Northern Gemling', 'rare', 'k_gemline', 'Northern Gemling.png'),
  skin('skin_beetle_5', 'minion_skin', 'Ornament Beetle', 'rare', 'beetle', 'Ornament Beetle.png'),
  skin('skin_wayfinder_5', 'minion_skin', 'Polar Wayfinder', 'rare', 'wayfinder', 'Polar Wayfinder.png'),
  skin('skin_hungerling_7', 'minion_skin', 'Rocking Demon Horse', 'rare', 'dm_hungerling', 'Rocking Demon Horse.png'),
  skin('skin_packmother_1', 'minion_skin', 'Snow Den Pack Mother', 'rare', 'b2_packmother', 'Snow Den Pack Mother.png'),
  skin('skin_gemheart_5', 'minion_skin', 'Snowheart Carver', 'rare', 'k_gemheart', 'Snowheart Carver.png'),
  skin('skin_jeweler_4', 'minion_skin', 'Sugar Crown Jewel', 'rare', 'k3_jeweler', 'Sugar Crown Jewel.png'),
  skin('skin_velvet_3', 'minion_skin', 'Ugly Sweater Huggies', 'rare', 'dm_velvet', 'Ugly Sweater Huggies.png'),
  skin('skin_grim_5', 'minion_skin', 'Yule Hound Grim', 'rare', 'grim', 'Yule Hound Grim.png'),
  skin('skin_mountainbond_6', 'minion_skin', 'Alpine Mountainbond', 'epic', 'dw_mountainbond', 'Alpine Mountainbond.png'),
  skin('skin_edward_4', 'minion_skin', 'Eggnog Edward', 'epic', 'dw_edward', 'Eggnog Edward.png'),
  skin('skin_felspikes_7', 'minion_skin', 'Evergreen Fel Spikes', 'epic', 'dm_felspikes', 'Evergreen Fel Spikes.png'),
  skin('skin_sculptor_1', 'minion_skin', 'Ice Titan Sculptor', 'epic', 'e3_sculptor', 'Ice Titan Sculptor.png'),
  skin('skin_championinu_1', 'minion_skin', 'New Year Inu', 'epic', 'dw3_championinu', 'New Year Inu.png'),
  skin('skin_silverback_1', 'minion_skin', 'Onsen Silverback', 'epic', 'b2_silverback', 'Onsen Silverback.png'),
  skin('skin_jumbo_5', 'minion_skin', 'Pudding Enigma', 'epic', 'dm_jumbo', 'Pudding Enigma.png'),
  skin('skin_beergutbud_1', 'minion_skin', 'Santa Suit Bud', 'epic', 'dw3_beergutbud', 'Santa Suit Bud.png'),
  skin('skin_sunmane_4', 'minion_skin', 'Sleigh Bell Sunmane', 'epic', 'b2_sunmane', 'Sleigh Bell Sunmane.png'),
  skin('skin_oona_4', 'minion_skin', 'Snowball King Oona', 'epic', 'b2_oona', 'Snowball King Oona.png'),
  skin('skin_deepdelve_6', 'minion_skin', 'Stocking Delvey', 'epic', 'k_deepdelve', 'Stocking Delvey.png'),
  skin('skin_hydraskus_5', 'minion_skin', 'Tangled Hydraskus', 'epic', 'dm_hydraskus', 'Tangled Hydraskus.png'),
  skin('skin_whitebeltwalter_1', 'minion_skin', 'Thin Ice Walter', 'epic', 'n2_whitebeltwalter', 'Thin Ice Walter.png'),
  skin('skin_feastmaster_1', 'minion_skin', 'Yule Feast Master', 'epic', 'dm_feastmaster', 'Yule Feast Master.png'),
  skin('skin_pitwarden_1', 'minion_skin', 'Yule Ghost Jargus', 'epic', 'dm_pitwarden', 'Yule Ghost Jargus.png'),
  skin('skin_malphas_8', 'minion_skin', 'Krampus Malphas', 'legendary', 'dm_malphas', 'Krampus Malphas.png'),
  skin('skin_alchemist_11', 'minion_skin', 'Peppermint Brisbane', 'legendary', 'k_alchemist', 'Peppermint Brisbane.png'),
  skin('skin_porkbelly_1', 'minion_skin', 'Snowman Porkbelly', 'legendary', 'k3_porkbelly', 'Snowman Porkbelly.png'),
  skin('skin_flint_4', 'hero_skin', 'Mulled Cider Flint', 'common', 'flint', 'Mulled Cider Flint.png'),
  skin('skin_magician_2', 'hero_skin', 'Snow Day Magician', 'common', 'magician', 'Snow Day Magician.png'),
  skin('skin_hermithank_8', 'hero_skin', 'Tree Farm Tradesman', 'common', 'hermithank', 'Tree Farm Tradesman.png'),
  skin('skin_mimic_3', 'hero_skin', 'Masquerade Mimic', 'rare', 'mimic', 'Masquerade Mimic.png'),
  skin('skin_repete_3', 'hero_skin', 'Naughty List Re-Pete', 'rare', 'repete', 'Naughty List Re-Pete.png'),
  skin('skin_cindy_2', 'hero_skin', 'Sleigh Scout Cindy', 'rare', 'cindy', 'Sleigh Scout Cindy.png'),
  skin('skin_gorun_4', 'hero_skin', 'Snowfall Gorun', 'rare', 'gorun', 'Snowfall Gorun.png'),
  skin('skin_myra_2', 'hero_skin', 'Toy Auctioneer', 'rare', 'myra', 'Toy Auctioneer.png'),
  skin('skin_cassen_5', 'hero_skin', 'Toymaker Cassen', 'rare', 'cassen', 'Toymaker Cassen.png'),
  skin('skin_drakko_4', 'hero_skin', 'Drummer Boy Drakko', 'epic', 'drakko', 'Drummer Boy Drakko.png'),
  skin('skin_gildmaster_5', 'hero_skin', 'Ornament Gildmaster', 'epic', 'gildmaster', 'Ornament Gildmaster.png'),
  skin('skin_gambler_5', 'hero_skin', 'Secret Santa Gambler', 'epic', 'gambler', 'Secret Santa Gambler.png'),
  skin('skin_membrance_5', 'hero_skin', 'Snow Globe Membrance', 'epic', 'membrance', 'Snow Globe Membrance.png'),
  skin('skin_cia_4', 'hero_skin', 'Snow Moth Ayse', 'epic', 'cia', 'Snow Moth Ayse.png'),
  skin('skin_rossler_4', 'hero_skin', 'Tree Lighter Rossler', 'epic', 'rossler', 'Tree Lighter Rossler.png'),
  skin('skin_nadja_7', 'hero_skin', 'Winter Star Nadja', 'epic', 'nadja', 'Winter Star Nadja.png'),
  skin('skin_gorr_5', 'hero_skin', 'Yeti Gorr', 'epic', 'gorr', 'Yeti Gorr.png'),
  skin('skin_brackus_6', 'hero_skin', 'Father Frost Brackus', 'legendary', 'brackus', 'Father Frost Brackus.png'),
  skin('skin_kindness_4', 'hero_skin', 'Gift Giver Kindness', 'legendary', 'kindness', 'Gift Giver Kindness.png'),
  skin('skin_frank_7', 'hero_skin', 'Last Minute Frank', 'legendary', 'frank', 'Last Minute Frank.png'),
  // Priestess, the Duos-only hero. Rarity = the Hero Skins folder. Named like the other four Sweeney hero skins.
  skin('skin_priestess_1', 'hero_skin', 'Hand Drawn Priestess', 'rare', 'priestess', 'HandDrawnPriestess.png'),
  skin('skin_priestess_2', 'hero_skin', 'Minecraft Priestess', 'epic', 'priestess', 'MinecraftPriestess.png'),
  skin('skin_priestess_3', 'hero_skin', 'Priestess Sweeney', 'ancient', 'priestess', 'PriestessSweeney.png'),
  // HERO ATTACKS. Owner 2026-09-28: "the new blast attack is going to be a cosmetic unlock, not a new default". The
  // numbers combine, the hero charges, the view shakes and pushes in, bolts carry the blow. Then, on seeing it: "those
  // are good thresholds, this blast animation looks good! make it a legendary reward" (Epic -> Legendary). The name is
  // a placeholder for the owner to rename (the id stays).
  heroAttack('attack_blast', 'Arcane Barrage', 'legendary', 'blast'),
  // Owner 2026-09-28: "branch off and make a new attack animation called quake. same attack dmg threshold logic as
  // blast. the concept being an earthquake attack essentially with varying degrees of strength/cracks/explosions".
  // The hero slams the ground, a quake cracks across the board, the ground erupts under the target. Legendary like
  // Blast (a matching showpiece); the name is a placeholder for the owner to rename (the id stays).
  heroAttack('attack_quake', 'Tectonic Slam', 'legendary', 'quake'),
  // Owner 2026-09-28: "let's branch out and make one more attack animation, same setup as the last 2, but let's make
  // like a magic one called arcana". Clean magic ribbons lobbed from the hero (one, two, a barrage of five), and the
  // top tier swirls them into a vortex over the target that explodes outward. Named by the owner ("Arcana"; note the
  // Blast cosmetic's placeholder name "Arcane Barrage" is close). Legendary like the other two (the owner's call).
  // ANCIENT (owner 2026-10-02 moved this one from Legendary to the new Ancient rarity; owned copies stay owned).
  heroAttack('attack_arcana', 'Arcana', 'ancient', 'arcana'),
  // Owner 2026-09-28: "branch off and make a new style animation and surprise me with it. arcana is top tier good. use
  // that as your benchmark for quality. make it unique". Spectral swords summoned round the hero, swung round to aim
  // and loosed in straight thrusts that stick in the target and shatter; the top tier brings down a greatsword. The
  // name is the builder's pick for the owner to rename (the id stays). Legendary like the other three.
  heroAttack('attack_blades', 'Phantom Blades', 'legendary', 'blades'),
  // Owner 2026-09-28: "branch off and make one more animation, which is just a legendary version of this strike. it
  // should be a 10x more exciting and oomphier more impactful and pixi animation dense attack animation, but basically a
  // legendary version of this attack, just amplified or enraged." Classic's lunge, ENRAGED: a burning rage aura, a brutal
  // dash with afterimages, white-hot impacts with claw rips; II a double strike, III a flurry of three, IV a meteor slam.
  // The name is the builder's placeholder for the owner to rename (the id stays). Legendary like the other four.
  heroAttack('attack_enraged', 'Enraged Strike', 'legendary', 'enraged'),
  // Owner 2026-09-28: "branch off and make a poison dart animation. the final one should throw multiple poison darts
  // that implode with poison". Small, sleek poison darts flicked on a slight arc that thunk in and stick with venom
  // splashes; II two, III a fan of five, IV six that swell, implode into a point and burst in a toxic cloud. The name is
  // the builder's placeholder for the owner to rename (the id stays). Legendary like the other five.
  heroAttack('attack_poison', 'Venom Volley', 'legendary', 'poison'),
  // Owner 2026-09-28: "branch off and create an ice/freeze blast one. icicles and then a frost nova blast that blasts
  // across the screen from the attacker to the target". Icicles crystallise round the hero and fire (I one, II two, III
  // a volley of five), shattering and leaving frost creeping over the portrait; IV adds a frost nova that rolls across
  // the screen, encases the target in ice and shatters it. The name is the builder's placeholder for the owner to
  // rename (the id stays). Legendary like the other six.
  heroAttack('attack_frost', 'Frost Nova', 'legendary', 'frost'),
  // Owner 2026-09-28: "branch off and create a holy weapon + consecration attack. first tier is a holy aoe blast on the
  // opponent, final blast a large holy sword slams into the middle of the board and a consecration erupts from it
  // damaging the opponent. fill in the middle tiers". A golden sigil and a pillar of light smite the target; II a double
  // smite, III a rain of light spears planting consecration seeds, IV a holy sword that drops, explodes into light and
  // fires a flat consecrated blast at the target. The name is the builder's placeholder for the owner to rename (the id
  // stays). Legendary like the other seven.
  // ANCIENT (owner 2026-10-02 moved this one from Legendary to the new Ancient rarity; owned copies stay owned).
  heroAttack('attack_holy', 'Consecration', 'ancient', 'holy'),
  // Owner 2026-09-29: "make some more attack types - we need a fire animation ... it should look like live flame/fires
  // pixi sprites". Fireballs of live particle fire are hurled (I one, II two, III a volley of five that sets the target
  // ablaze); IV calls down a meteor that detonates into a fire nova and engulfs the target. The name is the builder's
  // placeholder for the owner to rename (the id stays). Legendary like the other eight.
  heroAttack('attack_fire', 'Inferno', 'legendary', 'fire'),
  // Owner 2026-09-29: "branch off and make some more attack types - we need a fire animation, a bleed/gash animation,
  // some sort of an undead animation, ...". The undead one (the design left to the builder): a spectral skull shrieks
  // out of the hero and bites the target; II two skulls, III skeletal hands claw up and drag at the target while a wisp
  // swarm strikes and a skull finishes it, IV a grave rift tears open and a giant skull maw rises, shrieks, lunges and
  // chomps, then necrotic mist washes out. The name is the builder's placeholder for the owner to rename (the id stays).
  // Legendary like the other eight.
  heroAttack('attack_undead', 'Grave Call', 'legendary', 'undead'),
  // Owner 2026-09-29: "make some more attack types ... a beast chomp rush animation ... use the same 4 tier strategy we
  // have been". Spirit beasts leap from the hero and front jaws chomp shut on the target: I one wolf, II a staggered
  // pair, III a pack of five kicking up dust, IV a colossal beast whose jaws slam over the whole portrait, then it roars.
  // The name is the builder's placeholder for the owner to rename (the id stays). Legendary like the other eight.
  heroAttack('attack_beast', 'Stampede', 'legendary', 'beast'),
  // Owner 2026-09-29: "make some more attack types ... i would love a king oona banana cannon animation. use the same 4
  // tier strategy we have been." King Oona's gold-trimmed jungle cannon pops in by the hero and lobs bananas that splat
  // into the target (I one, II a double shot, III a rapid barrage); IV fires a giant golden banana that arcs out of the
  // top of the screen and slams down into a banana-bunch shower and a golden shockwave. The name is the builder's
  // placeholder for the owner to rename (the id stays). Legendary like the other eight.
  heroAttack('attack_banana', "Oona's Banana Cannon", 'legendary', 'banana'),
  // Owner 2026-09-29: "branch off and make some more attack types - we need ... a bleed/gash animation ... use the same 4
  // tier strategy we have been". Crimson crescents fly in and cut gashes that open and bleed: I one diagonal gash, II a
  // cross, III a flurry ending in a claw rake, IV three rakes, a heartbeat, a mega-slash that splits the screen and a
  // blood nova. The name is the builder's placeholder for the owner to rename (the id stays). Legendary like the others.
  heroAttack('attack_bleed', 'Hemorrhage', 'legendary', 'bleed'),
  // Owner 2026-09-29: "build 5 animations that range from rare -> epic. all of the animations we have done so far are
  // legendary. rare and epics should only have 2 or 3 tiers to them and generally be less exciting, but still extremely
  // clean and fun". The first EPIC attacks, three looks each. Card Shark: the hero deals playing cards (one Ace, three
  // Aces, a royal flush that turns gold and bursts into confetti). Storm Call: a crackling bolt, a forked double strike,
  // a storm cloud that drops a thick lightning strike. The names are the builder's placeholders (the ids stay).
  heroAttack('attack_cards', 'Card Shark', 'epic', 'cards'),
  heroAttack('attack_storm', 'Storm Call', 'epic', 'storm'),
  // THE RARES (owner 2026-09-29: "build 5 animations that range from rare -> epic ... rare and epics should only have 2
  // or 3 tiers to them and generally be less exciting, but still extremely clean and fun"). Two visual tiers each
  // (shared I-II Small, III-IV Big). Names are the builder's placeholders for the owner to rename (the ids stay).
  heroAttack('attack_coin', 'Pocket Change', 'rare', 'coin'),
  heroAttack('attack_boomerang', 'Come Back Around', 'rare', 'boomerang'),
  heroAttack('attack_bubble', 'Bubble Trouble', 'rare', 'bubble'),
  // Owner 2026-09-29: "add a stealth backstab attack to the rare branch. portrait fades and attacks from behind the
  // target back towards the player portrait and settles".
  heroAttack('attack_backstab', 'Shadow Step', 'rare', 'backstab'),
  // Owner 2026-09-29: "branch off and make a basketball attack animation. tier 1 = basketball shot from place / tier 2 = a
  // fadeaway ... / tier 4 = a self alley oop" (reviewed: III a pull-up three, IV a throw that bounces high, a leap, a slam). The
  // striking portrait plays ball: a jump shot, a fadeaway, a pull-up three, and a self alley-oop slammed into an explosion. Four tiers, so
  // Legendary like the others. The name is the builder's placeholder for the owner to rename (the id stays).
  heroAttack('attack_basketball', 'Nothing But Net', 'legendary', 'basketball'),
  // Owner 2026-11-02: "baseball - have the opponent be the pitcher and the batter be the player dealing dmg. the final lvl
  // 4/knockout should be the player getting struck by the ball and charging the mound and beating up the opponent in an
  // over the top fast attack sequence". The struck hero pitches, the striker bats: a line drive back up the middle, a
  // hot shot (a liner, a one-hop grounder or a foul tip that boomerangs), a moonshot that craters the pitcher, and IV: the
  // batter is beaned, charges the mound and wins a dust-cloud brawl. Four tiers, so Legendary like the Basketball. The
  // name is the builder's placeholder for the owner to rename (the id stays).
  heroAttack('attack_baseball', 'Charge the Mound', 'legendary', 'baseball'),
  // Owner 2026-10-02: an "ancient" attack for the ANCIENT OF BONDS style: "this ancient binds things together and using
  // soulbindings". The owner picked the concept SOUL STITCH (stitching the target to you): crystal needles on violet soul
  // thread. I a needle pierces, the thread hangs taut, a tug and the snap; II three needles cross-stitch an X and the
  // threads snap through; III (the owner's pick "Pinned") five pins stab in at the points of a star and the target is
  // stretched toward the hero until they rip out; IV (the owner's pick "Bound Together") the heroes laced together, the target dragged halfway
  // across the board into a gold heart-knot that ties shut, a strike, the knot bursts and the target is flung home. The
  // first attack BUILT at the ANCIENT rarity (Arcana and Consecration were moved up to it).
  heroAttack('attack_soul_stitch', 'Soul Stitch', 'ancient', 'stitch'),
  // Owner 2026-10-02: "build a new ancient animation for this ancient, the ancient of time". After three builds of a
  // rewind concept (3.5, 4 and 5 out of 10; "i dont like using the art for the attack. try again") the owner picked
  // TIMEBREAK (placeholder name "Bullet Time" until 2026-10-03): stopped time, the shots hang in the air, then time restarts and they all land (IV: a dome of blades and
  // a 3-2-1). Built at the Ancient rarity.
  heroAttack('attack_bullet_time', 'Timebreak', 'ancient', 'bullettime'),
  // Owner 2026-11-02: "make 2 attack animations, a soccer one, and a baseball one. get creative and fun with them, like a
  // corner kick for soccer then a breakaway etc." The striking portrait plays football into a goal on the target: a volley,
  // a corner kick (an Olimpico, a header, or a short corner), a breakaway past defenders, and a bicycle kick into an
  // exploding net. Four tiers, so Legendary like the Basketball. The name is the builder's placeholder (the id stays).
  heroAttack('attack_soccer', 'Golazo', 'legendary', 'soccer'),
  // THE BATCH OF EIGHT (built 2026-11-12, docs/devlog/2026-11-12-hero-attacks-batch-of-eight.md; made cosmetics on the
  // owner's say-so 2026-11-13: "merge the attack animations and run w/e you need to to get them ... added to shop").
  // The names are the builders' working names (the ids stay). EPICS (three looks each, like Card Shark and Storm Call):
  // chess pieces that move by their own rules and take the portrait; fireworks launched from light, ending in one
  // enormous shell; the SCREEN as a pane of glass the blow chips, webs, breaks and shatters (owner 2026-11-13: Epic, not
  // Ancient).
  heroAttack('attack_chess', 'Checkmate', 'epic', 'chess'),
  heroAttack('attack_fireworks', 'Grand Finale', 'epic', 'fireworks'),
  heroAttack('attack_glass', 'Fourth Wall', 'epic', 'glass'),
  // LEGENDARIES (four tiers): both portraits wrestle (a chop, a body slam, an elbow drop, a pin and a three count); an
  // arcade fighting game combo whose counter ticks up to the blow's real damage and ends on "K.O.".
  heroAttack('attack_wrestle', 'Top Rope', 'legendary', 'wrestle'),
  heroAttack('attack_combo', 'Flawless', 'legendary', 'combo'),
  // ANCIENTS. WARHOST is the ANCIENT OF WAR's attack (an army of tiny soldiers: a spearman, archers, cavalry, the whole
  // host; it has a Knockout variant). THE REAPING is the ANCIENT OF DEATH's (the scythe cuts colour: the portrait, then
  // the whole screen, drains to grey). WRITTEN IN THE STARS belongs to no Ancient (constellations drawn star by star
  // that come alive and strike).
  heroAttack('attack_warhost', 'Warhost', 'ancient', 'warhost'),
  heroAttack('attack_reaping', 'The Reaping', 'ancient', 'reaping'),
  heroAttack('attack_stars', 'Written in the Stars', 'ancient', 'stars'),
  // Mike 2026-11-11: "lets do void!" Dark orbs with a hot rim, circled by sparks they drag in, are thrown nearly flat
  // (one, two, five); the top tier pulls them into a black hole over the target that drags both portraits in, collapses
  // to a point and blasts outward. Four tiers, so Legendary (Mike's pick 2026-11-12, with the name "Void").
  heroAttack('attack_void', 'Void', 'legendary', 'void'),
  // Owner 2026-12-06: "yeah set it for all 7". The seven attacks built dev-only in #3069 become crate cosmetics at the
  // rarities their builds named. Ping Pong (a meme attack with no rarity yet) is Legendary like the other sports attacks,
  // and Prism is named "Prismatic" (the portrait frame frame_diamond is already "Prism"); both owner picks 2026-12-06.
  heroAttack('attack_ink', 'Inkstroke', 'rare', 'ink'),
  heroAttack('attack_sonic', 'Sound Barrier', 'rare', 'sonic'),
  heroAttack('attack_prism', 'Prismatic', 'epic', 'prism'),
  heroAttack('attack_lode', 'Lodestone', 'epic', 'lode'),
  heroAttack('attack_pong', 'Ping Pong', 'legendary', 'pong'),
  heroAttack('attack_horizon', 'Event Horizon', 'legendary', 'horizon'),
  heroAttack('attack_fold', 'Fold', 'ancient', 'fold'),
  // PORTRAIT FRAMES (owner 2026-10-01: "we're adding portrait skins: C:\Game Assets\Ascent Art\Skins\Portraits"). Every
  // one drops from crates at its folder's rarity, the rank-named masters included (owner decision 2026-10-01). The NAMES
  // avoid the ranked medal words (the player-text rule below), so a crate frame never reads as a Ranked reward: the
  // ids keep the masters' names (permanent, never shown). The masters sit in one sub-folder per RARITY and the folder IS
  // the rarity (owner 2026-10-01, R-PROG-FRAME-04; portraitFrameRarityFolders.test.ts checks it).
  portraitFrame('frame_honey', 'Honey', 'common', 'Common/Honey.png'),
  // Portrait frames batch 3 (owner 2026-10-01): rarity = the Portraits rarity folder.
  portraitFrame('frame_ale', 'Ale', 'common', 'Common/Ale.png'),
  portraitFrame('frame_ruby', 'Ruby', 'common', 'Common/Ruby.png'),
  portraitFrame('frame_steel', 'Steel', 'common', 'Common/Steel.png'),
  portraitFrame('frame_wood', 'Wood', 'common', 'Common/Wood.png'),
  // Owner 2026-10-01: "added more portrait skins etc". The 20-character name cap and the medal-word rule (Golden) mean
  // the two Dragonscale rings are named by look: Dark Scale, Gilt Scale (ids keep the master names).
  portraitFrame('frame_dark_dragonscale', 'Dark Scale', 'common', 'Common/DarkDragonscale.png'),
  portraitFrame('frame_golden_dragonscale', 'Gilt Scale', 'legendary', 'Legendary/GoldenDragonscale.png'),
  // Frames batch 6 (Kevin 2026-10-02: "i added more frames"): the owner moved the four metal rings from Rare/ to Common/; the
  // folder is the rarity, so they are Common now. Owned copies stay owned (a rarity change only moves crate odds).
  portraitFrame('frame_bronze', 'Burnished', 'common', 'Common/BronzeFrame.png'),
  portraitFrame('frame_silver', 'Sterling', 'common', 'Common/SilverFrame.png'),
  portraitFrame('frame_gold', 'Gilded', 'common', 'Common/GoldFrame.png'),
  portraitFrame('frame_platinum', 'Seaglass', 'common', 'Common/PlatinumFrame.png'),
  portraitFrame('frame_glass_shard', 'Glass Shard', 'rare', 'Rare/GlassShard.png'),
  portraitFrame('frame_paragon', 'Paragon', 'rare', 'Rare/Paragon.png'),
  portraitFrame('frame_vines', 'Vine', 'rare', 'Rare/Vines.png'),
  portraitFrame('frame_magic', 'Magic', 'rare', 'Rare/Magic.png'),
  // Portrait frames batch 5 (Kevin 2026-10-02: "added more skins"): rarity = the Portraits rarity folder.
  portraitFrame('frame_simple_ring', 'Simple Ring', 'rare', 'Rare/SimpleRing.png'),
  portraitFrame('frame_void', 'Void', 'rare', 'Rare/Void.png'),
  // Portrait frames batch 4 (owner 2026-10-01: Epic, "the other ones should be Epic"). Mike's masters are loose files with spaces in
  // their names ("Blue Energy Frame.png"); `npm run art:frames -- --src <dir> --apply` matches them ignoring spaces and case.
  // Batch 5 (2026-10-02): the masters now point at Kevin's copies in Epic/ (pixel-identical to the shipped webps; Mike's
  // rarities win, owner 2026-10-02). Re-wiring from Mike's loose files would need them renamed to these names.
  portraitFrame('frame_multichrome_energy', 'Multichrome Energy', 'epic', 'Epic/Multichrome.png'),
  // Frames batch 6 (2026-10-02): Kevin's folder had Blue Energy in Rare/, but Mike set it Epic in #1898 and the owner
  // ruled "use mike's setting if he has any frame rarities set", so it stays Epic and the master moved back to Epic/.
  portraitFrame('frame_blue_energy', 'Blue Energy', 'epic', 'Epic/BlueEnergy.png'),
  portraitFrame('frame_crackling_ruby', 'Crackling Ruby', 'epic', 'Epic/CracklingRuby.png'),
  portraitFrame('frame_topaz', 'Topaz', 'epic', 'Epic/Topaz.png'),
  portraitFrame('frame_jade', 'Jade', 'epic', 'Epic/Jade.png'),
  portraitFrame('frame_aura', 'Aura', 'epic', 'Epic/Aura.png'),
  portraitFrame('frame_ascendant', 'Amethyst', 'epic', 'Epic/Ascendant.png'),
  // Frames batch 6 (2026-10-02): the owner moved Shard and Prism from Epic/ to Rare/, so they are Rare now.
  portraitFrame('frame_dark_diamond', 'Shard', 'rare', 'Rare/DarkDiamond.png'),
  portraitFrame('frame_diamond', 'Prism', 'rare', 'Rare/DiamondFrame.png'),
  portraitFrame('frame_ice', 'Frost', 'epic', 'Epic/Ice.png'),
  portraitFrame('frame_pearlescent', 'Pearlescent', 'epic', 'Epic/Pearlescent.png'),
  portraitFrame('frame_rank1', 'Crimson', 'epic', 'Epic/Rank1Frame.png'),
  portraitFrame('frame_nimbus', 'Nimbus', 'epic', 'Epic/Nimbus.png'),
  portraitFrame('frame_dark_cloud', 'Dark Cloud', 'legendary', 'Legendary/DarkCloudPortrait.png'),
  portraitFrame('frame_venom', 'Venom', 'legendary', 'Legendary/VenomPortrait.png'),
  portraitFrame('frame_wedding', 'Wedding', 'epic', 'Epic/WeddingPortrait.png'),
  portraitFrame('frame_fire', 'Fire', 'legendary', 'Legendary/Fire.png'),
  portraitFrame('frame_reaper', 'Reaper', 'legendary', 'Legendary/Reaper.png'),
  portraitFrame('frame_water', 'Water', 'legendary', 'Legendary/Water.png'),
  portraitFrame('frame_stained_glass', 'Stained Glass', 'legendary', 'Legendary/StainedGlass.png'),
  portraitFrame('frame_wind', 'Wind', 'legendary', 'Legendary/WindPortrait.png'),
  // Portrait frames batch 6 (Kevin 2026-10-02: "i added more frames"): rarity = the Portraits rarity folder.
  portraitFrame('frame_cherry_blossom', 'Cherry Blossom', 'epic', 'Epic/CherryBlossom.png'),
  // Portrait frames batch 7 (owner 2026-10-03: "ive also added many skins"): rarity = the Portraits rarity folder.
  // Epic/DragonGem.png and Epic/ElectricBlue.png are still byte-identical to CracklingRuby.png and BlueEnergy.png, so
  // they stay unwired (the disk check's "every master is wired" case still lists those two and nothing else).
  portraitFrame('frame_cream', 'Cream', 'epic', 'Epic/Cream.png'),
  portraitFrame('frame_crystal', 'Crystal', 'epic', 'Epic/Crystal.png'),
  portraitFrame('frame_disco', 'Disco', 'epic', 'Epic/Disco.png'),
  portraitFrame('frame_econ', 'Econ', 'epic', 'Epic/Econ.png'),
  portraitFrame('frame_snare', 'Snare', 'epic', 'Epic/Snare.png'),
  // Portrait frames batch 8 (Mike 2026-10-06: "i added a skin just to test to make sure this process works. lets wire
  // it up"): the first frame Mike wired from his own art folder. Rarity = the Portraits rarity folder.
  portraitFrame('frame_cosmic_glass', 'Cosmic Glass', 'epic', 'Epic/Cosmic Glass Frame.png'),
  // Portrait frames batch 9 (Mike 2026-10-06: "wire them up"): rarity = the Portraits rarity folder. Names come from the
  // filenames. Blossom (a wreath of branches and pink blossoms) is a different ring from Cherry Blossom (Mike kept the name).
  portraitFrame('frame_blossom', 'Blossom', 'epic', 'Epic/Blossom Frame.png'),
  portraitFrame('frame_neonpunk', 'Neonpunk', 'epic', 'Epic/Neonpunk Frame.png'),
  portraitFrame('frame_solar_flare', 'Solar Flare', 'epic', 'Epic/Solar Flare Frame.png'),
  portraitFrame('frame_color_doodle', 'Color Doodle', 'rare', 'Rare/Color Doodle Frame.png'),
  portraitFrame('frame_neon_ring', 'Neon Ring', 'rare', 'Rare/Neon Ring.png'),
  // Portrait frames batch 10 (owner 2026-11-12: "added a few more"): the six 8 Bit rings, all Epic by the folder.
  portraitFrame('frame_8_bit_cyber', '8 Bit Cyber', 'epic', 'Epic/8 Bit Cyber.png'),
  portraitFrame('frame_8_bit_electric', '8 Bit Electric', 'epic', 'Epic/8 Bit Electric.png'),
  portraitFrame('frame_8_bit_jade_energy', '8 Bit Jade Energy', 'epic', 'Epic/8 Bit Jade Energy.png'),
  portraitFrame('frame_8_bit_pearl', '8 Bit Pearl', 'epic', 'Epic/8 Bit Pearl.png'),
  portraitFrame('frame_8_bit_ruby', '8 Bit Ruby', 'epic', 'Epic/8 Bit Ruby.png'),
  portraitFrame('frame_8_bit_water', '8 Bit Water', 'epic', 'Epic/8 Bit Water.png'),
  // Frames batch 11 (owner 2026-12-22): the Holiday Pack's ring.
  portraitFrame('frame_winter_wreath', 'Winter Wreath', 'epic', 'Epic/Winter Wreath.png'),
  portraitFrame('frame_chromatic_dragonscale', 'Chromatic Scale', 'legendary', 'Legendary/ChromaticDragonscale.png'),
  // The first ANCIENT frames (owner 2026-10-02: "i added a new rarity -> Ancient"): rarity = the Portraits/Ancient folder.
  portraitFrame('frame_bonds', 'Bonds', 'ancient', 'Ancient/Bonds.png'),
  portraitFrame('frame_death', 'Death', 'ancient', 'Ancient/Death.png'),
  portraitFrame('frame_fortune', 'Fortune', 'ancient', 'Ancient/Fortune.png'),
  portraitFrame('frame_genesis', 'Genesis', 'ancient', 'Ancient/Genesis.png'),
  portraitFrame('frame_time', 'Time', 'ancient', 'Ancient/Time.png'),
  portraitFrame('frame_war', 'War', 'ancient', 'Ancient/War.png'),
  portraitFrame('frame_reflective', 'Reflective', 'ancient', 'Ancient/Reflective.png'),
  // ANNOUNCERS (owner 2026-10-11: "call the announcer: Lemon"; "it will be a Legendary reward players can unlock
  // through opening chests").
  announcer('announcer_lemon', 'Lemon', 'legendary', 'lemon'),
  // Owner 2026-10-11: "i want to create an underdweller announcer" (the hero Underdweller's voice) and "we will
  // call her Little Inu"; "legendary for both".
  announcer('announcer_underdweller', 'Underdweller', 'legendary', 'underdweller'),
  announcer('announcer_little_inu', 'Little Inu', 'legendary', 'little-inu'),
  // EMOTES (owner 2026-10-13; reworked 2026-10-15). The painted bubbles in C:/Game Assets/Ascent Art/Emotes/
  // (EmoteTemplate.png there is the blank template, not an emote). Names come from the filenames. Owner 2026-10-15:
  // "remove all emotes as 'given' and put them in various loot tiers between rare and legendary. wire all the new ones
  // that i added": every emote is a CRATE drop, spread by how expressive each is (a proposal the owner may re-tier: a
  // one-word change per line), EXCEPT Zen Brian, the one starter (below). 8 Rare / 7 Epic / 5 Legendary in crates
  // (Sad Wrangler, a Rare, retired 2026-10-15). Owner 2026-10-18: "add the emote cosmetics i added": nine more, crate
  // only, spread the same way (a proposal; the "Emote" suffix on three filenames is dropped from the names).
  // RETIRED 2026-10-15 (owner: "remove the angry mushy emote"). Kept as an inactive row, never deleted: the id stays known
  // so an equipped slot or an old recorded board naming it degrades quietly (it is not live, so the menu skips that
  // position, a recording of it plays nothing, the Collection hides it). Its in-repo bubble art was removed with it.
  { ...emote('emote_angry_mushy', 'Angry Mushy', 'common', 'AngryMushy.png', { type: 'starter' }), active: false },
  // THE STARTER (owner 2026-10-15, after the crate move: "all emotes are crate only except give all players the zen brian
  // emote"). Owned and in the menu for every account, guests included; never in a crate. Common, like the old starters.
  emote('emote_zen_brian', 'Zen Brian', 'common', 'ZenBrian.png', { type: 'starter' }),
  // THE COMMS EMOTES (owner 2026-10-22: "we'll use emotes for quickchat options, then. let's add 4 more emote slots, and
  // give everyone the communication emotes"; then "give all players the 5 comms emotes for free, but others im going to
  // continue to add will go into the skins lootboxes"). Quick-chat bubbles, FREE for every account (guests included):
  // each row is flagged `starter` ON ITS OWN, so the free set is exactly these five plus Zen Brian, never a blanket rule.
  // A new emote added with no flag is a crate drop (the `emote` helper's default). Masters in Emotes/Comms/.
  emote('emote_hi', 'Hi', 'common', 'Comms/Hi.png', { type: 'starter' }),
  emote('emote_good_choice', 'Good Choice', 'common', 'Comms/Good Choice.png', { type: 'starter' }),
  emote('emote_too_nasty', 'Too Nasty', 'common', 'Comms/TooNasty.png', { type: 'starter' }),
  emote('emote_its_beasts', "It's Beasts", 'common', "Comms/it's beasts.png", { type: 'starter' }),
  emote('emote_lemon_approved', 'Lemon Approved', 'common', 'Comms/lemon approved.png', { type: 'starter' }),
  // Rare: one face, one feeling.
  emote('emote_nervous_jensen', 'Nervous Jensen', 'rare', 'NervousJensen.png'),
  emote('emote_depressed_hank', 'Depressed Hank', 'rare', 'DepressedHank.png'),
  emote('emote_nervous_voss', 'Nervous Voss', 'rare', 'NervousVoss.png'),
  // RETIRED 2026-10-15 (owner: "remove the sad wrangler"), exactly like Angry Mushy above: an inactive row, never deleted,
  // so the id stays known. A player who already OWNS it keeps the ownership row, but it is never shown (the Collection
  // hides it), never in the menu, never equippable, never in a crate, and a recording of it plays nothing. Its in-repo
  // bubble art was removed with it (the master stays in the Game Assets folder).
  { ...emote('emote_sad_wrangler', 'Sad Wrangler', 'rare', 'SadWrangler.png'), active: false },
  emote('emote_tara_sad', 'Tara Sad', 'rare', 'TaraSad.png'),
  emote('emote_chronos_mad', 'Chronos Mad', 'rare', 'ChronosMad.png'), // 2026-10-18
  emote('emote_rascal_broke', 'Rascal Broke', 'rare', 'RascalBroke.png'), // 2026-10-18
  emote('emote_skeleton_wave', 'Skeleton Wave', 'rare', 'SkeletonWave.png'), // 2026-10-18
  emote('emote_pup_pup', 'Pup Pup', 'rare', 'PupPup.png'), // 2026-10-18
  // Epic: a bigger gesture or a little scene.
  emote('emote_flirty_midas', 'Flirty Midas', 'epic', 'FlirtyMidas.png'),
  emote('emote_happy_urchin', 'Happy Urchin', 'epic', 'HappyUrchin.png'),
  emote('emote_sly_oona', 'Sly Oona', 'epic', 'SlyOona.png'),
  emote('emote_dead_elder', 'Dead Elder', 'epic', 'DeadElder.png'),
  emote('emote_gambler', 'Gambler', 'epic', 'GamblerEmote.png'), // 2026-10-18
  emote('emote_sexy_darah', 'Darahling', 'epic', 'SexyDarahEmote.png'), // 2026-10-18; 'Sexy Darah' until 2026-10-22 (owner rename)
  emote('emote_angry_deathswarmer', 'Angry Deathswarmer', 'epic', 'AngryDeathswarmer.png'), // 2026-10-18
  // Legendary: the busiest, loudest bubbles.
  emote('emote_rich_pimm', 'Rich Pimm', 'legendary', 'RichPimm.png'),
  emote('emote_baby_rubies', 'Baby Rubies', 'legendary', 'BabyRubies.png'),
  emote('emote_mad_tormentor', 'Mad Tormentor', 'legendary', 'MadTormentor.png'),
  emote('emote_dan_the_man', 'Dan the Man', 'legendary', 'DanTheManEmote.png'), // 2026-10-18
  emote('emote_iggy', 'Iggy', 'legendary', 'Iggy.png'), // 2026-10-18
  // Emotes batch 3 (owner 2026-12-07: "add them", the 24 bubbles in ASCENT-Emotes-First-24, "these should be added to the
  // existing emotes pack"). Crate only, so the Emote Pack and every other crate pool draw them. Names come from the
  // filenames; rarity is a proposal by how expressive each is (10 Rare / 9 Epic / 5 Legendary), the owner may re-tier.
  emote('emote_sleepy_armadiyo', 'Sleepy Armadiyo', 'rare', 'Sleepy Armadiyo.png'), // 2026-12-07
  emote('emote_confused_beetle', 'Confused Beetle', 'rare', 'Confused Beetle.png'), // 2026-12-07
  emote('emote_hungry_beggy', 'Hungry Beggy', 'rare', 'Hungry Beggy.png'), // 2026-12-07
  emote('emote_thumbs_up_beev', 'Thumbs Up Beev', 'rare', 'Thumbs Up Beev.png'), // 2026-12-07
  emote('emote_knocked_out', 'Knocked Out', 'rare', 'Knocked Out.png'), // 2026-12-07
  emote('emote_grumpy_humphry', 'Grumpy Humphry', 'rare', 'Grumpy Humphry.png'), // 2026-12-07
  emote('emote_facepalm_gary', 'Facepalm Gary', 'rare', 'Facepalm Gary.png'), // 2026-12-07
  emote('emote_hurry_up', 'Hurry Up', 'rare', 'Hurry Up.png'), // 2026-12-07
  emote('emote_side_eye_raven', 'Side Eye Raven', 'rare', 'Side Eye Raven.png'), // 2026-12-07
  emote('emote_begging_wolvie', 'Begging Wolvie', 'rare', 'Begging Wolvie.png'), // 2026-12-07
  emote('emote_laughing_heckler', 'Laughing Heckler', 'epic', 'Laughing Heckler.png'), // 2026-12-07
  emote('emote_shocked_flutter', 'Shocked Flutter', 'epic', 'Shocked Flutter.png'), // 2026-12-07
  emote('emote_lovestruck_date', 'Lovestruck Date', 'epic', 'Lovestruck Date.png'), // 2026-12-07
  emote('emote_thinking_billy', 'Thinking Billy', 'epic', 'Thinking Billy.png'), // 2026-12-07
  emote('emote_crybaby_gastrid', 'Crybaby Gastrid', 'epic', 'Crybaby Gastrid.png'), // 2026-12-07
  emote('emote_big_hug', 'Big Hug', 'epic', 'Big Hug.png'), // 2026-12-07
  emote('emote_scared_todd', 'Scared Todd', 'epic', 'Scared Todd.png'), // 2026-12-07
  emote('emote_evil_plan_frank', 'Evil Plan Frank', 'epic', 'Evil Plan Frank.png'), // 2026-12-07
  emote('emote_chipper_feast', 'Chipper Feast', 'epic', 'Chipper Feast.png'), // 2026-12-07
  emote('emote_dunked_on', 'Dunked On', 'legendary', 'Dunked On.png'), // 2026-12-07
  emote('emote_rock_on_rachel', 'Rock On Rachel', 'legendary', 'Rock On Rachel.png'), // 2026-12-07
  emote('emote_cheers', 'Cheers', 'legendary', 'Cheers.png'), // 2026-12-07
  emote('emote_drumroll_drakko', 'Drumroll Drakko', 'legendary', 'Drumroll Drakko.png'), // 2026-12-07
  emote('emote_party_crasher', 'Party Crasher', 'legendary', 'Party Crasher.png'), // 2026-12-07
  // CARD PLATES (owner 2026-10-14): "This card plate is called Aquarium Rocks"; "aquariam rocks should be a legendary drop".
  // RARITY PASS (owner 2026-10-19): Rare = the Hand Drawn and Smooth plates, Beach, Magma, Bamboo, Aquarium Rocks,
  // Amethyst; Epic = Iridescent, Smooth Iridescent, Galaxy, Chrome, Topaz, Crackling Gemstone, Carved Aetherstone, Honey,
  // Goop, White Magic, Runic; Ancient = Frozen Aurora, The Howl, Nano. Tagged `owner 2026-10-19` on each line.
  cardPlate('plate_aquarium_rocks', 'Aquarium Rocks', 'rare', 'Aquarium Rocks.png'), // owner 2026-10-19: Rare; owner 2026-10-17: "change aquarium rocks to epic rarity"
  // Owner 2026-10-15: the rest of the Card Backplates folder, "every other one should be a legendary reward".
  cardPlate('plate_amethyst', 'Amethyst', 'rare', 'Amethyst.png'), // owner 2026-10-19: Rare; shares its name with the Amethyst portrait frame (owner 2026-10-15)
  cardPlate('plate_bamboo', 'Bamboo', 'rare', 'Bamboo.png'), // owner 2026-10-19: Rare
  cardPlate('plate_beach', 'Beach', 'rare', 'Beach Frame.png'), // owner 2026-10-19: Rare; layered on the Water interior (2026-10-15)
  cardPlate('plate_magma', 'Magma', 'rare', 'Magma Frame.png'), // owner 2026-10-19: Rare; layered on the Magma interior (2026-10-15)
  cardPlate('plate_moonstone', 'Moonstone', 'epic', 'Moonstone Frame.png'), // owner 2026-10-15: Epic; // layered on the Dark interior (2026-10-15)
  // Owner 2026-10-15: "create a new plate using the dark interior and mooncloud plate" (Legendary by the folder rule).
  cardPlate('plate_mooncloud', 'Mooncloud', 'ancient', 'Mooncloud.png'), // owner 2026-10-15: Ancient ("make mooncloud ascendant rarity", meaning Ancient)
  // Owner 2026-10-15: "create a new one with dark interior and galaxy frame".
  cardPlate('plate_galaxy', 'Galaxy', 'epic', 'Galaxy.png'), // owner 2026-10-19: Epic
  // Owner 2026-10-15: "i added more frames to the folder, can you add them all in with the dark interior".
  cardPlate('plate_crackling_gemstone', 'Crackling Gemstone', 'epic', 'Crackling Gemstone.png'), // owner 2026-10-19: Epic
  cardPlate('plate_hand_drawn', 'Hand Drawn', 'rare', 'Hand Drawn.png'), // owner 2026-10-19: Rare
  cardPlate('plate_blue_hand_drawn', 'Blue Hand Drawn', 'rare', 'Blue Hand Drawn.png'), // owner 2026-10-19: Rare
  cardPlate('plate_green_hand_drawn', 'Green Hand Drawn', 'rare', 'Green Hand Drawn.png'), // owner 2026-10-19: Rare
  // Owner 2026-10-15: "the simpleblack and simplewhite should go on top of the new simpleblack interior"; Topaz came in
  // the same drop with no interior named, so it takes the default (Brown).
  // Owner 2026-10-15: "make simple black and simple white Ascendant tier rewards" -> "i meant ancient rarity".
  cardPlate('plate_simple_black', 'Simple Black', 'ancient', 'Simpleblack Frame.png'),
  cardPlate('plate_simple_white', 'Simple White', 'ancient', 'Simplewhite.png'),
  cardPlate('plate_topaz', 'Topaz', 'epic', 'Topaz.png'), // owner 2026-10-19: Epic
  // Owner 2026-10-15: "i added three new \"smooth\" frames - pair them with the dark interior"; then "make moonstone,
  // bamboo, and the smooth frames all epic rarity".
  cardPlate('plate_smooth_aqua', 'Smooth Aqua', 'rare', 'Smooth Aqua.png'), // owner 2026-10-19: Rare
  cardPlate('plate_smooth_blue', 'Smooth Blue', 'rare', 'Smooth Blue.png'), // owner 2026-10-19: Rare
  cardPlate('plate_smooth_red', 'Smooth Red', 'rare', 'Smooth Red.png'), // owner 2026-10-19: Rare
  // Owner 2026-10-15: the first LAYERED plate (built as "Test Blossom"), then "rename the existing Test blossom in game to
  // Blossom". Legendary by the folder rule.
  cardPlate('plate_blossom', 'Blossom', 'legendary', 'Test Blossom Frame.png'),
  // Owner 2026-10-16: "i added a bunch of new frames to the folder" (Legendary by the folder rule). Interiors by the
  // owner's pick of the suggested pairing: Dark Arcane on Dark, Stonevines on the new Grey, the four Standard colours on
  // the new Dark Brown. Simple Glass started on Grey; owner 2026-10-17: "the glass frame needs the simpleblack interior".
  cardPlate('plate_dark_arcane', 'Dark Arcane', 'epic', 'Dark Arcane.png'), // owner 2026-10-17: Epic
  cardPlate('plate_simple_glass', 'Simple Glass', 'ancient', 'Simpleglass.png'), // owner 2026-10-17: Ancient
  cardPlate('plate_stonevines', 'Stonevines', 'epic', 'Stonevines.png'), // owner 2026-10-17: Epic
  cardPlate('plate_standard_black', 'Standard Black', 'rare', 'Standard Black.png'), // owner 2026-10-17: Rare
  cardPlate('plate_standard_blue', 'Standard Blue', 'rare', 'Standard Blue.png'), // owner 2026-10-17: Rare
  cardPlate('plate_standard_pink', 'Standard Pink', 'rare', 'Standard Pink.png'), // owner 2026-10-17: Rare
  cardPlate('plate_standard_teal', 'Standard Teal', 'rare', 'Standard Teal.png'), // owner 2026-10-17: Rare
  // Owner 2026-10-16: "add chrome from the folder with the grey interior" (Legendary by the folder rule).
  cardPlate('plate_chrome', 'Chrome', 'epic', 'Chrome.png'), // owner 2026-10-19: Epic
  // Owner 2026-10-17: "ive added a lot of new card frames to the folder". No interior or rarity named, so the defaults:
  // Legendary (the folder rule) on the Brown interior.
  // Owner 2026-10-17: "Spirit Carving" (the art is "Ascendant Carving.png"; names can't use ranked medal words).
  cardPlate('plate_spirit_carving', 'Spirit Carving', 'legendary', 'Ascendant Carving.png'),
  cardPlate('plate_iridescent', 'Iridescent', 'epic', 'Iridescent.png'), // owner 2026-10-19: Epic
  cardPlate('plate_mystic_obsidian', 'Mystic Obsidian', 'legendary', 'Mystic Obsidian.png'),
  cardPlate('plate_porcelain', 'Porcelain', 'epic', 'Porcelain.png'), // owner 2026-10-17: Epic
  cardPlate('plate_smooth_iridescent', 'Smooth Iridescent', 'epic', 'Smooth Iridescent.png'), // owner 2026-10-19: Epic
  // Owner 2026-10-17: "ive added another round of frames and interiors. match them based on the names". Legendary by the
  // folder rule. Silver Magic ships as Verdant Magic (no medal words in names); "Ascendant Rank" is held back as a
  // future ranked reward (owner 2026-10-17), not a crate plate. Phoenix was removed before it ever shipped (owner
  // 2026-10-17: "remove the phoenix card").
  cardPlate('plate_battletorn', 'Battletorn', 'legendary', 'Battletorn.png'),
  cardPlate('plate_ethereal', 'Ethereal', 'legendary', 'Ethereal.png'),
  cardPlate('plate_round_magic', 'Round Magic', 'legendary', 'Round Magic.png'),
  cardPlate('plate_verdant_magic', 'Verdant Magic', 'legendary', 'Silver Magic.png'),
  // RETIRED 2026-10-18 (owner: "i couldnt make phoenix plate work, so lets remove that card plate for now"). It had reached the
  // live catalog, so it is an inactive row like Sad Wrangler, never deleted: it never drops again, owners keep it, the
  // Collection hides it. Its art and look stay in the client for when it comes back.
  { ...cardPlate('plate_phoenix_plate', 'Phoenix Plate', 'legendary', 'Phoenix Plate.png'), active: false },
  // Owner 2026-10-17: "added more - add dark back to each" (the Dark interior). Gold Etched ships as Gilt Etched (no medal
  // words in names).
  cardPlate('plate_emerald', 'Emerald', 'legendary', 'Emerald.png'),
  cardPlate('plate_gilt_etched', 'Gilt Etched', 'legendary', 'Gold Etched.png'),
  // Owner 2026-10-17: "i added more to the folder"; Legendary by the folder rule, interiors by the owner's pick of my
  // suggestion (Astral Relic on Dark, Blood Omen on Wartorn, Honey on Brown).
  cardPlate('plate_astral_relic', 'Astral Relic', 'legendary', 'Astral Relic.png'),
  cardPlate('plate_blood_omen', 'Blood Omen', 'legendary', 'Blood Omen.png'),
  cardPlate('plate_honey', 'Honey', 'epic', 'Honey.png'), // owner 2026-10-19: Epic
  // Owner 2026-10-17: "added one more: goop" (Legendary by the folder rule; no interior named, so Brown).
  cardPlate('plate_goop', 'Goop', 'epic', 'Goop.png'), // owner 2026-10-19: Epic
  // Owner 2026-10-19: "added more frames. can you add them with the dark interior?" (Legendary by the folder rule).
  cardPlate('plate_celestial', 'Celestial', 'legendary', 'Celestial.png'),
  cardPlate('plate_runic', 'Runic', 'epic', 'Runic.png'), // owner 2026-10-19: Epic
  cardPlate('plate_verdant', 'Verdant', 'legendary', 'Verdant.png'),
  cardPlate('plate_volcanic', 'Volcanic', 'legendary', 'Volcanic.png'),
  // Owner 2026-10-19: "i added a bunch more use either dark brown interior or black interior", then "i added more - add
  // those with dark interior as well". Legendary by the folder rule.
  cardPlate('plate_armored_knight', 'Armored Knight', 'legendary', 'Armored Knight.png'),
  cardPlate('plate_bordered_land', 'Bordered Land', 'legendary', 'Bordered Land.png'),
  cardPlate('plate_carved_aetherstone', 'Carved Aetherstone', 'epic', 'Carved Aetherstone.png'), // owner 2026-10-19: Epic
  cardPlate('plate_elegant', 'Elegant', 'legendary', 'Elegant.png'),
  cardPlate('plate_frozen_aurora', 'Frozen Aurora', 'ancient', 'Frozen Aurora.png'), // owner 2026-10-19: Ancient
  cardPlate('plate_hivemind', 'Hivemind', 'legendary', 'Hivemind.png'),
  cardPlate('plate_ironwood', 'Ironwood', 'legendary', 'Ironwood.png'),
  cardPlate('plate_solar', 'Solar', 'legendary', 'Solar.png'),
  cardPlate('plate_static', 'Static', 'legendary', 'Static.png'),
  cardPlate('plate_twisted_ether', 'Twisted Ether', 'legendary', 'Twisted Ether.png'),
  cardPlate('plate_white_magic', 'White Magic', 'epic', 'White Magic.png'), // owner 2026-10-19: Epic
  cardPlate('plate_nano', 'Nano', 'ancient', 'Nano.png'), // owner 2026-10-19: Ancient
  cardPlate('plate_soulwitch', 'Soulwitch', 'legendary', 'Soulwitch.png'),
  cardPlate('plate_spades', 'Spades', 'legendary', 'Spades.png'),
  cardPlate('plate_the_howl', 'The Howl', 'ancient', 'The Howl.png'), // owner 2026-10-19: Ancient
  // Owner 2026-10-19: "i added one more, can you add it with dark brown interior?"
  cardPlate('plate_vintage_oak', 'Vintage Oak', 'legendary', 'Vintage Oak.png'),
  // Card plates batch 7 (owner 2026-10-27: "ive added a bunch of card plates to the skins folder to add to the collection in
  // their respecttive tiers. use the dark card back for all of them"). All seven sit in the Legendary folder.
  cardPlate('plate_burden', 'Burden', 'legendary', 'Burden Plate.png'),
  cardPlate('plate_divine', 'Divine', 'legendary', 'Divine Plate.png'),
  cardPlate('plate_mytho', 'Mytho', 'legendary', 'Mytho Plate.png'),
  cardPlate('plate_plasma', 'Plasma', 'legendary', 'Plasma Plate.png'),
  cardPlate('plate_shotsun', 'Shotsun', 'legendary', 'Shotsun Plate.png'),
  cardPlate('plate_the_last', 'The Last Plate', 'legendary', 'The Last Plate.png'),
  cardPlate('plate_wither', 'Wither', 'legendary', 'Wither Plate.png'),
  // Then (same day) "i added them all": four Rare, four Epic and one Ancient, rarity from the folder, also on Dark.
  cardPlate('plate_gryphon', 'Gryphon', 'rare', 'Gryphon Plate.png'),
  cardPlate('plate_huffle', 'Huffle', 'rare', 'Huffle Plate.png'),
  cardPlate('plate_raven', 'Raven', 'rare', 'Raven Plate.png'),
  cardPlate('plate_slyther', 'Slyther', 'rare', 'Slyther Plate.png'),
  cardPlate('plate_elder', 'Elder', 'epic', 'Elder Plate.png'),
  cardPlate('plate_nimbus_2k', 'Nimbus 2K', 'epic', 'Nimbus 2K Plate.png'),
  cardPlate('plate_tattle', 'Tattle', 'epic', 'Tattle Plate.png'),
  cardPlate('plate_trichalice', 'Trichalice', 'epic', 'Trichalice Plate.png'),
  cardPlate('plate_gjally', 'Gjally', 'ancient', 'Gjally Plate.png'),
  // Card plates batch 8 (owner 2026-11-12: "i added more minion and card plate cosmetics"): the 8 Bit set, rarity from the folder, on the Dark
  // interior (the last batch's ruling; none named this time). '8 Bit Standard Plate.png' ships as 8 Bit Standard.
  cardPlate('plate_8_bit_storm', '8 Bit Storm', 'common', '8 Bit Storm.png'),
  cardPlate('plate_8_bit_flame', '8 Bit Flame', 'rare', '8 Bit Flame.png'),
  cardPlate('plate_8_bit_void', '8 Bit Void', 'rare', '8 Bit Void.png'),
  cardPlate('plate_8_bit_arcane', '8 Bit Arcane', 'epic', '8 Bit Arcane.png'),
  cardPlate('plate_8_bit_earth', '8 Bit Earth', 'epic', '8 Bit Earth.png'),
  cardPlate('plate_8_bit_frost', '8 Bit Frost', 'epic', '8 Bit Frost.png'),
  cardPlate('plate_8_bit_standard', '8 Bit Standard', 'legendary', '8 Bit Standard Plate.png'),
  // Card plates batch 9 (owner 2026-11-29: "i want more to be common", then "here are the cards"): 14 Common, 3 Rare, 2 Epic
  // and 1 Ancient, rarity from the folder, each on the interior the owner's kit suggested. Stained Glass shares its name
  // with the Stained Glass portrait frame (like Amethyst).
  cardPlate('plate_driftwood', 'Driftwood', 'common', 'Driftwood Plate.png'),
  cardPlate('plate_hearth_brick', 'Hearth Brick', 'common', 'Hearth Brick Plate.png'),
  cardPlate('plate_tanned_leather', 'Tanned Leather', 'common', 'Tanned Leather Plate.png'),
  cardPlate('plate_iron_banded', 'Iron Banded', 'common', 'Iron Banded Plate.png'),
  cardPlate('plate_slate', 'Slate', 'common', 'Slate Plate.png'),
  cardPlate('plate_wicker', 'Wicker', 'common', 'Wicker Plate.png'),
  cardPlate('plate_cobblestone', 'Cobblestone', 'common', 'Cobblestone Plate.png'),
  cardPlate('plate_parchment_scroll', 'Parchment Scroll', 'common', 'Parchment Scroll Plate.png'),
  cardPlate('plate_pine_log', 'Pine Log', 'common', 'Pine Log Plate.png'),
  cardPlate('plate_sandstone', 'Sandstone', 'common', 'Sandstone Plate.png'),
  cardPlate('plate_old_bone', 'Old Bone', 'common', 'Old Bone Plate.png'),
  cardPlate('plate_copper_pipe', 'Copper Pipe', 'common', 'Copper Pipe Plate.png'),
  cardPlate('plate_clay_pot', 'Clay Pot', 'common', 'Clay Pot Plate.png'),
  cardPlate('plate_toadstool', 'Toadstool', 'common', 'Toadstool Plate.png'),
  cardPlate('plate_coral_reef', 'Coral Reef', 'rare', 'Coral Reef Plate.png'),
  cardPlate('plate_autumn_leaves', 'Autumn Leaves', 'rare', 'Autumn Leaves Plate.png'),
  cardPlate('plate_blacksmiths_forge', "Blacksmith's Forge", 'rare', "Blacksmith's Forge Plate.png"),
  cardPlate('plate_stained_glass', 'Stained Glass', 'epic', 'Stained Glass Plate.png'),
  cardPlate('plate_clockwork', 'Clockwork', 'epic', 'Clockwork Plate.png'),
  cardPlate('plate_starfall', 'Starfall', 'ancient', 'Starfall Plate.png'),
  // Card plates batch 10 (owner 2026-12-22): the Holiday Pack's two plates.
  cardPlate('plate_gingerbread', 'Gingerbread', 'rare', 'Gingerbread Plate.png'),
  cardPlate('plate_yule_garland', 'Yule Garland', 'legendary', 'Yule Garland Plate.png'),
  // THE PLUSHIE PLATE (owner 2026-10-27): the first SECRET item, the reward for owning every Plushie Beast skin. Never in
  // a crate, and hidden in the Collection until owned.
  { ...cardPlate(PLUSHIE_PLATE_ID, 'Plushie', 'secret', 'Plushie Plate.png'), acquisition: { type: 'achievement', id: PLUSHIE_BEASTS_COLLECTION_ID } },
  // HERO TITLES (owner 2026-09-29), 33 heroes x (title + golden master). Achievement rewards, never in a crate.
  ...HERO_TITLE_COSMETICS,
  // SECRET TITLES (owner 2026-11-20), one per hidden achievement. Never in a crate; hidden in the Collection until owned.
  // The 100 wins title (owner 2026-11-20): Warlord's reward, visible, never in a crate.
  { id: FIRSTS_100_TITLE_ID, category: 'title', name: 'Ascenteerianologist', rarity: 'ancient', acquisition: { type: 'achievement', id: 'career.firsts.100' }, assets: {}, active: true },
  ...SECRET_TITLE_COSMETICS,
  // GAME BREAKER (owner 2026-11-25): a gift, never earned.
  { id: GAME_BREAKER_TITLE_ID, category: 'title', name: 'Game Breaker', rarity: SECRET_RARITY, acquisition: { type: 'event', id: GIFT_EVENT_ID }, assets: {}, active: true, look: 'lemon' },
  // GAME BREAKER, THE ROOK (owner 2026-11-29): the same gift title with a chess rook.
  { id: GAME_BREAKER_ROOK_TITLE_ID, category: 'title', name: 'Game Breaker', rarity: SECRET_RARITY, acquisition: { type: 'event', id: GIFT_EVENT_ID }, assets: {}, active: true, look: 'rook' },
  // HAPPY BIRTHDAY (owner 2026-11-30): a gift, never earned.
  { id: HAPPY_BIRTHDAY_TITLE_ID, category: 'title', name: 'Happy Birthday', rarity: SECRET_RARITY, acquisition: { type: 'event', id: GIFT_EVENT_ID }, assets: {}, active: true, look: 'birthday' },
  // EXODIA (owner 2026-12-05): a gift, never earned.
  { id: EXODIA_TITLE_ID, category: 'title', name: 'EXODIA', rarity: SECRET_RARITY, acquisition: { type: 'event', id: GIFT_EVENT_ID }, assets: {}, active: true, look: 'exodia' },
  // Trackpad Master (owner 2026-12-10): a gift, never earned.
  { id: TRACKPAD_MASTER_TITLE_ID, category: 'title', name: 'Trackpad Master', rarity: SECRET_RARITY, acquisition: { type: 'event', id: GIFT_EVENT_ID }, assets: {}, active: true, look: 'trackpad' },
]));

/** The ACTIVE members of a collection, in catalog order (the achievement's target is their count). */
export const collectionMembers = (collectionId: string, catalog: readonly CosmeticDef[] = COSMETICS): CosmeticDef[] =>
  catalog.filter((c) => c.active && c.collection === collectionId);

export const COSMETIC_INDEX: Readonly<Record<string, CosmeticDef>> = Object.freeze(
  Object.fromEntries(COSMETICS.map((c) => [c.id, c])),
);

export const cosmeticOf = (id: string | null | undefined): CosmeticDef | null => (id && COSMETIC_INDEX[id] ? COSMETIC_INDEX[id]! : null);

/** A hero title's hero and tier, keyed by title id (both tiers). */
export interface HeroTitleInfo { heroId: string; master: boolean; baseId: string; masterId: string }
export const HERO_TITLE_INFO: Readonly<Record<string, HeroTitleInfo>> = Object.freeze(Object.fromEntries(HERO_TITLE_NAMES.flatMap(([heroId]) => {
  const info = { heroId, baseId: heroTitleId(heroId), masterId: heroMasterTitleId(heroId) };
  return [[info.baseId, { ...info, master: false }], [info.masterId, { ...info, master: true }]] as const;
})));
export const heroTitleInfo = (id: string | null | undefined): HeroTitleInfo | null => (id ? HERO_TITLE_INFO[id] ?? null : null);
/** A MASTER hero title (10 Ranked 1sts): every renderer paints it in the master look (TitleBadge). */
export const isMasterTitle = (id: string | null | undefined): boolean => heroTitleInfo(id)?.master === true;

/**
 * THE MASTER SUPERSEDES THE BASE ("upgraded in place"): the title ids a player's lists show, given what they own.
 * A base hero title is left out once its master is owned; an UNOWNED master is left out (its base stands for both
 * tiers until then). Everything else passes through. `catalogIds` = the candidates (the album, owned or not).
 */
export function titleShelf(catalogIds: readonly string[], owned: ReadonlySet<string>): string[] {
  return catalogIds.filter((id) => {
    const h = heroTitleInfo(id);
    if (!h) return true;
    return h.master ? owned.has(id) : !owned.has(h.masterId);
  });
}

/** The level a level-milestone item is granted at, else null. */
export const milestoneLevelOf = (c: CosmeticDef): number | null => (c.acquisition.type === 'level_milestone' ? c.acquisition.level : null);

// ── The roll (fixed rarity odds, then an equal chance within the rarity; 2026-09-29) ─────────────────────

/**
 * The items a crate can still give this player: active, crate-sourced, in an ENABLED category, not owned.
 * Sorted by id (the SQL walks the same order), so a roll maps to the same item in both copies.
 */
export function eligibleCrateCosmetics(owned: Iterable<string>, catalog: readonly CosmeticDef[] = COSMETICS): CosmeticDef[] {
  const have = new Set(owned);
  return catalog
    .filter((c) => c.active && c.acquisition.type === 'crate' && COSMETIC_CATEGORY_DEFS[c.category].enabled && !have.has(c.id))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * Where a rolled rarity with nothing left falls: the NEAREST rarity with something eligible, ties toward the MORE
 * COMMON one (Epic empty tries Rare before Legendary). The rolled rarity itself comes first.
 */
export function crateRarityFallback(rolled: CrateRarity): CrateRarity[] {
  const i = COSMETIC_RARITIES.indexOf(rolled);
  return COSMETIC_RARITIES.map((r, j) => ({ r, d: Math.abs(j - i), j }))
    .sort((a, b) => a.d - b.d || a.j - b.j)
    .map((x) => x.r);
}

/** Which rarity a draw `u` in [0, 1) rolls, and where inside that rarity's odds band it landed (`frac`, [0, 1)). */
export function rollCrateRarity(u: number): { rarity: CrateRarity; frac: number } {
  const x = Math.min(Math.max(u, 0), 1) * 100;
  let lo = 0;
  for (const r of COSMETIC_RARITIES) {
    const hi = lo + CRATE_RARITY_ODDS[r];
    if (x < hi) return { rarity: r, frac: (x - lo) / CRATE_RARITY_ODDS[r] };
    lo = hi;
  }
  const last = COSMETIC_RARITIES[COSMETIC_RARITIES.length - 1]!;
  return { rarity: last, frac: 1 };
}

/**
 * Open a crate: ONE server draw `u` in [0, 1) (the SQL's `random()`) rolls a rarity at the fixed CRATE_RARITY_ODDS;
 * where `u` landed inside that rarity's band then picks an item of it, EVERY item of the rarity equally likely
 * (owner 2026-09-29: "yeah equal chance"), indexed in id order. A rarity with nothing left falls to the nearest one
 * that has something (`crateRarityFallback`), so a crate always produces an item while any item remains. Null only when nothing is eligible anywhere
 * (`pool_exhausted`). Mirror of `progression_crate_pick` in 2026-10-02-ancient-rarity.sql (5 rarities; the shape is
 * 2026-09-29-crate-uniform-within-rarity.sql's).
 */
export function pickCrateReward(eligible: readonly CosmeticDef[], u: number): CosmeticDef | null {
  const { rarity, frac } = rollCrateRarity(u);
  for (const r of crateRarityFallback(rarity)) {
    const bucket = eligible.filter((c) => c.rarity === r);
    if (bucket.length === 0) continue;
    return bucket[Math.min(bucket.length - 1, Math.max(0, Math.floor(frac * bucket.length)))]!;
  }
  return null;
}

/**
 * The exact chance of each eligible item from ONE crate (for tests, reports and any odds display): each rarity's
 * published odds go to it, or to its fallback when it is empty, then split EQUALLY among its eligible items. Sums to 1 while
 * anything is eligible.
 */
export function crateChances(eligible: readonly CosmeticDef[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const rolled of COSMETIC_RARITIES) {
    for (const r of crateRarityFallback(rolled)) {
      const bucket = eligible.filter((c) => c.rarity === r);
      if (bucket.length === 0) continue;
      for (const c of bucket) out.set(c.id, (out.get(c.id) ?? 0) + CRATE_RARITY_ODDS[rolled] / 100 / bucket.length);
      break;
    }
  }
  return out;
}

/** The published odds as one player-facing line, e.g. "Common 35%, Rare 31%, Epic 22%, Legendary 9%, Ancient 3%". */
export const crateOddsLine = (): string => COSMETIC_RARITIES.map((r) => `${RARITY_LABELS[r]} ${CRATE_RARITY_ODDS[r]}%`).join(', ');

// ── Crates: the shapes the server returns ─────────────────────────────────────────────────────────────────

export type CrateState = 'sealed' | 'opened';

export interface CrateRow {
  crateId: string;
  /** The level that earned it (1 = the Welcome Crate). Null for a crate that came from a `source` instead. */
  earnedLevel: number | null;
  state: CrateState;
  rewardId: string | null;
  earnedAt: string | null;
  openedAt: string | null;
  /** Where a non-level crate came from (2026-09-29): `gauntlet:<stage>` for a first Gauntlet clear. Absent on a
   *  level crate (the SQL sends null; `parseCrate` drops it so level crates keep their exact shape). */
  source?: string;
  /** The crate's rarity FLOOR (Aether era, 2026-10-18): nothing below it can drop. Absent = Common (every crate before the
   *  Crate Shop, and an unfocused Standard crate). `parseCrate` drops it when the server sent none or an unknown value. */
  floor?: CrateRarity;
  /** The categories the crate was focused on at purchase (or at opening, for a milestone crate opened before
   *  2026-10-20, when that was still allowed). Absent = unfocused. */
  focus?: CosmeticCategory[];
}

/** A level crate's player-facing name. */
export const crateName = (earnedLevel: number): string => (earnedLevel <= 1 ? 'Welcome Chest' : `Level ${earnedLevel} Chest`);

const GAUNTLET_SOURCE = /^gauntlet:(10|[1-9])$/;

/** The Gauntlet stage a crate `source` names (`gauntlet:<n>`), or null. */
export function gauntletStageOfSource(source: string | null | undefined): number | null {
  const m = typeof source === 'string' ? GAUNTLET_SOURCE.exec(source) : null;
  return m ? Number(m[1]) : null;
}

/** A free crate for reaching every 10th level (Aether era): `milestone:<level>`, the level a multiple of 10. Floor Epic
 *  since 2026-10-20; the ones granted before that are floor Legendary. */
const MILESTONE_SOURCE = /^milestone:([1-9][0-9]*0)$/;

/** The milestone level a crate `source` names (`milestone:<n>`, n = 10, 20, 30, ...), or null. */
export function milestoneLevelOfSource(source: string | null | undefined): number | null {
  const m = typeof source === 'string' ? MILESTONE_SOURCE.exec(source) : null;
  return m ? Number(m[1]) : null;
}

/** A Crate Shop purchase: `shop:<request id>`, the id the client sent (a UUID), so a retried buy finds its crate. */
const SHOP_SOURCE = /^shop:[0-9a-f-]{36}$/;

/** True for a crate bought in the Crate Shop. */
export const isShopSource = (source: string | null | undefined): boolean => typeof source === 'string' && SHOP_SOURCE.test(source);

/**
 * The tier name a shop crate shows for its rarity floor: the rarity's own label, except that a Common floor is the
 * STANDARD crate. `crateShop.ts` builds its `CRATE_TIER_LABELS` from this, so the shop and an owned crate cannot disagree
 * (and `crateShop.ts` can import this file without a cycle).
 */
export const crateFloorLabel = (floor: CrateRarity): string => (floor === 'common' ? 'Standard' : RARITY_LABELS[floor]);

/**
 * Any crate's player-facing name: a level crate keeps its `crateName`, a Gauntlet crate names its stage, a milestone crate
 * its level and its own floor ("Level 10 Epic Chest"; one granted before 2026-10-20 is Legendary; `floor` absent = Epic,
 * today's milestone floor), a shop crate its tier (`floor` absent = Common = Standard).
 */
export function crateLabel(crate: { earnedLevel: number | null; source?: string | null; floor?: CrateRarity | null }): string {
  if (crate.earnedLevel === null) {
    const stage = gauntletStageOfSource(crate.source);
    if (stage !== null) return `Gauntlet Chest · Stage ${stage}`;
    const milestone = milestoneLevelOfSource(crate.source);
    if (milestone !== null) return `Level ${milestone} ${crateFloorLabel(crate.floor ?? 'epic')} Chest`;
    if (isShopSource(crate.source)) return `${crateFloorLabel(crate.floor ?? 'common')} Chest`;
  }
  return crateName(crate.earnedLevel ?? 1);
}

export type OpenCrateStatus = 'opened' | 'already_opened' | 'pool_exhausted';

export interface OpenCrateResult {
  status: OpenCrateStatus;
  crate: CrateRow;
  /** The item this crate gave (null while the pool is exhausted and the crate stays sealed). */
  rewardId: string | null;
  /** Sealed crates this account still holds after the call. */
  sealedRemaining: number;
  /** AETHER (2026-10-18): the account's Aether balance after the call, as the server answered. Absent from a pre-Aether
   *  server, or when the value is not a non-negative integer. A shop purchase always carries it (see `BuyCrateResult`). */
  aether?: number;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : typeof v === 'string' && /^-?\d+$/.test(v) ? Number(v) : null);

/** Parse one crate (camelCase from the SQL JSON, or snake_case from a table read). Null for anything else. */
export function parseCrate(v: unknown): CrateRow | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const crateId = str(o.crateId ?? o.crate_id);
  const earnedLevel = int(o.earnedLevel ?? o.earned_level);
  const state = o.state;
  const source = str(o.source);
  // A level crate needs a level >= 1; a crate without one must name a known source (a Gauntlet stage, a milestone, a shop buy).
  const levelOk = earnedLevel === null
    ? gauntletStageOfSource(source) !== null || milestoneLevelOfSource(source) !== null || isShopSource(source)
    : earnedLevel >= 1;
  if (!crateId || !levelOk || (state !== 'sealed' && state !== 'opened')) return null;
  const row: CrateRow = {
    crateId, earnedLevel, state,
    rewardId: str(o.rewardId ?? o.reward_cosmetic_id),
    earnedAt: str(o.earnedAt ?? o.earned_at),
    openedAt: str(o.openedAt ?? o.opened_at),
  };
  if (source) row.source = source;
  // Aether-era keys: only present when the server sent a valid value, so an old crate keeps its exact shape.
  const floor = o.floor ?? o.floor_rarity;
  if (typeof floor === 'string' && (COSMETIC_RARITIES as readonly string[]).includes(floor)) row.floor = floor as CrateRarity;
  const focusRaw = o.focus ?? o.focus_categories;
  if (Array.isArray(focusRaw)) {
    const focus = focusRaw.filter((c): c is CosmeticCategory => typeof c === 'string' && (COSMETIC_CATEGORIES as readonly string[]).includes(c));
    if (focus.length > 0) row.focus = focus;
  }
  return row;
}

export function parseOpenCrateResult(v: unknown): OpenCrateResult | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const status = o.status;
  if (status !== 'opened' && status !== 'already_opened' && status !== 'pool_exhausted') return null;
  const crate = parseCrate(o.crate);
  const sealedRemaining = int(o.sealedRemaining);
  if (!crate || sealedRemaining === null || sealedRemaining < 0) return null;
  const rewardId = str(o.rewardId);
  if (status !== 'pool_exhausted' && !rewardId) return null;
  const out: OpenCrateResult = { status, crate, rewardId: status === 'pool_exhausted' ? null : rewardId, sealedRemaining };
  const aether = int(o.aether);
  if (aether !== null && aether >= 0) out.aether = aether;
  return out;
}

// ── The kill switch: is an item still part of the game? ───────────────────────────────────────────────────

/**
 * The SERVER's copy of the switch, as last read from the public `cosmetic_catalog` / `cosmetic_categories` tables.
 * The owner retires an item with one SQL line (`admin_off`); a client that only consulted its own bundled catalog
 * would keep rendering it until the next build. So the client reads the two tables on boot and records what the
 * server has switched OFF here: the EFFECTIVE state, `active AND NOT admin_off` (items) and `enabled AND NOT
 * admin_off` (categories). It can only ever REMOVE: an item the TS catalog retires stays retired whatever the server
 * says, and an unreadable server leaves the bundled catalog in charge.
 */
export interface ServerCatalogState {
  /** Item ids the server has `active = false`. */
  retiredIds: readonly string[];
  /** Categories the server has `enabled = false`. */
  disabledCategories: readonly string[];
}
let serverRetired: ReadonlySet<string> = new Set();
let serverDisabled: ReadonlySet<string> = new Set();
let catalogEpoch = 0;

/** Record the server's catalog switches (null clears them). Bumps `catalogStateEpoch` so memoized lookups refresh. */
export function setServerCatalogState(state: ServerCatalogState | null): void {
  serverRetired = new Set(state?.retiredIds ?? []);
  serverDisabled = new Set(state?.disabledCategories ?? []);
  catalogEpoch++;
}
/** Changes whenever the server catalog state does: a memo key for anything that caches `isCosmeticLive`. */
export const catalogStateEpoch = (): number => catalogEpoch;

/** Parse the two public table reads into a state. Tolerant: bad rows are skipped, never thrown on. */
export function parseServerCatalogState(catalogRows: unknown, categoryRows: unknown): ServerCatalogState {
  const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object') : []);
  return {
    // Effective state: the code's flag AND the owner's emergency switch (`admin_off`, absent on a pre-sync server).
    retiredIds: rows(catalogRows).filter((r) => typeof r.cosmetic_id === 'string' && (r.active === false || r.admin_off === true)).map((r) => r.cosmetic_id as string),
    disabledCategories: rows(categoryRows).filter((r) => typeof r.category === 'string' && (r.enabled === false || r.admin_off === true)).map((r) => r.category as string),
  };
}

/**
 * LIVE = known to this client's catalog, `active`, in an ENABLED category, and not switched off by the server.
 * Everything a player can see or use goes through this: the Collection, equip, and every skin renderer. An
 * unknown id (a newer server's item, a removed one, garbage from an old replay) is simply not live.
 */
export function isCosmeticLive(id: string | null | undefined): boolean {
  const c = cosmeticOf(id);
  return !!c && c.active && COSMETIC_CATEGORY_DEFS[c.category].enabled && !serverRetired.has(c.id) && !serverDisabled.has(c.category);
}

/** A category is LIVE when enabled in the TS catalog AND not switched off by the server. */
export const isCategoryLive = (category: CosmeticCategory): boolean => COSMETIC_CATEGORY_DEFS[category].enabled && !serverDisabled.has(category);

/** The catalog items the player can see at all (the Collection's universe). */
export const liveCosmetics = (catalog: readonly CosmeticDef[] = COSMETICS): CosmeticDef[] => catalog.filter((c) => isCosmeticLive(c.id));

// ── Skins: loadouts, the per-run snapshot, and the one resolver every renderer uses ───────────────────────

export type SkinSlot = 'hero_skin' | 'minion_skin';
export const SKIN_SLOTS: readonly SkinSlot[] = ['hero_skin', 'minion_skin'];
/** Every slot `equip_cosmetic` accepts: the two per-target skin slots, the account-wide hero attack, portrait
 *  frame, announcer and card plate (target ''), and the EMOTE slot (2026-10-13), whose target is the menu position
 *  '0'..'3'. */
export type EquipSlot = SkinSlot | 'hero_attack' | 'portrait_frame' | 'announcer' | 'emote' | 'card_plate';
export const EQUIP_SLOTS: readonly EquipSlot[] = ['hero_skin', 'minion_skin', 'hero_attack', 'portrait_frame', 'announcer', 'emote', 'card_plate'];
/** The account-wide slots: one row each, target ''. */
export const GLOBAL_EQUIP_SLOTS: readonly EquipSlot[] = ['hero_attack', 'portrait_frame', 'announcer', 'card_plate'];

/**
 * Who wears what, keyed by the TARGET (handoff §6.7 `cosmetic_loadouts` / §13 `RunCosmeticSnapshot`). The same
 * shape serves the live loadout and the snapshot a run records, so a renderer never cares which it was given.
 */
export interface RunCosmeticSnapshot {
  heroSkinByHeroId?: Readonly<Record<string, string>>;
  minionSkinByCardId?: Readonly<Record<string, string>>;
  /** The equipped `hero_attack` item (account-wide). Absent = Classic. */
  heroAttack?: string;
  /** The equipped TITLE (account-wide, owner ask 2026-09-28: "show them where possible ... as a way of showing off
   *  their flair"). Recorded at run start from `profiles.equipped_title_id`, so opponents, replays and history
   *  show the title worn in THAT run. Absent = no title shown. The live loadout never carries it (the profile
   *  holds it); `withEquippedTitle` folds it in before `snapshotForRun`. */
  title?: string;
  /** The equipped PORTRAIT FRAME (account-wide, owner 2026-10-01: "we want this to replace the default portrait png
   *  when a skin is applied"). Absent = the default ring. */
  portraitFrame?: string;
  /** The equipped CARD PLATE (account-wide, owner 2026-10-14). Recorded on every run like the portrait frame, so the
   *  players you meet see it on your cards. Absent = the standard plates. */
  cardPlate?: string;
  /** The equipped ANNOUNCER (account-wide, owner 2026-10-11). LIVE LOADOUT ONLY: only the wearer hears it, so
   *  `snapshotForRun` and `parseCosmeticSnapshot` never carry it. Absent = the default announcer. */
  announcer?: string;
  /** The EMOTES placed in the menu (owner 2026-10-13), keyed by menu position '0'..'7' (`EMOTE_SLOT_COUNT`). LIVE
   *  LOADOUT ONLY: a run records the emotes its player actually USED, on each round's board (`BoardSnapshot.emotes`),
   *  never this menu, so `snapshotForRun` and `parseCosmeticSnapshot` never carry it. Absent or partial =
   *  the player's owned emotes fill the empty positions (`emoteSlotsOf`). */
  emotes?: Readonly<Record<string, string>>;
}

/** Hard caps on what a snapshot may carry, so a hostile or corrupt payload stays tiny. */
const SNAPSHOT_MAX_ENTRIES = 64;
const ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

function parseSkinMap(v: unknown): Record<string, string> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, string> = {};
  let n = 0;
  for (const [k, id] of Object.entries(v as Record<string, unknown>)) {
    if (n >= SNAPSHOT_MAX_ENTRIES) break;
    if (!ID_RE.test(k) || typeof id !== 'string' || !ID_RE.test(id)) continue;
    out[k] = id;
    n++;
  }
  return n > 0 ? out : undefined;
}

/**
 * Parse a recorded snapshot (from a board, a seat, a replay frame or a Career entry). Tolerant by design: an old
 * payload has none (null = default art), junk is dropped, and ids this client does not know are KEPT (a newer
 * client's item simply resolves to nothing here) so a snapshot never loses information by passing through.
 */
export function parseCosmeticSnapshot(v: unknown): RunCosmeticSnapshot | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const heroSkinByHeroId = parseSkinMap(o.heroSkinByHeroId);
  const minionSkinByCardId = parseSkinMap(o.minionSkinByCardId);
  const heroAttack = typeof o.heroAttack === 'string' && ID_RE.test(o.heroAttack) ? o.heroAttack : undefined;
  const title = typeof o.title === 'string' && ID_RE.test(o.title) ? o.title : undefined;
  const portraitFrame = typeof o.portraitFrame === 'string' && ID_RE.test(o.portraitFrame) ? o.portraitFrame : undefined;
  const cardPlate = typeof o.cardPlate === 'string' && ID_RE.test(o.cardPlate) ? o.cardPlate : undefined;
  if (!heroSkinByHeroId && !minionSkinByCardId && !heroAttack && !title && !portraitFrame && !cardPlate) return null;
  return {
    ...(heroSkinByHeroId ? { heroSkinByHeroId } : {}), ...(minionSkinByCardId ? { minionSkinByCardId } : {}),
    ...(heroAttack ? { heroAttack } : {}), ...(title ? { title } : {}), ...(portraitFrame ? { portraitFrame } : {}),
    ...(cardPlate ? { cardPlate } : {}),
  };
}

/** A loadout row as the SQL returns it (`progression_profile_json.loadout`). */
export interface LoadoutRow { slot: string; targetId: string; cosmeticId: string }

/** Fold loadout rows (camelCase from the SQL JSON, or snake_case from a table read) into the snapshot shape. */
export function loadoutFromRows(rows: unknown): RunCosmeticSnapshot {
  const hero: Record<string, string> = {};
  const minion: Record<string, string> = {};
  let attack: string | undefined;
  let frame: string | undefined;
  let voice: string | undefined;
  let plate: string | undefined;
  const emotes: Record<string, string> = {};
  if (Array.isArray(rows)) {
    for (const r of rows) {
      if (!r || typeof r !== 'object') continue;
      const o = r as Record<string, unknown>;
      const slot = o.slot; const target = o.targetId ?? o.target_id; const id = o.cosmeticId ?? o.cosmetic_id;
      if (typeof id !== 'string' || !ID_RE.test(id)) continue;
      // The hero attack is account-wide: its row's target is '' (the global slot).
      if (slot === 'hero_attack') { if (target === '' || target === undefined) attack = id; continue; }
      // So is the portrait frame (2026-10-01).
      if (slot === 'portrait_frame') { if (target === '' || target === undefined) frame = id; continue; }
      // And the announcer (2026-10-11).
      if (slot === 'announcer') { if (target === '' || target === undefined) voice = id; continue; }
      // And the card plate (2026-10-14).
      if (slot === 'card_plate') { if (target === '' || target === undefined) plate = id; continue; }
      // The emote slot (2026-10-13) keys by menu position ('0'..'7' since 2026-10-22).
      if (slot === 'emote') { if (typeof target === 'string' && EMOTE_POSITION_RE.test(target)) emotes[target] = id; continue; }
      if (typeof target !== 'string' || !ID_RE.test(target)) continue;
      if (slot === 'hero_skin') hero[target] = id;
      else if (slot === 'minion_skin') minion[target] = id;
    }
  }
  return {
    ...(Object.keys(hero).length ? { heroSkinByHeroId: hero } : {}),
    ...(Object.keys(minion).length ? { minionSkinByCardId: minion } : {}),
    ...(attack ? { heroAttack: attack } : {}),
    ...(frame ? { portraitFrame: frame } : {}),
    ...(voice ? { announcer: voice } : {}),
    ...(plate ? { cardPlate: plate } : {}),
    ...(Object.keys(emotes).length ? { emotes } : {}),
  };
}

/**
 * The skin a HERO renders with under this snapshot, or null for default art. Null whenever the named item is
 * unknown, retired (item or category, TS or server), the wrong category, or made for a DIFFERENT hero, so a
 * stale, forged or removed id can never put the wrong art on screen.
 */
export function heroSkinOf(snapshot: RunCosmeticSnapshot | null | undefined, heroId: string | null | undefined): CosmeticDef | null {
  if (!snapshot || !heroId) return null;
  const c = cosmeticOf(snapshot.heroSkinByHeroId?.[heroId]);
  return c && c.category === 'hero_skin' && c.target?.type === 'hero' && c.target.id === heroId && isCosmeticLive(c.id) ? c : null;
}

/** The skin a CARD renders with under this snapshot, or null. Same guarantees as `heroSkinOf`; a token has its
 *  own card id, so a parent's skin never reaches its tokens (handoff §5.6). */
export function minionSkinOf(snapshot: RunCosmeticSnapshot | null | undefined, cardId: string | null | undefined): CosmeticDef | null {
  if (!snapshot || !cardId) return null;
  const c = cosmeticOf(snapshot.minionSkinByCardId?.[cardId]);
  return c && c.category === 'minion_skin' && c.target?.type === 'card' && c.target.id === cardId && isCosmeticLive(c.id) ? c : null;
}

/**
 * The hero attack this snapshot plays, or null for Classic. Null whenever the item is unknown, retired (item or
 * category, TS or server) or not a hero attack, so a stale or forged id always falls back to Classic.
 */
export function heroAttackOf(snapshot: RunCosmeticSnapshot | null | undefined): CosmeticDef | null {
  const c = cosmeticOf(snapshot?.heroAttack);
  return c && c.category === 'hero_attack' && isCosmeticLive(c.id) ? c : null;
}

/**
 * The TITLE this snapshot shows, or null for none. Null whenever the id is unknown (a newer server's title, garbage
 * from an old replay), retired (item or category, TS or server) or not a title, so a stale or forged id never puts
 * a name on screen.
 */
export function titleOf(snapshot: RunCosmeticSnapshot | null | undefined): CosmeticDef | null {
  const c = cosmeticOf(snapshot?.title);
  return c && c.category === 'title' && isCosmeticLive(c.id) ? c : null;
}

/**
 * The PORTRAIT FRAME this snapshot wears, or null for the default ring. Null whenever the id is unknown, retired (item
 * or category, TS or server) or not a portrait frame, so a stale or forged id always falls back to the default ring.
 */
export function portraitFrameOf(snapshot: RunCosmeticSnapshot | null | undefined): CosmeticDef | null {
  const c = cosmeticOf(snapshot?.portraitFrame);
  return c && c.category === 'portrait_frame' && isCosmeticLive(c.id) ? c : null;
}

/**
 * The CARD PLATE this snapshot wears, or null for the standard plates. Null whenever the id is unknown, retired (item or
 * category, TS or server) or not a card plate, so a stale or forged id always falls back to the standard plates.
 */
export function cardPlateOf(snapshot: RunCosmeticSnapshot | null | undefined): CosmeticDef | null {
  const c = cosmeticOf(snapshot?.cardPlate);
  return c && c.category === 'card_plate' && isCosmeticLive(c.id) ? c : null;
}

/**
 * The ANNOUNCER this loadout speaks with, or null for the default voice. Null whenever the id is unknown, retired (item
 * or category, TS or server) or not an announcer, so a stale or forged id always falls back to the default announcer.
 */
export function announcerOf(loadout: RunCosmeticSnapshot | null | undefined): CosmeticDef | null {
  const c = cosmeticOf(loadout?.announcer);
  return c && c.category === 'announcer' && isCosmeticLive(c.id) ? c : null;
}

// ── Emotes: the eight-position menu (owner 2026-10-13; eight since 2026-10-22) ─────────────────────────────

/** How many emotes the in-game menu holds (owner 2026-10-13: "showing their 4 equipped emotes"; owner 2026-10-22:
 *  "let's add 4 more emote slots"). The SQL position check (2026-10-22-emote-eight-slots.sql) matches it. */
export const EMOTE_SLOT_COUNT = 8;
/** A menu position, as the loadout row's target: '0'..'7'. */
export const EMOTE_POSITION_RE = /^[0-7]$/;
/** The menu positions that existed before 2026-10-22. A player's DEFAULT menu keeps them exactly as they were. */
const LEGACY_EMOTE_SLOTS = 4;

/** THE COMMS EMOTES (owner 2026-10-22), the free quick-chat bubbles, in menu order. Starters like Zen Brian. */
export const COMMS_EMOTE_IDS: readonly string[] = Object.freeze(['emote_hi', 'emote_good_choice', 'emote_too_nasty', 'emote_its_beasts', 'emote_lemon_approved']);
/** Is this emote one of the free Comms emotes? */
export const isCommsEmote = (id: string | null | undefined): boolean => !!id && COMMS_EMOTE_IDS.includes(id);

/** Is this item a STARTER (every player owns it from the start, no ownership row)? */
export const isStarterCosmetic = (id: string | null | undefined): boolean => cosmeticOf(id)?.acquisition.type === 'starter';

/** The ACTIVE starter emotes in catalog order: Zen Brian (since 2026-10-15; Angry Mushy, the other old starter row, is
 *  retired) and the five Comms emotes (2026-10-22), so a fresh account's menu is those six and two empty slots. */
export const STARTER_EMOTE_IDS: readonly string[] = Object.freeze(COSMETICS.filter((c) => c.category === 'emote' && c.acquisition.type === 'starter' && c.active).map((c) => c.id));

/** Every owned id, plus the ACTIVE starter items everyone owns (a guest and an offline player included). A retired
 *  starter is no longer handed out (it was never an ownership row, so there is nothing to keep). */
export function withStarterCosmetics(owned: readonly string[] | null | undefined): string[] {
  const out = [...(owned ?? [])];
  for (const c of COSMETICS) if (c.acquisition.type === 'starter' && c.active && !out.includes(c.id)) out.push(c.id);
  return out;
}

/** A LIVE emote item, or null (unknown, retired, another category). */
export function emoteOf(id: string | null | undefined): CosmeticDef | null {
  const c = cosmeticOf(id);
  return c && c.category === 'emote' && isCosmeticLive(c.id) ? c : null;
}

/**
 * THE MENU A LOADOUT SHOWS, by position: `EMOTE_SLOT_COUNT` entries, an emote id or null (an empty position).
 * `owned` = the player's owned ids (the profile's `cosmetics`); given, only an emote they OWN (or a starter) can show,
 * so an old row naming an emote they no longer own, or a device-local row, never puts it in the menu. Absent = trust
 * the rows (ownership unknown).
 * An explicit row wins its position (a duplicate keeps only its lowest position; a retired, unknown or unowned id is
 * dropped). Every empty position then takes, from the player's DEFAULT emotes (every usable owned emote and starter,
 * in catalog order): its own default when that is not already shown, else one pushed out of its own position, else
 * the first not shown yet. So owned emotes appear in the menu without being placed (up to eight), putting one in another
 * position SWAPS it with the one that was there, and a fresh account shows Zen Brian, the five Comms emotes, then two
 * empty positions. THE DEFAULT ORDER (2026-10-22): the first four non-Comms defaults keep positions 1-4 exactly as the
 * four-slot menu showed them, then the Comms emotes, then the rest of the owned emotes, so the new positions are where
 * the quick-chat lands and nobody's old menu moves.
 */
export function emoteSlotsOf(loadout: RunCosmeticSnapshot | null | undefined, owned?: readonly string[] | null): (string | null)[] {
  const have = owned == null ? null : new Set(owned);
  const usable = (id: string): boolean => !!emoteOf(id) && (!have || have.has(id) || isStarterCosmetic(id));
  const slots: (string | null)[] = Array.from({ length: EMOTE_SLOT_COUNT }, () => null);
  const used = new Set<string>();
  for (let i = 0; i < EMOTE_SLOT_COUNT; i++) {
    const id = loadout?.emotes?.[String(i)];
    if (id && !used.has(id) && usable(id)) { slots[i] = id; used.add(id); }
  }
  const pool = COSMETICS
    .filter((c) => c.category === 'emote' && usable(c.id) && (c.acquisition.type === 'starter' || (have?.has(c.id) ?? false)))
    .map((c) => c.id);
  const others = pool.filter((id) => !isCommsEmote(id));
  const defaults = [...others.slice(0, LEGACY_EMOTE_SLOTS), ...pool.filter(isCommsEmote), ...others.slice(LEGACY_EMOTE_SLOTS)];
  // The defaults pushed out of their own position by an explicit emote go first into the gaps (the swap).
  const displaced = defaults.filter((id, k) => !used.has(id) && k < EMOTE_SLOT_COUNT && slots[k] !== null);
  for (let i = 0; i < EMOTE_SLOT_COUNT; i++) {
    if (slots[i]) continue;
    const own = defaults[i];
    const pick = own && !used.has(own) ? own : displaced.find((id) => !used.has(id)) ?? defaults.find((id) => !used.has(id));
    if (pick) { slots[i] = pick; used.add(pick); }
  }
  return slots;
}

/** The emotes the menu shows, in position order, empty positions left out (see `emoteSlotsOf`). */
export function emoteLoadoutOf(loadout: RunCosmeticSnapshot | null | undefined, owned?: readonly string[] | null): string[] {
  return emoteSlotsOf(loadout, owned).filter((x): x is string => !!x);
}

/** The menu position (0..7) an emote sits in under this loadout, or -1. */
export const emotePositionOf = (loadout: RunCosmeticSnapshot | null | undefined, id: string, owned?: readonly string[] | null): number => emoteSlotsOf(loadout, owned).indexOf(id);

/** A loadout with one emote put in `position` (the SQL's move: the same emote leaves any other position). Pure. */
export function withEmoteAt(loadout: RunCosmeticSnapshot | null | undefined, position: number, id: string | null): RunCosmeticSnapshot {
  const map: Record<string, string> = {};
  for (const [k, v] of Object.entries(loadout?.emotes ?? {})) if (v !== id) map[k] = v;
  if (id) map[String(position)] = id; else delete map[String(position)];
  const out: RunCosmeticSnapshot = { ...(loadout ?? {}) };
  if (Object.keys(map).length) (out as { emotes?: Record<string, string> }).emotes = map;
  else delete (out as { emotes?: Record<string, string> }).emotes;
  return out;
}

/** A loadout with the profile's equipped title folded in (the loadout rows never carry it; the profile does). */
export function withEquippedTitle(loadout: RunCosmeticSnapshot | null | undefined, titleId: string | null | undefined): RunCosmeticSnapshot | null {
  if (!titleId) return loadout ?? null;
  return { ...(loadout ?? {}), title: titleId };
}

/** The skins that target one hero or card (the Collection's per-target list). */
export const skinsForTarget = (slot: SkinSlot, targetId: string, catalog: readonly CosmeticDef[] = COSMETICS): CosmeticDef[] =>
  catalog.filter((c) => c.category === slot && c.target?.id === targetId);

/**
 * The snapshot a run RECORDS: the live loadout narrowed to what this run can show (handoff §13: "only include
 * cosmetics actually relevant to the participants"), and to LIVE items only (a retired skin is not recorded).
 * `heroIds` / `cardIds` absent = keep every entry of that kind. Null when nothing is left, so old and new
 * payloads without skins look identical.
 */
export function snapshotForRun(
  loadout: RunCosmeticSnapshot | null | undefined,
  scope: { heroIds?: Iterable<string>; cardIds?: Iterable<string> } = {},
): RunCosmeticSnapshot | null {
  if (!loadout) return null;
  const heroes = scope.heroIds ? new Set(scope.heroIds) : null;
  const cards = scope.cardIds ? new Set(scope.cardIds) : null;
  const hero: Record<string, string> = {};
  const minion: Record<string, string> = {};
  for (const [h, id] of Object.entries(loadout.heroSkinByHeroId ?? {})) if ((!heroes || heroes.has(h)) && heroSkinOf(loadout, h)) hero[h] = id;
  for (const [k, id] of Object.entries(loadout.minionSkinByCardId ?? {})) if ((!cards || cards.has(k)) && minionSkinOf(loadout, k)) minion[k] = id;
  // The hero attack is account-wide, so every run records it (the hero it strikes with is always in the run).
  const attack = heroAttackOf(loadout)?.id;
  // The title is account-wide too, and only a LIVE one is recorded (a retired title is never written down).
  const title = titleOf(loadout)?.id;
  // The portrait frame is account-wide too (2026-10-01): every run records a LIVE one.
  const frame = portraitFrameOf(loadout)?.id;
  // And so is the card plate (2026-10-14): every run records a LIVE one.
  const plate = cardPlateOf(loadout)?.id;
  if (!Object.keys(hero).length && !Object.keys(minion).length && !attack && !title && !frame && !plate) return null;
  return {
    ...(Object.keys(hero).length ? { heroSkinByHeroId: hero } : {}),
    ...(Object.keys(minion).length ? { minionSkinByCardId: minion } : {}),
    ...(attack ? { heroAttack: attack } : {}),
    ...(title ? { title } : {}),
    ...(frame ? { portraitFrame: frame } : {}),
    ...(plate ? { cardPlate: plate } : {}),
  };
}

// ── The catalog sync: code is the source of truth (owner 2026-09-28) ─────────────────────────────────────

/**
 * THE CATALOG AS THE DATABASE RECEIVES IT (owner 2026-09-28: "yeah let's do option 2 then to make it automated when
 * i add skins"). The `progression-inventory` Edge Function bundles a generated copy of this file and, on the first
 * request of every cold start, hands this payload to `sync_cosmetic_catalog`, which upserts the categories and items
 * and marks any item no longer in code `active = false` (never deleted: ownership references it). So adding or
 * retiring a cosmetic is: art + an entry here, `npm run progression:shared`, merge, deploy `progression-inventory`.
 * No SQL.
 *
 * The owner's EMERGENCY switch is a different column (`admin_off`) that the sync never writes, so a one-line SQL
 * retire always wins over the next deploy.
 *
 * Sorted by id, so the payload (and its hash) depends only on the catalog's content, never on array order.
 */
export interface CatalogSyncCategory { category: string; weight: number; enabled: boolean; target: string }
export interface CatalogSyncItem {
  cosmeticId: string;
  category: string;
  rarity: string;
  acquisitionSource: string;
  milestoneLevel: number | null;
  targetType: string | null;
  targetId: string | null;
  achievementId: string | null;
  active: boolean;
  /** The collection the item belongs to (`CosmeticDef.collection`), or null (absent = null). */
  collectionId?: string | null;
  /** The style pack look ids the item belongs to (`CosmeticDef.packStyles`), empty when none. */
  packStyles: string[];
}
export interface CatalogSyncPayload { version: 1; categories: CatalogSyncCategory[]; items: CatalogSyncItem[] }

const byKey = <T>(key: (x: T) => string) => (a: T, b: T): number => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);

/** The style pack look ids a cosmetic belongs to (empty when none). */
export const packStyleIds = (c: CosmeticDef): readonly string[] => c.packStyles ?? [];

export function catalogSyncPayload(
  catalog: readonly CosmeticDef[] = COSMETICS,
  defs: Readonly<Record<CosmeticCategory, CosmeticCategoryDef>> = COSMETIC_CATEGORY_DEFS,
): CatalogSyncPayload {
  return {
    version: 1,
    categories: Object.values(defs)
      .map((d) => ({ category: d.id, weight: d.weight, enabled: d.enabled, target: d.target }))
      .sort(byKey((c) => c.category)),
    items: catalog
      .map((c) => ({
        cosmeticId: c.id,
        category: c.category,
        rarity: c.rarity,
        acquisitionSource: c.acquisition.type,
        milestoneLevel: c.acquisition.type === 'level_milestone' ? c.acquisition.level : null,
        targetType: c.target?.type ?? null,
        targetId: c.target?.id ?? null,
        achievementId: c.acquisition.type === 'achievement' ? c.acquisition.id : null,
        active: c.active,
        ...(c.collection ? { collectionId: c.collection } : {}),
        packStyles: [...packStyleIds(c)],
      }))
      .sort(byKey((i) => i.cosmeticId)),
  };
}

/**
 * A short, stable content hash of the payload (a 53-bit-strength string hash, no dependencies so the Deno copy
 * computes the same value). The database stores the last synced hash; an unchanged catalog is one cheap read.
 */
export function catalogHash(payload: CatalogSyncPayload): string {
  const s = JSON.stringify(payload);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `v1-${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}
