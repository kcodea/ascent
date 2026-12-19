import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate } from '@game/core';
import { commissionOffer, createRun, reduce, getHero, type RunState, type BoardCard } from './index';

/** Owner hero batch 2026-08-17 — Devourer and Membrance. */

const m = (uid: string, cardId: string, atk = 2, hp = 2): BoardCard =>
  ({ uid, cardId, tribe: CARD_INDEX[cardId]!.tribe, attack: atk, health: hp, keywords: [], golden: false }) as BoardCard;

describe('Devourer — Devour', () => {
  it('is a 10-armor, 1-Gold targeted power', () => {
    const h = getHero('devourer');
    expect([h.armor, h.power.kind, h.power.cost]).toEqual([20, 'devour', 1]);
    expect(h.power.untargeted ?? false, 'targeted').toBe(false);
  });

  it('eats the target and hands its CURRENT stats to another friendly', () => {
    const s = {
      ...createRun(3), phase: 'recruit', heroId: 'devourer', embers: 10, heroReady: true,
      board: [m('eaten', 'stray', 5, 7), m('other', 'alley', 2, 2)],
    } as RunState;
    const after = reduce(s, { type: 'heroPower', uid: 'eaten' } as never);
    expect(after.board.some((c) => c.uid === 'eaten'), 'the target was consumed').toBe(false);
    const survivor = after.board.find((c) => c.uid === 'other')!;
    expect([survivor.attack, survivor.health], 'it gained the eaten stats').toEqual([7, 9]);
    expect(after.embers, '1 Gold charged').toBe(9);
  });

  it('is a no-op with only ONE minion — it never silently deletes a body', () => {
    const s = {
      ...createRun(3), phase: 'recruit', heroId: 'devourer', embers: 10, heroReady: true,
      board: [m('solo', 'stray')],
    } as RunState;
    const after = reduce(s, { type: 'heroPower', uid: 'solo' } as never);
    expect([after.board.length, after.embers, after.heroReady]).toEqual([1, 10, true]);
  });
});

describe('Membrance — Memory', () => {
  it('serves only the foe minions: the Shop spell slot is emptied (owner 2026-12-06, R-MEMBRANCE-NO-SPELL-01)', () => {
    const foe = ['stray', 'alley', 'pack'];
    const s = {
      ...createRun(3), phase: 'recruit', heroId: 'membrance', embers: 10, heroReady: true,
      spell: { uid: 'sp1', cardId: Object.values(CARD_INDEX).find((c) => c?.spell && !c.token && !c.gift)!.id },
      lastCombat: {
        result: 'win', playerDamage: 0, playerDeathrattles: 0, events: [],
        initial: {
          player: [],
          enemy: foe.map((cardId, i) => ({ uid: `e${i}`, cardId, name: cardId, tribe: 'beast', attack: 9, health: 9, keywords: [] })),
        },
      } as never,
    } as RunState;
    expect(s.spell).not.toBeNull();
    const after = reduce(s, { type: 'heroPower' } as never) as RunState;
    expect(after.spell).toBeNull();
    expect(after.shop.map((o) => o.cardId)).toEqual(foe);
  });

  it('is an 8-armor, 1-Gold untargeted power', () => {
    const h = getHero('membrance');
    expect([h.armor, h.power.kind, h.power.cost, h.power.untargeted]).toEqual([18, 'memory', 1, true]);
  });

  it("restocks the Shop with PLAIN copies of the last opponent's board", () => {
    const foe = ['stray', 'alley', 'pack'];
    const s = {
      ...createRun(3), phase: 'recruit', heroId: 'membrance', embers: 10, heroReady: true,
      lastCombat: {
        result: 'win', playerDamage: 0, playerDeathrattles: 0, events: [],
        initial: {
          player: [],
          enemy: foe.map((cardId, i) => ({ uid: `e${i}`, cardId, name: cardId, tribe: 'beast', attack: 9, health: 9, keywords: [] })),
        },
      } as never,
    } as RunState;
    const after = reduce(s, { type: 'heroPower' } as never);
    expect(after.shop.map((o) => o.cardId), 'the foe board, in order').toEqual(foe);
    expect(after.shop.every((o) => !o.golden), 'plain — never golden').toBe(true);
    expect(after.shop.every((o) => !o.buffs?.length), 'plain — no buffs carried').toBe(true);
    expect(after.embers, '1 Gold charged').toBe(9);
  });

  it('is a no-op before the first fight — no charge spent', () => {
    const s = { ...createRun(3), phase: 'recruit', heroId: 'membrance', embers: 10, heroReady: true } as RunState;
    const after = reduce(s, { type: 'heroPower' } as never);
    expect([after.embers, after.heroReady]).toEqual([10, true]);
  });
});

describe('Flash — First or Last', () => {
  const combat = (kills: string[], granted?: string): object => ({
    result: 'win', playerDamage: 0, playerDeathrattles: 0, enemyDeaths: kills.length, events: [],
    initial: { player: [], enemy: [] },
    playerFirstKill: kills[0], playerLastKill: kills[kills.length - 1],
    // The copy is granted INSIDE the fight now (owner ask 2026-08-17: real-time), so it arrives on this
    // channel — the same one every other in-combat grant flies in on.
    ...(granted ? { playerHandGrants: [granted] } : {}),
  });

  it('is a 9-armor, 1-Gold power', () => {
    const h = getHero('flash');
    expect([h.armor, h.power.kind, h.power.cost]).toEqual([19, 'firstOrLast', 1]);
  });

  it('arms the chosen end, and refuses a click carrying no choice', () => {
    const s = { ...createRun(3), phase: 'recruit', heroId: 'flash', embers: 10, heroReady: true } as RunState;
    expect(reduce(s, { type: 'heroPower', flashPick: 'last' } as never).flashPick).toBe('last');
    const bare = reduce(s, { type: 'heroPower' } as never);
    expect([bare.flashPick, bare.embers, bare.heroReady]).toEqual([undefined, 10, true]);
  });

  it('re-arming REPLACES the choice rather than stacking', () => {
    let s = { ...createRun(3), phase: 'recruit', heroId: 'flash', embers: 10, heroReady: true } as RunState;
    s = reduce(s, { type: 'heroPower', flashPick: 'first' } as never);
    s = reduce({ ...s, heroReady: true } as RunState, { type: 'heroPower', flashPick: 'last' } as never);
    expect(s.flashPick).toBe('last');
  });

  it('pays the FIRST kill, and clears the claim', () => {
    const s = {
      ...createRun(3), phase: 'combat', heroId: 'flash', hand: [], flashPick: 'first',
      lastCombat: combat(['stray', 'alley', 'pack'], 'stray') as never,
    } as RunState;
    const after = reduce(s, { type: 'resolveCombat' } as never);
    expect(after.hand.map((c) => c.cardId), 'a plain copy of the first kill').toContain('stray');
    expect(after.flashPick, 'the claim is spent').toBeUndefined();
  });

  it('pays the LAST kill', () => {
    const s = {
      ...createRun(3), phase: 'combat', heroId: 'flash', hand: [], flashPick: 'last',
      lastCombat: combat(['stray', 'alley', 'pack'], 'pack') as never,
    } as RunState;
    expect(reduce(s, { type: 'resolveCombat' } as never).hand.map((c) => c.cardId)).toContain('pack');
  });

  it('grants the copy IN COMBAT, not at resolution', () => {
    // Driven through the real simulator: the claim rides questMods into the fight and comes back on
    // playerHandGrants, which is the channel whose `toHand` event makes the card fly to hand.
    const r = simulate(
      // The PLAYER must win the exchange for a kill to exist at all.
      [{ cardId: 'stray', attack: 9, health: 20 }],
      [{ cardId: 'alley', attack: 1, health: 1 }],
      makeRng(4), CARD_INDEX,
      combatSide({ tier: 6, questMods: { flashPick: 'first' } }),
      combatSide({ tier: 6 }),
    );
    expect(r.playerFirstKill, 'a kill happened').toBeTruthy();
    expect(r.playerHandGrants, 'the copy was granted inside the fight').toContain(r.playerFirstKill);
  });

  it('a fight with NO kills spends the claim rather than banking it', () => {
    const s = {
      ...createRun(3), phase: 'combat', heroId: 'flash', hand: [], flashPick: 'first',
      lastCombat: { result: 'loss', playerDamage: 2, playerDeathrattles: 0, enemyDeaths: 0, events: [], initial: { player: [], enemy: [] } } as never,
    } as RunState;
    const after = reduce(s, { type: 'resolveCombat' } as never);
    expect([after.hand.length, after.flashPick]).toEqual([0, undefined]);
  });
});

describe("Cassen's commissions (owner rework 2026-11-16)", () => {
  const at = (over: object): RunState => ({ ...createRun(3), phase: 'recruit', heroId: 'cassen', ...over }) as RunState;

  it('the offer is DERIVED, so the panel and the reducer always agree', () => {
    const s = at({ wave: 4, tier: 3 });
    expect(commissionOffer(s)).toEqual(commissionOffer({ ...s } as RunState));
  });

  it('always offers three; the Castle slot is the Zeppelin from Tier 6', () => {
    for (let wave = 1; wave <= 40; wave++) {
      for (const tier of [1, 4, 6]) {
        const o = commissionOffer(at({ wave, tier }));
        expect(o.length, `wave ${wave}`).toBe(3);
        expect(o).not.toContain(tier >= 6 ? 'citadel' : 'fortress');
      }
    }
  });
});

describe('Juggler — Baldgecoin', () => {
  it('the Carnival Coin is a TOKEN — never drawable from a shop or Discover', () => {
    const def = CARD_INDEX['carnivalcoin']!;
    expect([def.spell, def.token], 'a non-drawable spell').toEqual([true, true]);
  });

  it('is a 12-armor passive', () => {
    const h = getHero('juggler');
    expect([h.armor, h.power.kind, h.power.passive]).toEqual([22, 'baldgecoin', true]);
  });

  it('hands over a Carnival Coin on every 3rd minion bought', () => {
    let s = { ...createRun(6), phase: 'recruit', heroId: 'juggler', embers: 40, hand: [], board: [],
      shop: [{ uid: 'a', cardId: 'stray' }, { uid: 'b', cardId: 'alley' }, { uid: 'c', cardId: 'pack' }] } as RunState;
    for (const uid of ['a', 'b', 'c']) s = reduce(s, { type: 'buy', uid } as never);
    expect(s.hand.filter((c) => c.cardId === 'carnivalcoin').length, 'the 3rd buy paid a Coin').toBe(1);
    expect(s.jugglerBuys, 'the counter wrapped').toBe(0);
  });

  it('the Carnival Coin pays Gold AND buffs the board', () => {
    const s = { ...createRun(6), phase: 'recruit', heroId: 'juggler', embers: 5,
      board: [{ uid: 'm', cardId: 'stray', tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false }],
      hand: [{ uid: 'p', cardId: 'carnivalcoin', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }] } as RunState;
    const after = reduce(s, { type: 'play', uid: 'p' } as never);
    const m = after.board.find((c) => c.uid === 'm')!;
    expect([m.attack - 2, m.health - 2], 'at least the printed +1/+1').toEqual([1, 1]);
    expect(after.embers, 'and it still paid its Gold').toBeGreaterThan(5);
  });

  it('another hero\'s Gold Pouch does NOT buff the board', () => {
    const s = { ...createRun(6), phase: 'recruit', heroId: 'juggler', embers: 5,
      board: [{ uid: 'm', cardId: 'stray', tribe: 'beast', attack: 2, health: 2, keywords: [], golden: false }],
      hand: [{ uid: 'p', cardId: 'emberpouch', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }] } as RunState;
    const after = reduce(s, { type: 'play', uid: 'p' } as never);
    expect(after.board.find((c) => c.uid === 'm')!.attack, 'untouched').toBe(2);
  });
});

describe('Jensen is re-enabled', () => {
  it('was re-enabled 2026-08-17, then ARCHIVED 2026-09-24 (heroArchive.test.ts): still resolves, withheld from pickers', () => {
    expect(getHero('jenkins').id).toBe('jenkins');
    expect(getHero('jenkins').wip, 'archived by the owner 2026-09-24').toBe(true);
  });
});

describe("Midas — Midas' Touch", () => {
  // The triple check runs on a BUY (not a roll), so the second copy is bought rather than pre-placed.
  const buySecond = (hero: string): RunState => {
    const s = {
      ...createRun(5), phase: 'recruit', heroId: hero, embers: 20, board: [],
      hand: [{ uid: 'a', cardId: 'stray', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false }],
      shop: [{ uid: 's1', cardId: 'stray' }],
    } as RunState;
    return reduce(s, { type: 'buy', uid: 's1' } as never);
  };

  it('is an 8-armor passive', () => {
    const h = getHero('midas');
    expect([h.armor, h.power.kind, h.power.passive]).toEqual([18, 'midasTouch', true]); // owner balance 2026-11-30: 11 -> 8
  });

  it('Gilds at TWO copies', () => {
    // The triple check runs on any accepted action; a roll is the cheapest one that changes nothing else.
    const after = buySecond('midas');
    const golden = [...after.hand, ...after.board].filter((c) => c.golden);
    expect(golden.length, 'two copies combined').toBe(1);
  });

  it('another hero still needs three', () => {
    const after = buySecond('indy');
    expect([...after.hand, ...after.board].some((c) => c.golden), 'two is not enough').toBe(false);
  });

  it('his Gild pays a Gold Pouch, not a Triple Reward', () => {
    // The reward fires when the GOLDEN is played, not when the copies combine.
    const gilded = buySecond('midas');
    const golden = gilded.hand.find((c) => c.golden)!;
    const after = reduce(gilded, { type: 'play', uid: golden.uid } as never);
    const ids = [...after.hand, ...after.board].map((c) => c.cardId);
    expect(ids, 'the Pouch arrived').toContain('emberpouch');
    expect(ids, 'and NOT the Triple Reward').not.toContain('discoverspell');
  });
});

describe('granted quest/rune art takes the hero-power slot', () => {
  it("Runesmith's own forge stamps the rune he bought", () => {
    const s = {
      ...createRun(5), phase: 'recruit', heroId: 'runesmith', embers: 30,
      runeforgeOffer: ['rune_packcraft'], runeforgeDiscounts: [0],
    } as RunState;
    const after = reduce(s, { type: 'buyRune', index: 0 } as never);
    expect(after.heroGrantArt, 'his forge, his slot').toEqual({ kind: 'rune', id: 'rune_packcraft' });
  });

  it('a QUEST-opened forge does NOT steal the slot', () => {
    // `runeforgeNoCharge` marks a forge reached by a quest/rune rather than the hero power.
    const s = {
      ...createRun(5), phase: 'recruit', heroId: 'runesmith', embers: 30, runeforgeNoCharge: true,
      runeforgeOffer: ['rune_packcraft'], runeforgeDiscounts: [0],
    } as RunState;
    expect(reduce(s, { type: 'buyRune', index: 0 } as never).heroGrantArt).toBeUndefined();
  });

  it("Guardian's EPIC forge stamps his rune", () => {
    const s = {
      // His forge opens on turn 8 (R-RUNESLOT-01: an Epic forge before turn 8 is not his).
      ...createRun(5), phase: 'recruit', heroId: 'runeguard', wave: 8, embers: 30, runeforgeEpic: true,
      runeforgeOffer: ['rune_dawnclaw'], runeforgeDiscounts: [0],
    } as RunState;
    expect(reduce(s, { type: 'buyRune', index: 0 } as never).heroGrantArt)
      .toEqual({ kind: 'rune', id: 'rune_dawnclaw' });
  });

  it('a hero with no forge power is untouched by a rune buy', () => {
    const s = {
      ...createRun(5), phase: 'recruit', heroId: 'indy', embers: 30,
      runeforgeOffer: ['rune_packcraft'], runeforgeDiscounts: [0],
    } as RunState;
    expect(reduce(s, { type: 'buyRune', index: 0 } as never).heroGrantArt).toBeUndefined();
  });
});
