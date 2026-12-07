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
  it('stands on the Themed shelf as the Watercolor Pack', () => {
    const offer = shelfOffers('2030-01-01T00').find((o) => o.shelf === 'themed' && o.look.id === 'themed-watercolor')!;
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

describe('R-PROG-PACK-40: the Chibi Pack is a themed pack of the twenty chibi hero skins and forty chibi minion skins', () => {
  const HEROES = ['skin_albus_2', 'skin_baggerben_1', 'skin_brackus_3', 'skin_cassen_1', 'skin_discodan_1', 'skin_flash_1', 'skin_flint_1', 'skin_frank_4', 'skin_gambler_1', 'skin_gorr_1', 'skin_gorun_1', 'skin_hermithank_2', 'skin_membrance_2', 'skin_merrin_3', 'skin_rayse_3', 'skin_risen_3', 'skin_rossler_1', 'skin_soren_3', 'skin_warden_2', 'skin_xerox_1'];
  const MINIONS = ['skin_agent_5', 'skin_aleus_2', 'skin_arenaheckler_5', 'skin_assembler_4', 'skin_beardsley_4', 'skin_bigbrainbilly_6', 'skin_billings_4', 'skin_broodfire_5', 'skin_bullseye_5', 'skin_butcher_5', 'skin_chronicler_6', 'skin_cinderchef_5', 'skin_conductor_6', 'skin_deepvein_6', 'skin_echohorn_6', 'skin_fatecarver_4', 'skin_felspikes_6', 'skin_gasket_5', 'skin_geode_5', 'skin_grim_4', 'skin_hydraskus_4', 'skin_impoverseer_5', 'skin_jumbo_4', 'skin_karwind_5', 'skin_lastlight_6', 'skin_nimbus_7', 'skin_orivax_11', 'skin_portsmith_4', 'skin_reflektion_2', 'skin_salvatore_4', 'skin_scalefeather_4', 'skin_sharpshooter_4', 'skin_stewardofspells_4', 'skin_stormchaser_5', 'skin_tauntbreaker_4', 'skin_tormentor_5', 'skin_trex_5', 'skin_tunnelcharger_5', 'skin_veinbreaker_4', 'skin_warflame_8'];
  const CHIBI = [...HEROES, ...MINIONS].sort();
  it('stands on the Themed shelf, last, as the Chibi Pack', () => {
    const offer = shelfOffers('2030-01-01T00').filter((o) => o.shelf === 'themed').at(-1)!;
    expect(offer.look).toEqual({ kind: 'themed', id: 'themed-chibi', name: 'Chibi Pack', guaranteedFloor: 'common' });
  });
  it('holds exactly the sixty Chibi skins, hero skins included, and its guaranteed fifth card is always one of them', () => {
    expect([...PACK_STYLE_MEMBERS['themed-chibi']!].sort()).toEqual(CHIBI);
    for (const id of HEROES) expect(BY_ID.get(id)!.category, id).toBe('hero_skin');
    for (const id of MINIONS) expect(BY_ID.get(id)!.category, id).toBe('minion_skin');
    const look = shelfOffers('2030-01-01T00').find((o) => o.look.id === 'themed-chibi')!.look;
    const fifth = new Set<string>();
    for (let k = 0; k < 200; k++) {
      const draws = Array.from({ length: 15 }, (_, i) => ((k * 15 + i) * 0.6180339887) % 1);
      const id = rollPack({ look, owned: [], draws }).at(-1)!.rewardId;
      expect(CHIBI).toContain(id);
      fifth.add(BY_ID.get(id)!.category);
    }
    // a style pack's own card ignores the minion-skin cap, so the hero skins come out of it too
    expect([...fifth].sort()).toEqual(['hero_skin', 'minion_skin']);
  });
});

describe('R-PROG-PACK-41: every skin made for a style set is in its pack', () => {
  // Skins batch 28 (the Sports set) and batch 29 (the Stained Glass set). Until 2026-12-07 the Sports Pack held only
  // Volleyball Matron and two hero attacks, and the Stained Glass Pack only ten items (owner: "why do i only see 1 unit in
  // the sports pack", "and only ten in the stained glass pack").
  const SPORTS_SET = ['skin_deepvein_4', 'skin_striker_6', 'skin_leech_3', 'skin_orin_5', 'skin_manasaber_5', 'skin_pouchpincher_8', 'skin_mirrorwing_5', 'skin_agent_4', 'skin_embermouth_5', 'skin_bladethrower_3', 'skin_grobbus_5', 'skin_riverdrake_2', 'skin_blazer_3', 'skin_jeweler_3', 'skin_standardbearer_3', 'skin_armadiyo_2', 'skin_brood_4', 'skin_seaurchin_4', 'skin_gemstorm_5', 'skin_jumbo_3', 'skin_joker_5', 'skin_nimbus_6', 'skin_mammoth_3', 'skin_grimoire_4', 'skin_spots_5', 'skin_edward_3', 'skin_alchemist_8', 'skin_salvatore_3', 'skin_runemaster_5', 'skin_orivax_8'];
  const GLASS_SET = ['skin_broodfire_4', 'skin_buddy_6', 'skin_pouchpincher_9', 'skin_cinderchef_4', 'skin_kennel_4', 'skin_impoverseer_4', 'skin_packstrider_5', 'skin_pimm_6', 'skin_deepvein_5', 'skin_beggy_5', 'skin_bigbrainbilly_5', 'skin_leech_4', 'skin_armadiyo_3', 'skin_assembler_2', 'skin_gourmand_4', 'skin_conductor_4', 'skin_scalechanter_5', 'skin_gangplank_5', 'skin_grobbus_6', 'skin_roomworks_3', 'skin_seaurchin_5', 'skin_sharpshooter_3', 'skin_stormchaser_4', 'skin_tauntbreaker_3', 'skin_warflame_6', 'skin_crownvein_3', 'skin_felspikes_4', 'skin_hydraskus_3', 'skin_jenkins_4', 'skin_foreman_5', 'skin_sunmane_2', 'skin_tapkeeper_4', 'skin_florida_3', 'skin_blazingkeeper_5', 'skin_deepdelve_5', 'skin_alchemist_9', 'skin_elderhorn_7', 'skin_runemaster_6', 'skin_orivax_9', 'skin_zyff_3'];
  it('the Sports Pack holds all thirty Sports skins', () => {
    const members = new Set(PACK_STYLE_MEMBERS['themed-sports']);
    expect(SPORTS_SET).toHaveLength(30);
    for (const id of SPORTS_SET) expect(members.has(id), id).toBe(true);
  });
  it('the Stained Glass Pack holds all forty Stained Glass skins', () => {
    const members = new Set(PACK_STYLE_MEMBERS['themed-stained-glass']);
    expect(GLASS_SET).toHaveLength(40);
    for (const id of GLASS_SET) expect(members.has(id), id).toBe(true);
  });
  it('also holds the older sports items; the Stained Glass Pack holds only stained glass (owner: "ONLY stained glass")', () => {
    const sports = new Set(PACK_STYLE_MEMBERS['themed-sports']);
    for (const id of ['skin_sylus_1', 'skin_sylus_2', 'skin_midas_2', 'skin_brewer_2', 'skin_knocked_1', 'skin_cinderchef_1', 'skin_albus_1', 'skin_wayfinder_1', 'skin_darah_1', 'skin_paragon_1', 'skin_ironlung_2', 'skin_chronicler_3', 'attack_soccer', 'attack_wrestle', 'attack_pong', 'attack_basketball', 'attack_baseball']) expect(sports.has(id), id).toBe(true);
    const glass = new Set(PACK_STYLE_MEMBERS['themed-stained-glass']);
    for (const id of ['skin_lastlight_3', 'skin_brunni_2', 'frame_stained_glass', 'plate_stained_glass']) expect(glass.has(id), id).toBe(true);
    // other glass art (blown glass, the crystal Glass Guardian) is not stained glass
    for (const id of ['skin_geode_1', 'skin_recaller_1', 'skin_yazzus_4']) expect(glass.has(id), id).toBe(false);
  });
});
