import {
  COSMETICS, COSMETIC_CATEGORIES, GIFT_EVENT_ID, ALL_COSMETIC_RARITIES, achievementOf, emoteLoadoutOf, heroTitleInfo, isCategoryLive, isCosmeticLive, isSecretRarity, titleShelf,
  type CosmeticCategory, type CosmeticDef, type CosmeticRarity, type ProgressionProfile,
} from '@game/progression';
import { CARD_INDEX } from '@game/content';
import type { Tribe } from '@game/core';
import { HEROES } from '@game/sim';

/**
 * THE COLLECTION SCREEN'S MODEL (2026-09-28, owner ask: "i think the layout is horrible. research best in class
 * collection screens and mimic them"). Pure helpers, so the page stays a thin view and the rules are testable:
 *
 *   the album    every catalog item of a category, owned or not (Hearthstone / Marvel Snap show the whole set), in
 *                a STABLE order (rarest first, then catalog order) so an item never moves when you find it;
 *   filters      Show (All / Owned / Missing) x Rarity (All / one rarity);
 *   counts       owned / total, per category, per rarity, and overall;
 *   NEW          an owned item you have not looked at yet. Saved ON THE ACCOUNT (2026-10-11), so it follows you to
 *                every device; this device keeps a copy (`collectionSeen.ts`). It clears when you select the item,
 *                or once you leave the tab you saw it on (Fortnite's "clears on view").
 *
 * RETIRED ITEMS ARE HIDDEN (the kill switch, owner 2026-09-28: "we need to have the ability to remove any rewards
 * from the game"). An item that is not LIVE (`isCosmeticLive`: retired in the TS catalog or by the server's one-line
 * switch, or in a category switched off) is left out of the album, the counts and the tabs, owned or not. The
 * choice (over "owned but retired"): a removal is usually made because the item must not be SEEN any more (its art,
 * its name), and showing it in the owner's album keeps exactly that on screen; ownership is untouched on the server,
 * so a restore brings it back, still owned (and still equipped). The "N / M collected" total moves with it.
 */

/** NEW (owner 2026-11-07: "any item marked new should be part of that filter"): exactly the items whose tile wears
 *  the NEW badge (owned, not seen yet, not worn; the screen's `fresh`), in every category (R-COLLECTION-NEW-TAB-01). */
export type ShowFilter = 'all' | 'owned' | 'missing' | 'new';
/** `holo` (owner 2026-12-05: "another tab ... for Holographic ... no matter the tier"): the skins whose holographic
 *  version you have found, every rarity together. */
export type RarityFilter = 'all' | CosmeticRarity | 'holo';

/** Rarest first: the showcase row leads the album. */
const RARITY_RANK: Readonly<Record<CosmeticRarity, number>> = { secret: -1, ancient: 0, legendary: 1, epic: 2, rare: 3, common: 4 };
const CATALOG_INDEX = new Map(COSMETICS.map((c, i) => [c.id, i]));

/** Categories kept OUT of the Collection rail while they are switched off (owner 2026-09-29: "hide music and boards
 *  from collections for now"). A hidden category still appears the moment the server switches it on. */
export const HIDDEN_WHEN_OFF: ReadonlySet<CosmeticCategory> = new Set<CosmeticCategory>(['board', 'music']);

const RAIL_LAST: ReadonlySet<CosmeticCategory> = new Set<CosmeticCategory>(['announcer']);
/** The categories in rail order: the live ones first, then the ones switched off (a function: the server's switch
 *  can change which are live while the game runs). */
export const collectionCategories = (): CosmeticCategory[] => [
  ...COSMETIC_CATEGORIES.filter((c) => isCategoryLive(c) && !RAIL_LAST.has(c)),
  // Announcers keep the last seat on the rail, where the tab sat while it was "Soon" (it went live 2026-10-11).
  ...COSMETIC_CATEGORIES.filter((c) => isCategoryLive(c) && RAIL_LAST.has(c)),
  ...COSMETIC_CATEGORIES.filter((c) => !isCategoryLive(c) && !HIDDEN_WHEN_OFF.has(c)),
];
/** The rail order at load (the bundled flags only). Prefer `collectionCategories()`. */
export const COLLECTION_CATEGORIES: readonly CosmeticCategory[] = collectionCategories();

export const categoryLive = (c: CosmeticCategory): boolean => isCategoryLive(c);

/**
 * Every LIVE item of a live category, in album order. A switched-off category shows none; a retired item never.
 * With `owned`, the Titles album shows each hero title ONCE (owner 2026-09-29, the master upgrades the title in
 * place): the golden master once you own it, else the base title (owned or not), never both.
 */
export function albumOf(category: CosmeticCategory, catalog: readonly CosmeticDef[] = COSMETICS, owned?: ReadonlySet<string>): CosmeticDef[] {
  if (!categoryLive(category)) return [];
  const items = catalog
    // A SECRET item (owner 2026-10-27: "Should ONLY show up once you unlock it") is invisible until owned: not in the
    // album, the counts or the "N / M collected" total.
    .filter((c) => c.category === category && c.active && isCosmeticLive(c.id) && (!isSecretRarity(c.rarity) || (owned?.has(c.id) ?? false)))
    .sort((a, b) => RARITY_RANK[a.rarity] - RARITY_RANK[b.rarity] || (CATALOG_INDEX.get(a.id) ?? 0) - (CATALOG_INDEX.get(b.id) ?? 0));
  if (category !== 'title') return items;
  const keep = new Set(titleShelf(items.map((c) => c.id), owned ?? new Set()));
  return items.filter((c) => keep.has(c.id));
}

/** Every item the collection can show today (all live categories): the header's "N / M collected". */
export function collectibleItems(catalog: readonly CosmeticDef[] = COSMETICS, owned?: ReadonlySet<string>): CosmeticDef[] {
  return collectionCategories().flatMap((c) => albumOf(c, catalog, owned));
}

// ── Ownership + what is worn (titles AND skins) ───────────────────────────────────────────────────────────

/** Every owned id: the profile's `cosmetics` (every category, since skins), else its titles (a pre-skins server). */
export const ownedIds = (p: Pick<ProgressionProfile, 'titles' | 'cosmetics'> | null | undefined): readonly string[] => p?.cosmetics ?? p?.titles ?? [];

/** Whether this item is the one worn: the title slot, the skin slot of the item's own hero / card, or the
 *  account-wide hero attack / portrait frame / announcer / card plate slot. */
export function isEquipped(item: CosmeticDef, p: (Pick<ProgressionProfile, 'equippedTitleId' | 'loadout'> & Partial<Pick<ProgressionProfile, 'titles' | 'cosmetics'>>) | null | undefined): boolean {
  // An emote is in the four-position menu (2026-10-13) when the account OWNS it (2026-10-15: none are given away).
  if (item.category === 'emote') return emoteLoadoutOf(p?.loadout, p ? ownedIds({ titles: p.titles ?? [], cosmetics: p.cosmetics }) : []).includes(item.id);
  if (!p) return false;
  if (item.category === 'title') return p.equippedTitleId === item.id;
  if (item.category === 'hero_attack') return p.loadout?.heroAttack === item.id;
  if (item.category === 'portrait_frame') return p.loadout?.portraitFrame === item.id;
  if (item.category === 'announcer') return p.loadout?.announcer === item.id;
  if (item.category === 'card_plate') return p.loadout?.cardPlate === item.id;
  const target = item.target?.id;
  if (!target) return false;
  if (item.category === 'hero_skin') return p.loadout?.heroSkinByHeroId?.[target] === item.id;
  if (item.category === 'minion_skin') return p.loadout?.minionSkinByCardId?.[target] === item.id;
  return false;
}

/** A skin's target, by display name ("Black Belt Brian", "Albus"); null for anything else. */
export function skinTargetName(item: CosmeticDef): string | null {
  if (!item.target) return null;
  if (item.target.type === 'card') return CARD_INDEX[item.target.id]?.name ?? null;
  return HEROES.find((h) => h.id === item.target!.id)?.name ?? null;
}

export interface Count { owned: number; total: number }

export function countOf(items: readonly CosmeticDef[], owned: ReadonlySet<string>): Count {
  return { owned: items.filter((c) => owned.has(c.id)).length, total: items.length };
}

export function rarityCounts(items: readonly CosmeticDef[], owned: ReadonlySet<string>): Record<CosmeticRarity, Count> {
  const out = Object.fromEntries(ALL_COSMETIC_RARITIES.map((r) => [r, { owned: 0, total: 0 }])) as Record<CosmeticRarity, Count>;
  for (const c of items) {
    out[c.rarity].total++;
    if (owned.has(c.id)) out[c.rarity].owned++;
  }
  return out;
}

/** `isNew` is the NEW badge's own test; the NEW filter shows nothing without it. `targets` (the Minions and Heroes tabs'
 *  picker, owner 2026-11-30) keeps only the skins made for those cards / heroes; none ticked = every one. */
export function filterAlbum(
  items: readonly CosmeticDef[], owned: ReadonlySet<string>, show: ShowFilter, rarity: RarityFilter, isNew?: (c: CosmeticDef) => boolean,
  targets?: ReadonlySet<string> | null, holos?: ReadonlySet<string>,
): CosmeticDef[] {
  const showOk = (c: CosmeticDef): boolean => (show === 'all' ? true : show === 'new' ? !!isNew?.(c) : (show === 'owned') === owned.has(c.id));
  const targetOk = (c: CosmeticDef): boolean => !targets || targets.size === 0 || (!!c.target && targets.has(c.target.id));
  const rarityOk = (c: CosmeticDef): boolean => (rarity === 'all' ? true : rarity === 'holo' ? !!holos?.has(c.id) : c.rarity === rarity);
  return items.filter((c) => rarityOk(c) && showOk(c) && targetOk(c));
}

/** One minion (or hero) that has skins in an album: its name, how many of its skins you own, and its skins' names. A minion
 *  also carries its tribes (one, or two for a dual-type minion) and its tier, for the picker's sections. */
export interface SkinTarget { id: string; name: string; owned: number; total: number; skins: readonly string[]; tribes?: readonly Tribe[]; tier?: number }

/**
 * THE MINIONS A SKIN ALBUM DRESSES (owner 2026-11-30: "a dropdown with search bar where you can actually search all skins
 * related to a single minion, both owned and not owned"). One entry per target that has at least one skin in `items`,
 * A to Z by name. It reads the ALBUM, so a retired skin or a Secret one you do not own never adds a minion to the list.
 */
export function skinTargets(items: readonly CosmeticDef[], owned: ReadonlySet<string>): SkinTarget[] {
  const by = new Map<string, { id: string; name: string; owned: number; total: number; skins: string[]; tribes?: readonly Tribe[]; tier?: number }>();
  for (const c of items) {
    const id = c.target?.id;
    if (!id) continue;
    let t = by.get(id);
    if (!t) {
      const card = c.target?.type === 'card' ? CARD_INDEX[id] : undefined;
      t = { id, name: skinTargetName(c) ?? id, owned: 0, total: 0, skins: [], ...(card ? { tribes: card.tribe2 ? [card.tribe, card.tribe2] : [card.tribe], tier: card.tier } : {}) };
      by.set(id, t);
    }
    t.total++;
    if (owned.has(c.id)) t.owned++;
    t.skins.push(c.name);
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** How the picker lists its minions: one A to Z list, or under tribe or tier headings (owner 2026-12-01: "a filter by tribe
 *  and by tier option"). */
export type SkinGroupBy = 'name' | 'tribe' | 'tier';

/** A tribe's heading, plural (the Compendium's rail words). A `Record`, so a new tribe fails to compile until it is named. */
export const TRIBE_LABELS: Readonly<Record<Tribe, string>> = {
  beast: 'Beasts', celestial: 'Celestials', demon: 'Demons', dragon: 'Dragons', dwarf: 'Dwarves', kobold: 'Kobolds', mech: 'Mechs',
  neutral: 'Neutral', spirit: 'Spirits', undead: 'Undead',
};

/** One section of the picker: a tribe or a tier, with the minions under it (A to Z). `key` is '' for the one A to Z list. */
export interface SkinTargetGroup { key: string; label: string; targets: readonly SkinTarget[] }

/**
 * The picker's sections. By name: one unnamed section, everything. By tribe: one section per tribe that has a minion here,
 * A to Z by the tribe's heading; a dual-type minion sits under BOTH its tribes. By tier: Tier 1 upward. A target with no
 * tribe / tier (a hero) is left out of those two, so heroes only ever list by name.
 */
export function groupSkinTargets(targets: readonly SkinTarget[], by: SkinGroupBy): SkinTargetGroup[] {
  if (by === 'name') return [{ key: '', label: '', targets }];
  const map = new Map<string, { key: string; label: string; rank: number; targets: SkinTarget[] }>();
  const put = (key: string, label: string, rank: number, t: SkinTarget): void => {
    let g = map.get(key);
    if (!g) { g = { key, label, rank, targets: [] }; map.set(key, g); }
    g.targets.push(t);
  };
  for (const t of targets) {
    if (by === 'tribe') for (const tribe of t.tribes ?? []) put(tribe, TRIBE_LABELS[tribe], 0, t);
    else if (t.tier !== undefined) put(`tier${t.tier}`, `Tier ${t.tier}`, t.tier, t);
  }
  return [...map.values()].sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label)).map(({ key, label, targets: ts }) => ({ key, label, targets: ts }));
}

/** How an item is found, in plain words for the detail panel. */
export function acquisitionText(c: CosmeticDef, packs = false): string {
  // (Titles and skins share the sources; a skin's target is its own line in the detail panel.)
  switch (c.acquisition.type) {
    case 'crate': return packs ? 'Found in packs.' : 'Found in chests.';
    case 'level_milestone': return `Reach Level ${c.acquisition.level}.`;
    case 'achievement': return achievementOf(c.acquisition.id)?.requirement ?? 'Earned from an achievement.';
    case 'event': return c.acquisition.id === GIFT_EVENT_ID ? 'A gift. It cannot be earned.' : 'Earned in an event.';
    case 'starter': return 'Every player starts with it.';
  }
}

/** The short "how to get it" line on a missing item. */
export function missingHint(c: CosmeticDef, packs = false): string {
  if (c.acquisition.type === 'achievement') return achievementOf(c.acquisition.id)?.requirement ?? 'Not found yet.';
  return c.acquisition.type === 'level_milestone' ? `Reach Level ${c.acquisition.level} to earn it.` : c.acquisition.type === 'crate' ? (packs ? 'Open packs to find it.' : 'Open chests to find it.') : 'Not found yet.';
}

/** A hero title's mastery line for the detail panel (owner 2026-09-29; the master look since 2026-10-28), or null for
 *  any other item. */
export function masteryText(c: CosmeticDef): string | null {
  const h = heroTitleInfo(c.id);
  if (!h) return null;
  if (h.master) return 'Mastered. It glows with a starlit shine.';
  const req = achievementOf(`hero.${h.heroId}.mastery`)?.requirement;
  return req ? `${req.replace(/\.$/, '')} to master it.` : null;
}

/**
 * THE FROZEN CHESTS (the pack economy, 2026-12-01, spec section 11: owner "Freeze them"): with packs on, a sealed chest
 * can no longer be opened. The chest bay shows it with no Open, and this one line (no amount promised).
 */
export const FROZEN_CHESTS_NOTE = 'Chests can no longer be opened. They will be exchanged in a later update.';

/** What a switched-off category will hold, for its "coming soon" view. */
export const COMING_BLURB: Readonly<Record<CosmeticCategory, string>> = {
  title: 'Titles to wear under your name.',
  announcer: 'New voices to call your games.',
  hero_skin: 'New looks for your heroes.',
  minion_skin: 'New looks for your minions.',
  hero_attack: 'New ways for your hero to strike.',
  board: 'New boards to fight on.',
  music: 'New music for your games.',
  portrait_frame: 'New rings for your hero portrait.',
  emote: 'Bubbles your hero can say in a game.',
  card_plate: 'New plates for your cards.',
};

// ── NEW: the local "seen" list ────────────────────────────────────────────────────────────────────────────

export { hasSeenBaseline, isNew, loadSeen } from './collectionSeen';
