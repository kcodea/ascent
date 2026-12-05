// GENERATED from packages/progression/src/packEconomy.ts by `npm run progression:shared`. DO NOT EDIT.
// Edit the source, re-run the script, and commit both; sharedArtifact.test.ts fails CI when they drift.
// Deno module (the submit-progression Edge Function imports it); the repo's tsc/eslint skip supabase/**.
/**
 * THE PACK ECONOMY DOCUMENT (spec docs/superpowers/specs/2026-11-27-pack-economy-design.md, section 7).
 *
 * Every number the pack shop and the server-side pack roll run on: prices, duplicate payouts, odds, the purchase reward,
 * the level pack, Welcome, the counter and the shop window. The server stores this exact JSON (`pack_config`) and the
 * client reads the same shape; a retune is an UPDATE, not a release. `parsePackEconomy` is strict: null on anything
 * malformed, never a partly-trusted document.
 *
 * DEPENDENCY-FREE ON PURPOSE: sibling relative imports only (a shared artifact, see `sharedArtifact.ts`).
 */

import { COSMETIC_CATEGORIES, COSMETIC_RARITIES, type CosmeticCategory, type CrateRarity } from './progressionCosmetics.ts';

export interface PackEconomy {
  version: number;
  rarityPackPrice: Record<CrateRarity, number>;
  themedPackPrice: number;
  /** A Category pack's own price where it is not `themedPackPrice`, by category (owner 2026-11-28: "as far as pricing goes. i want them all to be 200, except card plate pack should be 350 and attack animation pack should be 800"). Absent in a document = none. */
  categoryPackPrice: Partial<Record<CosmeticCategory, number>>;
  duplicateAether: Record<CrateRarity, number>;
  /**
   * Every card's rarity odds, PER MILLE (tenths of a percent): whole numbers that sum to 1000, so 7.5% is 75 (owner
   * 2026-12-02: "55 / 35 / 7.5 / 2 / .5"; R-PROG-PACK-16). Per mille rather than percent so the roll stays integer
   * weights in TS and SQL alike.
   */
  standardOddsPermille: Record<CrateRarity, number>;
  /**
   * A Rarity pack's own card-5 odds, per mille, keyed by the pack's rarity (its floor) (owner 2026-12-02: "epic pack
   * should be 12% legendary, and 3% ancient. the rest goes to epic", "legendary should be 93 legendary and 7 ancient";
   * R-PROG-PACK-27). Each row sums to 1000 and is 0 below its floor. A pack with no row draws card 5 at
   * `standardOddsPermille` restricted to its floor and renormalized. Absent in a document = no rows.
   */
  lastCardOddsPermille: Partial<Record<CrateRarity, Record<CrateRarity, number>>>;
  /** Percent, 0 to 100: the most a minion skin can be of any one rarity on a card drawn from the WHOLE pool (owner 2026-11-30, R-PROG-PACK-22). 100, or absent in a document, = no cap. */
  skinCapPercent: number;
  /**
   * Per mille, 0 to 1000: the chance that a pack card which is a DUPLICATE MINION SKIN whose holographic version the
   * player does not have yet comes as that holographic version INSTEAD of its duplicate Aether (owner 2026-12-04: "a
   * new 1% chance upon drawing a duplicate card to get its holographic version instead. once its found once, it cannot
   * be found again"; R-PROG-PACK-HOLO-01). 10 = 1%. 0, or absent in a document, = never.
   */
  holoPermille: number;
  rewardEvery: number;
  rewardRarity: CrateRarity;
  levelPackEvery: number;
  levelPackRarity: CrateRarity;
  welcomePacks: Record<CrateRarity, number>;
  freePackRarity: CrateRarity;
  counterTypes: number;
  stackMax: number;
  refreshHours: number;
  refreshZone: string;
  featuredDeals: number;
  /** Percent off. */
  dealOff: { min: number; max: number; step: number };
  /** Per player, per window. */
  dealStock: { min: number; max: number };
}

const byRarity = (v: readonly [number, number, number, number, number]): Record<CrateRarity, number> =>
  Object.freeze({ common: v[0], rare: v[1], epic: v[2], legendary: v[3], ancient: v[4] });

/**
 * The owner's values (2026-11-27), version 1. PRICES DOUBLED, COMMON AND RARE DUPLICATES CUT (owner 2026-12-04: "i want to
 * double across the board" and "commons should return 10 and rare 20"; R-PROG-PACK-30): a pack of nothing but duplicates
 * returned more Aether than it cost (Common 167 back per 100 spent, Rare 101, the reward pack included), so a full
 * collection farmed Aether. Was 100 / 175 / 300 / 500 / 850, themed 200, card plate 350, attack 800, duplicates 20 / 35.
 */
export const DEFAULT_PACK_ECONOMY: Readonly<PackEconomy> = Object.freeze({
  version: 1,
  rarityPackPrice: byRarity([200, 350, 600, 1000, 1700]),
  themedPackPrice: 400,
  categoryPackPrice: Object.freeze({ card_plate: 700, hero_attack: 1600 }),
  duplicateAether: byRarity([10, 20, 60, 100, 170]),
  standardOddsPermille: byRarity([550, 350, 75, 20, 5]),
  lastCardOddsPermille: Object.freeze({ epic: byRarity([0, 0, 850, 120, 30]), legendary: byRarity([0, 0, 0, 930, 70]) }),
  skinCapPercent: 45,
  holoPermille: 10,
  rewardEvery: 15,
  rewardRarity: 'epic',
  levelPackEvery: 5,
  levelPackRarity: 'legendary',
  welcomePacks: byRarity([5, 2, 1, 1, 0]),
  freePackRarity: 'rare',
  counterTypes: 5,
  stackMax: 8,
  refreshHours: 3, // owner 2026-12-04: "lets reduce the featured shop rotation window to 3 hours" (was 6)
  refreshZone: 'America/New_York',
  featuredDeals: 4,
  dealOff: Object.freeze({ min: 20, max: 60, step: 5 }),
  dealStock: Object.freeze({ min: 2, max: 5 }),
} satisfies PackEconomy);

/** The launch gift: Aether granted to launch-day accounts only (owner 2026-11-27). */
export const PACK_LAUNCH_GRANT = 3000;
/**
 * THE LEVEL PACKS (spec section 10; owner 2026-11-27, "Only after launch"): the levels that grant a `levelPackRarity`
 * pack, every multiple of `levelPackEvery` ABOVE `baseline` (the account's launch level; 0 for an account made after the
 * launch) and at or below `level`, ascending. Mirror of the settlement's `level:<L>` grant. `levelPacksBetween(37, 41)`
 * is `[40]`: an account at Level 37 (or exactly 35) on launch day gets its first pack at 40.
 */
export function levelPacksBetween(baseline: number, level: number, eco: PackEconomy = DEFAULT_PACK_ECONOMY): number[] {
  const every = eco.levelPackEvery;
  const out: number[] = [];
  if (!Number.isInteger(every) || every < 1) return out;
  for (let l = (Math.floor(Math.max(0, baseline) / every) + 1) * every; l <= level; l += every) out.push(l);
  return out;
}

/** How many Welcome packs an account's enrolling settlement makes (9 at the owner's values). */
export const welcomePackCount = (eco: PackEconomy = DEFAULT_PACK_ECONOMY): number =>
  COSMETIC_RARITIES.reduce((s, r) => s + eco.welcomePacks[r], 0);

/** The version of the roll the server runs (bumped when the roll's rules change). 6 = a duplicate minion skin can come as its holographic version (`holoPermille`, owner 2026-12-04, R-PROG-PACK-HOLO-01); 5 = odds per mille, and a Rarity pack's card 5 reads its own `lastCardOddsPermille` row when it has one (owner 2026-12-02, R-PROG-PACK-27); 4 = minion skins capped at `skinCapPercent` of a rarity (owner 2026-11-30, R-PROG-PACK-22); 3 = every item of the rolled rarity equally likely, no category step (R-PROG-PACK-17). */
export const PACK_ROLL_VERSION = 6;

const isRarity = (v: unknown): v is CrateRarity => typeof v === 'string' && (COSMETIC_RARITIES as readonly string[]).includes(v);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** An integer of at least `min`, or null. */
const int = (v: unknown, min = 0): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= min ? v : null);

/** A per-rarity table with exactly the five rarity keys, every value a non-negative integer. */
function rarityTable(v: unknown): Record<CrateRarity, number> | null {
  if (!isRecord(v) || Object.keys(v).length !== COSMETIC_RARITIES.length) return null;
  const out = {} as Record<CrateRarity, number>;
  for (const r of COSMETIC_RARITIES) {
    const n = int(v[r]);
    if (n === null) return null;
    out[r] = n;
  }
  return out;
}

/** Whether a per-mille table sums to exactly 1000. */
const isPermille = (t: Record<CrateRarity, number>): boolean => COSMETIC_RARITIES.reduce((s, r) => s + t[r], 0) === 1000;

/** The strict parser: a complete, sane document, or null. */
export function parsePackEconomy(v: unknown): PackEconomy | null {
  if (!isRecord(v)) return null;
  const rarityPackPrice = rarityTable(v.rarityPackPrice);
  const duplicateAether = rarityTable(v.duplicateAether);
  const standardOddsPermille = rarityTable(v.standardOddsPermille);
  const welcomePacks = rarityTable(v.welcomePacks);
  const version = int(v.version, 1);
  const themedPackPrice = int(v.themedPackPrice);
  const rewardEvery = int(v.rewardEvery, 1);
  const levelPackEvery = int(v.levelPackEvery, 1);
  const counterTypes = int(v.counterTypes, 1);
  const stackMax = int(v.stackMax, 1);
  const refreshHours = int(v.refreshHours, 1);
  const featuredDeals = int(v.featuredDeals);
  // the per-category prices: absent = none; present, every key a category and every value a non-negative integer
  const categoryPackPrice: Partial<Record<CosmeticCategory, number>> = {};
  if (v.categoryPackPrice !== undefined) {
    if (!isRecord(v.categoryPackPrice)) return null;
    for (const [k, p] of Object.entries(v.categoryPackPrice)) {
      const n = int(p);
      if (n === null || !(COSMETIC_CATEGORIES as readonly string[]).includes(k)) return null;
      categoryPackPrice[k as CosmeticCategory] = n;
    }
  }
  // a Rarity pack's own card-5 rows: absent = none; present, every key a rarity and every row a per-mille table that
  // sums to 1000 and is 0 below its floor (R-PROG-PACK-27)
  const lastCardOddsPermille: Partial<Record<CrateRarity, Record<CrateRarity, number>>> = {};
  if (v.lastCardOddsPermille !== undefined) {
    if (!isRecord(v.lastCardOddsPermille)) return null;
    for (const [k, row] of Object.entries(v.lastCardOddsPermille)) {
      if (!isRarity(k)) return null;
      const t = rarityTable(row);
      const at = COSMETIC_RARITIES.indexOf(k);
      if (!t || !isPermille(t) || COSMETIC_RARITIES.some((r, i) => i < at && t[r] !== 0)) return null;
      lastCardOddsPermille[k] = t;
    }
  }
  // the minion-skin cap: absent = 100 (no cap), present an integer percent
  const skinCapPercent = v.skinCapPercent === undefined ? 100 : int(v.skinCapPercent);
  if (skinCapPercent === null || skinCapPercent > 100) return null;
  // the holographic chance: absent = 0 (never), present an integer per mille
  const holoPermille = v.holoPermille === undefined ? 0 : int(v.holoPermille);
  if (holoPermille === null || holoPermille > 1000) return null;
  if (!rarityPackPrice || !duplicateAether || !standardOddsPermille || !welcomePacks) return null;
  if (version === null || themedPackPrice === null || rewardEvery === null || levelPackEvery === null) return null;
  if (counterTypes === null || stackMax === null || refreshHours === null || featuredDeals === null) return null;
  if (24 % refreshHours !== 0) return null; // windows must tile the day
  if (!isPermille(standardOddsPermille)) return null;
  if (!isRarity(v.rewardRarity) || !isRarity(v.levelPackRarity) || !isRarity(v.freePackRarity)) return null;
  if (typeof v.refreshZone !== 'string' || v.refreshZone === '') return null;
  const off = v.dealOff;
  const stock = v.dealStock;
  if (!isRecord(off) || !isRecord(stock)) return null;
  const offMin = int(off.min);
  const offMax = int(off.max);
  const offStep = int(off.step, 1);
  const stockMin = int(stock.min);
  const stockMax = int(stock.max);
  if (offMin === null || offMax === null || offStep === null || stockMin === null || stockMax === null) return null;
  if (offMax < offMin || offMax > 100 || (offMax - offMin) % offStep !== 0 || stockMax < stockMin) return null;
  return {
    version, rarityPackPrice, themedPackPrice, categoryPackPrice, duplicateAether, standardOddsPermille, lastCardOddsPermille, skinCapPercent, holoPermille,
    rewardEvery, rewardRarity: v.rewardRarity, levelPackEvery, levelPackRarity: v.levelPackRarity,
    welcomePacks, freePackRarity: v.freePackRarity, counterTypes, stackMax, refreshHours, refreshZone: v.refreshZone,
    featuredDeals, dealOff: { min: offMin, max: offMax, step: offStep }, dealStock: { min: stockMin, max: stockMax },
  };
}

/**
 * The per-mille weights a Rarity pack's card 5 rolls at (R-PROG-PACK-27): the pack's own `lastCardOddsPermille` row when
 * it has one, else the Standard odds with every rarity below the floor at 0 (the roll renormalizes over what is left).
 */
export function lastCardOdds(floor: CrateRarity, eco: PackEconomy = DEFAULT_PACK_ECONOMY): Record<CrateRarity, number> {
  const own = eco.lastCardOddsPermille[floor];
  if (own) return own;
  const at = COSMETIC_RARITIES.indexOf(floor);
  const out = {} as Record<CrateRarity, number>;
  COSMETIC_RARITIES.forEach((r, i) => { out[r] = i >= at ? eco.standardOddsPermille[r] : 0; });
  return out;
}

/**
 * The odds a Rarity Pack DISPLAYS, in percent to one decimal: `cards` is every card's Standard roll (per mille / 10,
 * exact); `last` is the guaranteed last card (`lastCardOdds`, as a share of its total, rounded half up to a tenth: the
 * `tierOddsPercent` rounding), 0 below the floor. The SQL twin is `progression_pack_odds`.
 */
export function rarityPackOdds(
  floor: CrateRarity, eco: PackEconomy = DEFAULT_PACK_ECONOMY,
): { cards: Record<CrateRarity, number>; last: Record<CrateRarity, number> } {
  const w = lastCardOdds(floor, eco);
  const sum = COSMETIC_RARITIES.reduce((s, r) => s + w[r], 0);
  const cards = {} as Record<CrateRarity, number>;
  const last = {} as Record<CrateRarity, number>;
  for (const r of COSMETIC_RARITIES) {
    cards[r] = eco.standardOddsPermille[r] / 10;
    last[r] = sum > 0 && w[r] > 0 ? Math.round((w[r] / sum) * 100 * 10) / 10 : 0;
  }
  return { cards, last };
}
