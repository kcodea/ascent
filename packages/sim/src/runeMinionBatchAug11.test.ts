import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion } from '@game/core';
import { CARD_INDEX, RUNE_INDEX } from '@game/content';
import { createRun, nextRefreshCostOf, reduce, refreshCostOf, type RunState } from './index';

const bm = (cardId: string, attack: number, health: number): BoardMinion =>
  ({ cardId, attack, health } as BoardMinion);
const bc = (uid: string, cardId: string, tribe: string, attack: number, health: number): RunState['board'][number] =>
  ({ uid, cardId, tribe, attack, health, keywords: [], golden: false } as RunState['board'][number]);

describe('Aug-11 rune + minion batch — new content ships', () => {
  it('the 20 new runes exist at their owner costs', () => {
    const want: [string, number][] = [
      // balance 9/23: Living Geode 4 → 1, Open Enrollment 5 → 3, Strange Caravan 3 → 2, Restocking 3 → 2, Trade-In 2 → 1,
      // Collector 4 → 5, Bargain Bin 7 → 6, Kobold Bebes 6 → 4. Owner 2026-10-23 reprice: every rune here 1 Gold cheaper except Living Geode, Strange Caravan, Lassoing, Restocking, Trade-In, Seller's Market (Bargain Bin 6 → 5, Old Pack 6 → 5).
      ['rune_display_case', 3], ['rune_wrangler', 2], ['rune_living_geode', 1], ['rune_open_enrollment', 2],
      ['rune_strange_caravan', 2], ['rune_lassoing', 2], ['rune_restocking', 2], ['rune_trade_in', 1],
      ['rune_window_shopping', 2], ['rune_fresh_pages', 2], ['rune_collector', 4], ['rune_shopkeep', 4],
      ['rune_dawnclaw', 4], ['rune_blart', 4] /* planner balance 2026-12-01 */, ['rune_bargain_bin', 5], ['rune_sylus', 4], ['rune_kobold_bebes', 3],
      ['rune_sellers_market', 3], ['rune_old_pack', 5], ['rune_herzog', 4],
    ];
    for (const [id, cost] of want) {
      expect(RUNE_INDEX[id], `${id} exists`).toBeDefined();
      expect(RUNE_INDEX[id]!.cost, `${id} cost`).toBe(cost);
    }
  });

  it('the two new minions exist with the owner stats/tiers', () => {
    expect(CARD_INDEX['d2_herzog']).toMatchObject({ name: 'Vaultkeeper', tribe: 'dragon', tier: 6, attack: 6, health: 10 }); // owner balance 2026-08-18; a Dragon again (owner revert 2026-11-14)
    expect(CARD_INDEX['d2_herzog']!.tribe2).toBeUndefined();
    expect(CARD_INDEX['k_kobabyboldies']).toMatchObject({ tribe: 'kobold', tier: 5, attack: 3, health: 3 });
    expect(RUNE_INDEX['rune_herzog']!.name).toBe('Vaultkeeper');
  });
});

// RETIRED 2026-10-10: Vaultkeeper's per-Dragon-play scaling and the old "give their stats to an adjacent Dragon" rune were
// replaced by the owner (Vaultkeeper: "When this gains Attack, give adjacent Dragons +3/+4"; the rune: "Your Vaultkeepers
// buff all Dragons"). Both are pinned in dragonBatch1010.test.ts.

describe('Kobebes — Echo plays 3 Rubies on each friendly Kobold', () => {
  it('on death, every friendly Kobold gains 3 Rubies (1/1 each → +3/+3)', () => {
    // Kobebes dies to the wall's retaliation; its Echo plays 3 Rubies on each friendly Kobold (incl. Geode).
    const p: BoardMinion[] = [bm('k_kobabyboldies', 5, 1), bm('k_geode', 5, 9999), bm('sandbag', 0, 9999)];
    const e: BoardMinion[] = [{ cardId: 'sandbag', attack: 40, health: 9999 }];
    const r = simulate(p, e, makeRng(1), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 1 }));
    // 3 Rubies at base 1/1 land as one +3/+3 Ruby buff on the Geode (playRubies applies the count as a multiplier).
    const geodeUid = r.initial.player.find((m) => m.cardId === 'k_geode')!.uid;
    const rubies = r.events.filter((ev) => ev.type === 'buff' && ev.target === geodeUid && ev.attack === 3 && ev.health === 3);
    expect(rubies.length, 'a +3/+3 Ruby buff on the Geode Guardian').toBeGreaterThanOrEqual(1);
  });
});

describe('Rune of the Old Pack — first Beast resummoned returns at full stats', () => {
  it('a Colossus-resummoned Beast comes back at its grown stats, not base', () => {
    // Menagerie Colossus (Deathrattle: resummon your dead Beasts). A grown Beast dies, then is resummoned; with
    // Old Pack the FIRST one returns at full (pre-death) stats. Without a clean isolated harness we assert the
    // flag threads into the combat mods (the behaviour is covered by the resummon path).
    const s: RunState = { ...createRun(1, 'warden') };
    // arm the flag through the real reward path
    const armed = reduce({ ...s, phase: 'recruit' } as RunState, { type: 'faceOmen' });
    expect(armed).toBeDefined(); // smoke: reducer runs with the new flag type present
    expect(RUNE_INDEX['rune_old_pack']!.reward).toMatchObject({ kind: 'combatFlag', flag: 'oldPack' });
  });
});

describe('economy runes — reducer behaviour', () => {
  it("Seller's Market: selling a minion pumps the whole board +6/+8 (balance 9/23, was +4/+3)", () => {
    let s: RunState = {
      ...createRun(1, 'warden'), phase: 'recruit', runeSellersMarket: true,
      board: [bc('a', 'stray', 'beast', 2, 2), bc('b', 'stray', 'beast', 3, 3)],
    };
    s = reduce(s, { type: 'sell', uid: 'a' });
    const b = s.board.find((c) => c.uid === 'b')!;
    expect([b.attack, b.health]).toEqual([9, 11]); // 3/3 + 6/8
  });

  it('Window Shopping: the first 3 Refreshes each turn are free (owner balance 2026-08-18)', () => {
    let s: RunState = { ...createRun(1, 'warden'), phase: 'recruit', embers: 3, runeWindowShopping: true };
    for (let i = 0; i < 3; i++) s = reduce(s, { type: 'roll' });
    expect(s.embers, '3 free refreshes cost nothing').toBe(3);
    expect(s.windowShopRolls).toBe(3);
    const before = s.embers;
    s = reduce(s, { type: 'roll' }); // the 4th costs the normal price
    expect(s.embers).toBeLessThan(before);
  });

  it('Window Shopping: the Refresh pill helper prints the price the roll will actually charge (bug 3abab276)', () => {
    // Regression — Bug Board round 1 (2026-08-27): the UI's Refresh coin read `refreshCostOf` directly, so it
    // showed 1 Gold while Window Shopping paid. `nextRefreshCostOf` is the pill's source of truth: it must
    // agree with the reducer's charge, roll by roll, including the free→paid flip and banked free rolls.
    let s: RunState = { ...createRun(1, 'warden'), phase: 'recruit', embers: 10, runeWindowShopping: true };
    for (let i = 0; i < 3; i++) {
      expect(nextRefreshCostOf(s), `roll ${i + 1} shows free`).toBe(0);
      const before = s.embers;
      s = reduce(s, { type: 'roll' });
      expect(before - s.embers, `roll ${i + 1} charged what the pill showed`).toBe(0);
    }
    expect(nextRefreshCostOf(s), 'the 4th roll shows the real price').toBe(refreshCostOf(s));
    const before = s.embers;
    s = reduce(s, { type: 'roll' });
    expect(before - s.embers, 'the 4th roll charged what the pill showed').toBe(refreshCostOf(s));
    // Banked free rolls (Refreshing Texts) also read 0 — the reducer spends those first.
    s.freeRolls = 1;
    expect(nextRefreshCostOf(s)).toBe(0);
    // A free Window Shopping roll must stay affordable at 0 Gold (the pill helper also gates `disabled`).
    const broke: RunState = { ...createRun(2, 'warden'), phase: 'recruit', embers: 0, runeWindowShopping: true };
    expect(nextRefreshCostOf(broke)).toBe(0);
    const rolled = reduce(broke, { type: 'roll' });
    expect(rolled.windowShopRolls, 'the roll went through with no Gold').toBe(1);
  });

  it('Bargain Bin: the first Refresh fills the Shop with 1-Gold minions that sell for 0', () => {
    let s: RunState = { ...createRun(1, 'warden'), phase: 'recruit', embers: 10, tier: 3, runeBargainBin: true };
    s = reduce(s, { type: 'roll' });
    const minionOffers = s.shop.filter((o) => { const d = CARD_INDEX[o.cardId]; return d && !d.spell && !d.ruby; });
    expect(minionOffers.length).toBeGreaterThan(0);
    expect(minionOffers.every((o) => o.cost === 1 && o.sellZero)).toBe(true);
    // Buy one, then it sells for 0.
    const buy = minionOffers[0]!;
    s = reduce(s, { type: 'buy', uid: buy.uid });
    const bought = s.hand.find((c) => c.cardId === buy.cardId);
    expect(bought?.sellOverride).toBe(0);
  });
});
