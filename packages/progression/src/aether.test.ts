import { describe, expect, it } from 'vitest';
import {
  CRATE_TIERS, DEFAULT_AETHER_ECONOMY, ZERO_AETHER, aetherForSettlement, milestoneLevelsThrough, parseAetherEconomy,
} from './aether';

describe('aetherForSettlement', () => {
  it('ranked pays base + placement', () => {
    expect(aetherForSettlement({ mode: 'ranked', placement: 1 })).toEqual({ base: 250, placement: 700, total: 950 });
    expect(aetherForSettlement({ mode: 'ranked', placement: 2 }).total).toBe(650);
    expect(aetherForSettlement({ mode: 'ranked', placement: 8 })).toEqual({ base: 250, placement: 0, total: 250 });
    expect(aetherForSettlement({ mode: 'ranked', placement: null })).toEqual(ZERO_AETHER);
  });

  it('versus pays complete + win', () => {
    expect(aetherForSettlement({ mode: 'versus', placement: 1 })).toEqual({ base: 125, placement: 225, total: 350 });
    expect(aetherForSettlement({ mode: 'versus', placement: 2 })).toEqual({ base: 125, placement: 0, total: 125 });
    expect(aetherForSettlement({ mode: 'versus', placement: null })).toEqual({ base: 125, placement: 0, total: 125 });
  });

  it('practice and tutorial pay nothing', () => {
    for (const mode of ['practice', 'tutorial'] as const) {
      for (const placement of [null, 1, 2, 4, 8]) {
        expect(aetherForSettlement({ mode, placement })).toEqual(ZERO_AETHER);
      }
    }
  });

  it('a non-terminal game pays nothing', () => {
    expect(aetherForSettlement({ mode: 'ranked', placement: 1, terminal: false })).toEqual(ZERO_AETHER);
  });

  // Owner 2026-12-01: "lets make spectating a game award the spectator with 100 aether. 100 aether bonus if the player
  // comes in first"; then, asked about Versus: "Ranked only" (R-PROG-SPECTATE-AETHER-01).
  it('watching a live ranked game to its end pays 100, +100 when the watched player finished 1st', () => {
    expect(aetherForSettlement({ mode: 'spectate', placement: null, watched: { kind: 'lobby', placement: 1 } })).toEqual({ base: 100, placement: 100, total: 200 });
    for (const placement of [2, 4, 8, null]) {
      expect(aetherForSettlement({ mode: 'spectate', placement: null, watched: { kind: 'lobby', placement } })).toEqual({ base: 100, placement: 0, total: 100 });
    }
  });

  it('watching Versus pays no Aether, whoever won (Ranked only)', () => {
    for (const kind of ['versus', 'group'] as const) {
      expect(aetherForSettlement({ mode: 'spectate', placement: null, watched: { kind, placement: 1 } })).toEqual(ZERO_AETHER);
    }
    expect(aetherForSettlement({ mode: 'spectate', placement: null })).toEqual(ZERO_AETHER);
    expect(aetherForSettlement({ mode: 'spectate', placement: null, terminal: false, watched: { kind: 'lobby', placement: 1 } })).toEqual(ZERO_AETHER);
  });

  it('the watch pay follows a retuned economy', () => {
    const eco = { ...DEFAULT_AETHER_ECONOMY, spectateWatch: 40, spectateFirst: 15 };
    expect(aetherForSettlement({ mode: 'spectate', placement: null, watched: { kind: 'lobby', placement: 1 } }, eco)).toEqual({ base: 40, placement: 15, total: 55 });
  });
});

describe('default economy', () => {
  it('matches the spec', () => {
    expect(CRATE_TIERS).toEqual(['standard', 'rare', 'epic', 'legendary', 'ancient']);
    expect(DEFAULT_AETHER_ECONOMY.cratePrice).toEqual({ standard: 100, rare: 200, epic: 400, legendary: 600, ancient: 900 });
    expect(DEFAULT_AETHER_ECONOMY.focusFeePercent).toEqual([100, 60, 40, 25, 15, 10, 5]);
    // owner 2026-11-28: Aether from playing x5 ("payout only means from playing ascent, keep the refund the same")
    expect(DEFAULT_AETHER_ECONOMY.rankedBase).toBe(250);
    expect(DEFAULT_AETHER_ECONOMY.rankedPlacementBonus).toEqual([700, 400, 225, 175, 125, 75, 50, 0]);
    expect(DEFAULT_AETHER_ECONOMY.versusComplete).toBe(125);
    expect(DEFAULT_AETHER_ECONOMY.versusWin).toBe(225);
    expect(DEFAULT_AETHER_ECONOMY.gauntletFirstClear).toBe(1000);
    expect(DEFAULT_AETHER_ECONOMY.milestoneEvery).toBe(10);
    // owner 2026-12-01: watching a ranked game pays 100, +100 for a 1st
    expect(DEFAULT_AETHER_ECONOMY.spectateWatch).toBe(100);
    expect(DEFAULT_AETHER_ECONOMY.spectateFirst).toBe(100);
    expect(DEFAULT_AETHER_ECONOMY.version).toBe(3);
  });
});

describe('parseAetherEconomy', () => {
  const clone = () => JSON.parse(JSON.stringify(DEFAULT_AETHER_ECONOMY));

  it('round-trips the default', () => {
    expect(parseAetherEconomy(clone())).toEqual(DEFAULT_AETHER_ECONOMY);
  });

  it('rejects junk', () => {
    const negative = clone(); negative.cratePrice.rare = -1;
    expect(parseAetherEconomy(negative)).toBeNull();

    const missingTier = clone(); delete missingTier.cratePrice.ancient;
    expect(parseAetherEconomy(missingTier)).toBeNull();

    const shortBonus = clone(); shortBonus.rankedPlacementBonus = shortBonus.rankedPlacementBonus.slice(0, 7);
    expect(parseAetherEconomy(shortBonus)).toBeNull();

    const fractional = clone(); fractional.versusWin = 45.5;
    expect(parseAetherEconomy(fractional)).toBeNull();

    expect(parseAetherEconomy(null)).toBeNull();
    expect(parseAetherEconomy('nope')).toBeNull();
  });

  it('a row from before the spectating keys reads them as 0 (that server pays nothing for watching); a bad one is refused', () => {
    const old = clone(); delete old.spectateWatch; delete old.spectateFirst;
    expect(parseAetherEconomy(old)).toEqual({ ...DEFAULT_AETHER_ECONOMY, spectateWatch: 0, spectateFirst: 0 });
    const negative = clone(); negative.spectateWatch = -5;
    expect(parseAetherEconomy(negative)).toBeNull();
    const text = clone(); text.spectateFirst = '100';
    expect(parseAetherEconomy(text)).toBeNull();
  });
});

describe('milestoneLevelsThrough', () => {
  it('milestones every 10', () => {
    expect(milestoneLevelsThrough(9)).toEqual([]);
    expect(milestoneLevelsThrough(34)).toEqual([10, 20, 30]);
    expect(milestoneLevelsThrough(40)).toEqual([10, 20, 30, 40]);
  });
});
