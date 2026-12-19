import { afterEach, describe, expect, it } from 'vitest';
import { COSMETIC_RARITIES, COSMETICS, packPool, rollPack, setServerCatalogState, shelfOffers, type CrateRarity, type PackLook } from '@game/progression';
import { packContents, packContentsItems } from './contentsModel';

const look = (id: string): PackLook => shelfOffers('w').find((o) => o.look.id === id)!.look;
const NONE: ReadonlySet<string> = new Set();
afterEach(() => { setServerCatalogState(null); });

describe('packContents (R-PROG-PACK-24)', () => {
  it('a Rarity pack lists exactly its own rarity, one section per category, and nothing Secret', () => {
    for (const r of COSMETIC_RARITIES) {
      const c = packContents(look(`rarity-${r}`), NONE);
      const items = c.sections.flatMap((s) => s.items);
      expect(new Set(items.map((i) => i.rarity))).toEqual(new Set([r]));
      expect(items.map((i) => i.id).sort()).toEqual(packPool(COSMETICS, 'all').filter((i) => i.rarity === r).map((i) => i.id).sort());
      for (const s of c.sections) { expect(new Set(s.items.map((i) => i.category)).size).toBe(1); expect(s.rarity).toBeNull(); }
      expect(c.higherToo).toBe(r !== 'ancient');
    }
  });

  it('a Category pack lists its whole pool, rarest first', () => {
    const offers = shelfOffers('w').filter((o) => o.look.kind === 'category');
    expect(offers.length).toBeGreaterThan(3);
    for (const o of offers) {
      const cat = o.look.id.replace('category-', '');
      const c = packContents(o.look, NONE);
      expect(c.sections.flatMap((s) => s.items).map((i) => i.id).sort()).toEqual(packPool(COSMETICS, 'all').filter((i) => i.category === cat).map((i) => i.id).sort());
      const at = c.sections.map((s) => COSMETIC_RARITIES.indexOf(s.rarity as CrateRarity));
      expect(at).toEqual([...at].sort((a, b) => b - a));
      expect(c.higherToo).toBe(false);
    }
  });

  it('holds every last card a Category pack can really roll', () => {
    const l = look('category-emote');
    const ids = new Set(packContentsItems(l).map((i) => i.id));
    for (let k = 0; k < 40; k++) {
      const draws = Array.from({ length: 15 }, (_, i) => ((k * 7 + i * 13) % 97) / 97);
      expect(ids.has(rollPack({ look: l, owned: [], draws })[4]!.rewardId)).toBe(true);
    }
  });

  it('counts what is owned, per section and in all, and never moves an item', () => {
    const l = look('category-hero_skin');
    const before = packContents(l, NONE);
    const first = before.sections[0]!.items[0]!.id;
    const after = packContents(l, new Set([first, 'not-in-this-pack']));
    expect([before.owned, after.owned, after.sections[0]!.owned]).toEqual([0, 1, 1]);
    expect(after.sections.map((s) => s.items.map((i) => i.id))).toEqual(before.sections.map((s) => s.items.map((i) => i.id)));
  });

  it('leaves out an item and a category the server switched off', () => {
    const l = look('category-emote');
    const gone = packContentsItems(l)[0]!.id;
    setServerCatalogState({ retiredIds: [gone], disabledCategories: [] });
    expect(packContentsItems(l).some((i) => i.id === gone)).toBe(false);
    setServerCatalogState({ retiredIds: [], disabledCategories: ['emote'] });
    expect(packContents(l, NONE)).toMatchObject({ sections: [], owned: 0, total: 0 });
  });

  it('is empty for a pack this client does not know', () => {
    expect(packContents({ kind: 'category', id: 'category-hats', name: 'Hat Pack', guaranteedFloor: 'common' }, NONE).total).toBe(0);
    expect(packContents({ kind: 'themed', id: 'themed-new', name: 'New Pack', guaranteedFloor: 'common' }, NONE).total).toBe(0);
  });
});
