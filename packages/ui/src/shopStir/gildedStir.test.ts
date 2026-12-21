// @vitest-environment jsdom
/**
 * A GILDED SHOP MINION'S NUMBER NEVER DROPS WHILE THE MIST IS ON ITS WAY (R-GILD-SHOP-STATS-01, R-SHOP-STIR-01).
 *
 * The Shop shows a buff once on a Gilded minion, so what is withheld until the mist lands is that same amount, once.
 * A doubled hold prints a number below the one the player had before the buff. Real reducer, real Shop view, real holds.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, offerBuyStats, reduce, type Action, type BoardCard, type RunState, type ShopCard } from '@game/sim';
import type { ConsequenceEvent } from '@game/core';
import { applyConsequenceToProjection, EMPTY_PROJECTION } from '../choreographer/projection';
import { heldFor, releaseAllStats } from '../fx/statHold';
import { shopOfferOpts, shopView } from '../Recruit';
import { holdStirs, holdStruck, planStirs } from './stirShop';
import { playStir } from './stirFx';

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] }));
afterEach(() => { releaseAllStats(); vi.useRealTimers(); });

const unit = (uid: string, cardId: string, golden = false): BoardCard => {
  const c = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden } as BoardCard;
};
const at = (x: Partial<RunState>): RunState => ({ ...createRun(1), phase: 'recruit', embers: 40, tier: 6, board: [], hand: [], ...x }) as RunState;
/** The badge: what the Shop prints, less what is still withheld. */
const badge = (s: RunState, uid: string, eot?: Parameters<typeof shopOfferOpts>[2]['eotShopStats']): [number, number] => {
  const o = s.shop.find((x) => x.uid === uid)!, v = shopView(o, shopOfferOpts(s, o, { cardBuffsLive: s.cardBuffs ?? {}, eotShopStats: eot })), h = heldFor(uid);
  return [v.attack - (h?.attack ?? 0), v.health - (h?.health ?? 0)];
};
/** Watch a badge from the frame the buff arrives until long after it landed: it starts on the old number and only climbs. */
function onlyClimbs(read: () => [number, number], from: [number, number], to: [number, number]): void {
  expect(read(), 'the old number, on the frame the buff arrives').toEqual(from);
  let last = from;
  for (let t = 0; t < 3000; t += 20) {
    vi.advanceTimersByTime(20);
    const now = read();
    expect(now[0], `Attack at ${t} ms`).toBeGreaterThanOrEqual(last[0]);
    expect(now[1], `Health at ${t} ms`).toBeGreaterThanOrEqual(last[1]);
    last = now;
  }
  expect(last, 'the number the buy pays').toEqual(to);
}
const pays = (s: RunState, uid: string): [number, number] => { const p = offerBuyStats(s, s.shop.find((o) => o.uid === uid)!); return [p.attack, p.health]; };

const GILDED: ShopCard = { uid: 's1', cardId: 'stray', golden: true };
const SWAPPED: ShopCard = { uid: 's1', cardId: 'stray', held: { ...unit('h', 'stray', true), attack: 20, health: 20 } };
const STARFORM: ShopCard = { uid: 's1', cardId: 'ce3_starform', starform: true, atk: 4, hp: 4 };

describe('a Shop action', () => {
  it.each<[string, Partial<RunState>, Action]>([
    ['Staff of Guel, the whole Shop', { hand: [unit('p', 'staffofguel')] }, { type: 'play', uid: 'p' }],
    ['a spell cast on it', { hand: [unit('p', 'spiritfire')] }, { type: 'play', uid: 'p', targetUid: 's1' } as Action],
    ['Contract Butcher\'s Shout', { hand: [unit('p', 'dm_butcher')] }, { type: 'play', uid: 'p', toIndex: 0 }],
    ['…and again under Drakko', { hand: [unit('p', 'dm_butcher')], board: [unit('d', 'drummer')] }, { type: 'play', uid: 'p', toIndex: 0 }],
  ])('%s', (_name, x, action) => {
    const before = at({ shop: [GILDED], ...x }), from = badge(before, 's1'), after = reduce(before, action);
    expect(after.shopStirFx?.length).toBeGreaterThan(0);
    holdStirs(planStirs(after.shopStirFx!).map(({ rec, at: delayMs }) => ({ rec, hits: playStir({ from: null, all: rec.all, delayMs, to: rec.hits.map((h) => ({ uid: h.uid, el: null })) }) })));
    onlyClimbs(() => badge(after, 's1'), from, pays(after, 's1'));
  });
});

describe('End of Turn', () => {
  it.each<[string, ShopCard]>([['a Gilded minion', { ...GILDED, atk: 3, hp: 1 }], ['a Gilded minion swapped into the Shop', SWAPPED], ['the Starform', STARFORM]])('%s', (_name, offer) => {
    const s = at({ shop: [offer] }), from = badge(s, 's1'), gain = { attack: 4, health: 3 };
    const p = applyConsequenceToProjection(EMPTY_PROJECTION, { type: 'shopChanged', change: 'buffed', target: { uid: 's1', zone: 'shop' }, ...gain, id: 'e1' } as unknown as ConsequenceEvent);
    holdStruck('s1', gain, 460);
    onlyClimbs(() => badge(s, 's1', Object.fromEntries(p.shopStats)), from, [from[0] + 4, from[1] + 3]);
  });
});

describe('the wiring', () => {
  it('no Shop hold asks whether the minion is Gilded: both go through these two functions with the real gain', () => {
    const src = readFileSync(resolve(__dirname, '../Recruit.tsx'), 'utf8');
    expect(src).toContain('holdStirs(landed, speed);');
    const eot = src.slice(src.indexOf('shopBuffed: (uid, attack, health) => {')).split('\n').slice(0, 7).join('\n');
    expect(eot).toContain('holdStruck(uid, { attack, health },');
    expect(eot).not.toContain('golden');
  });
});
