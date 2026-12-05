import { describe, expect, it } from 'vitest';
import { COSMETICS, PACK_STYLE_MEMBERS, catalogSyncPayload } from './cosmetics';
import { STYLE_PACK_IDS } from './packs';
import { packPool } from './packRoll';
import { shelfOffers } from './packShop';

const BY_ID = new Map(COSMETICS.map((c) => [c.id, c]));

describe('R-PROG-PACK-31: every themed (style) pack has members, so the shop offers it', () => {
  it('names exactly the style packs, each with at least one member', () => {
    expect(Object.keys(PACK_STYLE_MEMBERS).sort()).toEqual([...STYLE_PACK_IDS].sort());
    for (const style of STYLE_PACK_IDS) expect(PACK_STYLE_MEMBERS[style]!.length, style).toBeGreaterThan(0);
  });

  it('lists only real, active, crate-sourced items, each once per style', () => {
    for (const [style, ids] of Object.entries(PACK_STYLE_MEMBERS)) {
      expect(new Set(ids).size, `${style} repeats an id`).toBe(ids.length);
      for (const id of ids) {
        const c = BY_ID.get(id);
        expect(c, `${style}: ${id} is not in the catalog`).toBeDefined();
        expect(c!.active && c!.acquisition.type === 'crate', `${style}: ${id} can never drop from a pack`).toBe(true);
      }
    }
  });

  it('reaches the item defs, the pack pool and the catalog sync', () => {
    const payload = catalogSyncPayload();
    for (const style of STYLE_PACK_IDS) {
      const members = PACK_STYLE_MEMBERS[style]!;
      expect(packPool(COSMETICS, { style }).map((c) => c.id).sort(), style).toEqual([...members].sort());
      for (const id of members) {
        expect(BY_ID.get(id)!.packStyles, id).toContain(style);
        expect(payload.items.find((x) => x.cosmeticId === id)!.packStyles, id).toContain(style);
      }
    }
  });

  it('puts all eleven style packs on the Themed shelf', () => {
    const themed = shelfOffers('2030-01-01T00').filter((o) => o.shelf === 'themed').map((o) => o.look.id);
    expect(themed).toEqual([...STYLE_PACK_IDS]);
  });
});
