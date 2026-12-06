import { describe, expect, it } from 'vitest';
import { COSMETICS, PACK_STYLE_MEMBERS, catalogSyncPayload } from './cosmetics';
import { STYLE_PACK_IDS } from './packs';
import { packPool, rollPack } from './packRoll';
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

  it('puts every style pack on the Themed shelf', () => {
    const themed = shelfOffers('2030-01-01T00').filter((o) => o.shelf === 'themed').map((o) => o.look.id);
    expect(themed).toEqual([...STYLE_PACK_IDS]);
  });
});

describe('R-PROG-PACK-39: the Watercolor Pack is a themed pack of the thirty Watercolor skins', () => {
  const WATERCOLOR = ['skin_aleus_1', 'skin_beetle_4', 'skin_beev_4', 'skin_blazer_4', 'skin_bullseye_4', 'skin_butcher_4', 'skin_candleconduit_1', 'skin_chef_3', 'skin_defender_1', 'skin_derenor_1', 'skin_drunkdaniel_3', 'skin_e3frank_1', 'skin_faultline_4', 'skin_grim_3', 'skin_hawkus_3', 'skin_humphry_2', 'skin_kobe_3', 'skin_n3indy_1', 'skin_paragon_3', 'skin_reflektion_1', 'skin_riverdrake_3', 'skin_roarcollector_2', 'skin_shepherd_3', 'skin_spellkeeper_2', 'skin_splitpick_1', 'skin_stewardofspells_3', 'skin_sunmane_3', 'skin_veinbreaker_3', 'skin_velvet_2', 'skin_voicekeeper_3'];
  it('stands on the Themed shelf, last, as the Watercolor Pack', () => {
    const offer = shelfOffers('2030-01-01T00').filter((o) => o.shelf === 'themed').at(-1)!;
    expect(offer.look).toEqual({ kind: 'themed', id: 'themed-watercolor', name: 'Watercolor Pack', guaranteedFloor: 'common' });
  });
  it('holds exactly the thirty Watercolor minion skins, and its guaranteed fifth card is always one of them', () => {
    expect([...PACK_STYLE_MEMBERS['themed-watercolor']!].sort()).toEqual(WATERCOLOR);
    for (const id of WATERCOLOR) expect(BY_ID.get(id)!.category, id).toBe('minion_skin');
    const look = shelfOffers('2030-01-01T00').find((o) => o.look.id === 'themed-watercolor')!.look;
    for (let k = 0; k < 50; k++) {
      const draws = Array.from({ length: 15 }, (_, i) => ((k * 15 + i) * 0.6180339887) % 1);
      expect(WATERCOLOR).toContain(rollPack({ look, owned: [], draws }).at(-1)!.rewardId);
    }
  });
});
