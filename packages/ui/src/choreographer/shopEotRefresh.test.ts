import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import type { ConsequenceEvent } from '@game/core';
import { ANCIENT_IDS, createRun, enableAncients, offerBuyStats, poolOf, reduce, reduceWithPresentation, type Action, type BoardCard, type RunState } from '@game/sim';
import { compileTimeline } from './compileTimeline';
import { normalizePresentationBatch } from './adapters/presentationBatchAdapter';
import { EMPTY_PROJECTION, applyConsequenceToProjection, type PresentationProjection } from './projection';
import { SHOP_REFRESH, foldShopRefills } from './shopRefillRow';

/**
 * AN END-OF-TURN REFRESH REPLACES THE SHOP (R-SHOP-EOT-REFRESH-01, owner 2026-12-24, Gorr x Ancient of Time: "it like overflows
 * the shop then corrects"). The new offers were announced as Shop Madness refills, so each was drawn beside the old offer it
 * "replaced", which nothing had eaten: twice the cards until the commit.
 */
const faceOmen = { type: 'faceOmen' } as Action;
function gorr(over: Partial<RunState> = {}): RunState {
  let s = enableAncients({ ...createRun(7, 'gorr'), phase: 'recruit', embers: 99, hand: [], wave: 3 } as RunState);
  s = reduce({ ...s, ancients: { ...s.ancients!, points: s.ancients!.cost, offer: ['time', ...ANCIENT_IDS.filter((a) => a !== 'time').slice(0, 2)] } }, { type: 'pickAncient', id: 'time' });
  const tribe = s.tribes.find((t) => t !== 'neutral')!;
  const c = poolOf(s).buyable.find((d) => d.tier === 1 && !d.spell && !d.ruby && d.tribe === tribe && !d.tribe2 && !d.universalTribe)!;
  const body = (uid: string): BoardCard => ({ uid, cardId: c.id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false });
  return { ...s, frozen: false, board: [body('a'), body('b')], ...over };
}
function play(s: RunState) {
  const { batch } = reduceWithPresentation(s, faceOmen, true);
  const timeline = compileTimeline(normalizePresentationBatch(batch!));
  const steps: { c: ConsequenceEvent; atMs: number; beatId: string; p: PresentationProjection }[] = [];
  let p = EMPTY_PROJECTION;
  for (const d of [...timeline.consequenceDeliveries].sort((a, b) => a.atMs - b.atMs)) {
    const c = d.consequence.payload as ConsequenceEvent;
    p = applyConsequenceToProjection(p, c);
    steps.push({ c, atMs: d.atMs, beatId: d.beatId, p });
  }
  return { timeline, steps, after: reduce(s, faceOmen) as RunState };
}
const row = (s: RunState, p: PresentationProjection): string[] =>
  foldShopRefills(p.shopRefresh ? p.shopRefresh.offers.map((o) => o.offer) : s.shop, p.shopRefills).filter((o) => !p.destroyedUids.has(o.uid)).map((o) => o.uid);

describe('Gorr x Ancient of Time: the End-of-Turn refresh on its beat', () => {
  const s = gorr();
  const { timeline, steps, after } = play(s);
  const at = (change: string) => steps.find((x) => x.c.type === 'shopChanged' && x.c.change === change)!;

  it('the row holds the old Shop, then the new one, and never both', () => {
    const was = s.shop.map((o) => o.uid), now = after.shop.map((o) => o.uid);
    expect(now).not.toEqual(was);
    for (const x of steps) expect([was, now]).toContainEqual(row(s, x.p));
    expect(row(s, steps[steps.length - 1]!.p)).toEqual(now);
    expect(steps.some((x) => x.c.type === 'shopChanged' && x.c.change === 'refilled')).toBe(false);
  });
  it('the spell slot changes with the row, and every offer carries the numbers the real Shop shows', () => {
    const roll = at('refreshed').p.shopRefresh!;
    expect(roll.spell?.uid).toBe(after.spell?.uid);
    for (const o of roll.offers) {
      const real = after.shop.find((x) => x.uid === o.offer.uid)!;
      expect({ attack: o.attack, health: o.health }).toEqual(offerBuyStats(after, real));
      expect(CARD_INDEX[o.offer.cardId]).toBeDefined();
    }
  });
  it('the ice comes after the new row has dealt in, and the beat holds until it has grown', () => {
    const roll = at('refreshed'), ice = at('frozen');
    expect(roll.p.shopFrozen).toBe(false);
    expect(ice.p.shopFrozen).toBe(true);
    expect(ice.beatId).toBe(roll.beatId);
    const beat = timeline.beats.find((b) => b.id === roll.beatId)!;
    expect(roll.atMs - beat.startMs).toBe(SHOP_REFRESH.dealAt);
    expect(ice.atMs - beat.startMs).toBe(SHOP_REFRESH.freezeAt);
    expect(beat.completionMs).toBeGreaterThanOrEqual(ice.atMs + SHOP_REFRESH.freezeReadMs);
  });
  it('a Shop the player had already frozen thaws for the new row, then freezes again', () => {
    const f = play(gorr({ frozen: true }));
    const flips = f.steps.map((x) => x.p.shopFrozen).filter((v, i, all) => v !== all[i - 1]);
    expect(flips.filter((v) => v !== null)).toEqual([false, true]);
  });
});

describe('a refresh in the projection', () => {
  it('drops the climbs and refills before it: its offers already carry them', () => {
    const ev = (x: object) => x as ConsequenceEvent;
    const target = { zone: 'shop', side: 'player' };
    let p = applyConsequenceToProjection(EMPTY_PROJECTION, ev({ id: '1', type: 'shopChanged', change: 'buffed', target: { ...target, uid: 'k' }, attack: 2, health: 2 }));
    p = applyConsequenceToProjection(p, ev({ id: '2', type: 'shopChanged', change: 'refreshed', target, offers: [{ offer: { uid: 'k', cardId: 'x' }, attack: 3, health: 3 }], spell: null }));
    expect(p.shopStats.size).toBe(0);
    p = applyConsequenceToProjection(p, ev({ id: '3', type: 'shopChanged', change: 'buffed', target: { ...target, uid: 'k' }, attack: 1, health: 1 }));
    expect(p.shopStats.get('k')).toEqual({ attack: 1, health: 1 });
  });
});
