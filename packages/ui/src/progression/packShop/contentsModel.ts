import {
  ALL_COSMETIC_RARITIES, COSMETICS, COSMETIC_CATEGORIES, COSMETIC_CATEGORY_DEFS, RARITY_LABELS, isCosmeticLive, packPool, CATEGORY_PACK_ORDER, STYLE_PACK_IDS,
  type CosmeticCategory, type CosmeticDef, type CosmeticRarity, type PackLook,
} from '@game/progression';

/**
 * WHAT A PACK'S GUARANTEED LAST CARD CAN BE (Mike 2026-11-30, R-PROG-PACK-24): the same pool the roll draws from
 * (`packPool`), minus anything the server has switched off. A RARITY pack lists only its own rarity (Mike: "for rarity
 * packs, just show that rarity"), one section per category; a Category or style pack lists its whole pool, one section
 * per rarity, rarest first. Pure, and in a stable order: an item never moves when you find it.
 */
export interface PackContentsSection {
  key: string;
  label: string;
  /** Set on a Category / style pack's sections (they are one rarity each). */
  rarity: CosmeticRarity | null;
  items: readonly CosmeticDef[];
  owned: number;
}
export interface PackContents {
  sections: readonly PackContentsSection[];
  owned: number;
  total: number;
  /** A Rarity pack below Ancient: its last card can also be a rarity the view does not list. */
  higherToo: boolean;
}

const ORDER = new Map(COSMETICS.map((c, i) => [c.id, i]));
const inOrder = (a: CosmeticDef, b: CosmeticDef): number => (ORDER.get(a.id) ?? 0) - (ORDER.get(b.id) ?? 0);

/** Every item the pack's last card is shown as able to be. Empty for a look this client does not know. */
export function packContentsItems(look: PackLook): CosmeticDef[] {
  let pool: CosmeticDef[] = [];
  if (look.kind === 'rarity') pool = packPool(COSMETICS, 'all').filter((c) => c.rarity === look.guaranteedFloor);
  else if (look.kind === 'category') {
    const c = look.id.replace(/^category-/, '') as CosmeticCategory;
    if (COSMETIC_CATEGORIES.includes(c)) pool = packPool(COSMETICS, { category: c });
  } else if (STYLE_PACK_IDS.includes(look.id)) pool = packPool(COSMETICS, { style: look.id });
  return pool.filter((c) => isCosmeticLive(c.id)).sort(inOrder);
}

const CATEGORIES: readonly CosmeticCategory[] = [...CATEGORY_PACK_ORDER, ...COSMETIC_CATEGORIES.filter((c) => !CATEGORY_PACK_ORDER.includes(c))];
/** Rarest first. */
const RARITIES: readonly CosmeticRarity[] = [...ALL_COSMETIC_RARITIES].reverse();

export function packContents(look: PackLook, owned: ReadonlySet<string>): PackContents {
  const all = packContentsItems(look);
  const section = (key: string, label: string, rarity: CosmeticRarity | null, items: CosmeticDef[]): PackContentsSection =>
    ({ key, label, rarity, items, owned: items.filter((c) => owned.has(c.id)).length });
  const sections = (look.kind === 'rarity'
    ? CATEGORIES.map((k) => section(k, COSMETIC_CATEGORY_DEFS[k].label, null, all.filter((c) => c.category === k)))
    : RARITIES.map((r) => section(r, RARITY_LABELS[r], r, all.filter((c) => c.rarity === r)))
  ).filter((s) => s.items.length > 0);
  return {
    sections, owned: sections.reduce((n, s) => n + s.owned, 0), total: all.length,
    higherToo: look.kind === 'rarity' && look.guaranteedFloor !== 'ancient',
  };
}
