// GENERATED from packages/progression/src/packRoll.ts by `npm run progression:shared`. DO NOT EDIT.
// Edit the source, re-run the script, and commit both; sharedArtifact.test.ts fails CI when they drift.
// Deno module (the submit-progression Edge Function imports it); the repo's tsc/eslint skip supabase/**.
/**
 * THE PACK ROLL (spec docs/superpowers/specs/2026-11-27-pack-economy-design.md, section 6).
 *
 * A pure, deterministic function of (pack, owned, 15 draws in [0, 1)): five cards, the guaranteed one last. The server's
 * SQL twin (`progression_pack_roll`) must produce the same cards from the same 15 draws, so every step here is integer
 * weights and id-sorted lists, never a float comparison against a rounded table. No `Math.random`: the draws come in.
 * Bump `PACK_ROLL_VERSION` (packEconomy.ts) when any rule here changes.
 *
 * DEPENDENCY-FREE ON PURPOSE: sibling relative imports only (a shared artifact, see `sharedArtifact.ts`).
 */

import {
  COSMETICS, COSMETIC_CATEGORIES, COSMETIC_CATEGORY_DEFS, COSMETIC_RARITIES, crateRarityFallback,
  type CosmeticCategory, type CosmeticDef, type CrateRarity,
} from './progressionCosmetics.ts';
import { DEFAULT_PACK_ECONOMY, lastCardOdds, type PackEconomy } from './progressionPackEconomy.ts';
import { STYLE_PACK_IDS, type PackCard, type PackLook } from './progressionPacks.ts';

export const PACK_CARD_COUNT = 5;
/** Three draws per card: rarity, then skin-or-not and item where the minion-skin cap applies, or item alone (the third unused) where it does not. */
export const PACK_DRAW_COUNT = PACK_CARD_COUNT * 3;
/** One more draw per card, kept apart from the fifteen: whether a duplicate minion skin comes as its holographic version. */
export const PACK_HOLO_DRAW_COUNT = PACK_CARD_COUNT;

export type PoolKind = 'all' | { category: CosmeticCategory } | { style: string };

const byId = (a: CosmeticDef, b: CosmeticDef): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const isRollable = (r: CosmeticDef['rarity']): r is CrateRarity => (COSMETIC_RARITIES as readonly string[]).includes(r);
/** floor(u * n); u is validated in [0, 1) so the index is inside [0, n - 1]. */
const pick = (u: number, n: number): number => Math.floor(u * n);

/**
 * The items a pack can give, owned or not: active, crate-sourced, in an ENABLED category, never Secret (the chest
 * pool's filter without the "not owned" clause), narrowed to a category or a style pack. Sorted by id.
 * (`admin_off` lives only in the database; the SQL adds that clause.)
 */
export function packPool(catalog: readonly CosmeticDef[], kind: PoolKind): CosmeticDef[] {
  return catalog
    .filter((c) => c.active && c.acquisition.type === 'crate' && COSMETIC_CATEGORY_DEFS[c.category].enabled && isRollable(c.rarity))
    .filter((c) => kind === 'all' || ('category' in kind ? c.category === kind.category : (c.packStyles ?? []).includes(kind.style)))
    .sort(byId);
}

/** The rarity a draw lands on over integer weights (rarities below `floor` weigh 0), in COSMETIC_RARITIES order. */
function drawRarity(u: number, odds: Record<CrateRarity, number>, floor: CrateRarity): CrateRarity {
  const at = COSMETIC_RARITIES.indexOf(floor);
  const weight = (i: number): number => (i >= at ? odds[COSMETIC_RARITIES[i]!] : 0);
  const total = COSMETIC_RARITIES.reduce((s, _, i) => s + weight(i), 0);
  const x = u * total;
  let hi = 0;
  let last: CrateRarity = floor;
  for (let i = 0; i < COSMETIC_RARITIES.length; i++) {
    if (weight(i) === 0) continue;
    last = COSMETIC_RARITIES[i]!;
    hi += weight(i);
    if (x < hi) return last;
  }
  return last;
}

/**
 * One card from `pool`: rarity (odds, then fall-back), then an item of that rarity.
 *
 * Every item of the rarity is equally likely (roll version 3, R-PROG-PACK-17) UNTIL minion skins are more than
 * `skinCap` percent of that rarity's items. Then (roll version 4, owner 2026-11-30, R-PROG-PACK-22) the second draw picks
 * a minion skin `skinCap` percent of the time and anything else the rest, and the third picks an equal-odds item inside
 * that group, in id order. Under the cap, or with only skins or no skins, the second draw picks the item and the third
 * is unused.
 */
function drawCard(
  pool: readonly CosmeticDef[], draws: readonly [number, number, number], odds: Record<CrateRarity, number>, floor: CrateRarity, skinCap: number,
): CosmeticDef {
  const at = COSMETIC_RARITIES.indexOf(floor);
  const rolled = drawRarity(draws[0], odds, floor);
  const rarity = crateRarityFallback(rolled).find((r) => COSMETIC_RARITIES.indexOf(r) >= at && pool.some((c) => c.rarity === r));
  if (!rarity) throw new Error('rollPack: nothing in the pool at or above the floor');
  const items = pool.filter((c) => c.rarity === rarity); // pool is id-sorted, so this is too
  const skins = items.filter((c) => c.category === 'minion_skin');
  if (skins.length < items.length && skins.length * 100 > skinCap * items.length) {
    const group = draws[1] * 100 < skinCap ? skins : items.filter((c) => c.category !== 'minion_skin');
    return group[pick(draws[2], group.length)]!;
  }
  return items[pick(draws[1], items.length)]!;
}

/** The pool a pack's own guaranteed card draws from (whole catalog for a rarity pack). Throws on a pack not sellable. */
function ownPoolKind(look: PackLook): PoolKind {
  if (look.kind === 'rarity') return 'all';
  if (look.kind === 'category') {
    const cat = look.id.replace(/^category-/, '');
    if (!look.id.startsWith('category-') || !(COSMETIC_CATEGORIES as readonly string[]).includes(cat)) throw new Error(`rollPack: unknown category pack ${look.id}`);
    return { category: cat as CosmeticCategory };
  }
  if (!STYLE_PACK_IDS.includes(look.id)) throw new Error(`rollPack: unknown style pack ${look.id}`);
  return { style: look.id };
}

/**
 * Roll a pack: exactly 5 cards, the guaranteed one last. Cards 1-4 draw from the whole catalog at the Standard odds.
 * A card drawn from the whole catalog obeys the minion-skin cap; a category / style pack's own card 5 does not.
 * Card 5: a rarity pack draws the whole catalog at its `lastCardOdds` (its own card-5 row, else the Standard odds
 * restricted to its rarity and above; R-PROG-PACK-27); a category / style
 * pack draws its own pool at the Standard odds. No card is protected from duplicates (owner 2026-11-28: "remove all
 * duplicate protection"). A card is a duplicate if owned before the pack or granted by an earlier card.
 *
 * THE HOLOGRAPHIC VERSION (roll version 6, owner 2026-12-04, R-PROG-PACK-HOLO-01): with `holoDraws` (one per card), a
 * card that is a DUPLICATE MINION SKIN whose holographic version is not in `holos` (nor given by an earlier card of
 * this pack) comes as that version when its draw lands under `holoPermille`: `holo: true`, and no duplicate Aether.
 * So each skin's holographic version is found at most once. Without `holoDraws` no card is ever holographic.
 */
export function rollPack(input: {
  look: PackLook; owned: Iterable<string>; draws: readonly number[]; catalog?: readonly CosmeticDef[]; eco?: PackEconomy;
  holos?: Iterable<string>; holoDraws?: readonly number[];
}): PackCard[] {
  const { look, draws } = input;
  const eco = input.eco ?? DEFAULT_PACK_ECONOMY;
  const catalog = input.catalog ?? COSMETICS;
  if (draws.length !== PACK_DRAW_COUNT) throw new Error(`rollPack: needs ${PACK_DRAW_COUNT} draws, got ${draws.length}`);
  if (!draws.every((u) => Number.isFinite(u) && u >= 0 && u < 1)) throw new Error('rollPack: every draw must be a finite number in [0, 1)');
  const holoDraws = input.holoDraws;
  if (holoDraws && (holoDraws.length !== PACK_HOLO_DRAW_COUNT || !holoDraws.every((u) => Number.isFinite(u) && u >= 0 && u < 1))) {
    throw new Error(`rollPack: holoDraws must be ${PACK_HOLO_DRAW_COUNT} finite numbers in [0, 1)`);
  }
  const haveHolo = new Set(input.holos ?? []);

  const all = packPool(catalog, 'all');
  const own = packPool(catalog, ownPoolKind(look));
  const have = new Set(input.owned);
  const cards: PackCard[] = [];
  for (let i = 0; i < PACK_CARD_COUNT; i++) {
    const d: [number, number, number] = [draws[i * 3]!, draws[i * 3 + 1]!, draws[i * 3 + 2]!];
    const last = i === PACK_CARD_COUNT - 1;
    let c: CosmeticDef;
    if (!last) c = drawCard(all, d, eco.standardOddsPermille, 'common', eco.skinCapPercent);
    else if (look.kind === 'rarity') c = drawCard(all, d, lastCardOdds(look.guaranteedFloor, eco), look.guaranteedFloor, eco.skinCapPercent);
    else c = drawCard(own, d, eco.standardOddsPermille, 'common', 100);
    const rarity = c.rarity as CrateRarity;
    const holo = !!holoDraws && have.has(c.id) && c.category === 'minion_skin' && !haveHolo.has(c.id) && holoDraws[i]! * 1000 < eco.holoPermille;
    if (holo) {
      haveHolo.add(c.id);
      cards.push({ rewardId: c.id, rarity, guaranteed: last, duplicate: null, holo: true });
    } else {
      cards.push({ rewardId: c.id, rarity, guaranteed: last, duplicate: have.has(c.id) ? { aether: eco.duplicateAether[rarity] } : null });
    }
    have.add(c.id);
  }
  return cards;
}
