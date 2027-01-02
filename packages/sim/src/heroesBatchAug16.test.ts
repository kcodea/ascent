import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, getHero, type RunState } from './index';

/** Owner hero batch 2026-08-16 — Emerald Warden (Vanguard), Underdweller (Soulkeeper), Albus (Empowerment). */

const at = (over: Partial<RunState>): RunState =>
  ({ ...createRun(7), phase: 'recruit', ...over }) as RunState;

describe('Emerald Warden — Vanguard', () => {
  it('is a 1-armor passive', () => {
    const h = getHero('emeraldwarden');
    expect([h.armor, h.power.kind, h.power.passive]).toEqual([11, 'vanguard', true]); // owner balance 2026-11-30: 3 -> 1
  });

  it('hands you a minion of the tier you JUST reached, not the one you left', () => {
    const s = at({ heroId: 'emeraldwarden', embers: 20, tier: 1, upgradeCost: 5, hand: [] });
    const after = reduce(s, { type: 'upgrade' } as never);
    expect(after.tier, 'the tavern went up').toBe(2);
    expect(after.hand.length, 'exactly one minion granted').toBe(1);
    const def = CARD_INDEX[after.hand[0]!.cardId]!;
    expect(def.tier, 'from the NEW tier').toBe(2);
    expect(def.spell ?? false, 'a minion, never a spell').toBe(false);
  });

  it('pays out on every tier-up, not just the first', () => {
    let s = at({ heroId: 'emeraldwarden', embers: 40, tier: 1, upgradeCost: 5, hand: [] });
    s = reduce(s, { type: 'upgrade' } as never);
    s = { ...s, embers: 40 } as RunState;
    s = reduce(s, { type: 'upgrade' } as never);
    expect([s.tier, s.hand.length]).toEqual([3, 2]);
    expect(CARD_INDEX[s.hand[1]!.cardId]!.tier).toBe(3);
  });

  it('grants nothing to a hero without the power (the passive is hero-gated)', () => {
    const s = at({ heroId: 'indy', embers: 20, tier: 1, upgradeCost: 5, hand: [] });
    expect(reduce(s, { type: 'upgrade' } as never).hand.length).toBe(0);
  });
});

describe('Underdweller — Soulkeeper', () => {
  const combat = (deaths: Array<{ uid: string; cardId: string }>, extra: object = {}): object => ({
    result: 'win', playerDamage: 0, playerDeathrattles: 0,
    initial: { player: deaths.map((d) => ({ ...d, name: d.cardId, tribe: 'beast', attack: 1, health: 1, keywords: [] })), enemy: [] },
    events: deaths.map((d) => ({ type: 'death', target: d.uid, side: 'player' })),
    ...extra,
  });

  it('is a 23-armor, 2-Gold untargeted power', () => {
    const h = getHero('underdweller');
    expect([h.armor, h.power.kind, h.power.cost, h.power.untargeted]).toEqual([23, 'soulkeeper', 2, true]); // owner balance 2026-08-16: 3 -> 2
  });

  it('offers a Discover built from what died last combat', () => {
    const s = at({
      heroId: 'underdweller', embers: 10, heroReady: true, hand: [],
      lastCombat: combat([{ uid: 'p1', cardId: 'stray' }, { uid: 'p2', cardId: 'alley' }]) as never,
    });
    const after = reduce(s, { type: 'heroPower' } as never);
    expect(after.discover, 'a Discover opened').toBeTruthy();
    expect(new Set(after.discover), 'exactly the dead').toEqual(new Set(['stray', 'alley']));
    expect(after.embers, '2 Gold charged').toBe(8);
  });

  it('Rune of the Wishbone: the second Discover is from the same dead, each offered once (R-SOULKEEPER-REPEAT-01)', () => {
    const s = at({
      heroId: 'underdweller', embers: 10, heroReady: true, hand: [], runeWishbone: true, tier: 6,
      lastCombat: combat([{ uid: 'p1', cardId: 'stray' }, { uid: 'p2', cardId: 'alley' }, { uid: 'p3', cardId: 'stray' }]) as never,
    });
    const first = reduce(s, { type: 'heroPower' } as never);
    const second = reduce(first, { type: 'discover', index: 0 } as never);
    expect(second.discover, 'the second Discover opened').toBeTruthy();
    expect([...second.discover!].sort()).toEqual(['alley', 'stray']);
  });

  it('reaches BOTH sides of the board (the owner ruling)', () => {
    const s = at({
      heroId: 'underdweller', embers: 10, heroReady: true, hand: [],
      lastCombat: {
        result: 'win', playerDamage: 0, playerDeathrattles: 0,
        initial: {
          player: [{ uid: 'p1', cardId: 'stray', name: 'x', tribe: 'beast', attack: 1, health: 1, keywords: [] }],
          enemy: [{ uid: 'e1', cardId: 'alley', name: 'y', tribe: 'beast', attack: 1, health: 1, keywords: [] }],
        },
        events: [
          { type: 'death', target: 'p1', side: 'player' },
          { type: 'death', target: 'e1', side: 'enemy' },
        ],
      } as never,
    });
    const after = reduce(s, { type: 'heroPower' } as never);
    expect(new Set(after.discover)).toEqual(new Set(['stray', 'alley']));
  });

  it('counts a Rise death: the minion still died before it came back (R-SOULKEEPER-POOL-01)', () => {
    const s = at({
      heroId: 'underdweller', embers: 10, heroReady: true, hand: [],
      lastCombat: combat([], {
        initial: { player: [{ uid: 'p1', cardId: 'stray', name: 'x', tribe: 'beast', attack: 1, health: 1, keywords: [] }], enemy: [] },
        events: [{ type: 'death', target: 'p1', side: 'player', rise: true }],
      }) as never,
    });
    const after = reduce(s, { type: 'heroPower' } as never);
    expect(after.discover, 'the risen minion is offered').toEqual(['stray']);
    expect(after.embers, '2 Gold charged').toBe(8);
  });

  it('a minion that died twice is in the pool twice, but the options stay distinct (R-SOULKEEPER-POOL-01)', () => {
    // 'stray' dies 4 times, four other minions die once: 8 entries, 5 distinct cards.
    const others = Object.values(CARD_INDEX)
      .filter((c) => !c.spell && !c.ruby && c.id !== 'stray' && c.id !== 'alley')
      .slice(0, 3).map((c) => c.id);
    const deaths = [
      { uid: 'p1', cardId: 'stray' }, { uid: 'p2', cardId: 'stray' }, { uid: 'p3', cardId: 'stray' }, { uid: 'p4', cardId: 'stray' },
      { uid: 'p5', cardId: 'alley' }, ...others.map((cardId, i) => ({ uid: `q${i}`, cardId })),
    ];
    expect(deaths.length, 'fixture').toBe(8);
    let strayOffered = 0;
    let alleyOffered = 0;
    const N = 300;
    for (let seed = 1; seed <= N; seed++) {
      const s = { ...createRun(seed), phase: 'recruit', heroId: 'underdweller', embers: 10, heroReady: true, hand: [], lastCombat: combat(deaths) } as unknown as RunState;
      const offer = reduce(s, { type: 'heroPower' } as never).discover ?? [];
      expect(new Set(offer).size, 'no card offered twice').toBe(offer.length);
      if (offer.includes('stray')) strayOffered++;
      if (offer.includes('alley')) alleyOffered++;
    }
    expect(strayOffered, 'the four-time death is offered far more often than a one-time death').toBeGreaterThan(alleyOffered * 1.3);
  });

  it('is a full no-op when nothing died — the charge is not spent', () => {
    const s = at({ heroId: 'underdweller', embers: 10, heroReady: true, hand: [] });
    const after = reduce(s, { type: 'heroPower' } as never);
    expect([after.discover, after.embers, after.heroReady]).toEqual([undefined, 10, true]);
  });
});

describe('Albus — Empowerment', () => {
  it('is a 14-armor, 1-Gold targeted power', () => {
    const h = getHero('albus');
    expect([h.armor, h.power.kind, h.power.cost]).toEqual([24, 'empowerment', 1]);
    expect(h.power.passive ?? false, 'active, not passive').toBe(false);
  });

  it('offers a Discover from the tier ABOVE the targeted Shop minion', () => {
    const base = createRun(9) as RunState;
    const offer = base.shop.find((o) => {
      const d = CARD_INDEX[o.cardId];
      return d && !d.spell && !d.ruby;
    })!;
    const s = { ...base, phase: 'recruit', heroId: 'albus', embers: 10, heroReady: true, tier: 3 } as RunState;
    const after = reduce(s, { type: 'heroPower', uid: offer.uid } as never);
    const srcTier = CARD_INDEX[offer.cardId]!.tier;
    expect(after.discover, 'a Discover opened').toBeTruthy();
    for (const id of after.discover!) expect(CARD_INDEX[id]!.tier, 'one tier up').toBe(srcTier + 1);
    expect(after.discoverIntoShopUid, 'aimed back at the offer it will replace').toBe(offer.uid);
  });

  it('the pick REPLACES the Shop offer instead of going to hand', () => {
    const base = createRun(9) as RunState;
    const offer = base.shop.find((o) => {
      const d = CARD_INDEX[o.cardId];
      return d && !d.spell && !d.ruby;
    })!;
    const idx = base.shop.findIndex((o) => o.uid === offer.uid);
    const s = { ...base, phase: 'recruit', heroId: 'albus', embers: 10, heroReady: true, tier: 3, hand: [] } as RunState;
    const armed = reduce(s, { type: 'heroPower', uid: offer.uid } as never);
    const chosen = armed.discover![0]!;
    const after = reduce(armed, { type: 'discover', index: 0 } as never);
    expect(after.hand.length, 'nothing landed in hand').toBe(0);
    expect(after.shop[idx]!.cardId, 'the offer turned into the pick').toBe(chosen);
    expect(after.discoverIntoShopUid, 'the one-shot marker is consumed').toBeUndefined();
  });

  it('clamps at Tier 6 without Tier 7 access (the standard ceiling)', () => {
    const base = createRun(11) as RunState;
    const s = {
      ...base, phase: 'recruit', heroId: 'albus', embers: 10, heroReady: true, tier: 6,
      shop: [{ uid: 's99', cardId: 'gnash' }], // Gnasher, the Overrun — Tier 6
    } as RunState;
    const after = reduce(s, { type: 'heroPower', uid: 's99' } as never);
    expect(CARD_INDEX['gnash']!.tier, 'the target really is T6').toBe(6);
    for (const id of after.discover!) expect(CARD_INDEX[id]!.tier, 'stays at 6, never 7').toBe(6);
  });

  it('refuses a Shop SPELL — minions only', () => {
    const s = {
      ...createRun(9), phase: 'recruit', heroId: 'albus', embers: 10, heroReady: true, tier: 3,
      shop: [{ uid: 's99', cardId: 'growth' }],
    } as RunState;
    const after = reduce(s, { type: 'heroPower', uid: 's99' } as never);
    expect([after.discover, after.embers, after.heroReady]).toEqual([undefined, 10, true]);
  });
});

describe('Gambler — the rolled face is held for the turn', () => {
  it('records the roll and the wave it happened on', () => {
    const s = at({ heroId: 'gambler', embers: 10, heroReady: true, wave: 4 });
    const after = reduce(s, { type: 'heroPower' } as never);
    expect(after.heroDiceRoll, 'a real die face').toBeGreaterThanOrEqual(1);
    expect(after.heroDiceRoll).toBeLessThanOrEqual(6);
    expect(after.heroDiceRollWave, 'stamped with this turn').toBe(4);
    expect(after.heroDiceLockUntil, 'lock still rides on the same roll').toBe(4 + after.heroDiceRoll!);
  });
});
