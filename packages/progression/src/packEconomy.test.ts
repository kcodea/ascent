import { describe, expect, it } from 'vitest';
import { DEFAULT_PACK_ECONOMY, PACK_LAUNCH_GRANT, PACK_ROLL_VERSION, lastCardOdds, parsePackEconomy, rarityPackOdds } from './packEconomy';
import { nextShopRefresh, shopWindowId } from './packShop';

const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(DEFAULT_PACK_ECONOMY));

describe('DEFAULT_PACK_ECONOMY', () => {
  it('carries the owner values', () => {
    const e = DEFAULT_PACK_ECONOMY;
    expect(e.version).toBe(1);
    expect(e.rarityPackPrice).toEqual({ common: 200, rare: 350, epic: 600, legendary: 1000, ancient: 1700 }); // owner 2026-12-04: doubled
    expect(e.themedPackPrice).toBe(400);
    expect(e.categoryPackPrice).toEqual({ card_plate: 700, hero_attack: 1600 }); // owner 2026-11-28, doubled 2026-12-04
    expect(e.duplicateAether).toEqual({ common: 10, rare: 20, epic: 60, legendary: 100, ancient: 170 }); // owner 2026-12-04: Common 10, Rare 20
    // owner 2026-12-02, per mille: 55 / 35 / 7.5 / 2 / 0.5 (was 45 / 32 / 15 / 6 / 2 percent, and 35 / 31 / 22 / 9 / 3 before that)
    expect(e.standardOddsPermille).toEqual({ common: 550, rare: 350, epic: 75, legendary: 20, ancient: 5 });
    // owner 2026-12-02: the Epic pack's card 5 85 / 12 / 3, the Legendary pack's 93 / 7 (R-PROG-PACK-27); no other row
    expect(e.lastCardOddsPermille).toEqual({
      epic: { common: 0, rare: 0, epic: 850, legendary: 120, ancient: 30 },
      legendary: { common: 0, rare: 0, epic: 0, legendary: 930, ancient: 70 },
    });
    expect([e.rewardEvery, e.rewardRarity, e.levelPackEvery, e.levelPackRarity, e.freePackRarity]).toEqual([15, 'epic', 5, 'legendary', 'rare']);
    expect(e.welcomePacks).toEqual({ common: 5, rare: 2, epic: 1, legendary: 1, ancient: 0 });
    expect([e.counterTypes, e.stackMax, e.refreshHours, e.refreshZone]).toEqual([5, 8, 3, 'America/New_York']); // 3 hours: owner 2026-12-04
    expect([e.featuredDeals, e.dealOff, e.dealStock]).toEqual([4, { min: 20, max: 60, step: 5 }, { min: 2, max: 5 }]);
    expect(PACK_LAUNCH_GRANT).toBe(3000);
    expect(e.skinCapPercent).toBe(45); // owner 2026-11-30
    expect(PACK_ROLL_VERSION).toBe(6);
    expect(DEFAULT_PACK_ECONOMY.holoPermille).toBe(10); // 1% (owner 2026-12-04, R-PROG-PACK-HOLO-01)
  });
});

describe('parsePackEconomy', () => {
  it('round-trips the default through JSON', () => {
    expect(parsePackEconomy(JSON.parse(JSON.stringify(DEFAULT_PACK_ECONOMY)))).toEqual(DEFAULT_PACK_ECONOMY);
  });
  it('rejects malformed documents', () => {
    expect(parsePackEconomy(null)).toBeNull();
    expect(parsePackEconomy('x')).toBeNull();
    const noPrice = clone(); delete noPrice.themedPackPrice;
    expect(parsePackEconomy(noPrice)).toBeNull();
    // per-category prices: absent is none; a bad key or value rejects the document
    const noCat = clone(); delete noCat.categoryPackPrice;
    expect(parsePackEconomy(noCat)!.categoryPackPrice).toEqual({});
    expect(parsePackEconomy({ ...clone(), categoryPackPrice: { nope: 5 } })).toBeNull();
    expect(parsePackEconomy({ ...clone(), categoryPackPrice: { emote: -1 } })).toBeNull();
    expect(parsePackEconomy({ ...clone(), categoryPackPrice: [1] })).toBeNull();
    // the minion-skin cap: absent is no cap (100); otherwise a whole percent
    const noCap = clone(); delete noCap.skinCapPercent;
    expect(parsePackEconomy(noCap)!.skinCapPercent).toBe(100);
    expect(parsePackEconomy({ ...clone(), skinCapPercent: 0 })!.skinCapPercent).toBe(0);
    for (const bad of [-1, 101, 45.5, '45', null]) expect(parsePackEconomy({ ...clone(), skinCapPercent: bad })).toBeNull();
    const negative = clone(); (negative.duplicateAether as Record<string, number>).epic = -1;
    expect(parsePackEconomy(negative)).toBeNull();
    const odds = clone(); (odds.standardOddsPermille as Record<string, number>).common = 551;
    expect(parsePackEconomy(odds)).toBeNull();
    const percent = clone(); delete percent.standardOddsPermille; percent.standardOdds = { common: 45, rare: 32, epic: 15, legendary: 6, ancient: 2 };
    expect(parsePackEconomy(percent), 'the retired percent key is not read').toBeNull();
    const half = clone(); (half.standardOddsPermille as Record<string, number>).epic = 74.5;
    expect(parsePackEconomy(half), 'per mille is whole numbers').toBeNull();
    // card-5 rows: absent is none; each keyed by a rarity, 1000 in all, 0 below its floor
    const noRows = clone(); delete noRows.lastCardOddsPermille;
    expect(parsePackEconomy(noRows)!.lastCardOddsPermille).toEqual({});
    const row = (v: number[]) => ({ common: v[0], rare: v[1], epic: v[2], legendary: v[3], ancient: v[4] });
    expect(parsePackEconomy({ ...clone(), lastCardOddsPermille: { rare: row([0, 800, 150, 40, 10]) } })!.lastCardOddsPermille.rare).toEqual(row([0, 800, 150, 40, 10]));
    expect(parsePackEconomy({ ...clone(), lastCardOddsPermille: { epic: row([0, 0, 850, 120, 31]) } }), 'not 1000').toBeNull();
    expect(parsePackEconomy({ ...clone(), lastCardOddsPermille: { epic: row([0, 10, 840, 120, 30]) } }), 'below its floor').toBeNull();
    expect(parsePackEconomy({ ...clone(), lastCardOddsPermille: { secret: row([0, 0, 850, 120, 30]) } }), 'not a rarity').toBeNull();
    expect(parsePackEconomy({ ...clone(), lastCardOddsPermille: [1] })).toBeNull();
    expect(parsePackEconomy({ ...clone(), stackMax: 0 })).toBeNull();
    const unknownKey = clone(); (unknownKey.rarityPackPrice as Record<string, number>).secret = 5;
    expect(parsePackEconomy(unknownKey)).toBeNull();
    expect(parsePackEconomy({ ...clone(), rewardRarity: 'secret' })).toBeNull();
    expect(parsePackEconomy({ ...clone(), refreshHours: 5 })).toBeNull();
    expect(parsePackEconomy({ ...clone(), dealStock: { min: 6, max: 5 } })).toBeNull();
  });
});

describe('rarityPackOdds', () => {
  it('shows the Standard odds for cards 1-4 and card 5 at the pack row, else the floor-renormalized Standard odds', () => {
    const o = rarityPackOdds('rare');
    expect(o.cards).toEqual({ common: 55, rare: 35, epic: 7.5, legendary: 2, ancient: 0.5 });
    // no Rare row: 350 / 75 / 20 / 5 of 450
    expect(o.last).toEqual({ common: 0, rare: 77.8, epic: 16.7, legendary: 4.4, ancient: 1.1 });
    expect(rarityPackOdds('common').last).toEqual(o.cards);
    // R-PROG-PACK-27 (owner 2026-12-02): the Epic and Legendary packs' own card-5 rows
    expect(rarityPackOdds('epic').last).toEqual({ common: 0, rare: 0, epic: 85, legendary: 12, ancient: 3 });
    expect(rarityPackOdds('legendary').last).toEqual({ common: 0, rare: 0, epic: 0, legendary: 93, ancient: 7 });
    expect(rarityPackOdds('ancient').last).toEqual({ common: 0, rare: 0, epic: 0, legendary: 0, ancient: 100 });
    for (const r of ['common', 'rare', 'epic', 'legendary', 'ancient'] as const) expect(rarityPackOdds(r).cards).toEqual(o.cards);
  });
  it('lastCardOdds: the pack row, else the Standard odds zeroed below the floor', () => {
    expect(lastCardOdds('epic')).toBe(DEFAULT_PACK_ECONOMY.lastCardOddsPermille.epic);
    expect(lastCardOdds('rare')).toEqual({ common: 0, rare: 350, epic: 75, legendary: 20, ancient: 5 });
    expect(lastCardOdds('common')).toEqual(DEFAULT_PACK_ECONOMY.standardOddsPermille);
  });
});

describe('the shop window', () => {
  it('names the window in Eastern wall-clock time across the spring-forward day', () => {
    expect(shopWindowId(new Date('2026-03-08T06:59:00Z'))).toBe('2026-03-08T00');
    expect(shopWindowId(new Date('2026-03-08T10:00:00Z'))).toBe('2026-03-08T06');
    // 3-hour windows (owner 2026-12-04): 2am never happens that day, so 12am-3am is 2 hours long and 3am is already EDT
    expect(nextShopRefresh(new Date('2026-03-08T06:59:00Z'))).toBe(Date.parse('2026-03-08T07:00:00Z'));
    expect(shopWindowId(new Date('2026-03-08T07:00:00Z'))).toBe('2026-03-08T03');
  });
});

/**
 * R-PROG-PACK-30 (owner 2026-12-04: "i want to double across the board", "commons should return 10 and rare 20"): a pack
 * whose every card is a duplicate never returns more Aether than its full price. Exact expectation, not a sample: cards
 * 1-4 roll the Standard odds, card 5 a Rarity pack's `lastCardOdds`, each paying `duplicateAether` of its own rarity, plus
 * this purchase's share of the reward pack (the reward rarity's pack, every `rewardEvery` buys). A Category / Themed pack's
 * card 5 draws its own pool, whose rarity can fall back upward, so it is bounded by the largest refund. Found live: with
 * the old 100 / 175 prices and 20 / 35 refunds a Common pack returned ~167 per 100 spent and a Rare ~101.
 */
describe('R-PROG-PACK-30: a pack of duplicates never returns more Aether than it costs', () => {
  const e = DEFAULT_PACK_ECONOMY;
  const RARITIES = ['common', 'rare', 'epic', 'legendary', 'ancient'] as const;
  const perCard = (odds: Record<string, number>): number => {
    const total = RARITIES.reduce((a, r) => a + (odds[r] ?? 0), 0);
    return RARITIES.reduce((a, r) => a + ((odds[r] ?? 0) / total) * e.duplicateAether[r], 0);
  };
  const filler = 4 * perCard(e.standardOddsPermille);
  const rarityPack = (floor: (typeof RARITIES)[number]): number => filler + perCard(lastCardOdds(floor, e));
  const rewardShare = rarityPack(e.rewardRarity) / e.rewardEvery;

  it('every Rarity pack returns less than its full price, the reward share included', () => {
    for (const r of RARITIES) {
      const back = rarityPack(r) + rewardShare;
      expect(back, `${r}: ${back.toFixed(1)} back for ${e.rarityPackPrice[r]}`).toBeLessThan(e.rarityPackPrice[r]);
    }
  });

  it('every Category and Themed pack returns less than its price even if card 5 is the largest refund', () => {
    const worst = filler + Math.max(...RARITIES.map((r) => e.duplicateAether[r])) + rewardShare;
    for (const price of [e.themedPackPrice, ...Object.values(e.categoryPackPrice)]) expect(worst, `${worst.toFixed(1)} vs ${price}`).toBeLessThan(price!);
  });

  it('the Common pack, the cheapest, returns at most about 55 per 100 spent (owner values 2026-12-04)', () => {
    expect((rarityPack('common') + rewardShare) / e.rarityPackPrice.common).toBeLessThan(0.6);
  });
});
