import { afterEach, describe, expect, it } from 'vitest';
import {
  COSMETICS, COSMETIC_CATEGORY_DEFS, EQUIP_SLOTS, GLOBAL_EQUIP_SLOTS, cardPlateOf, eligibleCrateCosmetics, loadoutFromRows,
  parseCosmeticSnapshot, setServerCatalogState, snapshotForRun,
} from './cosmetics';
import { validateInventoryBody } from './inventory';

/**
 * CARD PLATES (owner 2026-10-14: "Turn Aquarium Rocks into a real equippable card plate cosmetic, with its own darkening
 * settings, and leave the standard plates untouched"; a crate drop; "Others see it too"). The catalog entry, the
 * account-wide `card_plate` slot, the loadout and the run snapshot carrying it, and the one resolver that drops unknown /
 * retired / wrong-category ids. The plate's pixels and darkening are the UI's (packages/ui/src/cardPlate/).
 */
const PLATES = COSMETICS.filter((c) => c.category === 'card_plate');

afterEach(() => setServerCatalogState(null));

describe('the card plate catalog', () => {
  it('Card Plates is a live, account-wide category', () => {
    expect(COSMETIC_CATEGORY_DEFS.card_plate).toEqual({ id: 'card_plate', label: 'Card Plates', weight: 10, enabled: true, target: 'global' });
  });

  it('sixty-three crate plates (Phoenix Plate retired), at the owner\'s rarities (pass of 2026-10-19), each art key its own id, each naming its master', () => {
    expect(PLATES.map((c) => [c.id, c.name, c.rarity, c.acquisition.type, c.assets.art, c.assets.master, c.target])).toEqual([
      ['plate_aquarium_rocks', 'Aquarium Rocks', 'rare', 'crate', 'plate_aquarium_rocks', 'Aquarium Rocks.png', undefined],
      ['plate_amethyst', 'Amethyst', 'rare', 'crate', 'plate_amethyst', 'Amethyst.png', undefined],
      ['plate_bamboo', 'Bamboo', 'rare', 'crate', 'plate_bamboo', 'Bamboo.png', undefined],
      ['plate_beach', 'Beach', 'rare', 'crate', 'plate_beach', 'Beach Frame.png', undefined],
      ['plate_magma', 'Magma', 'rare', 'crate', 'plate_magma', 'Magma Frame.png', undefined],
      ['plate_moonstone', 'Moonstone', 'epic', 'crate', 'plate_moonstone', 'Moonstone Frame.png', undefined],
      ['plate_mooncloud', 'Mooncloud', 'ancient', 'crate', 'plate_mooncloud', 'Mooncloud.png', undefined],
      ['plate_galaxy', 'Galaxy', 'epic', 'crate', 'plate_galaxy', 'Galaxy.png', undefined],
      ['plate_crackling_gemstone', 'Crackling Gemstone', 'epic', 'crate', 'plate_crackling_gemstone', 'Crackling Gemstone.png', undefined],
      ['plate_hand_drawn', 'Hand Drawn', 'rare', 'crate', 'plate_hand_drawn', 'Hand Drawn.png', undefined],
      ['plate_blue_hand_drawn', 'Blue Hand Drawn', 'rare', 'crate', 'plate_blue_hand_drawn', 'Blue Hand Drawn.png', undefined],
      ['plate_green_hand_drawn', 'Green Hand Drawn', 'rare', 'crate', 'plate_green_hand_drawn', 'Green Hand Drawn.png', undefined],
      ['plate_simple_black', 'Simple Black', 'ancient', 'crate', 'plate_simple_black', 'Simpleblack Frame.png', undefined],
      ['plate_simple_white', 'Simple White', 'ancient', 'crate', 'plate_simple_white', 'Simplewhite.png', undefined],
      ['plate_topaz', 'Topaz', 'epic', 'crate', 'plate_topaz', 'Topaz.png', undefined],
      ['plate_smooth_aqua', 'Smooth Aqua', 'rare', 'crate', 'plate_smooth_aqua', 'Smooth Aqua.png', undefined],
      ['plate_smooth_blue', 'Smooth Blue', 'rare', 'crate', 'plate_smooth_blue', 'Smooth Blue.png', undefined],
      ['plate_smooth_red', 'Smooth Red', 'rare', 'crate', 'plate_smooth_red', 'Smooth Red.png', undefined],
      ['plate_blossom', 'Blossom', 'legendary', 'crate', 'plate_blossom', 'Test Blossom Frame.png', undefined],
      ['plate_dark_arcane', 'Dark Arcane', 'epic', 'crate', 'plate_dark_arcane', 'Dark Arcane.png', undefined],
      ['plate_simple_glass', 'Simple Glass', 'ancient', 'crate', 'plate_simple_glass', 'Simpleglass.png', undefined],
      ['plate_stonevines', 'Stonevines', 'epic', 'crate', 'plate_stonevines', 'Stonevines.png', undefined],
      ['plate_standard_black', 'Standard Black', 'rare', 'crate', 'plate_standard_black', 'Standard Black.png', undefined],
      ['plate_standard_blue', 'Standard Blue', 'rare', 'crate', 'plate_standard_blue', 'Standard Blue.png', undefined],
      ['plate_standard_pink', 'Standard Pink', 'rare', 'crate', 'plate_standard_pink', 'Standard Pink.png', undefined],
      ['plate_standard_teal', 'Standard Teal', 'rare', 'crate', 'plate_standard_teal', 'Standard Teal.png', undefined],
      ['plate_chrome', 'Chrome', 'epic', 'crate', 'plate_chrome', 'Chrome.png', undefined],
      ['plate_spirit_carving', 'Spirit Carving', 'legendary', 'crate', 'plate_spirit_carving', 'Ascendant Carving.png', undefined],
      ['plate_iridescent', 'Iridescent', 'epic', 'crate', 'plate_iridescent', 'Iridescent.png', undefined],
      ['plate_mystic_obsidian', 'Mystic Obsidian', 'legendary', 'crate', 'plate_mystic_obsidian', 'Mystic Obsidian.png', undefined],
      ['plate_porcelain', 'Porcelain', 'epic', 'crate', 'plate_porcelain', 'Porcelain.png', undefined],
      ['plate_smooth_iridescent', 'Smooth Iridescent', 'epic', 'crate', 'plate_smooth_iridescent', 'Smooth Iridescent.png', undefined],
      ['plate_battletorn', 'Battletorn', 'legendary', 'crate', 'plate_battletorn', 'Battletorn.png', undefined],
      ['plate_ethereal', 'Ethereal', 'legendary', 'crate', 'plate_ethereal', 'Ethereal.png', undefined],
      ['plate_round_magic', 'Round Magic', 'legendary', 'crate', 'plate_round_magic', 'Round Magic.png', undefined],
      ['plate_verdant_magic', 'Verdant Magic', 'legendary', 'crate', 'plate_verdant_magic', 'Silver Magic.png', undefined],
      ['plate_phoenix_plate', 'Phoenix Plate', 'legendary', 'crate', 'plate_phoenix_plate', 'Phoenix Plate.png', undefined],
      ['plate_emerald', 'Emerald', 'legendary', 'crate', 'plate_emerald', 'Emerald.png', undefined],
      ['plate_gilt_etched', 'Gilt Etched', 'legendary', 'crate', 'plate_gilt_etched', 'Gold Etched.png', undefined],
      ['plate_astral_relic', 'Astral Relic', 'legendary', 'crate', 'plate_astral_relic', 'Astral Relic.png', undefined],
      ['plate_blood_omen', 'Blood Omen', 'legendary', 'crate', 'plate_blood_omen', 'Blood Omen.png', undefined],
      ['plate_honey', 'Honey', 'epic', 'crate', 'plate_honey', 'Honey.png', undefined],
      ['plate_goop', 'Goop', 'epic', 'crate', 'plate_goop', 'Goop.png', undefined],
      ['plate_celestial', 'Celestial', 'legendary', 'crate', 'plate_celestial', 'Celestial.png', undefined],
      ['plate_runic', 'Runic', 'epic', 'crate', 'plate_runic', 'Runic.png', undefined],
      ['plate_verdant', 'Verdant', 'legendary', 'crate', 'plate_verdant', 'Verdant.png', undefined],
      ['plate_volcanic', 'Volcanic', 'legendary', 'crate', 'plate_volcanic', 'Volcanic.png', undefined],
      ['plate_armored_knight', 'Armored Knight', 'legendary', 'crate', 'plate_armored_knight', 'Armored Knight.png', undefined],
      ['plate_bordered_land', 'Bordered Land', 'legendary', 'crate', 'plate_bordered_land', 'Bordered Land.png', undefined],
      ['plate_carved_aetherstone', 'Carved Aetherstone', 'epic', 'crate', 'plate_carved_aetherstone', 'Carved Aetherstone.png', undefined],
      ['plate_elegant', 'Elegant', 'legendary', 'crate', 'plate_elegant', 'Elegant.png', undefined],
      ['plate_frozen_aurora', 'Frozen Aurora', 'ancient', 'crate', 'plate_frozen_aurora', 'Frozen Aurora.png', undefined],
      ['plate_hivemind', 'Hivemind', 'legendary', 'crate', 'plate_hivemind', 'Hivemind.png', undefined],
      ['plate_ironwood', 'Ironwood', 'legendary', 'crate', 'plate_ironwood', 'Ironwood.png', undefined],
      ['plate_solar', 'Solar', 'legendary', 'crate', 'plate_solar', 'Solar.png', undefined],
      ['plate_static', 'Static', 'legendary', 'crate', 'plate_static', 'Static.png', undefined],
      ['plate_twisted_ether', 'Twisted Ether', 'legendary', 'crate', 'plate_twisted_ether', 'Twisted Ether.png', undefined],
      ['plate_white_magic', 'White Magic', 'epic', 'crate', 'plate_white_magic', 'White Magic.png', undefined],
      ['plate_nano', 'Nano', 'ancient', 'crate', 'plate_nano', 'Nano.png', undefined],
      ['plate_soulwitch', 'Soulwitch', 'legendary', 'crate', 'plate_soulwitch', 'Soulwitch.png', undefined],
      ['plate_spades', 'Spades', 'legendary', 'crate', 'plate_spades', 'Spades.png', undefined],
      ['plate_the_howl', 'The Howl', 'ancient', 'crate', 'plate_the_howl', 'The Howl.png', undefined],
      ['plate_vintage_oak', 'Vintage Oak', 'legendary', 'crate', 'plate_vintage_oak', 'Vintage Oak.png', undefined],
      ['plate_burden', 'Burden', 'legendary', 'crate', 'plate_burden', 'Burden Plate.png', undefined],
      ['plate_divine', 'Divine', 'legendary', 'crate', 'plate_divine', 'Divine Plate.png', undefined],
      ['plate_mytho', 'Mytho', 'legendary', 'crate', 'plate_mytho', 'Mytho Plate.png', undefined],
      ['plate_plasma', 'Plasma', 'legendary', 'crate', 'plate_plasma', 'Plasma Plate.png', undefined],
      ['plate_shotsun', 'Shotsun', 'legendary', 'crate', 'plate_shotsun', 'Shotsun Plate.png', undefined],
      ['plate_the_last', 'The Last Plate', 'legendary', 'crate', 'plate_the_last', 'The Last Plate.png', undefined],
      ['plate_wither', 'Wither', 'legendary', 'crate', 'plate_wither', 'Wither Plate.png', undefined],
      ['plate_gryphon', 'Gryphon', 'rare', 'crate', 'plate_gryphon', 'Gryphon Plate.png', undefined],
      ['plate_huffle', 'Huffle', 'rare', 'crate', 'plate_huffle', 'Huffle Plate.png', undefined],
      ['plate_raven', 'Raven', 'rare', 'crate', 'plate_raven', 'Raven Plate.png', undefined],
      ['plate_slyther', 'Slyther', 'rare', 'crate', 'plate_slyther', 'Slyther Plate.png', undefined],
      ['plate_elder', 'Elder', 'epic', 'crate', 'plate_elder', 'Elder Plate.png', undefined],
      ['plate_nimbus_2k', 'Nimbus 2K', 'epic', 'crate', 'plate_nimbus_2k', 'Nimbus 2K Plate.png', undefined],
      ['plate_tattle', 'Tattle', 'epic', 'crate', 'plate_tattle', 'Tattle Plate.png', undefined],
      ['plate_trichalice', 'Trichalice', 'epic', 'crate', 'plate_trichalice', 'Trichalice Plate.png', undefined],
      ['plate_gjally', 'Gjally', 'ancient', 'crate', 'plate_gjally', 'Gjally Plate.png', undefined],
      // Card plates batch 8 (owner 2026-11-12): the 8 Bit set.
      ['plate_8_bit_storm', '8 Bit Storm', 'common', 'crate', 'plate_8_bit_storm', '8 Bit Storm.png', undefined],
      ['plate_8_bit_flame', '8 Bit Flame', 'rare', 'crate', 'plate_8_bit_flame', '8 Bit Flame.png', undefined],
      ['plate_8_bit_void', '8 Bit Void', 'rare', 'crate', 'plate_8_bit_void', '8 Bit Void.png', undefined],
      ['plate_8_bit_arcane', '8 Bit Arcane', 'epic', 'crate', 'plate_8_bit_arcane', '8 Bit Arcane.png', undefined],
      ['plate_8_bit_earth', '8 Bit Earth', 'epic', 'crate', 'plate_8_bit_earth', '8 Bit Earth.png', undefined],
      ['plate_8_bit_frost', '8 Bit Frost', 'epic', 'crate', 'plate_8_bit_frost', '8 Bit Frost.png', undefined],
      ['plate_8_bit_standard', '8 Bit Standard', 'legendary', 'crate', 'plate_8_bit_standard', '8 Bit Standard Plate.png', undefined],
      // Card plates batch 9 (owner 2026-11-29).
      ['plate_driftwood', 'Driftwood', 'common', 'crate', 'plate_driftwood', 'Driftwood Plate.png', undefined],
      ['plate_hearth_brick', 'Hearth Brick', 'common', 'crate', 'plate_hearth_brick', 'Hearth Brick Plate.png', undefined],
      ['plate_tanned_leather', 'Tanned Leather', 'common', 'crate', 'plate_tanned_leather', 'Tanned Leather Plate.png', undefined],
      ['plate_iron_banded', 'Iron Banded', 'common', 'crate', 'plate_iron_banded', 'Iron Banded Plate.png', undefined],
      ['plate_slate', 'Slate', 'common', 'crate', 'plate_slate', 'Slate Plate.png', undefined],
      ['plate_wicker', 'Wicker', 'common', 'crate', 'plate_wicker', 'Wicker Plate.png', undefined],
      ['plate_cobblestone', 'Cobblestone', 'common', 'crate', 'plate_cobblestone', 'Cobblestone Plate.png', undefined],
      ['plate_parchment_scroll', 'Parchment Scroll', 'common', 'crate', 'plate_parchment_scroll', 'Parchment Scroll Plate.png', undefined],
      ['plate_pine_log', 'Pine Log', 'common', 'crate', 'plate_pine_log', 'Pine Log Plate.png', undefined],
      ['plate_sandstone', 'Sandstone', 'common', 'crate', 'plate_sandstone', 'Sandstone Plate.png', undefined],
      ['plate_old_bone', 'Old Bone', 'common', 'crate', 'plate_old_bone', 'Old Bone Plate.png', undefined],
      ['plate_copper_pipe', 'Copper Pipe', 'common', 'crate', 'plate_copper_pipe', 'Copper Pipe Plate.png', undefined],
      ['plate_clay_pot', 'Clay Pot', 'common', 'crate', 'plate_clay_pot', 'Clay Pot Plate.png', undefined],
      ['plate_toadstool', 'Toadstool', 'common', 'crate', 'plate_toadstool', 'Toadstool Plate.png', undefined],
      ['plate_coral_reef', 'Coral Reef', 'rare', 'crate', 'plate_coral_reef', 'Coral Reef Plate.png', undefined],
      ['plate_autumn_leaves', 'Autumn Leaves', 'rare', 'crate', 'plate_autumn_leaves', 'Autumn Leaves Plate.png', undefined],
      ['plate_blacksmiths_forge', "Blacksmith's Forge", 'rare', 'crate', 'plate_blacksmiths_forge', "Blacksmith's Forge Plate.png", undefined],
      ['plate_stained_glass', 'Stained Glass', 'epic', 'crate', 'plate_stained_glass', 'Stained Glass Plate.png', undefined],
      ['plate_clockwork', 'Clockwork', 'epic', 'crate', 'plate_clockwork', 'Clockwork Plate.png', undefined],
      ['plate_starfall', 'Starfall', 'ancient', 'crate', 'plate_starfall', 'Starfall Plate.png', undefined],
      // batch 10 (2026-12-22), the Holiday Pack's plates
      ['plate_gingerbread', 'Gingerbread', 'rare', 'crate', 'plate_gingerbread', 'Gingerbread Plate.png', undefined],
      ['plate_yule_garland', 'Yule Garland', 'legendary', 'crate', 'plate_yule_garland', 'Yule Garland Plate.png', undefined],
      // The Secret Plushie Plate (owner 2026-10-27): the Plushie Collector's reward, never in a crate.
      ['plate_plushie', 'Plushie', 'secret', 'achievement', 'plate_plushie', 'Plushie Plate.png', undefined],
    ]);
    expect(eligibleCrateCosmetics([]).map((c) => c.id)).not.toContain('plate_plushie');
    expect(eligibleCrateCosmetics([]).map((c) => c.id)).toContain('plate_aquarium_rocks');
    expect(eligibleCrateCosmetics(['plate_aquarium_rocks']).map((c) => c.id)).not.toContain('plate_aquarium_rocks');
  });
});

describe('the equip slot, the loadout and the snapshot', () => {
  it('card_plate is an account-wide slot (target \'\'), accepted by the inventory request parser', () => {
    expect(EQUIP_SLOTS).toContain('card_plate');
    expect(GLOBAL_EQUIP_SLOTS).toContain('card_plate');
    expect(validateInventoryBody({ action: 'equip_cosmetic', slot: 'card_plate', targetId: '', cosmeticId: 'plate_aquarium_rocks' }))
      .toEqual({ ok: true, request: { action: 'equip_cosmetic', slot: 'card_plate', targetId: '', cosmeticId: 'plate_aquarium_rocks' } });
    expect(validateInventoryBody({ action: 'equip_cosmetic', slot: 'card_plate', targetId: '', cosmeticId: null })).toMatchObject({ ok: true });
    expect(validateInventoryBody({ action: 'equip_cosmetic', slot: 'card_plate', targetId: 'k_pouchpincher', cosmeticId: 'plate_aquarium_rocks' })).toMatchObject({ ok: false, error: 'bad_target' });
  });

  it('the loadout row folds into the snapshot shape; a named target is ignored', () => {
    expect(loadoutFromRows([{ slot: 'card_plate', targetId: '', cosmeticId: 'plate_aquarium_rocks' }])).toEqual({ cardPlate: 'plate_aquarium_rocks' });
    expect(loadoutFromRows([{ slot: 'card_plate', target_id: '', cosmetic_id: 'plate_aquarium_rocks' }])).toEqual({ cardPlate: 'plate_aquarium_rocks' });
    expect(loadoutFromRows([{ slot: 'card_plate', targetId: 'warden', cosmeticId: 'plate_aquarium_rocks' }])).toEqual({});
  });

  it('a run records a LIVE plate (so the players you meet see it); a recorded snapshot keeps any well-formed id', () => {
    expect(snapshotForRun({ cardPlate: 'plate_aquarium_rocks' })).toEqual({ cardPlate: 'plate_aquarium_rocks' });
    expect(snapshotForRun({ cardPlate: 'plate_aquarium_rocks', portraitFrame: 'frame_fire' })).toEqual({ cardPlate: 'plate_aquarium_rocks', portraitFrame: 'frame_fire' });
    expect(snapshotForRun({ cardPlate: 'plate_nope' })).toBeNull();
    expect(snapshotForRun({ cardPlate: 'frame_fire' })).toBeNull();
    expect(parseCosmeticSnapshot({ cardPlate: 'plate_future' })).toEqual({ cardPlate: 'plate_future' });
    expect(parseCosmeticSnapshot({ cardPlate: 'bad id!' })).toBeNull();
  });

  it('cardPlateOf: the plate, or null for none / unknown / another category / retired (item or category)', () => {
    expect(cardPlateOf({ cardPlate: 'plate_aquarium_rocks' })?.id).toBe('plate_aquarium_rocks');
    expect(cardPlateOf(null)).toBeNull();
    expect(cardPlateOf({ cardPlate: 'plate_unknown' })).toBeNull();
    expect(cardPlateOf({ cardPlate: 'frame_water' })).toBeNull();
    setServerCatalogState({ retiredIds: ['plate_aquarium_rocks'], disabledCategories: [] });
    expect(cardPlateOf({ cardPlate: 'plate_aquarium_rocks' })).toBeNull();
    setServerCatalogState({ retiredIds: [], disabledCategories: ['card_plate'] });
    expect(cardPlateOf({ cardPlate: 'plate_aquarium_rocks' })).toBeNull();
  });
});
