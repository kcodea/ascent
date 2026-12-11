/** R-PROG-TITLE-GIFT-01 (owner 2026-11-25): "add a unique title not earnable called Game Breaker". */
import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from './achievements';
import { GAME_BREAKER_ROOK_TITLE_ID, GAME_BREAKER_TITLE_ID, EXODIA_TITLE_ID, HAPPY_BIRTHDAY_TITLE_ID, TRACKPAD_MASTER_TITLE_ID, cosmeticOf, eligibleCrateCosmetics, milestoneLevelOf } from './cosmetics';

describe('Game Breaker is a gift, never earned', () => {
  it('no chest, level or achievement gives it, and it is Secret', () => {
    const def = cosmeticOf(GAME_BREAKER_TITLE_ID)!;
    expect(def).toMatchObject({ category: 'title', name: 'Game Breaker', rarity: 'secret', look: 'lemon', active: true, acquisition: { type: 'event', id: 'gift' } });
    expect(eligibleCrateCosmetics([]).some((c) => c.id === def.id)).toBe(false);
    expect(milestoneLevelOf(def)).toBeNull();
    expect(ACHIEVEMENTS.some((a) => JSON.stringify(a.rewards).includes(def.id))).toBe(false);
  });

  it('the rook version (R-PROG-TITLE-GIFT-02, owner 2026-11-29) is its own gift item with the same name and the rook look', () => {
    const def = cosmeticOf(GAME_BREAKER_ROOK_TITLE_ID)!;
    expect(def).toMatchObject({ id: 'title_game_breaker_rook', category: 'title', name: 'Game Breaker', rarity: 'secret', look: 'rook', active: true, acquisition: { type: 'event', id: 'gift' } });
    expect(eligibleCrateCosmetics([]).some((c) => c.id === def.id)).toBe(false);
    expect(milestoneLevelOf(def)).toBeNull();
    expect(ACHIEVEMENTS.some((a) => JSON.stringify(a.rewards).includes(def.id))).toBe(false);
  });
});

describe('Happy Birthday is a gift, never earned (R-PROG-TITLE-GIFT-03, owner 2026-11-30)', () => {
  it('no chest, level or achievement gives it, it is Secret, and it has the birthday look', () => {
    const def = cosmeticOf(HAPPY_BIRTHDAY_TITLE_ID)!;
    expect(def).toMatchObject({ id: 'title_happy_birthday', category: 'title', name: 'Happy Birthday', rarity: 'secret', look: 'birthday', active: true, acquisition: { type: 'event', id: 'gift' } });
    expect(eligibleCrateCosmetics([]).some((c) => c.id === def.id)).toBe(false);
    expect(milestoneLevelOf(def)).toBeNull();
    expect(ACHIEVEMENTS.some((a) => JSON.stringify(a.rewards).includes(def.id))).toBe(false);
  });
});

describe('EXODIA is a gift, never earned (R-PROG-TITLE-GIFT-04, owner 2026-12-05)', () => {
  it('no chest, level or achievement gives it, it is Secret, and it has the exodia look', () => {
    const def = cosmeticOf(EXODIA_TITLE_ID)!;
    expect(def).toMatchObject({ id: 'title_exodia', category: 'title', name: 'EXODIA', rarity: 'secret', look: 'exodia', active: true, acquisition: { type: 'event', id: 'gift' } });
    expect(eligibleCrateCosmetics([]).some((c) => c.id === def.id)).toBe(false);
    expect(milestoneLevelOf(def)).toBeNull();
    expect(ACHIEVEMENTS.some((a) => JSON.stringify(a.rewards).includes(def.id))).toBe(false);
  });
});

describe('Trackpad Master is a gift, never earned (R-PROG-TITLE-GIFT-05, owner 2026-12-10)', () => {
  it('no chest, level or achievement gives it, it is Secret, and it has the trackpad look', () => {
    const def = cosmeticOf(TRACKPAD_MASTER_TITLE_ID)!;
    expect(def).toMatchObject({ id: 'title_trackpad_master', category: 'title', name: 'Trackpad Master', rarity: 'secret', look: 'trackpad', active: true, acquisition: { type: 'event', id: 'gift' } });
    expect(eligibleCrateCosmetics([]).some((c) => c.id === def.id)).toBe(false);
    expect(milestoneLevelOf(def)).toBeNull();
    expect(ACHIEVEMENTS.some((a) => JSON.stringify(a.rewards).includes(def.id))).toBe(false);
  });
});
