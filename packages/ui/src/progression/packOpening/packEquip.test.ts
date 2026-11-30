// R-PROG-PACK-18: the pack end screen's Equip button: which pulled cards get one, whether it reads Equipped, and the
// one call that wears each kind of item.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PackCard } from '@game/progression';

const calls: unknown[][] = [];
vi.mock('../progressionStore', () => ({
  equipCosmetic: (...a: unknown[]) => { calls.push(['cosmetic', ...a]); return Promise.resolve(true); },
  equipTitle: (...a: unknown[]) => { calls.push(['title', ...a]); return Promise.resolve(true); },
}));

import { cosmeticOf } from '@game/progression';
import { equippableDef, isWorn, packEquipFor } from './packEquip';

const card = (rewardId: string, duplicate = false): PackCard =>
  ({ rewardId, rarity: 'common', guaranteed: false, duplicate: duplicate ? { aether: 5 } : null }) as PackCard;

beforeEach(() => { calls.length = 0; });

describe('pack end screen Equip (R-PROG-PACK-18)', () => {
  it('a new wearable item gets a button; a duplicate, an emote and an unknown id get none', () => {
    expect(equippableDef(card('plate_8_bit_standard'))?.id).toBe('plate_8_bit_standard');
    expect(equippableDef(card('skin_albus_1'))?.id).toBe('skin_albus_1');
    expect(equippableDef(card('title_wanderer'))?.id).toBe('title_wanderer');
    expect(equippableDef(card('plate_8_bit_standard', true))).toBeNull();
    expect(equippableDef(card('emote_hi'))).toBeNull();
    expect(equippableDef(card('nope_not_an_item'))).toBeNull();
  });

  it('reads Equipped when the profile already wears it in that slot', () => {
    const plate = cosmeticOf('plate_8_bit_standard')!;
    const skin = cosmeticOf('skin_albus_1')!;
    const title = cosmeticOf('title_wanderer')!;
    const profile = {
      equippedTitleId: 'title_wanderer',
      loadout: { cardPlate: 'plate_8_bit_standard', heroSkinByHeroId: { albus: 'skin_albus_1' } },
    };
    expect(isWorn(plate, profile)).toBe(true);
    expect(isWorn(skin, profile)).toBe(true);
    expect(isWorn(title, profile)).toBe(true);
    expect(isWorn(plate, { equippedTitleId: null, loadout: {} })).toBe(false);
    expect(isWorn(plate, null)).toBe(false);
    const eq = packEquipFor(profile);
    expect(eq.state(card('plate_8_bit_standard'))).toBe('equipped');
    expect(eq.state(card('skin_warden_1'))).toBe('equip');
    expect(eq.state(card('emote_hi'))).toBeNull();
    expect(eq.state(card('skin_warden_1', true))).toBeNull();
  });

  it('wears each kind through the same calls the Collection uses', async () => {
    const eq = packEquipFor(null);
    await eq.equip(card('plate_8_bit_standard'));
    await eq.equip(card('skin_albus_1'));
    await eq.equip(card('skin_blackbelt_1'));
    await eq.equip(card('title_wanderer'));
    expect(await eq.equip(card('emote_hi'))).toBe(false);
    expect(calls).toEqual([
      ['cosmetic', 'card_plate', '', 'plate_8_bit_standard'],
      ['cosmetic', 'hero_skin', 'albus', 'skin_albus_1'],
      ['cosmetic', 'minion_skin', 'blackbelt', 'skin_blackbelt_1'],
      ['title', 'title_wanderer'],
    ]);
  });

  it('R-PROG-PACK-19: with an assign action, a NEW emote reads assign; a duplicate emote still gets nothing', () => {
    const go = vi.fn();
    const eq = packEquipFor(null, go);
    expect(eq.state(card('emote_hi'))).toBe('assign');
    expect(eq.state(card('emote_hi', true))).toBeNull();
    expect(eq.state(card('plate_8_bit_standard'))).toBe('equip');
    expect(eq.assignEmote).toBe(go);
    expect(packEquipFor(null).state(card('emote_hi'))).toBeNull();
  });
});
