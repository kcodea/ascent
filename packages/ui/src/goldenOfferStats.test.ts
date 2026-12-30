// @vitest-environment jsdom
/**
 * A GILDED SHOP OFFER SHOWS THE STATS ITS BUY PAYS (R-GILD-SHOP-STATS-01).
 *
 * A gild doubles the printed BASE only; every Shop buff is paid once (`offerBuyStats`, the buy itself). The Shop row
 * used to show `(base + every buff) * 2`, so a Golden Touched offer with a buff advertised more than it sold.
 * Compared here: the shown stats, `offerBuyStats`, the body the real `buy` action hands over, and the inspect lines.
 */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, offerBuyStats, reduce, type RunState, type ShopCard } from '@game/sim';
import { handCardView, handLiveOf, shopOfferOpts, shopView } from './Recruit';

const view = (s: RunState, o: ShopCard, eot?: Record<string, { attack: number; health: number }>) =>
  shopView(o, shopOfferOpts(s, o, { cardBuffsLive: s.cardBuffs ?? {}, eotShopStats: eot }));
const runWith = (offer: ShopCard, over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7), embers: 99, board: [], hand: [], shop: [offer], ...over }) as RunState;
const shown = (v: { attack: number; health: number }) => ({ attack: v.attack, health: v.health });
/** The printed base plus every inspect line: what the breakdown says the card is worth. */
const itemized = (s: RunState, o: ShopCard) => {
  const def = CARD_INDEX[o.cardId]!;
  return (view(s, o).buffs ?? []).reduce((t, b) => ({ attack: t.attack + b.attack, health: t.health + b.health }), { attack: def.attack, health: def.health });
};

const GOLDEN: ShopCard = { uid: 'x', cardId: 'gnash', golden: true };
const CASES: [string, ShopCard, Partial<RunState>][] = [
  ['no buffs', GOLDEN, {}],
  ['a buff on the offer', { ...GOLDEN, atk: 3, hp: 4, buffs: [{ source: 'Fortify', attack: 3, health: 4, count: 1 }] }, {}],
  ['the run-wide Shop bonus', GOLDEN, { tavernBuyBonus: { atk: 5, hp: 6 }, tavernBuyBonusSources: { 'Staff of Guel': { atk: 5, hp: 6 } } }],
  ['the this-turn Shop enchant', GOLDEN, { tavernBuyBonusTurn: { atk: 40, hp: 40 } }],
  ['a per-card run buff', GOLDEN, { cardBuffs: { gnash: { attack: 2, health: 1 } } }],
  ['a tribe buy aura', GOLDEN, { beastBuyAtk: 3, beastBuyHp: 2 }],
  ['all of them', { ...GOLDEN, atk: 3, hp: 4 }, { tavernBuyBonus: { atk: 5, hp: 6 }, tavernBuyBonusTurn: { atk: 7, hp: 8 }, cardBuffs: { gnash: { attack: 2, health: 1 } }, beastBuyAtk: 3, beastBuyHp: 2 }],
];

describe('a Gilded Shop offer shows what its buy pays', () => {
  it.each(CASES)('%s: shown = offerBuyStats = the bought body, and the inspect lines add up to it', (_name, offer, over) => {
    const s = runWith(offer, over);
    const v = view(s, offer), pays = offerBuyStats(s, offer);
    expect(shown(v)).toEqual(pays);
    expect(itemized(s, offer)).toEqual(pays);
    const bought = reduce(s, { type: 'buy', uid: 'x' }).hand.find((c) => c.cardId === offer.cardId)!;
    expect(bought.golden).toBe(true);
    expect(shown(v)).toEqual(shown(bought));
    const def = CARD_INDEX[offer.cardId]!;
    expect([v.baseAttack, v.baseHealth], 'green is measured from the Gilded base').toEqual([def.attack * 2, def.health * 2]);
  });

  it('gilding an offer adds its printed base and nothing else', () => {
    const plain: ShopCard = { uid: 'x', cardId: 'gnash', atk: 3, hp: 4 };
    const s = runWith(plain, { tavernBuyBonus: { atk: 5, hp: 6 } });
    const def = CARD_INDEX['gnash']!, a = view(s, plain), b = view(s, { ...plain, golden: true });
    expect([b.attack - a.attack, b.health - a.health]).toEqual([def.attack, def.health]);
  });

  it('Subject 1 takes no Shop buff, so its row promises none, plain and Gilded', () => {
    for (const golden of [false, true]) {
      const offer: ShopCard = { uid: 'x', cardId: 's6_n_subject1', golden, atk: 3, hp: 4 };
      const s = runWith(offer, { tavernBuyBonus: { atk: 5, hp: 6 }, undeadBuyAtk: 2, beastBuyAtk: 3, beastBuyHp: 2 });
      const bought = reduce(s, { type: 'buy', uid: 'x' }).hand.find((c) => c.cardId === offer.cardId)!;
      expect(shown(view(s, offer))).toEqual(shown(bought));
      expect(itemized(s, offer)).toEqual(shown(bought));
    }
  });

  it('200 seeded offers, Gilded and not: the row, the inspect lines and offerBuyStats agree', () => {
    const pool = Object.values(CARD_INDEX).filter((c) => !c.spell && !c.ruby && c.id !== 'ce3_starform');
    const rng = makeRng(0x601d);
    for (let i = 0; i < 200; i++) {
      const def = pool[rng.int(pool.length)]!;
      const offer: ShopCard = { uid: 'x', cardId: def.id, ...(i % 2 ? { golden: true } : {}), ...(rng.int(3) ? { atk: rng.int(9), hp: rng.int(9) } : {}) };
      const s = runWith(offer, {
        tavernBuyBonus: { atk: rng.int(9), hp: rng.int(9) }, tavernBuyBonusTurn: { atk: rng.int(9), hp: rng.int(9) },
        cardBuffs: rng.int(2) ? { [def.id]: { attack: rng.int(5), health: rng.int(5) } } : {},
        undeadBuyAtk: rng.int(4), beastBuyAtk: rng.int(4), beastBuyHp: rng.int(4), magneticBuyAtk: rng.int(4), magneticBuyHp: rng.int(4), impBuff: { attack: rng.int(4), health: rng.int(4) },
      });
      const pays = offerBuyStats(s, offer), label = `${def.id}${offer.golden ? ' (Gilded)' : ''} #${i}`;
      expect(shown(view(s, offer)), label).toEqual(pays);
      expect(itemized(s, offer), `${label} breakdown`).toEqual(pays);
    }
  });

  it('the inspect lines add up with the Undead Auras too, on an Undead and on a Grim Toast Dwarf', () => {
    const cards = Object.values(CARD_INDEX).filter((c) => !c.spell && !c.token && !c.universalTribe && !c.tribe2);
    for (const tribe of ['undead', 'dwarf']) for (const golden of [false, true]) {
      const offer: ShopCard = { uid: 'x', cardId: cards.find((c) => c.tribe === tribe)!.id, golden, atk: 1, hp: 1 };
      const s = runWith(offer, { undeadAttackBonus: 2, undeadHealthBonus: 3, undeadBuyAtk: 4, questFlags: { runeGrimToast: true } });
      expect(itemized(s, offer), `${tribe}${golden ? ' (Gilded)' : ''}`).toEqual(shown(view(s, offer)));
    }
  });

  it('Start of Turn holds and End of Turn climbs move the number by the real amount, once', () => {
    // A held buff: the number before its beat is the offer without the buff, and it ends on what the buy pays.
    const before: ShopCard = { ...GOLDEN, atk: 1, hp: 1 }, after: ShopCard = { ...GOLDEN, atk: 4, hp: 3 };
    const s0 = runWith(before), s1 = runWith(after);
    const gain = { attack: offerBuyStats(s1, after).attack - offerBuyStats(s0, before).attack, health: offerBuyStats(s1, after).health - offerBuyStats(s0, before).health };
    expect(shown(view(s1, after, { x: { attack: -gain.attack, health: -gain.health } })), 'Start of Turn, held').toEqual(offerBuyStats(s0, before));
    expect(shown(view(s0, before, { x: gain })), 'End of Turn, landed').toEqual(offerBuyStats(s1, after));
  });
});

describe('a card the run gave a type (`cardTribes`, the Rune of Drakko channel) counts as it in the Shop', () => {
  // The live rune gives Dragon and Spirit, which have no buy Aura. The channel takes any type, and the buy reads it.
  const AURAS: Partial<RunState> = { undeadAttackBonus: 2, undeadHealthBonus: 3, undeadBuyAtk: 4, beastBuyAtk: 5, beastBuyHp: 6, questFlags: { runeGrimToast: true } };
  const inHand = (s: RunState) => handCardView(s, s.hand.find((c) => c.cardId === 'drummer')!, handLiveOf(s, s.cardBuffs ?? {}, s));
  it.each([
    ['undead', { attack: 6, health: 3 }], ['beast', { attack: 5, health: 6 }], ['dwarf', { attack: 6, health: 3 }],
    ['dragon', { attack: 0, health: 0 }], ['spirit', { attack: 0, health: 0 }],
  ] as const)('a %s Drakko shows that type\'s Auras, plain and Gilded, and the same number once bought', (tribe, aura) => {
    const def = CARD_INDEX['drummer']!;
    for (const golden of [false, true]) {
      const offer: ShopCard = { uid: 'x', cardId: 'drummer', golden, atk: 1, hp: 1 };
      const s = runWith(offer, { ...AURAS, cardTribes: { drummer: [tribe] } }), v = shown(view(s, offer)), n = golden ? 2 : 1;
      expect(v).toEqual({ attack: def.attack * n + 1 + aura.attack, health: def.health * n + 1 + aura.health });
      expect(itemized(s, offer), 'the inspect lines').toEqual(v);
      expect(shown(inHand(reduce(s, { type: 'buy', uid: 'x' }))), 'the bought card').toEqual(v);
    }
  });
  it('two given types at once: the row is `offerBuyStats`', () => {
    const offer: ShopCard = { uid: 'x', cardId: 'drummer' };
    const s = runWith(offer, { undeadBuyAtk: 4, beastBuyAtk: 5, beastBuyHp: 6, cardTribes: { drummer: ['undead', 'beast'] } });
    expect(shown(view(s, offer))).toEqual(offerBuyStats(s, offer));
  });
});
