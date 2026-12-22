import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  COSMETICS, COSMETIC_CATEGORY_DEFS, catalogHash, catalogStateEpoch, catalogSyncPayload, cosmeticOf, heroSkinOf, isCosmeticLive, liveCosmetics, loadoutFromRows, minionSkinOf,
  parseCosmeticSnapshot, parseServerCatalogState, setServerCatalogState, skinsForTarget, snapshotForRun, type CosmeticDef,
} from './cosmetics';
import { parseProgressionProfile } from './rules';
import { CATALOG_SYNC_RETRY_MS, handleInventory, resetCatalogSyncForTests, syncCatalogOnce, validateInventoryBody } from './inventory';
import type { RpcCall } from './server';

/**
 * THE FIRST SKINS (owner 2026-09-28) at the catalog layer: the four items, the one resolver every renderer uses
 * (`heroSkinOf` / `minionSkinOf`), the recorded per-run snapshot, the kill switch (TS and server copies), and the
 * `equip_cosmetic` inventory action. The SQL side is proven in skins.db.test.ts; rendering in @game/ui.
 */

afterEach(() => setServerCatalogState(null));

const skins = COSMETICS.filter((c) => c.category === 'hero_skin' || c.category === 'minion_skin');

describe('the seven hundred and eight skins', () => {
  // 2026-09-28: a third Black Belt Brian (Legendary) joined; owner: "i added a legendary black belt brian skin and
  // renaemd skins to match their rarity" (masters renamed SkinRare / SkinEpic / SkinLegendary; ids unchanged); then
  // "put the bellringer voss skin in too" (an Epic for Bellringer Voss). Then skins batch 2: "i added some skins here:
  // can you wire those up now?" (13 minion skins; rarity from the owner's filenames). Then skins batch 3 (2026-09-29):
  // "added a few more hero and minion skins - i want to name them appropriately and then decide rarities" (4 minion
  // skins + the first Frantic Frank hero skin; rarities are the owner's). Then skins batch 4 (2026-09-30): "can you
  // wire all the new skins that i added to the folder" (16 minion + 16 hero skins; rarity from the filename suffix, the
  // ten with none took the owner's random draw between Common and Epic; Black Friday Frank's master is a JPEG). Then skins batch 5 (2026-09-30): "i added more skins"
  // (11 minion skins + Influencer Indy; rarities are the owner's random draw between Common and Epic).
  // Then skins batch 6 (2026-10-01): "i added a bunch of art/portrait arts etc, can you make sure all get added" (9
  // minion skins; rarity is the art folder each master sits in, R-PROG-SKINS-11). Then skins batch 7 (2026-10-01, same
  // ask): three hero skins, Goth Merrin, Iron Guardian (the Guardian hero, runeguard) and Robin Hood; rarity = folder.
  // Then skins batch 8 (2026-10-03): "ive also added many skins to the game's collections. can you add those all in"
  // (11 hero skins at their folder rarity; Leg Day Darah and Dance Night Hunch moved to Ancient with their masters).
  // Then skins batch 9 (2026-10-07): "yes add the new art to the catalog" (2 Rare minion skins for Chorus Drake,
  // Canyon Drake and Thunderchorus Drake; matched to d2_chorus by the art).
  // Then skins batch 10 (2026-10-21): "i added various skins/collections items. can you find them and wire them up?"
  // (7 hero + 7 minion skins at their folder rarity: four Midas, Runesmith, Robin, Membrance; Anvilshade, Bellringer
  // Voss, Rad Rachel, two Mushy, Kennelmaster, Jensen & Fi).
  // Then skins batch 11 (2026-10-26): "i just added a ton of new images to the art folder ... IMPORT them into
  // collections" (22 minion skins at their folder rarity, nearly all Set 2 Beasts: the Plushie line, Frostclaw,
  // Stoneclaw, Pinata Claw, Stormhorn, Snowyhorn, Solar Spots, Voidworks, Cyborg Roomworks).
  it('four Black Belt Brian minion skins (Rare, Epic, Legendary, Common), Bellringer Voss, batches 2 to 32, and the hero skins; crate items with art keys and attributed masters', () => {
    expect(skins.map((c) => [c.id, c.category, c.target, c.rarity])).toEqual([
      ['skin_blackbelt_1', 'minion_skin', { type: 'card', id: 'blackbelt' }, 'common'],
      ['skin_blackbelt_2', 'minion_skin', { type: 'card', id: 'blackbelt' }, 'epic'],
      ['skin_blackbelt_3', 'minion_skin', { type: 'card', id: 'blackbelt' }, 'legendary'],
      ['skin_bellringer_1', 'minion_skin', { type: 'card', id: 'n2_bellringer' }, 'epic'],
      ['skin_blackbelt_4', 'minion_skin', { type: 'card', id: 'blackbelt' }, 'rare'],
      ['skin_drummer_1', 'minion_skin', { type: 'card', id: 'drummer' }, 'epic'],
      ['skin_drummer_2', 'minion_skin', { type: 'card', id: 'drummer' }, 'rare'],
      ['skin_drummer_3', 'minion_skin', { type: 'card', id: 'drummer' }, 'legendary'],
      ['skin_jenkins_1', 'minion_skin', { type: 'card', id: 'jenkins' }, 'common'],
      ['skin_joker_1', 'minion_skin', { type: 'card', id: 'joker' }, 'rare'],
      ['skin_nimbus_1', 'minion_skin', { type: 'card', id: 'nimbus' }, 'rare'],
      ['skin_paragon_1', 'minion_skin', { type: 'card', id: 'n2_paragon' }, 'rare'],
      ['skin_stewardofspells_1', 'minion_skin', { type: 'card', id: 'stewardofspells' }, 'common'],
      ['skin_sylus_1', 'minion_skin', { type: 'card', id: 'sylus' }, 'epic'],
      ['skin_sylus_2', 'minion_skin', { type: 'card', id: 'sylus' }, 'ancient'], // moved Legendary -> Ancient (owner 2026-10-02)
      ['skin_venom_1', 'minion_skin', { type: 'card', id: 'venom' }, 'legendary'],
      ['skin_zyff_1', 'minion_skin', { type: 'card', id: 'zyff' }, 'common'],
      ['skin_oona_1', 'minion_skin', { type: 'card', id: 'b2_oona' }, 'epic'],
      ['skin_sylus_3', 'minion_skin', { type: 'card', id: 'sylus' }, 'rare'],
      ['skin_seaurchin_1', 'minion_skin', { type: 'card', id: 'seaurchin' }, 'epic'],
      ['skin_buddy_1', 'minion_skin', { type: 'card', id: 'buddy' }, 'legendary'],
      ['skin_arnold_1', 'minion_skin', { type: 'card', id: 'dw_arnold' }, 'common'],
      ['skin_recaller_1', 'minion_skin', { type: 'card', id: 'd2_recaller' }, 'rare'],
      ['skin_recaller_2', 'minion_skin', { type: 'card', id: 'd2_recaller' }, 'epic'],
      ['skin_recaller_3', 'minion_skin', { type: 'card', id: 'd2_recaller' }, 'common'],
      ['skin_pimm_1', 'minion_skin', { type: 'card', id: 'dw_pimm' }, 'common'],
      ['skin_pimm_2', 'minion_skin', { type: 'card', id: 'dw_pimm' }, 'legendary'],
      ['skin_chimerus_1', 'minion_skin', { type: 'card', id: 'chimerus' }, 'rare'],
      ['skin_chronicler_1', 'minion_skin', { type: 'card', id: 'd2_chronicler' }, 'legendary'],
      ['skin_chronicler_2', 'minion_skin', { type: 'card', id: 'd2_chronicler' }, 'common'],
      ['skin_edward_1', 'minion_skin', { type: 'card', id: 'dw_edward' }, 'ancient'], // moved Legendary -> Ancient (owner 2026-10-02)
      ['skin_baal_1', 'minion_skin', { type: 'card', id: 'dw_baal' }, 'rare'],
      ['skin_pouchpincher_1', 'minion_skin', { type: 'card', id: 'k_pouchpincher' }, 'common'],
      ['skin_buddy_2', 'minion_skin', { type: 'card', id: 'buddy' }, 'legendary'],
      ['skin_buddy_3', 'minion_skin', { type: 'card', id: 'buddy' }, 'epic'],
      ['skin_drummer_4', 'minion_skin', { type: 'card', id: 'drummer' }, 'epic'],
      ['skin_orin_1', 'minion_skin', { type: 'card', id: 'dw_orin' }, 'epic'],
      ['skin_nimbus_2', 'minion_skin', { type: 'card', id: 'nimbus' }, 'legendary'],
      ['skin_nimbus_3', 'minion_skin', { type: 'card', id: 'nimbus' }, 'epic'],
      ['skin_nimbus_4', 'minion_skin', { type: 'card', id: 'nimbus' }, 'rare'],
      ['skin_spellsword_1', 'minion_skin', { type: 'card', id: 'n2_spellsword' }, 'rare'],
      ['skin_chronicler_3', 'minion_skin', { type: 'card', id: 'd2_chronicler' }, 'rare'],
      ['skin_joker_2', 'minion_skin', { type: 'card', id: 'joker' }, 'rare'],
      ['skin_butcher_1', 'minion_skin', { type: 'card', id: 'dm_butcher' }, 'epic'],
      ['skin_chorus_1', 'minion_skin', { type: 'card', id: 'd2_chorus' }, 'rare'],
      ['skin_wayfinder_1', 'minion_skin', { type: 'card', id: 'wayfinder' }, 'common'],
      ['skin_seaurchin_2', 'minion_skin', { type: 'card', id: 'seaurchin' }, 'rare'],
      ['skin_wardkeeper_1', 'minion_skin', { type: 'card', id: 'dw_wardkeeper' }, 'common'],
      ['skin_deepvein_1', 'minion_skin', { type: 'card', id: 'k_deepvein' }, 'common'],
      ['skin_deepvein_2', 'minion_skin', { type: 'card', id: 'k_deepvein' }, 'common'],
      ['skin_wardkeeper_2', 'minion_skin', { type: 'card', id: 'dw_wardkeeper' }, 'common'],
      ['skin_wayfinder_2', 'minion_skin', { type: 'card', id: 'wayfinder' }, 'common'],
      ['skin_wayfinder_3', 'minion_skin', { type: 'card', id: 'wayfinder' }, 'rare'],
      ['skin_spellsword_2', 'minion_skin', { type: 'card', id: 'n2_spellsword' }, 'rare'],
      ['skin_blazingkeeper_1', 'minion_skin', { type: 'card', id: 'd2_blazingkeeper' }, 'rare'],
      ['skin_blazingkeeper_2', 'minion_skin', { type: 'card', id: 'd2_blazingkeeper' }, 'epic'],
      ['skin_blazingkeeper_3', 'minion_skin', { type: 'card', id: 'd2_blazingkeeper' }, 'legendary'],
      ['skin_albus_1', 'hero_skin', { type: 'hero', id: 'albus' }, 'epic'],
      ['skin_warden_1', 'hero_skin', { type: 'hero', id: 'warden' }, 'epic'],
      ['skin_frank_1', 'hero_skin', { type: 'hero', id: 'frank' }, 'common'],
      ['skin_cia_1', 'hero_skin', { type: 'hero', id: 'cia' }, 'common'],
      ['skin_cia_2', 'hero_skin', { type: 'hero', id: 'cia' }, 'common'],
      ['skin_frank_2', 'hero_skin', { type: 'hero', id: 'frank' }, 'epic'],
      ['skin_frank_3', 'hero_skin', { type: 'hero', id: 'frank' }, 'common'],
      ['skin_bram_1', 'hero_skin', { type: 'hero', id: 'bram' }, 'rare'],
      ['skin_darah_1', 'hero_skin', { type: 'hero', id: 'darah' }, 'ancient'],
      ['skin_darah_2', 'hero_skin', { type: 'hero', id: 'darah' }, 'rare'],
      ['skin_emeraldwarden_1', 'hero_skin', { type: 'hero', id: 'emeraldwarden' }, 'epic'],
      ['skin_hunch_1', 'hero_skin', { type: 'hero', id: 'hunch' }, 'ancient'],
      ['skin_keshi_1', 'hero_skin', { type: 'hero', id: 'keshi' }, 'common'],
      ['skin_keshi_2', 'hero_skin', { type: 'hero', id: 'keshi' }, 'epic'],
      ['skin_soren_1', 'hero_skin', { type: 'hero', id: 'soren' }, 'epic'],
      ['skin_soren_2', 'hero_skin', { type: 'hero', id: 'soren' }, 'legendary'],
      ['skin_brackus_1', 'hero_skin', { type: 'hero', id: 'brackus' }, 'legendary'],
      ['skin_brackus_2', 'hero_skin', { type: 'hero', id: 'brackus' }, 'common'],
      ['skin_robin_1', 'hero_skin', { type: 'hero', id: 'robin' }, 'rare'],
      ['skin_indy_1', 'hero_skin', { type: 'hero', id: 'indy' }, 'epic'],
      ['skin_merrin_1', 'hero_skin', { type: 'hero', id: 'merrin' }, 'epic'],
      ['skin_runeguard_1', 'hero_skin', { type: 'hero', id: 'runeguard' }, 'epic'],
      ['skin_robin_2', 'hero_skin', { type: 'hero', id: 'robin' }, 'rare'],
      ['skin_hermithank_1', 'hero_skin', { type: 'hero', id: 'hermithank' }, 'rare'],
      ['skin_quillen_1', 'hero_skin', { type: 'hero', id: 'quillen' }, 'legendary'],
      ['skin_rayse_1', 'hero_skin', { type: 'hero', id: 'rayse' }, 'legendary'],
      ['skin_risen_1', 'hero_skin', { type: 'hero', id: 'risen' }, 'legendary'],
      ['skin_midas_1', 'hero_skin', { type: 'hero', id: 'midas' }, 'legendary'],
      ['skin_myra_1', 'hero_skin', { type: 'hero', id: 'myra' }, 'ancient'],
      ['skin_nadja_1', 'hero_skin', { type: 'hero', id: 'nadja' }, 'ancient'],
      ['skin_risen_2', 'hero_skin', { type: 'hero', id: 'risen' }, 'ancient'],
      ['skin_merrin_2', 'hero_skin', { type: 'hero', id: 'merrin' }, 'ancient'],
      ['skin_nadja_2', 'hero_skin', { type: 'hero', id: 'nadja' }, 'ancient'],
      ['skin_rayse_2', 'hero_skin', { type: 'hero', id: 'rayse' }, 'ancient'],
      ['skin_chorus_2', 'minion_skin', { type: 'card', id: 'd2_chorus' }, 'rare'],
      ['skin_chorus_3', 'minion_skin', { type: 'card', id: 'd2_chorus' }, 'rare'],
      ['skin_fatecarver_1', 'minion_skin', { type: 'card', id: 'n2_fatecarver' }, 'rare'], // 2026-10-10: Fatecarver's retired alt art, kept as a skin (owner)
      // skins batch 10 (2026-10-21)
      ['skin_midas_2', 'hero_skin', { type: 'hero', id: 'midas' }, 'rare'],
      ['skin_midas_3', 'hero_skin', { type: 'hero', id: 'midas' }, 'rare'],
      ['skin_midas_4', 'hero_skin', { type: 'hero', id: 'midas' }, 'epic'],
      ['skin_midas_5', 'hero_skin', { type: 'hero', id: 'midas' }, 'epic'],
      ['skin_runesmith_1', 'hero_skin', { type: 'hero', id: 'runesmith' }, 'epic'],
      ['skin_robin_3', 'hero_skin', { type: 'hero', id: 'robin' }, 'epic'],
      ['skin_membrance_1', 'hero_skin', { type: 'hero', id: 'membrance' }, 'epic'],
      ['skin_anvilshade_1', 'minion_skin', { type: 'card', id: 'dw_anvilshade' }, 'rare'],
      ['skin_bellringer_2', 'minion_skin', { type: 'card', id: 'n2_bellringer' }, 'rare'],
      ['skin_radrachel_1', 'minion_skin', { type: 'card', id: 'dm_radrachel' }, 'rare'],
      ['skin_scalefeather_1', 'minion_skin', { type: 'card', id: 'd2_scalefeather' }, 'rare'],
      ['skin_scalefeather_2', 'minion_skin', { type: 'card', id: 'd2_scalefeather' }, 'epic'],
      ['skin_kennel_1', 'minion_skin', { type: 'card', id: 'kennel' }, 'epic'],
      ['skin_jenkins_2', 'minion_skin', { type: 'card', id: 'jenkins' }, 'epic'],
      ['skin_hawkus_1', 'minion_skin', { type: 'card', id: 'b2_hawkus' }, 'common'],
      ['skin_oona_2', 'minion_skin', { type: 'card', id: 'b2_oona' }, 'common'],
      ['skin_manasaber_1', 'minion_skin', { type: 'card', id: 'manasaber' }, 'common'],
      ['skin_tort_1', 'minion_skin', { type: 'card', id: 'b2_tort' }, 'common'],
      ['skin_roomworks_1', 'minion_skin', { type: 'card', id: 'd2_roomworks' }, 'rare'],
      ['skin_roomworks_2', 'minion_skin', { type: 'card', id: 'd2_roomworks' }, 'rare'],
      ['skin_dawnclaw_1', 'minion_skin', { type: 'card', id: 'b2_dawnclaw' }, 'rare'],
      ['skin_dawnclaw_2', 'minion_skin', { type: 'card', id: 'b2_dawnclaw' }, 'rare'],
      ['skin_trex_1', 'minion_skin', { type: 'card', id: 'b2_trex' }, 'rare'],
      ['skin_florida_1', 'minion_skin', { type: 'card', id: 'b2_florida' }, 'rare'],
      ['skin_mammoth_1', 'minion_skin', { type: 'card', id: 'b2_mammoth' }, 'rare'],
      ['skin_spots_1', 'minion_skin', { type: 'card', id: 'b2_spots' }, 'rare'],
      ['skin_echohorn_1', 'minion_skin', { type: 'card', id: 'b2_echohorn' }, 'rare'],
      ['skin_dawnclaw_3', 'minion_skin', { type: 'card', id: 'b2_dawnclaw' }, 'epic'],
      ['skin_dawnclaw_4', 'minion_skin', { type: 'card', id: 'b2_dawnclaw' }, 'epic'],
      ['skin_echohorn_2', 'minion_skin', { type: 'card', id: 'b2_echohorn' }, 'epic'],
      ['skin_echohorn_3', 'minion_skin', { type: 'card', id: 'b2_echohorn' }, 'epic'],
      ['skin_solaris_1', 'minion_skin', { type: 'card', id: 'b2_solaris' }, 'epic'],
      ['skin_beetle_1', 'minion_skin', { type: 'card', id: 'beetle' }, 'legendary'],
      ['skin_elderhorn_1', 'minion_skin', { type: 'card', id: 'b2_elderhorn' }, 'legendary'],
      ['skin_grim_1', 'minion_skin', { type: 'card', id: 'grim' }, 'legendary'],
      ['skin_spots_2', 'minion_skin', { type: 'card', id: 'b2_spots' }, 'legendary'],
      // skins batch 12 (2026-10-27): "i just added new cosmetic plushie versions of all of those remaining beasts"
      ['skin_beardsley_1', 'minion_skin', { type: 'card', id: 'b2_beardsley' }, 'common'],
      ['skin_beev_1', 'minion_skin', { type: 'card', id: 'b2_beev' }, 'common'],
      ['skin_sunmane_1', 'minion_skin', { type: 'card', id: 'b2_sunmane' }, 'common'],
      ['skin_bullseye_1', 'minion_skin', { type: 'card', id: 'b2_bullseye' }, 'rare'],
      ['skin_packstrider_1', 'minion_skin', { type: 'card', id: 'b2_packstrider' }, 'rare'],
      ['skin_wolvie_1', 'minion_skin', { type: 'card', id: 'b2_wolvie' }, 'rare'],
      ['skin_kennel_2', 'minion_skin', { type: 'card', id: 'kennel' }, 'epic'],
      ['skin_raven_1', 'minion_skin', { type: 'card', id: 'b2_raven' }, 'legendary'],
      ['skin_seaurchin_3', 'minion_skin', { type: 'card', id: 'seaurchin' }, 'legendary'],
      // skins batch 13 (2026-10-27): "ive added a lot of new skins to the collection via the folder"
      ['skin_chipwick_1', 'minion_skin', { type: 'card', id: 'k_chipwick' }, 'common'],
      ['skin_chipwick_2', 'minion_skin', { type: 'card', id: 'k_chipwick' }, 'common'],
      ['skin_lastlight_1', 'minion_skin', { type: 'card', id: 'n2_lastlight' }, 'common'],
      ['skin_chronos_1', 'minion_skin', { type: 'card', id: 'chronos' }, 'common'],
      ['skin_tapkeeper_1', 'minion_skin', { type: 'card', id: 'dw_tapkeeper' }, 'common'],
      ['skin_tormentor_1', 'minion_skin', { type: 'card', id: 'dm_tormentor' }, 'common'],
      ['skin_gourmand_1', 'minion_skin', { type: 'card', id: 'dm_gourmand' }, 'common'],
      ['skin_chipwick_3', 'minion_skin', { type: 'card', id: 'k_chipwick' }, 'rare'],
      ['skin_armadiyo_1', 'minion_skin', { type: 'card', id: 'b2_armadiyo' }, 'rare'],
      ['skin_blazer_1', 'minion_skin', { type: 'card', id: 'k_blazer' }, 'rare'],
      ['skin_grimoire_1', 'minion_skin', { type: 'card', id: 'd2_grimoire' }, 'rare'],
      ['skin_lastlight_2', 'minion_skin', { type: 'card', id: 'n2_lastlight' }, 'rare'],
      ['skin_geode_1', 'minion_skin', { type: 'card', id: 'k_geode' }, 'rare'],
      ['skin_tormentor_2', 'minion_skin', { type: 'card', id: 'dm_tormentor' }, 'rare'],
      ['skin_gourmand_2', 'minion_skin', { type: 'card', id: 'dm_gourmand' }, 'rare'],
      ['skin_lastlight_3', 'minion_skin', { type: 'card', id: 'n2_lastlight' }, 'epic'],
      ['skin_flutterdrake_1', 'minion_skin', { type: 'card', id: 'd2_flutterdrake' }, 'epic'],
      ['skin_hank_1', 'minion_skin', { type: 'card', id: 'dm_hank' }, 'epic'],
      ['skin_sharpshooter_1', 'minion_skin', { type: 'card', id: 'dw_sharpshooter' }, 'epic'],
      ['skin_chronos_2', 'minion_skin', { type: 'card', id: 'chronos' }, 'epic'],
      ['skin_veinbreaker_1', 'minion_skin', { type: 'card', id: 'k_veinbreaker' }, 'epic'],
      ['skin_jeweler_1', 'minion_skin', { type: 'card', id: 'k3_jeweler' }, 'epic'],
      ['skin_spellkeeper_1', 'minion_skin', { type: 'card', id: 'd2_spellkeeper' }, 'epic'],
      ['skin_chronos_3', 'minion_skin', { type: 'card', id: 'chronos' }, 'legendary'],
      ['skin_geode_2', 'minion_skin', { type: 'card', id: 'k_geode' }, 'legendary'],
      ['skin_tapkeeper_2', 'minion_skin', { type: 'card', id: 'dw_tapkeeper' }, 'legendary'],
      ['skin_gourmand_3', 'minion_skin', { type: 'card', id: 'dm_gourmand' }, 'legendary'],
      ['skin_chronos_4', 'minion_skin', { type: 'card', id: 'chronos' }, 'ancient'],
      ['skin_tapkeeper_3', 'minion_skin', { type: 'card', id: 'dw_tapkeeper' }, 'ancient'],
      // skins batch 14 (2026-11-02): "i added new cosmetics to the minions folder"
      ['skin_kobabyboldies_1', 'minion_skin', { type: 'card', id: 'k_kobabyboldies' }, 'common'],
      ['skin_kobabyboldies_2', 'minion_skin', { type: 'card', id: 'k_kobabyboldies' }, 'rare'],
      ['skin_todd_1', 'minion_skin', { type: 'card', id: 'dm_todd' }, 'rare'],
      ['skin_velvet_1', 'minion_skin', { type: 'card', id: 'dm_velvet' }, 'rare'],
      ['skin_humphry_1', 'minion_skin', { type: 'card', id: 'd2_humphry' }, 'rare'],
      ['skin_cinderchef_1', 'minion_skin', { type: 'card', id: 'd2_cinderchef' }, 'rare'],
      ['skin_chef_1', 'minion_skin', { type: 'card', id: 'dw_chef' }, 'rare'],
      ['skin_drunkdaniel_1', 'minion_skin', { type: 'card', id: 'dw_drunkdaniel' }, 'epic'],
      // skins batch 15 (2026-11-11): "ok i added a bunch of cosmetics to the asscent art folder"
      ['skin_assembler_1', 'minion_skin', { type: 'card', id: 'k_assembler' }, 'common'],
      ['skin_tunnelcharger_1', 'minion_skin', { type: 'card', id: 'k_tunnelcharger' }, 'common'],
      ['skin_portsmith_1', 'minion_skin', { type: 'card', id: 'k_portsmith' }, 'common'],
      ['skin_alchemist_1', 'minion_skin', { type: 'card', id: 'k_alchemist' }, 'common'],
      ['skin_bigbrainbilly_1', 'minion_skin', { type: 'card', id: 'dw_bigbrainbilly' }, 'common'],
      ['skin_bigbrainbilly_2', 'minion_skin', { type: 'card', id: 'dw_bigbrainbilly' }, 'common'],
      ['skin_striker_1', 'minion_skin', { type: 'card', id: 'dw3_striker' }, 'common'],
      ['skin_coinfire_1', 'minion_skin', { type: 'card', id: 'dw_coinfire' }, 'common'],
      ['skin_ironlung_1', 'minion_skin', { type: 'card', id: 'dw_ironlung' }, 'common'],
      ['skin_bladethrower_1', 'minion_skin', { type: 'card', id: 'dw_bladethrower' }, 'common'],
      ['skin_bladethrower_2', 'minion_skin', { type: 'card', id: 'dw_bladethrower' }, 'common'],
      ['skin_brakka_1', 'minion_skin', { type: 'card', id: 'dw_brakka' }, 'common'],
      ['skin_brakka_2', 'minion_skin', { type: 'card', id: 'dw_brakka' }, 'common'],
      ['skin_foreman_1', 'minion_skin', { type: 'card', id: 'dw_foreman' }, 'common'],
      ['skin_foreman_2', 'minion_skin', { type: 'card', id: 'dw_foreman' }, 'common'],
      ['skin_thane_1', 'minion_skin', { type: 'card', id: 'dw_thane' }, 'common'],
      ['skin_mountainbond_1', 'minion_skin', { type: 'card', id: 'dw_mountainbond' }, 'common'],
      ['skin_scalechanter_1', 'minion_skin', { type: 'card', id: 'd2_scalechanter' }, 'common'],
      ['skin_stormchaser_1', 'minion_skin', { type: 'card', id: 'k_stormchaser' }, 'rare'],
      ['skin_gemheart_1', 'minion_skin', { type: 'card', id: 'k_gemheart' }, 'rare'],
      ['skin_deepdelve_1', 'minion_skin', { type: 'card', id: 'k_deepdelve' }, 'rare'],
      ['skin_gemstorm_1', 'minion_skin', { type: 'card', id: 'k_gemstorm' }, 'rare'],
      ['skin_gemstorm_2', 'minion_skin', { type: 'card', id: 'k_gemstorm' }, 'rare'],
      ['skin_alchemist_2', 'minion_skin', { type: 'card', id: 'k_alchemist' }, 'rare'],
      ['skin_ironlung_2', 'minion_skin', { type: 'card', id: 'dw_ironlung' }, 'rare'],
      ['skin_coinfire_2', 'minion_skin', { type: 'card', id: 'dw_coinfire' }, 'rare'],
      ['skin_gangplank_1', 'minion_skin', { type: 'card', id: 'dw_gangplank' }, 'rare'],
      ['skin_dorrin_1', 'minion_skin', { type: 'card', id: 'dw_dorrin' }, 'rare'],
      ['skin_brakka_3', 'minion_skin', { type: 'card', id: 'dw_brakka' }, 'rare'],
      ['skin_foreman_3', 'minion_skin', { type: 'card', id: 'dw_foreman' }, 'rare'],
      ['skin_thane_2', 'minion_skin', { type: 'card', id: 'dw_thane' }, 'rare'],
      ['skin_mountainbond_2', 'minion_skin', { type: 'card', id: 'dw_mountainbond' }, 'rare'],
      ['skin_herzog_1', 'minion_skin', { type: 'card', id: 'd2_herzog' }, 'rare'],
      ['skin_scalechanter_2', 'minion_skin', { type: 'card', id: 'd2_scalechanter' }, 'rare'],
      ['skin_boulderdash_1', 'minion_skin', { type: 'card', id: 'k_boulderdash' }, 'epic'],
      ['skin_kobe_1', 'minion_skin', { type: 'card', id: 'k_kobe' }, 'epic'],
      ['skin_gemline_1', 'minion_skin', { type: 'card', id: 'k_gemline' }, 'epic'],
      ['skin_gemline_2', 'minion_skin', { type: 'card', id: 'k_gemline' }, 'epic'],
      ['skin_crownvein_1', 'minion_skin', { type: 'card', id: 'k_crownvein' }, 'epic'],
      ['skin_striker_2', 'minion_skin', { type: 'card', id: 'dw3_striker' }, 'epic'],
      ['skin_brunni_1', 'minion_skin', { type: 'card', id: 'dw_brunni' }, 'epic'],
      ['skin_brunni_2', 'minion_skin', { type: 'card', id: 'dw_brunni' }, 'epic'],
      ['skin_brunni_3', 'minion_skin', { type: 'card', id: 'dw_brunni' }, 'epic'],
      ['skin_gangplank_2', 'minion_skin', { type: 'card', id: 'dw_gangplank' }, 'epic'],
      ['skin_gangplank_3', 'minion_skin', { type: 'card', id: 'dw_gangplank' }, 'epic'],
      ['skin_brakka_4', 'minion_skin', { type: 'card', id: 'dw_brakka' }, 'epic'],
      ['skin_brewer_1', 'minion_skin', { type: 'card', id: 'dw_brewer' }, 'epic'],
      ['skin_thane_3', 'minion_skin', { type: 'card', id: 'dw_thane' }, 'epic'],
      ['skin_herzog_2', 'minion_skin', { type: 'card', id: 'd2_herzog' }, 'epic'],
      ['skin_embermouth_1', 'minion_skin', { type: 'card', id: 'd2_embermouth' }, 'epic'],
      ['skin_broodfire_1', 'minion_skin', { type: 'card', id: 'd2_broodfire' }, 'epic'],
      ['skin_riverdrake_1', 'minion_skin', { type: 'card', id: 'd2_riverdrake' }, 'epic'],
      ['skin_dorrin_2', 'minion_skin', { type: 'card', id: 'dw_dorrin' }, 'legendary'],
      ['skin_brewer_2', 'minion_skin', { type: 'card', id: 'dw_brewer' }, 'legendary'],
      ['skin_billings_1', 'minion_skin', { type: 'card', id: 'dw_billings' }, 'legendary'],
      ['skin_mountainbond_3', 'minion_skin', { type: 'card', id: 'dw_mountainbond' }, 'legendary'],
      ['skin_mirrorwing_1', 'minion_skin', { type: 'card', id: 'd2_mirrorwing' }, 'legendary'],
      ['skin_scalechanter_3', 'minion_skin', { type: 'card', id: 'd2_scalechanter' }, 'legendary'],
      // skins batch 16 (2026-11-11): "added more cosmetics. please add them all"
      ['skin_transcendence_1', 'minion_skin', { type: 'card', id: 'd2_transcendence' }, 'common'],
      ['skin_warflame_1', 'minion_skin', { type: 'card', id: 'd2_warflame' }, 'common'],
      ['skin_knocked_1', 'minion_skin', { type: 'card', id: 'dm_knocked' }, 'common'],
      ['skin_roarcollector_1', 'minion_skin', { type: 'card', id: 'd2_roarcollector' }, 'common'],
      ['skin_hungerling_1', 'minion_skin', { type: 'card', id: 'dm_hungerling' }, 'common'],
      ['skin_standardbearer_1', 'minion_skin', { type: 'card', id: 'n2_standardbearer' }, 'common'],
      ['skin_chosenfiend_1', 'minion_skin', { type: 'card', id: 'dm_chosenfiend' }, 'common'],
      ['skin_grobbus_1', 'minion_skin', { type: 'card', id: 'dm_grobbus' }, 'common'],
      ['skin_shrieker_1', 'minion_skin', { type: 'card', id: 'd2_shrieker' }, 'common'],
      ['skin_grevlin_1', 'minion_skin', { type: 'card', id: 'dm_grevlin' }, 'common'],
      ['skin_leech_1', 'minion_skin', { type: 'card', id: 'dm_leech' }, 'common'],
      ['skin_malphas_1', 'minion_skin', { type: 'card', id: 'dm_malphas' }, 'common'],
      ['skin_felspikes_1', 'minion_skin', { type: 'card', id: 'dm_felspikes' }, 'common'],
      ['skin_brood_1', 'minion_skin', { type: 'card', id: 'brood' }, 'common'],
      ['skin_grevlin_2', 'minion_skin', { type: 'card', id: 'dm_grevlin' }, 'common'],
      ['skin_gasket_1', 'minion_skin', { type: 'card', id: 'dm_gasket' }, 'common'],
      ['skin_flamebeat_1', 'minion_skin', { type: 'card', id: 'd2_flamebeat' }, 'common'],
      ['skin_tauntbreaker_1', 'minion_skin', { type: 'card', id: 'tauntbreaker' }, 'common'],
      ['skin_brood_2', 'minion_skin', { type: 'card', id: 'brood' }, 'rare'],
      ['skin_ropewrangler_1', 'minion_skin', { type: 'card', id: 'ropewrangler' }, 'rare'],
      ['skin_felspikes_2', 'minion_skin', { type: 'card', id: 'dm_felspikes' }, 'rare'],
      ['skin_grobbus_2', 'minion_skin', { type: 'card', id: 'dm_grobbus' }, 'rare'],
      ['skin_hydraskus_1', 'minion_skin', { type: 'card', id: 'dm_hydraskus' }, 'rare'],
      ['skin_agent_1', 'minion_skin', { type: 'card', id: 'dm_agent' }, 'rare'],
      ['skin_curator_1', 'minion_skin', { type: 'card', id: 'dm_curator' }, 'rare'],
      ['skin_arenaheckler_1', 'minion_skin', { type: 'card', id: 'arenaheckler' }, 'rare'],
      ['skin_knocked_2', 'minion_skin', { type: 'card', id: 'dm_knocked' }, 'rare'],
      ['skin_transcendence_2', 'minion_skin', { type: 'card', id: 'd2_transcendence' }, 'rare'],
      ['skin_jumbo_1', 'minion_skin', { type: 'card', id: 'dm_jumbo' }, 'rare'],
      ['skin_glutton_1', 'minion_skin', { type: 'card', id: 'dm_glutton' }, 'rare'],
      ['skin_impoverseer_1', 'minion_skin', { type: 'card', id: 'impoverseer' }, 'rare'],
      ['skin_impoverseer_2', 'minion_skin', { type: 'card', id: 'impoverseer' }, 'rare'],
      ['skin_karwind_1', 'minion_skin', { type: 'card', id: 'karwind' }, 'rare'],
      ['skin_shepherd_1', 'minion_skin', { type: 'card', id: 'dm_shepherd' }, 'rare'],
      ['skin_gasket_2', 'minion_skin', { type: 'card', id: 'dm_gasket' }, 'rare'],
      ['skin_glutton_2', 'minion_skin', { type: 'card', id: 'dm_glutton' }, 'rare'],
      ['skin_hungerling_2', 'minion_skin', { type: 'card', id: 'dm_hungerling' }, 'rare'],
      ['skin_curator_2', 'minion_skin', { type: 'card', id: 'dm_curator' }, 'rare'],
      ['skin_conductor_1', 'minion_skin', { type: 'card', id: 'n2_conductor' }, 'rare'],
      ['skin_glutton_3', 'minion_skin', { type: 'card', id: 'dm_glutton' }, 'epic'],
      ['skin_conductor_2', 'minion_skin', { type: 'card', id: 'n2_conductor' }, 'epic'],
      ['skin_hungerling_3', 'minion_skin', { type: 'card', id: 'dm_hungerling' }, 'epic'],
      ['skin_arenaheckler_2', 'minion_skin', { type: 'card', id: 'arenaheckler' }, 'epic'],
      ['skin_tauntbreaker_2', 'minion_skin', { type: 'card', id: 'tauntbreaker' }, 'epic'],
      ['skin_grobbus_3', 'minion_skin', { type: 'card', id: 'dm_grobbus' }, 'epic'],
      ['skin_curator_3', 'minion_skin', { type: 'card', id: 'dm_curator' }, 'epic'],
      ['skin_karwind_2', 'minion_skin', { type: 'card', id: 'karwind' }, 'epic'],
      ['skin_transcendence_3', 'minion_skin', { type: 'card', id: 'd2_transcendence' }, 'epic'],
      ['skin_orivax_1', 'minion_skin', { type: 'card', id: 'd2_orivax' }, 'epic'],
      ['skin_shepherd_2', 'minion_skin', { type: 'card', id: 'dm_shepherd' }, 'epic'],
      ['skin_chosenfiend_2', 'minion_skin', { type: 'card', id: 'dm_chosenfiend' }, 'epic'],
      ['skin_ropewrangler_2', 'minion_skin', { type: 'card', id: 'ropewrangler' }, 'epic'],
      ['skin_orivax_2', 'minion_skin', { type: 'card', id: 'd2_orivax' }, 'epic'],
      ['skin_shrieker_2', 'minion_skin', { type: 'card', id: 'd2_shrieker' }, 'epic'],
      ['skin_voicekeeper_1', 'minion_skin', { type: 'card', id: 'd2_voicekeeper' }, 'ancient'],
      // skins batch 17 (2026-11-12): "i added the final units"
      ['skin_yazzus_1', 'minion_skin', { type: 'card', id: 'yazzus' }, 'common'],
      ['skin_yazzus_2', 'minion_skin', { type: 'card', id: 'yazzus' }, 'rare'],
      ['skin_yazzus_3', 'minion_skin', { type: 'card', id: 'yazzus' }, 'epic'],
      ['skin_salvatore_1', 'minion_skin', { type: 'card', id: 'salvatore' }, 'epic'],
      ['skin_uron_1', 'minion_skin', { type: 'card', id: 'uron' }, 'legendary'],
      // skins batch 18 (2026-11-12): "i added more minion and card plate cosmetics"
      ['skin_beggy_1', 'minion_skin', { type: 'card', id: 'k_beggy' }, 'common'],
      ['skin_faultline_1', 'minion_skin', { type: 'card', id: 'k_faultline' }, 'rare'],
      ['skin_beggy_2', 'minion_skin', { type: 'card', id: 'k_beggy' }, 'epic'],
      ['skin_dawnclaw_5', 'minion_skin', { type: 'card', id: 'b2_dawnclaw' }, 'epic'],
      ['skin_orin_2', 'minion_skin', { type: 'card', id: 'dw_orin' }, 'epic'],
      ['skin_yazzus_4', 'minion_skin', { type: 'card', id: 'yazzus' }, 'epic'],
      ['skin_boulderdash_2', 'minion_skin', { type: 'card', id: 'k_boulderdash' }, 'epic'],
      ['skin_echohorn_4', 'minion_skin', { type: 'card', id: 'b2_echohorn' }, 'legendary'],
      ['skin_sylus_4', 'minion_skin', { type: 'card', id: 'sylus' }, 'legendary'],
      // skins batch 19 (2026-11-12): "added a few more"
      ['skin_ropewrangler_3', 'minion_skin', { type: 'card', id: 'ropewrangler' }, 'legendary'],
      // skins batch 21 (2026-11-13): Dad Kobebe
      ['skin_kobabyboldies_3', 'minion_skin', { type: 'card', id: 'k_kobabyboldies' }, 'ancient'],
      // skins batch 22 (2026-11-27), the Voxel set: "here are the 40 voxel skins for the voxel pack"
      ['skin_beggy_3', 'minion_skin', { type: 'card', id: 'k_beggy' }, 'common'],
      ['skin_buddy_4', 'minion_skin', { type: 'card', id: 'buddy' }, 'common'],
      ['skin_pouchpincher_2', 'minion_skin', { type: 'card', id: 'k_pouchpincher' }, 'common'],
      ['skin_embermouth_2', 'minion_skin', { type: 'card', id: 'd2_embermouth' }, 'common'],
      ['skin_geode_3', 'minion_skin', { type: 'card', id: 'k_geode' }, 'common'],
      ['skin_knocked_3', 'minion_skin', { type: 'card', id: 'dm_knocked' }, 'common'],
      ['skin_mirrorwing_2', 'minion_skin', { type: 'card', id: 'd2_mirrorwing' }, 'common'],
      ['skin_impoverseer_3', 'minion_skin', { type: 'card', id: 'impoverseer' }, 'common'],
      ['skin_pimm_3', 'minion_skin', { type: 'card', id: 'dw_pimm' }, 'common'],
      ['skin_striker_3', 'minion_skin', { type: 'card', id: 'dw3_striker' }, 'common'],
      ['skin_trex_2', 'minion_skin', { type: 'card', id: 'b2_trex' }, 'common'],
      ['skin_manasaber_2', 'minion_skin', { type: 'card', id: 'manasaber' }, 'common'],
      ['skin_brood_3', 'minion_skin', { type: 'card', id: 'brood' }, 'rare'],
      ['skin_brunni_4', 'minion_skin', { type: 'card', id: 'dw_brunni' }, 'rare'],
      ['skin_dawnclaw_6', 'minion_skin', { type: 'card', id: 'b2_dawnclaw' }, 'rare'],
      ['skin_scalechanter_4', 'minion_skin', { type: 'card', id: 'd2_scalechanter' }, 'rare'],
      ['skin_gemline_3', 'minion_skin', { type: 'card', id: 'k_gemline' }, 'rare'],
      ['skin_grobbus_4', 'minion_skin', { type: 'card', id: 'dm_grobbus' }, 'rare'],
      ['skin_lastlight_4', 'minion_skin', { type: 'card', id: 'n2_lastlight' }, 'rare'],
      ['skin_recaller_4', 'minion_skin', { type: 'card', id: 'd2_recaller' }, 'rare'],
      ['skin_beetle_2', 'minion_skin', { type: 'card', id: 'beetle' }, 'rare'],
      ['skin_sharpshooter_2', 'minion_skin', { type: 'card', id: 'dw_sharpshooter' }, 'rare'],
      ['skin_stormchaser_2', 'minion_skin', { type: 'card', id: 'k_stormchaser' }, 'rare'],
      ['skin_wayfinder_4', 'minion_skin', { type: 'card', id: 'wayfinder' }, 'rare'],
      ['skin_anvilshade_2', 'minion_skin', { type: 'card', id: 'dw_anvilshade' }, 'epic'],
      ['skin_warflame_2', 'minion_skin', { type: 'card', id: 'd2_warflame' }, 'epic'],
      ['skin_glutton_4', 'minion_skin', { type: 'card', id: 'dm_glutton' }, 'epic'],
      ['skin_chronos_5', 'minion_skin', { type: 'card', id: 'chronos' }, 'epic'],
      ['skin_crownvein_2', 'minion_skin', { type: 'card', id: 'k_crownvein' }, 'epic'],
      ['skin_flamebeat_2', 'minion_skin', { type: 'card', id: 'd2_flamebeat' }, 'epic'],
      ['skin_grimoire_2', 'minion_skin', { type: 'card', id: 'd2_grimoire' }, 'epic'],
      ['skin_joker_3', 'minion_skin', { type: 'card', id: 'joker' }, 'epic'],
      ['skin_oona_3', 'minion_skin', { type: 'card', id: 'b2_oona' }, 'epic'],
      ['skin_todd_2', 'minion_skin', { type: 'card', id: 'dm_todd' }, 'epic'],
      ['skin_herzog_3', 'minion_skin', { type: 'card', id: 'd2_herzog' }, 'epic'],
      ['skin_florida_2', 'minion_skin', { type: 'card', id: 'b2_florida' }, 'epic'],
      ['skin_alchemist_3', 'minion_skin', { type: 'card', id: 'k_alchemist' }, 'legendary'],
      ['skin_elderhorn_2', 'minion_skin', { type: 'card', id: 'b2_elderhorn' }, 'legendary'],
      ['skin_malphas_2', 'minion_skin', { type: 'card', id: 'dm_malphas' }, 'legendary'],
      ['skin_yazzus_5', 'minion_skin', { type: 'card', id: 'yazzus' }, 'legendary'],
      // skins batch 23 (2026-11-27), the Sketchbook set: "ok i created all 40 skins for the sketchbook pack"
      ['skin_beggy_4', 'minion_skin', { type: 'card', id: 'k_beggy' }, 'common'],
      ['skin_broodfire_2', 'minion_skin', { type: 'card', id: 'd2_broodfire' }, 'common'],
      ['skin_pouchpincher_3', 'minion_skin', { type: 'card', id: 'k_pouchpincher' }, 'common'],
      ['skin_cinderchef_2', 'minion_skin', { type: 'card', id: 'd2_cinderchef' }, 'common'],
      ['skin_hank_2', 'minion_skin', { type: 'card', id: 'dm_hank' }, 'common'],
      ['skin_knocked_4', 'minion_skin', { type: 'card', id: 'dm_knocked' }, 'common'],
      ['skin_pimm_4', 'minion_skin', { type: 'card', id: 'dw_pimm' }, 'common'],
      ['skin_spellsword_3', 'minion_skin', { type: 'card', id: 'n2_spellsword' }, 'common'],
      ['skin_striker_4', 'minion_skin', { type: 'card', id: 'dw3_striker' }, 'common'],
      ['skin_trex_3', 'minion_skin', { type: 'card', id: 'b2_trex' }, 'common'],
      ['skin_manasaber_3', 'minion_skin', { type: 'card', id: 'manasaber' }, 'common'],
      ['skin_brewer_3', 'minion_skin', { type: 'card', id: 'dw_brewer' }, 'rare'],
      ['skin_bullseye_2', 'minion_skin', { type: 'card', id: 'b2_bullseye' }, 'rare'],
      ['skin_butcher_2', 'minion_skin', { type: 'card', id: 'dm_butcher' }, 'rare'],
      ['skin_coinfire_3', 'minion_skin', { type: 'card', id: 'dw_coinfire' }, 'rare'],
      ['skin_echohorn_5', 'minion_skin', { type: 'card', id: 'b2_echohorn' }, 'rare'],
      ['skin_gasket_3', 'minion_skin', { type: 'card', id: 'dm_gasket' }, 'rare'],
      ['skin_gemheart_2', 'minion_skin', { type: 'card', id: 'k_gemheart' }, 'rare'],
      ['skin_chronicler_4', 'minion_skin', { type: 'card', id: 'd2_chronicler' }, 'rare'],
      ['skin_tunnelcharger_2', 'minion_skin', { type: 'card', id: 'k_tunnelcharger' }, 'rare'],
      ['skin_venom_2', 'minion_skin', { type: 'card', id: 'venom' }, 'rare'],
      ['skin_voicekeeper_2', 'minion_skin', { type: 'card', id: 'd2_voicekeeper' }, 'rare'],
      ['skin_bellringer_3', 'minion_skin', { type: 'card', id: 'n2_bellringer' }, 'rare'],
      ['skin_fatecarver_2', 'minion_skin', { type: 'card', id: 'n2_fatecarver' }, 'epic'],
      ['skin_felspikes_3', 'minion_skin', { type: 'card', id: 'dm_felspikes' }, 'epic'],
      ['skin_grevlin_3', 'minion_skin', { type: 'card', id: 'dm_grevlin' }, 'epic'],
      ['skin_grimoire_3', 'minion_skin', { type: 'card', id: 'd2_grimoire' }, 'epic'],
      ['skin_jenkins_3', 'minion_skin', { type: 'card', id: 'jenkins' }, 'epic'],
      ['skin_foreman_4', 'minion_skin', { type: 'card', id: 'dw_foreman' }, 'epic'],
      ['skin_mountainbond_4', 'minion_skin', { type: 'card', id: 'dw_mountainbond' }, 'epic'],
      ['skin_gemstorm_3', 'minion_skin', { type: 'card', id: 'k_gemstorm' }, 'epic'],
      ['skin_portsmith_2', 'minion_skin', { type: 'card', id: 'k_portsmith' }, 'epic'],
      ['skin_spots_3', 'minion_skin', { type: 'card', id: 'b2_spots' }, 'epic'],
      ['skin_blazingkeeper_4', 'minion_skin', { type: 'card', id: 'd2_blazingkeeper' }, 'epic'],
      ['skin_mammoth_2', 'minion_skin', { type: 'card', id: 'b2_mammoth' }, 'epic'],
      ['skin_alchemist_4', 'minion_skin', { type: 'card', id: 'k_alchemist' }, 'legendary'],
      ['skin_elderhorn_3', 'minion_skin', { type: 'card', id: 'b2_elderhorn' }, 'legendary'],
      ['skin_malphas_3', 'minion_skin', { type: 'card', id: 'dm_malphas' }, 'legendary'],
      ['skin_orivax_3', 'minion_skin', { type: 'card', id: 'd2_orivax' }, 'legendary'],
      ['skin_runemaster_1', 'minion_skin', { type: 'card', id: 'dw_runemaster' }, 'legendary'],
      // skins batch 24 (2026-11-27), the Crayon set: "i just provided the crayon set"
      ['skin_bigbrainbilly_3', 'minion_skin', { type: 'card', id: 'dw_bigbrainbilly' }, 'common'],
      ['skin_pouchpincher_4', 'minion_skin', { type: 'card', id: 'k_pouchpincher' }, 'common'],
      ['skin_packstrider_2', 'minion_skin', { type: 'card', id: 'b2_packstrider' }, 'common'],
      ['skin_chipwick_4', 'minion_skin', { type: 'card', id: 'k_chipwick' }, 'common'],
      ['skin_spellsword_4', 'minion_skin', { type: 'card', id: 'n2_spellsword' }, 'common'],
      ['skin_wolvie_2', 'minion_skin', { type: 'card', id: 'b2_wolvie' }, 'common'],
      ['skin_chosenfiend_3', 'minion_skin', { type: 'card', id: 'dm_chosenfiend' }, 'rare'],
      ['skin_brunni_5', 'minion_skin', { type: 'card', id: 'dw_brunni' }, 'rare'],
      ['skin_kobe_2', 'minion_skin', { type: 'card', id: 'k_kobe' }, 'rare'],
      ['skin_lastlight_5', 'minion_skin', { type: 'card', id: 'n2_lastlight' }, 'rare'],
      ['skin_beetle_3', 'minion_skin', { type: 'card', id: 'beetle' }, 'rare'],
      ['skin_transcendence_4', 'minion_skin', { type: 'card', id: 'd2_transcendence' }, 'rare'],
      ['skin_deepdelve_2', 'minion_skin', { type: 'card', id: 'k_deepdelve' }, 'epic'],
      ['skin_jumbo_2', 'minion_skin', { type: 'card', id: 'dm_jumbo' }, 'epic'],
      ['skin_warflame_3', 'minion_skin', { type: 'card', id: 'd2_warflame' }, 'epic'],
      ['skin_karwind_3', 'minion_skin', { type: 'card', id: 'karwind' }, 'epic'],
      ['skin_radrachel_2', 'minion_skin', { type: 'card', id: 'dm_radrachel' }, 'epic'],
      ['skin_orivax_4', 'minion_skin', { type: 'card', id: 'd2_orivax' }, 'legendary'],
      ['skin_runemaster_2', 'minion_skin', { type: 'card', id: 'dw_runemaster' }, 'legendary'],
      ['skin_zyff_2', 'minion_skin', { type: 'card', id: 'zyff' }, 'legendary'],
      // skins batch 25 (2026-11-27), the Encore set: "here is the art for the encore pack"
      ['skin_agent_2', 'minion_skin', { type: 'card', id: 'dm_agent' }, 'common'],
      ['skin_pouchpincher_5', 'minion_skin', { type: 'card', id: 'k_pouchpincher' }, 'common'],
      ['skin_embermouth_3', 'minion_skin', { type: 'card', id: 'd2_embermouth' }, 'common'],
      ['skin_geode_4', 'minion_skin', { type: 'card', id: 'k_geode' }, 'common'],
      ['skin_knocked_5', 'minion_skin', { type: 'card', id: 'dm_knocked' }, 'common'],
      ['skin_mirrorwing_3', 'minion_skin', { type: 'card', id: 'd2_mirrorwing' }, 'common'],
      ['skin_orin_3', 'minion_skin', { type: 'card', id: 'dw_orin' }, 'common'],
      ['skin_packstrider_3', 'minion_skin', { type: 'card', id: 'b2_packstrider' }, 'common'],
      ['skin_chipwick_5', 'minion_skin', { type: 'card', id: 'k_chipwick' }, 'common'],
      ['skin_spellsword_5', 'minion_skin', { type: 'card', id: 'n2_spellsword' }, 'common'],
      ['skin_striker_5', 'minion_skin', { type: 'card', id: 'dw3_striker' }, 'common'],
      ['skin_wolvie_3', 'minion_skin', { type: 'card', id: 'b2_wolvie' }, 'common'],
      ['skin_standardbearer_2', 'minion_skin', { type: 'card', id: 'n2_standardbearer' }, 'rare'],
      ['skin_beev_2', 'minion_skin', { type: 'card', id: 'b2_beev' }, 'rare'],
      ['skin_brakka_5', 'minion_skin', { type: 'card', id: 'dw_brakka' }, 'rare'],
      ['skin_chorus_4', 'minion_skin', { type: 'card', id: 'd2_chorus' }, 'rare'],
      ['skin_gemheart_3', 'minion_skin', { type: 'card', id: 'k_gemheart' }, 'rare'],
      ['skin_scalefeather_3', 'minion_skin', { type: 'card', id: 'd2_scalefeather' }, 'rare'],
      ['skin_raven_2', 'minion_skin', { type: 'card', id: 'b2_raven' }, 'rare'],
      ['skin_ropewrangler_4', 'minion_skin', { type: 'card', id: 'ropewrangler' }, 'rare'],
      ['skin_stormchaser_3', 'minion_skin', { type: 'card', id: 'k_stormchaser' }, 'rare'],
      ['skin_tormentor_3', 'minion_skin', { type: 'card', id: 'dm_tormentor' }, 'rare'],
      ['skin_wardkeeper_3', 'minion_skin', { type: 'card', id: 'dw_wardkeeper' }, 'rare'],
      ['skin_billings_2', 'minion_skin', { type: 'card', id: 'dw_billings' }, 'epic'],
      ['skin_blackbelt_5', 'minion_skin', { type: 'card', id: 'blackbelt' }, 'epic'],
      ['skin_deepdelve_3', 'minion_skin', { type: 'card', id: 'k_deepdelve' }, 'epic'],
      ['skin_drunkdaniel_2', 'minion_skin', { type: 'card', id: 'dw_drunkdaniel' }, 'epic'],
      ['skin_flamebeat_3', 'minion_skin', { type: 'card', id: 'd2_flamebeat' }, 'epic'],
      ['skin_warflame_4', 'minion_skin', { type: 'card', id: 'd2_warflame' }, 'epic'],
      ['skin_hawkus_2', 'minion_skin', { type: 'card', id: 'b2_hawkus' }, 'epic'],
      ['skin_joker_4', 'minion_skin', { type: 'card', id: 'joker' }, 'epic'],
      ['skin_kobabyboldies_4', 'minion_skin', { type: 'card', id: 'k_kobabyboldies' }, 'epic'],
      ['skin_solaris_2', 'minion_skin', { type: 'card', id: 'b2_solaris' }, 'epic'],
      ['skin_curator_4', 'minion_skin', { type: 'card', id: 'dm_curator' }, 'epic'],
      ['skin_todd_3', 'minion_skin', { type: 'card', id: 'dm_todd' }, 'epic'],
      ['skin_alchemist_5', 'minion_skin', { type: 'card', id: 'k_alchemist' }, 'legendary'],
      ['skin_elderhorn_4', 'minion_skin', { type: 'card', id: 'b2_elderhorn' }, 'legendary'],
      ['skin_malphas_4', 'minion_skin', { type: 'card', id: 'dm_malphas' }, 'legendary'],
      ['skin_orivax_5', 'minion_skin', { type: 'card', id: 'd2_orivax' }, 'legendary'],
      ['skin_uron_2', 'minion_skin', { type: 'card', id: 'uron' }, 'legendary'],
      // skins batch 26 (2026-11-27), the 8 Bit set: "and yes add all to the same pr"
      ['skin_agent_3', 'minion_skin', { type: 'card', id: 'dm_agent' }, 'common'],
      ['skin_bigbrainbilly_4', 'minion_skin', { type: 'card', id: 'dw_bigbrainbilly' }, 'common'],
      ['skin_pouchpincher_6', 'minion_skin', { type: 'card', id: 'k_pouchpincher' }, 'common'],
      ['skin_cinderchef_3', 'minion_skin', { type: 'card', id: 'd2_cinderchef' }, 'common'],
      ['skin_leech_2', 'minion_skin', { type: 'card', id: 'dm_leech' }, 'common'],
      ['skin_mirrorwing_4', 'minion_skin', { type: 'card', id: 'd2_mirrorwing' }, 'common'],
      ['skin_packstrider_4', 'minion_skin', { type: 'card', id: 'b2_packstrider' }, 'common'],
      ['skin_pimm_5', 'minion_skin', { type: 'card', id: 'dw_pimm' }, 'common'],
      ['skin_chipwick_6', 'minion_skin', { type: 'card', id: 'k_chipwick' }, 'common'],
      ['skin_deepvein_3', 'minion_skin', { type: 'card', id: 'k_deepvein' }, 'common'],
      ['skin_spellsword_6', 'minion_skin', { type: 'card', id: 'n2_spellsword' }, 'common'],
      ['skin_wolvie_4', 'minion_skin', { type: 'card', id: 'b2_wolvie' }, 'common'],
      ['skin_arenaheckler_3', 'minion_skin', { type: 'card', id: 'arenaheckler' }, 'rare'],
      ['skin_beardsley_2', 'minion_skin', { type: 'card', id: 'b2_beardsley' }, 'rare'],
      ['skin_blazer_2', 'minion_skin', { type: 'card', id: 'k_blazer' }, 'rare'],
      ['skin_brewer_4', 'minion_skin', { type: 'card', id: 'dw_brewer' }, 'rare'],
      ['skin_bullseye_3', 'minion_skin', { type: 'card', id: 'b2_bullseye' }, 'rare'],
      ['skin_butcher_3', 'minion_skin', { type: 'card', id: 'dm_butcher' }, 'rare'],
      ['skin_conductor_3', 'minion_skin', { type: 'card', id: 'n2_conductor' }, 'rare'],
      ['skin_flutterdrake_2', 'minion_skin', { type: 'card', id: 'd2_flutterdrake' }, 'rare'],
      ['skin_gangplank_4', 'minion_skin', { type: 'card', id: 'dw_gangplank' }, 'rare'],
      ['skin_gasket_4', 'minion_skin', { type: 'card', id: 'dm_gasket' }, 'rare'],
      ['skin_jeweler_2', 'minion_skin', { type: 'card', id: 'k3_jeweler' }, 'rare'],
      ['skin_chronicler_5', 'minion_skin', { type: 'card', id: 'd2_chronicler' }, 'rare'],
      ['skin_warflame_5', 'minion_skin', { type: 'card', id: 'd2_warflame' }, 'epic'],
      ['skin_deepdelve_4', 'minion_skin', { type: 'card', id: 'k_deepdelve' }, 'epic'],
      ['skin_chef_2', 'minion_skin', { type: 'card', id: 'dw_chef' }, 'epic'],
      ['skin_grim_2', 'minion_skin', { type: 'card', id: 'grim' }, 'epic'],
      ['skin_hydraskus_2', 'minion_skin', { type: 'card', id: 'dm_hydraskus' }, 'epic'],
      ['skin_karwind_4', 'minion_skin', { type: 'card', id: 'karwind' }, 'epic'],
      ['skin_edward_2', 'minion_skin', { type: 'card', id: 'dw_edward' }, 'epic'],
      ['skin_kobabyboldies_5', 'minion_skin', { type: 'card', id: 'k_kobabyboldies' }, 'epic'],
      ['skin_nimbus_5', 'minion_skin', { type: 'card', id: 'nimbus' }, 'epic'],
      ['skin_solaris_3', 'minion_skin', { type: 'card', id: 'b2_solaris' }, 'epic'],
      ['skin_alchemist_6', 'minion_skin', { type: 'card', id: 'k_alchemist' }, 'legendary'],
      ['skin_elderhorn_5', 'minion_skin', { type: 'card', id: 'b2_elderhorn' }, 'legendary'],
      ['skin_malphas_5', 'minion_skin', { type: 'card', id: 'dm_malphas' }, 'legendary'],
      ['skin_orivax_6', 'minion_skin', { type: 'card', id: 'd2_orivax' }, 'legendary'],
      ['skin_runemaster_3', 'minion_skin', { type: 'card', id: 'dw_runemaster' }, 'legendary'],
      ['skin_yazzus_6', 'minion_skin', { type: 'card', id: 'yazzus' }, 'legendary'],
      // skins batch 27 (2026-11-27), the Low Poly set: "and yes add all to the same pr"
      ['skin_broodfire_3', 'minion_skin', { type: 'card', id: 'd2_broodfire' }, 'common'],
      ['skin_buddy_5', 'minion_skin', { type: 'card', id: 'buddy' }, 'common'],
      ['skin_pouchpincher_7', 'minion_skin', { type: 'card', id: 'k_pouchpincher' }, 'common'],
      ['skin_embermouth_4', 'minion_skin', { type: 'card', id: 'd2_embermouth' }, 'common'],
      ['skin_knocked_6', 'minion_skin', { type: 'card', id: 'dm_knocked' }, 'common'],
      ['skin_chipwick_7', 'minion_skin', { type: 'card', id: 'k_chipwick' }, 'common'],
      ['skin_faultline_2', 'minion_skin', { type: 'card', id: 'k_faultline' }, 'common'],
      ['skin_kennel_3', 'minion_skin', { type: 'card', id: 'kennel' }, 'common'],
      ['skin_orin_4', 'minion_skin', { type: 'card', id: 'dw_orin' }, 'common'],
      ['skin_hank_3', 'minion_skin', { type: 'card', id: 'dm_hank' }, 'common'],
      ['skin_manasaber_4', 'minion_skin', { type: 'card', id: 'manasaber' }, 'common'],
      ['skin_ironlung_3', 'minion_skin', { type: 'card', id: 'dw_ironlung' }, 'common'],
      ['skin_beev_3', 'minion_skin', { type: 'card', id: 'b2_beev' }, 'rare'],
      ['skin_veinbreaker_2', 'minion_skin', { type: 'card', id: 'k_veinbreaker' }, 'rare'],
      ['skin_coinfire_4', 'minion_skin', { type: 'card', id: 'dw_coinfire' }, 'rare'],
      ['skin_hungerling_4', 'minion_skin', { type: 'card', id: 'dm_hungerling' }, 'rare'],
      ['skin_raven_3', 'minion_skin', { type: 'card', id: 'b2_raven' }, 'rare'],
      ['skin_stewardofspells_2', 'minion_skin', { type: 'card', id: 'stewardofspells' }, 'rare'],
      ['skin_tormentor_4', 'minion_skin', { type: 'card', id: 'dm_tormentor' }, 'rare'],
      ['skin_venom_3', 'minion_skin', { type: 'card', id: 'venom' }, 'rare'],
      ['skin_dorrin_3', 'minion_skin', { type: 'card', id: 'dw_dorrin' }, 'rare'],
      ['skin_chorus_5', 'minion_skin', { type: 'card', id: 'd2_chorus' }, 'rare'],
      ['skin_transcendence_5', 'minion_skin', { type: 'card', id: 'd2_transcendence' }, 'rare'],
      ['skin_tunnelcharger_3', 'minion_skin', { type: 'card', id: 'k_tunnelcharger' }, 'rare'],
      ['skin_billings_3', 'minion_skin', { type: 'card', id: 'dw_billings' }, 'epic'],
      ['skin_boulderdash_3', 'minion_skin', { type: 'card', id: 'k_boulderdash' }, 'epic'],
      ['skin_fatecarver_3', 'minion_skin', { type: 'card', id: 'n2_fatecarver' }, 'epic'],
      ['skin_radrachel_3', 'minion_skin', { type: 'card', id: 'dm_radrachel' }, 'epic'],
      ['skin_shrieker_3', 'minion_skin', { type: 'card', id: 'd2_shrieker' }, 'epic'],
      ['skin_spots_4', 'minion_skin', { type: 'card', id: 'b2_spots' }, 'epic'],
      ['skin_tort_2', 'minion_skin', { type: 'card', id: 'b2_tort' }, 'epic'],
      ['skin_mountainbond_5', 'minion_skin', { type: 'card', id: 'dw_mountainbond' }, 'epic'],
      ['skin_gemstorm_4', 'minion_skin', { type: 'card', id: 'k_gemstorm' }, 'epic'],
      ['skin_curator_5', 'minion_skin', { type: 'card', id: 'dm_curator' }, 'epic'],
      ['skin_alchemist_7', 'minion_skin', { type: 'card', id: 'k_alchemist' }, 'legendary'],
      ['skin_elderhorn_6', 'minion_skin', { type: 'card', id: 'b2_elderhorn' }, 'legendary'],
      ['skin_malphas_6', 'minion_skin', { type: 'card', id: 'dm_malphas' }, 'legendary'],
      ['skin_salvatore_2', 'minion_skin', { type: 'card', id: 'salvatore' }, 'legendary'],
      ['skin_orivax_7', 'minion_skin', { type: 'card', id: 'd2_orivax' }, 'legendary'],
      ['skin_runemaster_4', 'minion_skin', { type: 'card', id: 'dw_runemaster' }, 'legendary'],
      // skins batch 28 (2026-11-27), the Sports set: "here is the sports pack skins"
      ['skin_deepvein_4', 'minion_skin', { type: 'card', id: 'k_deepvein' }, 'common'],
      ['skin_striker_6', 'minion_skin', { type: 'card', id: 'dw3_striker' }, 'common'],
      ['skin_leech_3', 'minion_skin', { type: 'card', id: 'dm_leech' }, 'common'],
      ['skin_orin_5', 'minion_skin', { type: 'card', id: 'dw_orin' }, 'common'],
      ['skin_manasaber_5', 'minion_skin', { type: 'card', id: 'manasaber' }, 'common'],
      ['skin_pouchpincher_8', 'minion_skin', { type: 'card', id: 'k_pouchpincher' }, 'common'],
      ['skin_mirrorwing_5', 'minion_skin', { type: 'card', id: 'd2_mirrorwing' }, 'common'],
      ['skin_agent_4', 'minion_skin', { type: 'card', id: 'dm_agent' }, 'common'],
      ['skin_embermouth_5', 'minion_skin', { type: 'card', id: 'd2_embermouth' }, 'common'],
      ['skin_bladethrower_3', 'minion_skin', { type: 'card', id: 'dw_bladethrower' }, 'rare'],
      ['skin_grobbus_5', 'minion_skin', { type: 'card', id: 'dm_grobbus' }, 'rare'],
      ['skin_riverdrake_2', 'minion_skin', { type: 'card', id: 'd2_riverdrake' }, 'rare'],
      ['skin_blazer_3', 'minion_skin', { type: 'card', id: 'k_blazer' }, 'rare'],
      ['skin_jeweler_3', 'minion_skin', { type: 'card', id: 'k3_jeweler' }, 'rare'],
      ['skin_standardbearer_3', 'minion_skin', { type: 'card', id: 'n2_standardbearer' }, 'rare'],
      ['skin_armadiyo_2', 'minion_skin', { type: 'card', id: 'b2_armadiyo' }, 'rare'],
      ['skin_brood_4', 'minion_skin', { type: 'card', id: 'brood' }, 'rare'],
      ['skin_seaurchin_4', 'minion_skin', { type: 'card', id: 'seaurchin' }, 'rare'],
      ['skin_gemstorm_5', 'minion_skin', { type: 'card', id: 'k_gemstorm' }, 'epic'],
      ['skin_jumbo_3', 'minion_skin', { type: 'card', id: 'dm_jumbo' }, 'epic'],
      ['skin_joker_5', 'minion_skin', { type: 'card', id: 'joker' }, 'epic'],
      ['skin_nimbus_6', 'minion_skin', { type: 'card', id: 'nimbus' }, 'epic'],
      ['skin_mammoth_3', 'minion_skin', { type: 'card', id: 'b2_mammoth' }, 'epic'],
      ['skin_grimoire_4', 'minion_skin', { type: 'card', id: 'd2_grimoire' }, 'epic'],
      ['skin_spots_5', 'minion_skin', { type: 'card', id: 'b2_spots' }, 'epic'],
      ['skin_edward_3', 'minion_skin', { type: 'card', id: 'dw_edward' }, 'epic'],
      ['skin_alchemist_8', 'minion_skin', { type: 'card', id: 'k_alchemist' }, 'legendary'],
      ['skin_salvatore_3', 'minion_skin', { type: 'card', id: 'salvatore' }, 'legendary'],
      ['skin_runemaster_5', 'minion_skin', { type: 'card', id: 'dw_runemaster' }, 'legendary'],
      ['skin_orivax_8', 'minion_skin', { type: 'card', id: 'd2_orivax' }, 'legendary'],
      // skins batch 29 (2026-11-27), the Stained Glass set: "here is tehe Stained Glass minions for the stained glass pack"
      ['skin_broodfire_4', 'minion_skin', { type: 'card', id: 'd2_broodfire' }, 'common'],
      ['skin_buddy_6', 'minion_skin', { type: 'card', id: 'buddy' }, 'common'],
      ['skin_pouchpincher_9', 'minion_skin', { type: 'card', id: 'k_pouchpincher' }, 'common'],
      ['skin_cinderchef_4', 'minion_skin', { type: 'card', id: 'd2_cinderchef' }, 'common'],
      ['skin_kennel_4', 'minion_skin', { type: 'card', id: 'kennel' }, 'common'],
      ['skin_impoverseer_4', 'minion_skin', { type: 'card', id: 'impoverseer' }, 'common'],
      ['skin_packstrider_5', 'minion_skin', { type: 'card', id: 'b2_packstrider' }, 'common'],
      ['skin_pimm_6', 'minion_skin', { type: 'card', id: 'dw_pimm' }, 'common'],
      ['skin_deepvein_5', 'minion_skin', { type: 'card', id: 'k_deepvein' }, 'common'],
      ['skin_beggy_5', 'minion_skin', { type: 'card', id: 'k_beggy' }, 'common'],
      ['skin_bigbrainbilly_5', 'minion_skin', { type: 'card', id: 'dw_bigbrainbilly' }, 'common'],
      ['skin_leech_4', 'minion_skin', { type: 'card', id: 'dm_leech' }, 'common'],
      ['skin_armadiyo_3', 'minion_skin', { type: 'card', id: 'b2_armadiyo' }, 'rare'],
      ['skin_assembler_2', 'minion_skin', { type: 'card', id: 'k_assembler' }, 'rare'],
      ['skin_gourmand_4', 'minion_skin', { type: 'card', id: 'dm_gourmand' }, 'rare'],
      ['skin_conductor_4', 'minion_skin', { type: 'card', id: 'n2_conductor' }, 'rare'],
      ['skin_scalechanter_5', 'minion_skin', { type: 'card', id: 'd2_scalechanter' }, 'rare'],
      ['skin_gangplank_5', 'minion_skin', { type: 'card', id: 'dw_gangplank' }, 'rare'],
      ['skin_grobbus_6', 'minion_skin', { type: 'card', id: 'dm_grobbus' }, 'rare'],
      ['skin_roomworks_3', 'minion_skin', { type: 'card', id: 'd2_roomworks' }, 'rare'],
      ['skin_seaurchin_5', 'minion_skin', { type: 'card', id: 'seaurchin' }, 'rare'],
      ['skin_sharpshooter_3', 'minion_skin', { type: 'card', id: 'dw_sharpshooter' }, 'rare'],
      ['skin_stormchaser_4', 'minion_skin', { type: 'card', id: 'k_stormchaser' }, 'rare'],
      ['skin_tauntbreaker_3', 'minion_skin', { type: 'card', id: 'tauntbreaker' }, 'rare'],
      ['skin_warflame_6', 'minion_skin', { type: 'card', id: 'd2_warflame' }, 'epic'],
      ['skin_crownvein_3', 'minion_skin', { type: 'card', id: 'k_crownvein' }, 'epic'],
      ['skin_felspikes_4', 'minion_skin', { type: 'card', id: 'dm_felspikes' }, 'epic'],
      ['skin_hydraskus_3', 'minion_skin', { type: 'card', id: 'dm_hydraskus' }, 'epic'],
      ['skin_jenkins_4', 'minion_skin', { type: 'card', id: 'jenkins' }, 'epic'],
      ['skin_foreman_5', 'minion_skin', { type: 'card', id: 'dw_foreman' }, 'epic'],
      ['skin_sunmane_2', 'minion_skin', { type: 'card', id: 'b2_sunmane' }, 'epic'],
      ['skin_tapkeeper_4', 'minion_skin', { type: 'card', id: 'dw_tapkeeper' }, 'epic'],
      ['skin_florida_3', 'minion_skin', { type: 'card', id: 'b2_florida' }, 'epic'],
      ['skin_blazingkeeper_5', 'minion_skin', { type: 'card', id: 'd2_blazingkeeper' }, 'epic'],
      ['skin_deepdelve_5', 'minion_skin', { type: 'card', id: 'k_deepdelve' }, 'epic'],
      ['skin_alchemist_9', 'minion_skin', { type: 'card', id: 'k_alchemist' }, 'legendary'],
      ['skin_elderhorn_7', 'minion_skin', { type: 'card', id: 'b2_elderhorn' }, 'legendary'],
      ['skin_runemaster_6', 'minion_skin', { type: 'card', id: 'dw_runemaster' }, 'legendary'],
      ['skin_orivax_9', 'minion_skin', { type: 'card', id: 'd2_orivax' }, 'legendary'],
      ['skin_zyff_3', 'minion_skin', { type: 'card', id: 'zyff' }, 'legendary'],
      // skins batch 30 (2026-11-27), the Sci-Fi set: "here are the scifi skins pack"
      ['skin_beggy_6', 'minion_skin', { type: 'card', id: 'k_beggy' }, 'common'],
      ['skin_buddy_7', 'minion_skin', { type: 'card', id: 'buddy' }, 'common'],
      ['skin_pouchpincher_10', 'minion_skin', { type: 'card', id: 'k_pouchpincher' }, 'common'],
      ['skin_embermouth_6', 'minion_skin', { type: 'card', id: 'd2_embermouth' }, 'common'],
      ['skin_hank_4', 'minion_skin', { type: 'card', id: 'dm_hank' }, 'common'],
      ['skin_leech_5', 'minion_skin', { type: 'card', id: 'dm_leech' }, 'common'],
      ['skin_mirrorwing_6', 'minion_skin', { type: 'card', id: 'd2_mirrorwing' }, 'common'],
      ['skin_pimm_7', 'minion_skin', { type: 'card', id: 'dw_pimm' }, 'common'],
      ['skin_faultline_3', 'minion_skin', { type: 'card', id: 'k_faultline' }, 'common'],
      ['skin_trex_4', 'minion_skin', { type: 'card', id: 'b2_trex' }, 'common'],
      ['skin_manasaber_6', 'minion_skin', { type: 'card', id: 'manasaber' }, 'common'],
      ['skin_ironlung_4', 'minion_skin', { type: 'card', id: 'dw_ironlung' }, 'common'],
      ['skin_arenaheckler_4', 'minion_skin', { type: 'card', id: 'arenaheckler' }, 'rare'],
      ['skin_armadiyo_4', 'minion_skin', { type: 'card', id: 'b2_armadiyo' }, 'rare'],
      ['skin_assembler_3', 'minion_skin', { type: 'card', id: 'k_assembler' }, 'rare'],
      ['skin_dorrin_4', 'minion_skin', { type: 'card', id: 'dw_dorrin' }, 'rare'],
      ['skin_beardsley_3', 'minion_skin', { type: 'card', id: 'b2_beardsley' }, 'rare'],
      ['skin_coinfire_5', 'minion_skin', { type: 'card', id: 'dw_coinfire' }, 'rare'],
      ['skin_conductor_5', 'minion_skin', { type: 'card', id: 'n2_conductor' }, 'rare'],
      ['skin_hungerling_5', 'minion_skin', { type: 'card', id: 'dm_hungerling' }, 'rare'],
      ['skin_scalechanter_6', 'minion_skin', { type: 'card', id: 'd2_scalechanter' }, 'rare'],
      ['skin_flutterdrake_3', 'minion_skin', { type: 'card', id: 'd2_flutterdrake' }, 'rare'],
      ['skin_tunnelcharger_4', 'minion_skin', { type: 'card', id: 'k_tunnelcharger' }, 'rare'],
      ['skin_anvilshade_3', 'minion_skin', { type: 'card', id: 'dw_anvilshade' }, 'epic'],
      ['skin_felspikes_5', 'minion_skin', { type: 'card', id: 'dm_felspikes' }, 'epic'],
      ['skin_warflame_7', 'minion_skin', { type: 'card', id: 'd2_warflame' }, 'epic'],
      ['skin_grevlin_4', 'minion_skin', { type: 'card', id: 'dm_grevlin' }, 'epic'],
      ['skin_joker_6', 'minion_skin', { type: 'card', id: 'joker' }, 'epic'],
      ['skin_paragon_2', 'minion_skin', { type: 'card', id: 'n2_paragon' }, 'epic'],
      ['skin_gemstorm_6', 'minion_skin', { type: 'card', id: 'k_gemstorm' }, 'epic'],
      ['skin_portsmith_3', 'minion_skin', { type: 'card', id: 'k_portsmith' }, 'epic'],
      ['skin_shrieker_4', 'minion_skin', { type: 'card', id: 'd2_shrieker' }, 'epic'],
      ['skin_solaris_4', 'minion_skin', { type: 'card', id: 'b2_solaris' }, 'epic'],
      ['skin_thane_4', 'minion_skin', { type: 'card', id: 'dw_thane' }, 'epic'],
      ['skin_tort_3', 'minion_skin', { type: 'card', id: 'b2_tort' }, 'epic'],
      ['skin_alchemist_10', 'minion_skin', { type: 'card', id: 'k_alchemist' }, 'legendary'],
      ['skin_elderhorn_8', 'minion_skin', { type: 'card', id: 'b2_elderhorn' }, 'legendary'],
      ['skin_malphas_7', 'minion_skin', { type: 'card', id: 'dm_malphas' }, 'legendary'],
      ['skin_orivax_10', 'minion_skin', { type: 'card', id: 'd2_orivax' }, 'legendary'],
      ['skin_uron_3', 'minion_skin', { type: 'card', id: 'uron' }, 'legendary'],
      // skins batch 31 (2026-12-06), the Watercolor set: "here are the 30 units to add to the watercolor set"
      ['skin_reflektion_1', 'minion_skin', { type: 'card', id: 'k_reflektion' }, 'common'],
      ['skin_voicekeeper_3', 'minion_skin', { type: 'card', id: 'd2_voicekeeper' }, 'common'],
      ['skin_beetle_4', 'minion_skin', { type: 'card', id: 'beetle' }, 'common'],
      ['skin_beev_4', 'minion_skin', { type: 'card', id: 'b2_beev' }, 'common'],
      ['skin_bullseye_4', 'minion_skin', { type: 'card', id: 'b2_bullseye' }, 'common'],
      ['skin_humphry_2', 'minion_skin', { type: 'card', id: 'd2_humphry' }, 'common'],
      ['skin_splitpick_1', 'minion_skin', { type: 'card', id: 'k3_splitpick' }, 'common'],
      ['skin_faultline_4', 'minion_skin', { type: 'card', id: 'k_faultline' }, 'common'],
      ['skin_aleus_1', 'minion_skin', { type: 'card', id: 'dw_aleus' }, 'rare'],
      ['skin_blazer_4', 'minion_skin', { type: 'card', id: 'k_blazer' }, 'rare'],
      ['skin_derenor_1', 'minion_skin', { type: 'card', id: 'b2_derenor' }, 'rare'],
      ['skin_e3frank_1', 'minion_skin', { type: 'card', id: 'e3_frank' }, 'rare'],
      ['skin_grim_3', 'minion_skin', { type: 'card', id: 'grim' }, 'rare'],
      ['skin_velvet_2', 'minion_skin', { type: 'card', id: 'dm_velvet' }, 'rare'],
      ['skin_n3indy_1', 'minion_skin', { type: 'card', id: 'n3_indy' }, 'rare'],
      ['skin_stewardofspells_3', 'minion_skin', { type: 'card', id: 'stewardofspells' }, 'rare'],
      ['skin_spellkeeper_2', 'minion_skin', { type: 'card', id: 'd2_spellkeeper' }, 'rare'],
      ['skin_roarcollector_2', 'minion_skin', { type: 'card', id: 'd2_roarcollector' }, 'epic'],
      ['skin_butcher_4', 'minion_skin', { type: 'card', id: 'dm_butcher' }, 'epic'],
      ['skin_chef_3', 'minion_skin', { type: 'card', id: 'dw_chef' }, 'epic'],
      ['skin_candleconduit_1', 'minion_skin', { type: 'card', id: 'k_candleconduit' }, 'epic'],
      ['skin_veinbreaker_3', 'minion_skin', { type: 'card', id: 'k_veinbreaker' }, 'epic'],
      ['skin_drunkdaniel_3', 'minion_skin', { type: 'card', id: 'dw_drunkdaniel' }, 'epic'],
      ['skin_defender_1', 'minion_skin', { type: 'card', id: 'n3_defender' }, 'epic'],
      ['skin_hawkus_3', 'minion_skin', { type: 'card', id: 'b2_hawkus' }, 'epic'],
      ['skin_kobe_3', 'minion_skin', { type: 'card', id: 'k_kobe' }, 'epic'],
      ['skin_paragon_3', 'minion_skin', { type: 'card', id: 'n2_paragon' }, 'legendary'],
      ['skin_riverdrake_3', 'minion_skin', { type: 'card', id: 'd2_riverdrake' }, 'legendary'],
      ['skin_shepherd_3', 'minion_skin', { type: 'card', id: 'dm_shepherd' }, 'legendary'],
      ['skin_sunmane_3', 'minion_skin', { type: 'card', id: 'b2_sunmane' }, 'legendary'],
      // skins batch 32 (2026-12-07), the Chibi set: "here are the 40 skins"
      ['skin_aleus_2', 'minion_skin', { type: 'card', id: 'dw_aleus' }, 'common'],
      ['skin_felspikes_6', 'minion_skin', { type: 'card', id: 'dm_felspikes' }, 'common'],
      ['skin_grim_4', 'minion_skin', { type: 'card', id: 'grim' }, 'common'],
      ['skin_lastlight_6', 'minion_skin', { type: 'card', id: 'n2_lastlight' }, 'common'],
      ['skin_scalefeather_4', 'minion_skin', { type: 'card', id: 'd2_scalefeather' }, 'common'],
      ['skin_impoverseer_5', 'minion_skin', { type: 'card', id: 'impoverseer' }, 'common'],
      ['skin_reflektion_2', 'minion_skin', { type: 'card', id: 'k_reflektion' }, 'common'],
      ['skin_salvatore_4', 'minion_skin', { type: 'card', id: 'salvatore' }, 'common'],
      ['skin_billings_4', 'minion_skin', { type: 'card', id: 'dw_billings' }, 'rare'],
      ['skin_conductor_6', 'minion_skin', { type: 'card', id: 'n2_conductor' }, 'rare'],
      ['skin_fatecarver_4', 'minion_skin', { type: 'card', id: 'n2_fatecarver' }, 'rare'],
      ['skin_deepvein_6', 'minion_skin', { type: 'card', id: 'k_deepvein' }, 'rare'],
      ['skin_chronicler_6', 'minion_skin', { type: 'card', id: 'd2_chronicler' }, 'rare'],
      ['skin_tormentor_5', 'minion_skin', { type: 'card', id: 'dm_tormentor' }, 'rare'],
      ['skin_agent_5', 'minion_skin', { type: 'card', id: 'dm_agent' }, 'epic'],
      ['skin_bigbrainbilly_6', 'minion_skin', { type: 'card', id: 'dw_bigbrainbilly' }, 'epic'],
      ['skin_gasket_5', 'minion_skin', { type: 'card', id: 'dm_gasket' }, 'epic'],
      ['skin_stewardofspells_4', 'minion_skin', { type: 'card', id: 'stewardofspells' }, 'epic'],
      ['skin_assembler_4', 'minion_skin', { type: 'card', id: 'k_assembler' }, 'legendary'],
      ['skin_warflame_8', 'minion_skin', { type: 'card', id: 'd2_warflame' }, 'legendary'],
      ['skin_cassen_1', 'hero_skin', { type: 'hero', id: 'cassen' }, 'common'],
      ['skin_rayse_3', 'hero_skin', { type: 'hero', id: 'rayse' }, 'common'],
      ['skin_rossler_1', 'hero_skin', { type: 'hero', id: 'rossler' }, 'common'],
      ['skin_brackus_3', 'hero_skin', { type: 'hero', id: 'brackus' }, 'rare'],
      ['skin_flash_1', 'hero_skin', { type: 'hero', id: 'flash' }, 'rare'],
      ['skin_flint_1', 'hero_skin', { type: 'hero', id: 'flint' }, 'rare'],
      ['skin_gorun_1', 'hero_skin', { type: 'hero', id: 'gorun' }, 'rare'],
      ['skin_hermithank_2', 'hero_skin', { type: 'hero', id: 'hermithank' }, 'rare'],
      ['skin_xerox_1', 'hero_skin', { type: 'hero', id: 'xerox' }, 'rare'],
      ['skin_albus_2', 'hero_skin', { type: 'hero', id: 'albus' }, 'epic'],
      ['skin_discodan_1', 'hero_skin', { type: 'hero', id: 'discodan' }, 'epic'],
      ['skin_gambler_1', 'hero_skin', { type: 'hero', id: 'gambler' }, 'epic'],
      ['skin_gorr_1', 'hero_skin', { type: 'hero', id: 'gorr' }, 'epic'],
      ['skin_merrin_3', 'hero_skin', { type: 'hero', id: 'merrin' }, 'epic'],
      ['skin_baggerben_1', 'hero_skin', { type: 'hero', id: 'baggerben' }, 'epic'],
      ['skin_soren_3', 'hero_skin', { type: 'hero', id: 'soren' }, 'epic'],
      ['skin_warden_2', 'hero_skin', { type: 'hero', id: 'warden' }, 'epic'],
      ['skin_frank_4', 'hero_skin', { type: 'hero', id: 'frank' }, 'legendary'],
      ['skin_membrance_2', 'hero_skin', { type: 'hero', id: 'membrance' }, 'legendary'],
      ['skin_risen_3', 'hero_skin', { type: 'hero', id: 'risen' }, 'legendary'],
      // skins batch 33 (2026-12-07), Chibi minions batch 2: "add these to the chibi pack"
      ['skin_arenaheckler_5', 'minion_skin', { type: 'card', id: 'arenaheckler' }, 'common'],
      ['skin_beardsley_4', 'minion_skin', { type: 'card', id: 'b2_beardsley' }, 'common'],
      ['skin_bullseye_5', 'minion_skin', { type: 'card', id: 'b2_bullseye' }, 'common'],
      ['skin_veinbreaker_4', 'minion_skin', { type: 'card', id: 'k_veinbreaker' }, 'common'],
      ['skin_cinderchef_5', 'minion_skin', { type: 'card', id: 'd2_cinderchef' }, 'common'],
      ['skin_portsmith_4', 'minion_skin', { type: 'card', id: 'k_portsmith' }, 'common'],
      ['skin_sharpshooter_4', 'minion_skin', { type: 'card', id: 'dw_sharpshooter' }, 'common'],
      ['skin_trex_5', 'minion_skin', { type: 'card', id: 'b2_trex' }, 'common'],
      ['skin_broodfire_5', 'minion_skin', { type: 'card', id: 'd2_broodfire' }, 'rare'],
      ['skin_butcher_5', 'minion_skin', { type: 'card', id: 'dm_butcher' }, 'rare'],
      ['skin_jumbo_4', 'minion_skin', { type: 'card', id: 'dm_jumbo' }, 'rare'],
      ['skin_nimbus_7', 'minion_skin', { type: 'card', id: 'nimbus' }, 'rare'],
      ['skin_stormchaser_5', 'minion_skin', { type: 'card', id: 'k_stormchaser' }, 'rare'],
      ['skin_tunnelcharger_5', 'minion_skin', { type: 'card', id: 'k_tunnelcharger' }, 'rare'],
      ['skin_echohorn_6', 'minion_skin', { type: 'card', id: 'b2_echohorn' }, 'epic'],
      ['skin_geode_5', 'minion_skin', { type: 'card', id: 'k_geode' }, 'epic'],
      ['skin_orivax_11', 'minion_skin', { type: 'card', id: 'd2_orivax' }, 'epic'],
      ['skin_tauntbreaker_4', 'minion_skin', { type: 'card', id: 'tauntbreaker' }, 'epic'],
      ['skin_hydraskus_4', 'minion_skin', { type: 'card', id: 'dm_hydraskus' }, 'legendary'],
      ['skin_karwind_5', 'minion_skin', { type: 'card', id: 'karwind' }, 'legendary'],
      // skins batch 34 (2026-12-07): hero skins for the Crayon, Low Poly, 8 Bit, Sketchbook and Stained Glass packs
      ['skin_kindness_1', 'hero_skin', { type: 'hero', id: 'kindness' }, 'legendary'],
      ['skin_midas_6', 'hero_skin', { type: 'hero', id: 'midas' }, 'legendary'],
      ['skin_rayse_4', 'hero_skin', { type: 'hero', id: 'rayse' }, 'legendary'],
      ['skin_albus_3', 'hero_skin', { type: 'hero', id: 'albus' }, 'epic'],
      ['skin_darah_3', 'hero_skin', { type: 'hero', id: 'darah' }, 'epic'],
      ['skin_gorr_2', 'hero_skin', { type: 'hero', id: 'gorr' }, 'epic'],
      ['skin_gorun_2', 'hero_skin', { type: 'hero', id: 'gorun' }, 'epic'],
      ['skin_juggler_1', 'hero_skin', { type: 'hero', id: 'juggler' }, 'epic'],
      ['skin_merrin_4', 'hero_skin', { type: 'hero', id: 'merrin' }, 'epic'],
      ['skin_priestess_4', 'hero_skin', { type: 'hero', id: 'priestess' }, 'epic'],
      ['skin_underdweller_1', 'hero_skin', { type: 'hero', id: 'underdweller' }, 'epic'],
      ['skin_cindy_1', 'hero_skin', { type: 'hero', id: 'cindy' }, 'rare'],
      ['skin_gambler_2', 'hero_skin', { type: 'hero', id: 'gambler' }, 'rare'],
      ['skin_indy_2', 'hero_skin', { type: 'hero', id: 'indy' }, 'rare'],
      ['skin_magician_1', 'hero_skin', { type: 'hero', id: 'magician' }, 'rare'],
      ['skin_mimic_1', 'hero_skin', { type: 'hero', id: 'mimic' }, 'rare'],
      ['skin_hermithank_3', 'hero_skin', { type: 'hero', id: 'hermithank' }, 'rare'],
      ['skin_cassen_2', 'hero_skin', { type: 'hero', id: 'cassen' }, 'common'],
      ['skin_flash_2', 'hero_skin', { type: 'hero', id: 'flash' }, 'common'],
      ['skin_xerox_2', 'hero_skin', { type: 'hero', id: 'xerox' }, 'common'],
      ['skin_discodan_2', 'hero_skin', { type: 'hero', id: 'discodan' }, 'legendary'],
      ['skin_repete_1', 'hero_skin', { type: 'hero', id: 'repete' }, 'legendary'],
      ['skin_soren_4', 'hero_skin', { type: 'hero', id: 'soren' }, 'legendary'],
      ['skin_darah_4', 'hero_skin', { type: 'hero', id: 'darah' }, 'epic'],
      ['skin_drakko_1', 'hero_skin', { type: 'hero', id: 'drakko' }, 'epic'],
      ['skin_vale_1', 'hero_skin', { type: 'hero', id: 'vale' }, 'epic'],
      ['skin_gambler_3', 'hero_skin', { type: 'hero', id: 'gambler' }, 'epic'],
      ['skin_gildmaster_1', 'hero_skin', { type: 'hero', id: 'gildmaster' }, 'epic'],
      ['skin_juggler_2', 'hero_skin', { type: 'hero', id: 'juggler' }, 'epic'],
      ['skin_priestess_5', 'hero_skin', { type: 'hero', id: 'priestess' }, 'epic'],
      ['skin_warden_3', 'hero_skin', { type: 'hero', id: 'warden' }, 'epic'],
      ['skin_emeraldwarden_2', 'hero_skin', { type: 'hero', id: 'emeraldwarden' }, 'rare'],
      ['skin_flash_3', 'hero_skin', { type: 'hero', id: 'flash' }, 'rare'],
      ['skin_midas_7', 'hero_skin', { type: 'hero', id: 'midas' }, 'rare'],
      ['skin_pete_1', 'hero_skin', { type: 'hero', id: 'pete' }, 'rare'],
      ['skin_baggerben_2', 'hero_skin', { type: 'hero', id: 'baggerben' }, 'rare'],
      ['skin_xerox_3', 'hero_skin', { type: 'hero', id: 'xerox' }, 'rare'],
      ['skin_indy_3', 'hero_skin', { type: 'hero', id: 'indy' }, 'common'],
      ['skin_robin_4', 'hero_skin', { type: 'hero', id: 'robin' }, 'common'],
      ['skin_hermithank_4', 'hero_skin', { type: 'hero', id: 'hermithank' }, 'common'],
      ['skin_risen_4', 'hero_skin', { type: 'hero', id: 'risen' }, 'legendary'],
      ['skin_membrance_3', 'hero_skin', { type: 'hero', id: 'membrance' }, 'legendary'],
      ['skin_cia_3', 'hero_skin', { type: 'hero', id: 'cia' }, 'legendary'],
      ['skin_cindara_1', 'hero_skin', { type: 'hero', id: 'cindara' }, 'epic'],
      ['skin_bram_2', 'hero_skin', { type: 'hero', id: 'bram' }, 'epic'],
      ['skin_discodan_3', 'hero_skin', { type: 'hero', id: 'discodan' }, 'epic'],
      ['skin_emeraldwarden_3', 'hero_skin', { type: 'hero', id: 'emeraldwarden' }, 'epic'],
      ['skin_gildmaster_2', 'hero_skin', { type: 'hero', id: 'gildmaster' }, 'epic'],
      ['skin_hunch_2', 'hero_skin', { type: 'hero', id: 'hunch' }, 'epic'],
      ['skin_keshi_3', 'hero_skin', { type: 'hero', id: 'keshi' }, 'epic'],
      ['skin_warden_4', 'hero_skin', { type: 'hero', id: 'warden' }, 'epic'],
      ['skin_vale_2', 'hero_skin', { type: 'hero', id: 'vale' }, 'rare'],
      ['skin_flint_2', 'hero_skin', { type: 'hero', id: 'flint' }, 'rare'],
      ['skin_frank_5', 'hero_skin', { type: 'hero', id: 'frank' }, 'rare'],
      ['skin_nadja_3', 'hero_skin', { type: 'hero', id: 'nadja' }, 'rare'],
      ['skin_quillen_2', 'hero_skin', { type: 'hero', id: 'quillen' }, 'rare'],
      ['skin_rossler_2', 'hero_skin', { type: 'hero', id: 'rossler' }, 'rare'],
      ['skin_pete_2', 'hero_skin', { type: 'hero', id: 'pete' }, 'common'],
      ['skin_baggerben_3', 'hero_skin', { type: 'hero', id: 'baggerben' }, 'common'],
      ['skin_robin_5', 'hero_skin', { type: 'hero', id: 'robin' }, 'common'],
      ['skin_kindness_2', 'hero_skin', { type: 'hero', id: 'kindness' }, 'legendary'],
      ['skin_gildmaster_3', 'hero_skin', { type: 'hero', id: 'gildmaster' }, 'legendary'],
      ['skin_priestess_6', 'hero_skin', { type: 'hero', id: 'priestess' }, 'legendary'],
      ['skin_brackus_4', 'hero_skin', { type: 'hero', id: 'brackus' }, 'epic'],
      ['skin_drakko_2', 'hero_skin', { type: 'hero', id: 'drakko' }, 'epic'],
      ['skin_flint_3', 'hero_skin', { type: 'hero', id: 'flint' }, 'epic'],
      ['skin_gorr_3', 'hero_skin', { type: 'hero', id: 'gorr' }, 'epic'],
      ['skin_hunch_3', 'hero_skin', { type: 'hero', id: 'hunch' }, 'epic'],
      ['skin_merrin_5', 'hero_skin', { type: 'hero', id: 'merrin' }, 'epic'],
      ['skin_mimic_2', 'hero_skin', { type: 'hero', id: 'mimic' }, 'epic'],
      ['skin_underdweller_2', 'hero_skin', { type: 'hero', id: 'underdweller' }, 'epic'],
      ['skin_darah_5', 'hero_skin', { type: 'hero', id: 'darah' }, 'rare'],
      ['skin_vale_3', 'hero_skin', { type: 'hero', id: 'vale' }, 'rare'],
      ['skin_gambler_4', 'hero_skin', { type: 'hero', id: 'gambler' }, 'rare'],
      ['skin_gorun_3', 'hero_skin', { type: 'hero', id: 'gorun' }, 'rare'],
      ['skin_nadja_4', 'hero_skin', { type: 'hero', id: 'nadja' }, 'rare'],
      ['skin_rayse_5', 'hero_skin', { type: 'hero', id: 'rayse' }, 'rare'],
      ['skin_indy_4', 'hero_skin', { type: 'hero', id: 'indy' }, 'common'],
      ['skin_hermithank_5', 'hero_skin', { type: 'hero', id: 'hermithank' }, 'common'],
      ['skin_xerox_4', 'hero_skin', { type: 'hero', id: 'xerox' }, 'common'],
      ['skin_gildmaster_4', 'hero_skin', { type: 'hero', id: 'gildmaster' }, 'legendary'],
      ['skin_midas_8', 'hero_skin', { type: 'hero', id: 'midas' }, 'legendary'],
      ['skin_risen_5', 'hero_skin', { type: 'hero', id: 'risen' }, 'legendary'],
      ['skin_albus_4', 'hero_skin', { type: 'hero', id: 'albus' }, 'epic'],
      ['skin_cindara_2', 'hero_skin', { type: 'hero', id: 'cindara' }, 'epic'],
      ['skin_darah_6', 'hero_skin', { type: 'hero', id: 'darah' }, 'epic'],
      ['skin_discodan_4', 'hero_skin', { type: 'hero', id: 'discodan' }, 'epic'],
      ['skin_kindness_3', 'hero_skin', { type: 'hero', id: 'kindness' }, 'epic'],
      ['skin_merrin_6', 'hero_skin', { type: 'hero', id: 'merrin' }, 'epic'],
      ['skin_nadja_5', 'hero_skin', { type: 'hero', id: 'nadja' }, 'epic'],
      ['skin_priestess_7', 'hero_skin', { type: 'hero', id: 'priestess' }, 'epic'],
      ['skin_drakko_3', 'hero_skin', { type: 'hero', id: 'drakko' }, 'rare'],
      ['skin_frank_6', 'hero_skin', { type: 'hero', id: 'frank' }, 'rare'],
      ['skin_gorr_4', 'hero_skin', { type: 'hero', id: 'gorr' }, 'rare'],
      ['skin_rayse_6', 'hero_skin', { type: 'hero', id: 'rayse' }, 'rare'],
      ['skin_underdweller_3', 'hero_skin', { type: 'hero', id: 'underdweller' }, 'rare'],
      ['skin_xerox_5', 'hero_skin', { type: 'hero', id: 'xerox' }, 'rare'],
      ['skin_cassen_3', 'hero_skin', { type: 'hero', id: 'cassen' }, 'common'],
      ['skin_rossler_3', 'hero_skin', { type: 'hero', id: 'rossler' }, 'common'],
      ['skin_hermithank_6', 'hero_skin', { type: 'hero', id: 'hermithank' }, 'common'],
      // skins batch 35 (2026-12-12), the 32 Bit set: "here are the zips for the cards in the PS1 Pack"
      ['skin_bullseye_6', 'minion_skin', { type: 'card', id: 'b2_bullseye' }, 'common'],
      ['skin_flutterdrake_4', 'minion_skin', { type: 'card', id: 'd2_flutterdrake' }, 'common'],
      ['skin_impoverseer_6', 'minion_skin', { type: 'card', id: 'impoverseer' }, 'common'],
      ['skin_seaurchin_6', 'minion_skin', { type: 'card', id: 'seaurchin' }, 'common'],
      ['skin_voicekeeper_4', 'minion_skin', { type: 'card', id: 'd2_voicekeeper' }, 'common'],
      ['skin_wolvie_5', 'minion_skin', { type: 'card', id: 'b2_wolvie' }, 'common'],
      ['skin_dorrin_5', 'minion_skin', { type: 'card', id: 'dw_dorrin' }, 'rare'],
      ['skin_hungerling_6', 'minion_skin', { type: 'card', id: 'dm_hungerling' }, 'rare'],
      ['skin_lastlight_7', 'minion_skin', { type: 'card', id: 'n2_lastlight' }, 'rare'],
      ['skin_nimbus_8', 'minion_skin', { type: 'card', id: 'nimbus' }, 'rare'],
      ['skin_spots_6', 'minion_skin', { type: 'card', id: 'b2_spots' }, 'rare'],
      ['skin_todd_4', 'minion_skin', { type: 'card', id: 'dm_todd' }, 'rare'],
      ['skin_bigbrainbilly_7', 'minion_skin', { type: 'card', id: 'dw_bigbrainbilly' }, 'epic'],
      ['skin_crownvein_4', 'minion_skin', { type: 'card', id: 'k_crownvein' }, 'epic'],
      ['skin_gemheart_4', 'minion_skin', { type: 'card', id: 'k_gemheart' }, 'epic'],
      ['skin_gemline_4', 'minion_skin', { type: 'card', id: 'k_gemline' }, 'epic'],
      ['skin_sylus_5', 'minion_skin', { type: 'card', id: 'sylus' }, 'epic'],
      ['skin_tauntbreaker_5', 'minion_skin', { type: 'card', id: 'tauntbreaker' }, 'epic'],
      ['skin_boulderdash_4', 'minion_skin', { type: 'card', id: 'k_boulderdash' }, 'legendary'],
      ['skin_brood_5', 'minion_skin', { type: 'card', id: 'brood' }, 'legendary'],
      ['skin_roarcollector_3', 'minion_skin', { type: 'card', id: 'd2_roarcollector' }, 'legendary'],
      ['skin_cassen_4', 'hero_skin', { type: 'hero', id: 'cassen' }, 'common'],
      ['skin_indy_5', 'hero_skin', { type: 'hero', id: 'indy' }, 'common'],
      ['skin_hermithank_7', 'hero_skin', { type: 'hero', id: 'hermithank' }, 'common'],
      ['skin_darah_7', 'hero_skin', { type: 'hero', id: 'darah' }, 'rare'],
      ['skin_hunch_4', 'hero_skin', { type: 'hero', id: 'hunch' }, 'rare'],
      ['skin_nadja_6', 'hero_skin', { type: 'hero', id: 'nadja' }, 'rare'],
      ['skin_underdweller_4', 'hero_skin', { type: 'hero', id: 'underdweller' }, 'rare'],
      ['skin_brackus_5', 'hero_skin', { type: 'hero', id: 'brackus' }, 'epic'],
      ['skin_merrin_7', 'hero_skin', { type: 'hero', id: 'merrin' }, 'epic'],
      ['skin_quillen_3', 'hero_skin', { type: 'hero', id: 'quillen' }, 'epic'],
      ['skin_repete_2', 'hero_skin', { type: 'hero', id: 'repete' }, 'epic'],
      ['skin_membrance_4', 'hero_skin', { type: 'hero', id: 'membrance' }, 'legendary'],
      ['skin_risen_6', 'hero_skin', { type: 'hero', id: 'risen' }, 'legendary'],
      // skins batch 36 (2026-12-22), the Holiday set: "we want to make a christmas themed costmetic skin pack for ascent"
      ['skin_timecapsule_1', 'minion_skin', { type: 'card', id: 'n2_timecapsule' }, 'common'],
      ['skin_rookieminer_1', 'minion_skin', { type: 'card', id: 'k_rookieminer' }, 'common'],
      ['skin_pourman_1', 'minion_skin', { type: 'card', id: 'dw3_pourman' }, 'common'],
      ['skin_beggy_7', 'minion_skin', { type: 'card', id: 'k_beggy' }, 'common'],
      ['skin_towncrier_1', 'minion_skin', { type: 'card', id: 'd2_towncrier' }, 'common'],
      ['skin_pouchpincher_11', 'minion_skin', { type: 'card', id: 'k_pouchpincher' }, 'common'],
      ['skin_deepvein_7', 'minion_skin', { type: 'card', id: 'k_deepvein' }, 'common'],
      ['skin_conductor_7', 'minion_skin', { type: 'card', id: 'n2_conductor' }, 'rare'],
      ['skin_backdraft_1', 'minion_skin', { type: 'card', id: 'dm_backdraft' }, 'rare'],
      ['skin_coinfire_6', 'minion_skin', { type: 'card', id: 'dw_coinfire' }, 'rare'],
      ['skin_recruiter_1', 'minion_skin', { type: 'card', id: 'dw_recruiter' }, 'rare'],
      ['skin_armadiyo_5', 'minion_skin', { type: 'card', id: 'b2_armadiyo' }, 'rare'],
      ['skin_stewardofspells_5', 'minion_skin', { type: 'card', id: 'stewardofspells' }, 'rare'],
      ['skin_gemline_5', 'minion_skin', { type: 'card', id: 'k_gemline' }, 'rare'],
      ['skin_beetle_5', 'minion_skin', { type: 'card', id: 'beetle' }, 'rare'],
      ['skin_wayfinder_5', 'minion_skin', { type: 'card', id: 'wayfinder' }, 'rare'],
      ['skin_hungerling_7', 'minion_skin', { type: 'card', id: 'dm_hungerling' }, 'rare'],
      ['skin_packmother_1', 'minion_skin', { type: 'card', id: 'b2_packmother' }, 'rare'],
      ['skin_gemheart_5', 'minion_skin', { type: 'card', id: 'k_gemheart' }, 'rare'],
      ['skin_jeweler_4', 'minion_skin', { type: 'card', id: 'k3_jeweler' }, 'rare'],
      ['skin_velvet_3', 'minion_skin', { type: 'card', id: 'dm_velvet' }, 'rare'],
      ['skin_grim_5', 'minion_skin', { type: 'card', id: 'grim' }, 'rare'],
      ['skin_mountainbond_6', 'minion_skin', { type: 'card', id: 'dw_mountainbond' }, 'epic'],
      ['skin_edward_4', 'minion_skin', { type: 'card', id: 'dw_edward' }, 'epic'],
      ['skin_felspikes_7', 'minion_skin', { type: 'card', id: 'dm_felspikes' }, 'epic'],
      ['skin_sculptor_1', 'minion_skin', { type: 'card', id: 'e3_sculptor' }, 'epic'],
      ['skin_championinu_1', 'minion_skin', { type: 'card', id: 'dw3_championinu' }, 'epic'],
      ['skin_silverback_1', 'minion_skin', { type: 'card', id: 'b2_silverback' }, 'epic'],
      ['skin_jumbo_5', 'minion_skin', { type: 'card', id: 'dm_jumbo' }, 'epic'],
      ['skin_beergutbud_1', 'minion_skin', { type: 'card', id: 'dw3_beergutbud' }, 'epic'],
      ['skin_sunmane_4', 'minion_skin', { type: 'card', id: 'b2_sunmane' }, 'epic'],
      ['skin_oona_4', 'minion_skin', { type: 'card', id: 'b2_oona' }, 'epic'],
      ['skin_deepdelve_6', 'minion_skin', { type: 'card', id: 'k_deepdelve' }, 'epic'],
      ['skin_hydraskus_5', 'minion_skin', { type: 'card', id: 'dm_hydraskus' }, 'epic'],
      ['skin_whitebeltwalter_1', 'minion_skin', { type: 'card', id: 'n2_whitebeltwalter' }, 'epic'],
      ['skin_feastmaster_1', 'minion_skin', { type: 'card', id: 'dm_feastmaster' }, 'epic'],
      ['skin_pitwarden_1', 'minion_skin', { type: 'card', id: 'dm_pitwarden' }, 'epic'],
      ['skin_malphas_8', 'minion_skin', { type: 'card', id: 'dm_malphas' }, 'legendary'],
      ['skin_alchemist_11', 'minion_skin', { type: 'card', id: 'k_alchemist' }, 'legendary'],
      ['skin_porkbelly_1', 'minion_skin', { type: 'card', id: 'k3_porkbelly' }, 'legendary'],
      ['skin_flint_4', 'hero_skin', { type: 'hero', id: 'flint' }, 'common'],
      ['skin_magician_2', 'hero_skin', { type: 'hero', id: 'magician' }, 'common'],
      ['skin_hermithank_8', 'hero_skin', { type: 'hero', id: 'hermithank' }, 'common'],
      ['skin_mimic_3', 'hero_skin', { type: 'hero', id: 'mimic' }, 'rare'],
      ['skin_repete_3', 'hero_skin', { type: 'hero', id: 'repete' }, 'rare'],
      ['skin_cindy_2', 'hero_skin', { type: 'hero', id: 'cindy' }, 'rare'],
      ['skin_gorun_4', 'hero_skin', { type: 'hero', id: 'gorun' }, 'rare'],
      ['skin_myra_2', 'hero_skin', { type: 'hero', id: 'myra' }, 'rare'],
      ['skin_cassen_5', 'hero_skin', { type: 'hero', id: 'cassen' }, 'rare'],
      ['skin_drakko_4', 'hero_skin', { type: 'hero', id: 'drakko' }, 'epic'],
      ['skin_gildmaster_5', 'hero_skin', { type: 'hero', id: 'gildmaster' }, 'epic'],
      ['skin_gambler_5', 'hero_skin', { type: 'hero', id: 'gambler' }, 'epic'],
      ['skin_membrance_5', 'hero_skin', { type: 'hero', id: 'membrance' }, 'epic'],
      ['skin_cia_4', 'hero_skin', { type: 'hero', id: 'cia' }, 'epic'],
      ['skin_rossler_4', 'hero_skin', { type: 'hero', id: 'rossler' }, 'epic'],
      ['skin_nadja_7', 'hero_skin', { type: 'hero', id: 'nadja' }, 'epic'],
      ['skin_gorr_5', 'hero_skin', { type: 'hero', id: 'gorr' }, 'epic'],
      ['skin_brackus_6', 'hero_skin', { type: 'hero', id: 'brackus' }, 'legendary'],
      ['skin_kindness_4', 'hero_skin', { type: 'hero', id: 'kindness' }, 'legendary'],
      ['skin_frank_7', 'hero_skin', { type: 'hero', id: 'frank' }, 'legendary'],
      // skins batch 20 (2026-11-12): "added some priestess skins in our skins folder"
      ['skin_priestess_1', 'hero_skin', { type: 'hero', id: 'priestess' }, 'rare'],
      ['skin_priestess_2', 'hero_skin', { type: 'hero', id: 'priestess' }, 'epic'],
      ['skin_priestess_3', 'hero_skin', { type: 'hero', id: 'priestess' }, 'ancient'],
    ]);
    for (const c of skins) {
      expect(c.acquisition).toEqual({ type: 'crate' });
      expect(c.assets.art, c.id).toBe(c.id);
      expect(c.assets.master, c.id).toMatch(/^[A-Za-z0-9][A-Za-z0-9 '&-]*\.(png|jpg)$/); // batch 23: 'Sketch Grevlin & Co.png' and 'Sketch Jensen & Fi.png' hold an ampersand. batch 16: "Sorcerer's Conductor.png" has an apostrophe. batch 11: 'Plushie T-Rex.png' has a hyphen. // JPEG masters: BlackFridayFrank.jpg (batch 4), DarkNimbus.jpg and QuartetChorusdrake.jpg (batch 5); one master has spaces, 'Midas and Melon.png' (batch 8; art:wire ignores them)
      expect(c.active).toBe(true);
    }
    expect(skinsForTarget('minion_skin', 'blackbelt').map((c) => c.id)).toEqual(['skin_blackbelt_1', 'skin_blackbelt_2', 'skin_blackbelt_3', 'skin_blackbelt_4', 'skin_blackbelt_5']);
    expect(skins.map((c) => c.assets.master).filter((m) => m!.startsWith('BlackBeltBrian'))).toEqual([
      'BlackBeltBrianSkinRare.png', 'BlackBeltBrianSkinEpic.png', 'BlackBeltBrianSkinLegendary.png', 'BlackBeltBrianCommonSkin.png',
    ]);
    expect(skinsForTarget('minion_skin', 'n2_bellringer').map((c) => c.id)).toEqual(['skin_bellringer_1', 'skin_bellringer_2', 'skin_bellringer_3']); // batch 10
    expect(skinsForTarget('hero_skin', 'midas').map((c) => c.id)).toEqual(['skin_midas_1', 'skin_midas_2', 'skin_midas_3', 'skin_midas_4', 'skin_midas_5', 'skin_midas_6', 'skin_midas_7', 'skin_midas_8']); // Crayon, Low Poly, Glass Midas: batch 34 (2026-12-07); batch 10
    expect(skinsForTarget('minion_skin', 'd2_scalefeather').map((c) => c.id)).toEqual(['skin_scalefeather_1', 'skin_scalefeather_2', 'skin_scalefeather_3', 'skin_scalefeather_4']); // batch 10 (Mushy); Chibi Mushy, batch 32 (2026-12-07)
    expect(skinsForTarget('minion_skin', 'jenkins').map((c) => c.id)).toEqual(['skin_jenkins_1', 'skin_jenkins_2', 'skin_jenkins_3', 'skin_jenkins_4']); // batch 10
    expect(skinsForTarget('minion_skin', 'b2_dawnclaw').map((c) => c.id)).toEqual(['skin_dawnclaw_1', 'skin_dawnclaw_2', 'skin_dawnclaw_3', 'skin_dawnclaw_4', 'skin_dawnclaw_5', 'skin_dawnclaw_6']); // batch 11; 8 Bit Dawnclaw batch 18
    expect(skinsForTarget('minion_skin', 'b2_echohorn').map((c) => c.id)).toEqual(['skin_echohorn_1', 'skin_echohorn_2', 'skin_echohorn_3', 'skin_echohorn_4', 'skin_echohorn_5', 'skin_echohorn_6']); // Chibi Echohorn, batch 33 (2026-12-07); // batch 11; 8 Bit Echohorn batch 18
    expect(skinsForTarget('minion_skin', 'b2_oona').map((c) => c.id)).toEqual(['skin_oona_1', 'skin_oona_2', 'skin_oona_3', 'skin_oona_4']); // Holiday set, batch 36 (2026-12-22);  batch 11
    expect(skinsForTarget('minion_skin', 'drummer').map((c) => c.id)).toEqual(['skin_drummer_1', 'skin_drummer_2', 'skin_drummer_3', 'skin_drummer_4']);
    expect(skinsForTarget('minion_skin', 'buddy').map((c) => c.id)).toEqual(['skin_buddy_1', 'skin_buddy_2', 'skin_buddy_3', 'skin_buddy_4', 'skin_buddy_5', 'skin_buddy_6', 'skin_buddy_7']);
    expect(skinsForTarget('minion_skin', 'd2_recaller').map((c) => c.id)).toEqual(['skin_recaller_1', 'skin_recaller_2', 'skin_recaller_3', 'skin_recaller_4']);
    expect(skinsForTarget('minion_skin', 'nimbus').map((c) => c.id)).toEqual(['skin_nimbus_1', 'skin_nimbus_2', 'skin_nimbus_3', 'skin_nimbus_4', 'skin_nimbus_5', 'skin_nimbus_6', 'skin_nimbus_7', 'skin_nimbus_8']); // 32 Bit Nimbus, batch 35 (2026-12-12); Chibi Nimbus, batch 33 (2026-12-07)
    expect(skinsForTarget('minion_skin', 'd2_chronicler').map((c) => c.id)).toEqual(['skin_chronicler_1', 'skin_chronicler_2', 'skin_chronicler_3', 'skin_chronicler_4', 'skin_chronicler_5', 'skin_chronicler_6']);
    expect(skinsForTarget('minion_skin', 'wayfinder').map((c) => c.id)).toEqual(['skin_wayfinder_1', 'skin_wayfinder_2', 'skin_wayfinder_3', 'skin_wayfinder_4', 'skin_wayfinder_5']); // Holiday set, batch 36 (2026-12-22);
    expect(skinsForTarget('minion_skin', 'd2_blazingkeeper').map((c) => c.id)).toEqual(['skin_blazingkeeper_1', 'skin_blazingkeeper_2', 'skin_blazingkeeper_3', 'skin_blazingkeeper_4', 'skin_blazingkeeper_5']);
    expect(skinsForTarget('minion_skin', 'k_deepvein').map((c) => c.id)).toEqual(['skin_deepvein_1', 'skin_deepvein_2', 'skin_deepvein_3', 'skin_deepvein_4', 'skin_deepvein_5', 'skin_deepvein_6', 'skin_deepvein_7']); // Holiday set, batch 36 (2026-12-22);
    expect(skinsForTarget('minion_skin', 'sylus').map((c) => c.id)).toEqual(['skin_sylus_1', 'skin_sylus_2', 'skin_sylus_3', 'skin_sylus_4', 'skin_sylus_5']); // 8 Bit Sylus, batch 18; 32 Bit Sylus, batch 35 (2026-12-12)
    expect(skinsForTarget('minion_skin', 'd2_chorus').map((c) => c.id)).toEqual(['skin_chorus_1', 'skin_chorus_2', 'skin_chorus_3', 'skin_chorus_4', 'skin_chorus_5']); // batch 9
    expect(skinsForTarget('hero_skin', 'warden').map((c) => c.id)).toEqual(['skin_warden_1', 'skin_warden_2', 'skin_warden_3', 'skin_warden_4']);
    expect(skinsForTarget('hero_skin', 'frank').map((c) => c.id)).toEqual(['skin_frank_1', 'skin_frank_2', 'skin_frank_3', 'skin_frank_4', 'skin_frank_5', 'skin_frank_6', 'skin_frank_7']); // Holiday set, batch 36 (2026-12-22);
    expect(skinsForTarget('hero_skin', 'keshi').map((c) => c.id)).toEqual(['skin_keshi_1', 'skin_keshi_2', 'skin_keshi_3']);
    expect(skinsForTarget('hero_skin', 'robin').map((c) => c.id)).toEqual(['skin_robin_1', 'skin_robin_2', 'skin_robin_3', 'skin_robin_4', 'skin_robin_5']);
    expect(skinsForTarget('hero_skin', 'risen').map((c) => c.id)).toEqual(['skin_risen_1', 'skin_risen_2', 'skin_risen_3', 'skin_risen_4', 'skin_risen_5', 'skin_risen_6']); // 32 Bit Risen, batch 35 (2026-12-12)
    expect(skinsForTarget('hero_skin', 'nadja').map((c) => c.id)).toEqual(['skin_nadja_1', 'skin_nadja_2', 'skin_nadja_3', 'skin_nadja_4', 'skin_nadja_5', 'skin_nadja_6', 'skin_nadja_7']); // Holiday set, batch 36 (2026-12-22);  32 Bit Nadja, batch 35 (2026-12-12)
    expect(skinsForTarget('hero_skin', 'rayse').map((c) => c.id)).toEqual(['skin_rayse_1', 'skin_rayse_2', 'skin_rayse_3', 'skin_rayse_4', 'skin_rayse_5', 'skin_rayse_6']);
    expect(skinsForTarget('hero_skin', 'merrin').map((c) => c.id)).toEqual(['skin_merrin_1', 'skin_merrin_2', 'skin_merrin_3', 'skin_merrin_4', 'skin_merrin_5', 'skin_merrin_6', 'skin_merrin_7']); // 32 Bit Merrin, batch 35 (2026-12-12)
  });
});

describe('the resolver (default art unless the named skin is live AND made for this target)', () => {
  const snap = { heroSkinByHeroId: { albus: 'skin_albus_1', warden: 'skin_albus_1' }, minionSkinByCardId: { blackbelt: 'skin_blackbelt_2', whelp: 'skin_blackbelt_1' } };
  it('resolves the right skin for its own target', () => {
    expect(heroSkinOf(snap, 'albus')?.id).toBe('skin_albus_1');
    expect(minionSkinOf(snap, 'blackbelt')?.id).toBe('skin_blackbelt_2');
  });
  it('never puts a skin on another target (a forged / mismatched snapshot), a token, or across slots', () => {
    expect(heroSkinOf(snap, 'warden')).toBeNull(); // Albus's skin named for Warden
    expect(minionSkinOf(snap, 'whelp')).toBeNull(); // a Brian skin named for another card (e.g. a token)
    expect(minionSkinOf({ minionSkinByCardId: { albus: 'skin_albus_1' } }, 'albus')).toBeNull();
    expect(heroSkinOf({ heroSkinByHeroId: { blackbelt: 'skin_blackbelt_1' } }, 'blackbelt')).toBeNull();
  });
  it('an unknown / removed id, no snapshot, or no target: default art, never a throw', () => {
    expect(heroSkinOf({ heroSkinByHeroId: { albus: 'skin_from_the_future' } }, 'albus')).toBeNull();
    expect(minionSkinOf(null, 'blackbelt')).toBeNull();
    expect(minionSkinOf(undefined, 'blackbelt')).toBeNull();
    expect(minionSkinOf(snap, undefined)).toBeNull();
    expect(minionSkinOf({}, 'blackbelt')).toBeNull();
  });
});

describe('the kill switch', () => {
  it('a TS-retired item (active: false) is not live and never resolves, even when equipped / recorded', () => {
    const def = cosmeticOf('skin_blackbelt_2')! as { active: boolean };
    def.active = false;
    try {
      expect(isCosmeticLive('skin_blackbelt_2')).toBe(false);
      expect(minionSkinOf({ minionSkinByCardId: { blackbelt: 'skin_blackbelt_2' } }, 'blackbelt')).toBeNull();
      expect(liveCosmetics().map((c) => c.id)).not.toContain('skin_blackbelt_2');
      expect(snapshotForRun({ minionSkinByCardId: { blackbelt: 'skin_blackbelt_2' } })).toBeNull();
    } finally { def.active = true; }
  });

  it('a TS-disabled CATEGORY retires every item in it', () => {
    const cat = COSMETIC_CATEGORY_DEFS.hero_skin as { enabled: boolean };
    cat.enabled = false;
    try {
      expect(isCosmeticLive('skin_albus_1')).toBe(false);
      expect(heroSkinOf({ heroSkinByHeroId: { albus: 'skin_albus_1' } }, 'albus')).toBeNull();
      expect(isCosmeticLive('skin_blackbelt_1')).toBe(true); // other category untouched
    } finally { cat.enabled = true; }
  });

  it('the SERVER switch (read from the public tables) retires an item or a category on a client that still ships it', () => {
    const epoch = catalogStateEpoch();
    setServerCatalogState(parseServerCatalogState(
      [{ cosmetic_id: 'skin_warden_1', active: false }, { cosmetic_id: 'skin_albus_1', active: true }, null, { junk: 1 }],
      [{ category: 'minion_skin', enabled: false }, { category: 'title', enabled: true }],
    ));
    expect(catalogStateEpoch()).toBe(epoch + 1);
    expect(isCosmeticLive('skin_warden_1')).toBe(false);
    expect(isCosmeticLive('skin_albus_1')).toBe(true);
    expect(isCosmeticLive('skin_blackbelt_1')).toBe(false);
    expect(isCosmeticLive('title_wanderer')).toBe(true);
    // restore = the server says so (or the state clears)
    setServerCatalogState(parseServerCatalogState([], []));
    expect(isCosmeticLive('skin_warden_1')).toBe(true);
    expect(isCosmeticLive('skin_blackbelt_1')).toBe(true);
  });

  it('the server can only REMOVE: an unknown server row never makes an unknown id live', () => {
    setServerCatalogState(parseServerCatalogState([{ cosmetic_id: 'skin_new', active: true }], 'garbage'));
    expect(isCosmeticLive('skin_new')).toBe(false);
    expect(parseServerCatalogState(undefined, null)).toEqual({ retiredIds: [], disabledCategories: [] });
  });
});

describe('the recorded snapshot', () => {
  it('parses tolerantly: old payloads have none; junk is dropped; unknown ids are KEPT (a newer client\'s item)', () => {
    expect(parseCosmeticSnapshot(undefined)).toBeNull();
    expect(parseCosmeticSnapshot('x')).toBeNull();
    expect(parseCosmeticSnapshot({})).toBeNull();
    expect(parseCosmeticSnapshot({ heroSkinByHeroId: [], minionSkinByCardId: 5 })).toBeNull();
    expect(parseCosmeticSnapshot({ heroSkinByHeroId: { albus: 'skin_albus_1', 'bad key!': 'x', warden: 7 }, minionSkinByCardId: { blackbelt: 'skin_future_9' } }))
      .toEqual({ heroSkinByHeroId: { albus: 'skin_albus_1' }, minionSkinByCardId: { blackbelt: 'skin_future_9' } });
  });
  it('caps a hostile payload', () => {
    const big = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`c${i}`, 'skin_blackbelt_1']));
    expect(Object.keys(parseCosmeticSnapshot({ minionSkinByCardId: big })!.minionSkinByCardId!)).toHaveLength(64);
  });
  it('a run records only what it can show (its hero, its cards) and only live items', () => {
    const loadout = { heroSkinByHeroId: { albus: 'skin_albus_1', warden: 'skin_warden_1' }, minionSkinByCardId: { blackbelt: 'skin_blackbelt_1' } };
    expect(snapshotForRun(loadout, { heroIds: ['albus'], cardIds: ['blackbelt', 'whelp'] })).toEqual({ heroSkinByHeroId: { albus: 'skin_albus_1' }, minionSkinByCardId: { blackbelt: 'skin_blackbelt_1' } });
    expect(snapshotForRun(loadout, { heroIds: ['cia'], cardIds: [] })).toBeNull();
    expect(snapshotForRun(loadout)).toEqual(loadout);
    expect(snapshotForRun(null)).toBeNull();
  });
  it('loadout rows from the SQL JSON or a table read', () => {
    expect(loadoutFromRows([
      { slot: 'hero_skin', targetId: 'albus', cosmeticId: 'skin_albus_1' },
      { slot: 'minion_skin', target_id: 'blackbelt', cosmetic_id: 'skin_blackbelt_2' },
      { slot: 'board', targetId: '', cosmeticId: 'x' }, null, 'junk', // a slot this client does not know is dropped
    ])).toEqual({ heroSkinByHeroId: { albus: 'skin_albus_1' }, minionSkinByCardId: { blackbelt: 'skin_blackbelt_2' } });
    expect(loadoutFromRows(undefined)).toEqual({});
  });
  it('the profile parser: a pre-skins server sends neither field; a skins server sends both', () => {
    const base = { accountXp: 10, accountLevel: 1, revision: 1, equippedTitleId: null, titles: [] };
    expect(parseProgressionProfile(base)).toEqual(base);
    expect(parseProgressionProfile({ ...base, cosmetics: ['skin_albus_1', 3], loadout: [{ slot: 'hero_skin', targetId: 'albus', cosmeticId: 'skin_albus_1' }] }))
      .toEqual({ ...base, cosmetics: ['skin_albus_1'], loadout: { heroSkinByHeroId: { albus: 'skin_albus_1' } } });
  });
});

describe('equip_cosmetic (the inventory Edge Function)', () => {
  const USER = '00000000-0000-0000-0000-000000000001';
  const profile = { accountXp: 300, accountLevel: 2, revision: 6, equippedTitleId: null, titles: [], cosmetics: ['skin_albus_1'], loadout: [{ slot: 'hero_skin', targetId: 'albus', cosmeticId: 'skin_albus_1' }] };
  const rpc = (data: unknown, error: { message?: string } | null = null): RpcCall => vi.fn(async () => ({ data, error }));

  it('validates slot, target and id; null is Default', () => {
    expect(validateInventoryBody({ action: 'equip_cosmetic', slot: 'hero_skin', targetId: 'albus', cosmeticId: 'skin_albus_1' }))
      .toEqual({ ok: true, request: { action: 'equip_cosmetic', slot: 'hero_skin', targetId: 'albus', cosmeticId: 'skin_albus_1' } });
    expect(validateInventoryBody({ action: 'equip_cosmetic', slot: 'minion_skin', targetId: 'blackbelt', cosmeticId: null }))
      .toMatchObject({ ok: true, request: { cosmeticId: null } });
    expect(validateInventoryBody({ action: 'equip_cosmetic', slot: 'title', targetId: 'x', cosmeticId: 'title_wanderer' })).toMatchObject({ ok: false, error: 'bad_slot' });
    expect(validateInventoryBody({ action: 'equip_cosmetic', slot: 'hero_skin', targetId: '', cosmeticId: null })).toMatchObject({ ok: false, error: 'bad_target' });
    expect(validateInventoryBody({ action: 'equip_cosmetic', slot: 'hero_skin', targetId: 'a b', cosmeticId: null })).toMatchObject({ ok: false, error: 'bad_target' });
    expect(validateInventoryBody({ action: 'equip_cosmetic', slot: 'hero_skin', targetId: 'albus' })).toMatchObject({ ok: false, error: 'bad_cosmetic_id' });
    expect(validateInventoryBody({ action: 'equip_cosmetic', slot: 'hero_skin', targetId: 'albus', cosmeticId: 'Skin!' })).toMatchObject({ ok: false, error: 'bad_cosmetic_id' });
  });

  it('calls the SQL with the caller + request only and returns the new profile; SQL refusals map to 4xx', async () => {
    const ok = rpc({ status: 'equipped', profile });
    const res = await handleInventory(USER, { action: 'equip_cosmetic', slot: 'hero_skin', targetId: 'albus', cosmeticId: 'skin_albus_1' }, ok);
    expect(ok).toHaveBeenCalledWith('equip_cosmetic', { p_user: USER, p_slot: 'hero_skin', p_target_id: 'albus', p_cosmetic_id: 'skin_albus_1' });
    expect(res).toEqual({ status: 200, body: { status: 'equipped', profile } });
    for (const [msg, status] of [['not_owned', 409], ['wrong_target', 409], ['not_equippable', 409], ['bad_slot', 400]] as const) {
      expect(await handleInventory(USER, { action: 'equip_cosmetic', slot: 'hero_skin', targetId: 'albus', cosmeticId: 'skin_albus_1' }, rpc(null, { message: msg })))
        .toEqual({ status, body: { error: msg } });
    }
  });
});

// Type-level guard: a CosmeticDef literal with a target keeps compiling (the catalog shape is shared with Deno).
const _typed: CosmeticDef = skins[0]!;
void _typed;

describe('the catalog sync payload (code is the source of truth, owner 2026-09-28)', () => {
  it('carries every category and every item, sorted by id, with the columns the SQL writes', () => {
    const p = catalogSyncPayload();
    expect(p.version).toBe(1);
    expect(p.categories.map((c) => c.category)).toEqual([...Object.keys(COSMETIC_CATEGORY_DEFS)].sort());
    expect(p.items.map((i) => i.cosmeticId)).toEqual(COSMETICS.map((c) => c.id).sort());
    expect(p.items.find((i) => i.cosmeticId === 'skin_albus_1')).toEqual({
      cosmeticId: 'skin_albus_1', category: 'hero_skin', rarity: 'epic', acquisitionSource: 'crate', milestoneLevel: null,
      targetType: 'hero', targetId: 'albus', achievementId: null, active: true, packStyles: ['themed-sports'], // Surf Day Albus joined the Sports Pack 2026-12-07 (R-PROG-PACK-41)
    });
    expect(p.items.find((i) => i.cosmeticId === 'alpha_tester')).toMatchObject({ acquisitionSource: 'level_milestone', milestoneLevel: 2 });
  });

  it('the hash depends only on content: stable, order-independent, and moves with any change', () => {
    const h = catalogHash(catalogSyncPayload());
    expect(h).toMatch(/^v1-[0-9a-f]{16}$/);
    expect(catalogHash(catalogSyncPayload([...COSMETICS].reverse()))).toBe(h);
    const renamedOnly = COSMETICS.map((c) => (c.id === 'skin_albus_1' ? { ...c, name: 'Anything' } : c));
    expect(catalogHash(catalogSyncPayload(renamedOnly))).toBe(h); // a display name is client-only: no resync
    const rarer = COSMETICS.map((c) => (c.id === 'skin_albus_1' ? { ...c, rarity: 'legendary' as const } : c));
    expect(catalogHash(catalogSyncPayload(rarer))).not.toBe(h);
    const retired = COSMETICS.map((c) => (c.id === 'skin_albus_1' ? { ...c, active: false } : c));
    expect(catalogHash(catalogSyncPayload(retired))).not.toBe(h);
  });
});

describe('syncCatalogOnce (the Edge Function, once per cold start)', () => {
  afterEach(() => resetCatalogSyncForTests());

  it('calls the SQL once with the payload and its hash; later requests reuse the answer', async () => {
    const rpc = vi.fn(async () => ({ data: { status: 'synced' }, error: null })) as unknown as RpcCall;
    const a = await syncCatalogOnce(rpc);
    const b = await syncCatalogOnce(rpc);
    expect(a.status).toBe('synced');
    expect(b).toBe(a);
    expect(rpc).toHaveBeenCalledTimes(1);
    const payload = catalogSyncPayload();
    expect(rpc).toHaveBeenCalledWith('sync_cosmetic_catalog', { p_catalog: payload, p_hash: catalogHash(payload) });
  });

  it('reports unchanged when the database already holds this catalog', async () => {
    const rpc = vi.fn(async () => ({ data: { status: 'unchanged' }, error: null })) as unknown as RpcCall;
    expect((await syncCatalogOnce(rpc)).status).toBe('unchanged');
  });

  it('a failure never throws, is logged, and is retried only after the back-off', async () => {
    let t = 1_000;
    const log = vi.fn();
    const failing = vi.fn(async () => ({ data: null, error: { message: 'function sync_cosmetic_catalog does not exist' } })) as unknown as RpcCall;
    expect((await syncCatalogOnce(failing, log, () => t)).status).toBe('failed');
    expect(log).toHaveBeenCalled();
    t += 5_000;
    await syncCatalogOnce(failing, log, () => t);
    expect(failing).toHaveBeenCalledTimes(1); // inside the back-off: no second round trip
    t += CATALOG_SYNC_RETRY_MS;
    const ok = vi.fn(async () => ({ data: { status: 'synced' }, error: null })) as unknown as RpcCall;
    expect((await syncCatalogOnce(ok, log, () => t)).status).toBe('synced');
    const thrower = vi.fn(async () => { throw new Error('boom'); }) as unknown as RpcCall;
    resetCatalogSyncForTests();
    expect((await syncCatalogOnce(thrower, log)).status).toBe('failed');
  });
});

describe('the server state reads the emergency switch (admin_off)', () => {
  it('an item or category with admin_off is retired even though its code flag is on', () => {
    setServerCatalogState(parseServerCatalogState(
      [{ cosmetic_id: 'skin_albus_1', active: true, admin_off: true }, { cosmetic_id: 'skin_warden_1', active: true, admin_off: false }],
      [{ category: 'minion_skin', enabled: true, admin_off: true }],
    ));
    expect(isCosmeticLive('skin_albus_1')).toBe(false);
    expect(isCosmeticLive('skin_warden_1')).toBe(true);
    expect(isCosmeticLive('skin_blackbelt_1')).toBe(false);
    expect(heroSkinOf({ heroSkinByHeroId: { albus: 'skin_albus_1' } }, 'albus')).toBeNull();
  });
});
