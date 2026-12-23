// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: [] as string[], cards: 0 }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, rendererFor: () => ({}), getTimeScale: () => 1, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('../shardStream/cardCut', async (real) => {
  class CutCard { mesh = { rotation: 0, position: { set() {} } }; setCard(): void { fx.cards++; } drawLit(): void {} drawPieces(): void {} clear(): void {} link(): void {} destroy(): void {} }
  return { ...(await real<typeof import('../shardStream/cardCut')>()), CutCard, cardReady: () => true, paintCard: () => ({}) };
});
vi.mock('./dynamiteArt', () => ({ loadDynamite: async () => null, uploadDynamite: () => {}, DynamiteSprite: class { box = {}; draw(): void {} clear(): void {} destroy(): void {} } }));
vi.mock('../sfx', () => ({ sfx: { giftFuse: () => { fx.sounds.push('fuse'); return null; }, giftBoom: () => { fx.sounds.push('boom'); return null; } } }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { buildBeats } from '../combatBeats';
import { compileMoments } from '../choreo/compile';
import { momentDeathWait } from '../choreo/deathWait';
import { giftAt, giftEnd, giftHoldMs, giftLeadMs, giftOfDeath, giftsThrownIn, planGifts } from '../choreo/partingGift';
import { replayOrder } from '../choreo/replayOrder';
import { sameBlow } from '../cleanCut/cutPlan';
import { FireBuf } from '../felFire/fireMesh';
import { ECHO_BURST_MS } from '../grimSkull/skullTiming';
import { ECHO_AGAIN } from '../sylusEcho/echoTiming';
import { blownPose, drawGift, dynamitePose, fuseAt, killerPose } from './giftDraw';
import { clearGifts, giftsLive, throwGift } from './giftFx';
import { GIFT_BOOM, GIFT_FUSE } from './giftMix';
import { GIFT, GIFT_KEY, isGiftHit, JENSEN_ID } from './giftTiming';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) tick(16); };

const b = (cardId: string, attack: number, health: number, x: object = {}): BoardMinion => ({ cardId, attack, health, ...x }) as BoardMinion;
const J = (x: object = { keywords: ['T'] }): BoardMinion => b(JENSEN_ID, 3, 2, x);
const dummy = (a = 0, h = 400): BoardMinion => b('trainingdummy', a, h);
/** One fight, in the order the replay plays it. */
function fight(mine: BoardMinion[], foes: BoardMinion[], seed = 1): CombatEvent[] {
  return replayOrder(simulate(mine, foes, makeRng(seed), CARD_INDEX, combatSide({ tier: 6 } as never)).events);
}
const spans = (events: CombatEvent[]): string[] => compileMoments(events).map((m) => `${m.start}-${m.end}`);

describe("Jensen & Fi's Parting Gift in a fight (R-JENSEN-GIFT-01)", () => {
  const cases: Record<string, () => CombatEvent[]> = {
    'killed defending': () => fight([dummy(), J(), dummy()], [b('b2_mammoth', 14, 120)]),
    'killed attacking': () => fight([J({}), dummy()], [b('b2_mammoth', 14, 120, { keywords: ['T'] })]),
    'on the enemy side': () => fight([b('b2_mammoth', 14, 120)], [dummy(), J(), dummy()]),
    'repeated by Sylus': () => fight([dummy(), J(), b('sylus', 0, 400)], [b('b2_mammoth', 14, 120, { keywords: ['RB'] }), dummy()]),
    'a killer with a Ward': () => fight([dummy(), J(), dummy()], [b('b2_mammoth', 14, 120, { keywords: ['DS'] })]),
    'a killer that Rises': () => fight([dummy(), J(), dummy()], [b('b2_mammoth', 14, 120, { keywords: ['R'] })]),
    'two of them': () => fight([J(), dummy(), J()], [b('b2_mammoth', 14, 120, { keywords: ['R'] }), dummy()]),
  };
  for (const [name, make] of Object.entries(cases)) {
    it(`${name}: the blast is a moment of its own, the same in both compilers`, () => {
      const events = make(), gifts = planGifts(events), moments = compileMoments(events);
      expect(gifts.length).toBeGreaterThan(0);
      expect(spans(events)).toEqual(buildBeats(events).map((m) => `${m.start}-${m.end}`));
      for (const g of gifts) {
        const m = giftAt(gifts, moments.find((x) => x.start === g.hit));
        expect(m, 'the gift opens its own moment').toBe(g);
        expect(giftEnd(events, g.hit)).toBe(g.hit + 2);
        expect(events[g.hit + 1]).toMatchObject({ type: 'death', target: g.target });
        expect(events[g.died]).toMatchObject({ target: g.uid });
        expect(giftOfDeath(gifts, g.died) || events[g.from]!.type !== 'death').toBe(true);
        expect(events[g.died]!.type).toBe('death');
        const thrown = moments.find((x) => g.from >= x.start && g.from < x.end)!;
        expect(giftsThrownIn(gifts, thrown)).toContain(g);
        expect(thrown.start).toBeLessThan(g.hit);
      }
    });
  }

  it('cut in one more place, never reordered: the same events, and its killer still dies in the engine\'s order', () => {
    const raw = simulate([dummy(), J(), dummy()], [b('b2_mammoth', 14, 120, { keywords: ['R'] })], makeRng(1), CARD_INDEX, combatSide({ tier: 6 } as never)).events;
    const events = replayOrder(raw);
    expect(new Set(events)).toEqual(new Set(raw));
    const hit = events.findIndex(isGiftHit), reborn = events.findIndex((e) => e.type === 'reborn');
    expect(hit).toBeGreaterThan(-1);
    expect(reborn, 'its Rise plays after the blast').toBeGreaterThan(hit);
  });

  it('a Sylus repeat after the killer has gone (even one that came back) throws nothing more', () => {
    const events = cases['repeated by Sylus']!(), gifts = planGifts(events);
    expect(events.some((e) => e.type === 'echoAgain')).toBe(true);
    expect(events.some((e) => e.type === 'reborn')).toBe(true);
    expect(gifts).toHaveLength(1);
    expect(events[gifts[0]!.from]!.type).toBe('death');
  });
  it('a repeat that does find the killer throws from the repeat, at the repeat\'s own pace', () => {
    const events = [
      { type: 'death', target: 'j', side: 'player' }, { type: 'echoAgain', source: 's', target: 'j' },
      { type: 'dmg', target: 'k', amount: 99, remainingHp: 0, key: GIFT_KEY }, { type: 'death', target: 'k', side: 'enemy' },
    ] as unknown as CombatEvent[];
    const [g] = planGifts(events);
    expect(g).toMatchObject({ hit: 2, target: 'k', uid: 'j', died: 0, from: 1 });
    expect(giftLeadMs(g!, events, { start: 1, end: 2 }, null)).toBe(ECHO_AGAIN.payout);
  });

  it('no killer left to blow up: no gift, and the fight plays as it always did', () => {
    const events = fight([J(), dummy()], [b('stray', 2, 3)]);
    expect(planGifts(events)).toEqual([]);
    expect(events.some(isGiftHit)).toBe(false);
  });

  it('the clock waits for the fuse, from the skull\'s burst, a repeat, or a killer come back', () => {
    const events = cases['killed defending']!(), gifts = planGifts(events), g = gifts[0]!;
    const m = compileMoments(events).find((x) => g.from >= x.start && g.from < x.end)!;
    expect(giftLeadMs(g, events, m, null)).toBe(ECHO_BURST_MS + (m.deathWaitMs ?? 0));
    expect(giftLeadMs(g, events, m, g.uid), 'pulled home first when it died swinging').toBe(ECHO_BURST_MS + 340);
    expect(giftHoldMs(g, events, m, null)).toBe(giftLeadMs(g, events, m, null) + GIFT.blow);
  });

  it('the blast is the killer\'s death: no big-kill wait, and never part of a Brakka blow', () => {
    const events = cases['killed defending']!(), g = planGifts(events)[0]!;
    expect(momentDeathWait(events, g.hit, g.hit + 2)).toBe(0);
    const prev = { start: g.hit - 1, end: g.hit, primary: { type: 'dmg', target: 'x', step: events[g.hit]!.step } as CombatEvent };
    expect(sameBlow(prev, { start: g.hit, end: g.hit + 2, primary: events[g.hit]! }, events)).toBe(false);
    expect((events[g.hit] as { key?: string }).key).toBe(GIFT_KEY);
  });
});

describe('the picture (R-JENSEN-GIFT-01)', () => {
  const S = { x: 0, y: 300 }, C = { x: 0, y: 0 };
  it('the dynamite leaves at 30, bounces once just short, lands on the killer at 440, and is gone as it blows', () => {
    expect(dynamitePose(20, S, C)).toBeNull();
    expect(dynamitePose(GIFT.blow, S, C)).toBeNull();
    const up = dynamitePose(180, S, C)!, short = dynamitePose(GIFT.bounce, S, C)!, on = dynamitePose(GIFT.land + 1, S, C)!;
    expect(up.lift).toBeGreaterThan(1);
    expect(up.s).toBeGreaterThan(1.1);
    expect(short.y).toBeCloseTo(300 * 0.14, 0);
    expect(on.x).toBeCloseTo(8, 0);
    expect(on.y).toBeCloseTo(-32, 0);
    // Mike's picture: the lit end is the rope's tip, lower left; at rest it sits on the card, above the badge row (Attack at ~-77, +99).
    const tip = fuseAt(dynamitePose(GIFT.blow - 20, S, C)!);
    expect(tip.x).toBeLessThan(-40);
    expect(tip.x).toBeGreaterThan(-80);
    expect(tip.y).toBeLessThan(25);
    expect(dynamitePose(GIFT.blow - 2, S, C)!.flash).toBeGreaterThan(0.6);
  });
  it('the killer is pressed in as it lands, trembles, and is still once it has gone', () => {
    expect(killerPose(GIFT.near + 60).s).toBeLessThan(1);
    expect(killerPose(GIFT.blow - 20).flash).toBeGreaterThan(0.3);
    expect(killerPose(GIFT.blow + 10)).toEqual({ s: 1, x: 0, flash: 0 });
  });
  it('its pieces fly out and are gone well before the end', () => {
    const out = { x: 0, y: 0, r: 0, s: 1, er: 0, flash: 0 };
    expect(blownPose(10, 3, C, out)).toBe(true);
    expect(out.flash).toBeGreaterThan(0.5);
    expect(blownPose(GIFT.end - GIFT.blow, 3, C, out)).toBe(false);
  });
  it('nothing is left drawn at the end, and nothing dark is drawn at all (R-FX-NO-DARKEN-01)', () => {
    const under = new FireBuf(), over = new FireBuf();
    for (let t = 0; t <= GIFT.end; t += 10) {
      under.reset(); over.reset();
      drawGift(under, over, t, S, C);
      if (t === GIFT.blow + 40) expect(under.n + over.n).toBeGreaterThan(40);
    }
    expect(under.n + over.n).toBe(0);
  });
  it('the sound: the fuse at the throw, the bang at the blast, every level the approved mix times one number', () => {
    expect(GIFT_FUSE.map((c) => c[1])).toEqual(['windup', 'fx/fireworks-fuse', 'smack2', 'wipethudwood']);
    expect(GIFT_BOOM.map((c) => c[1])).toEqual(['fx/fireworks-boom', 'fx/combo-boom']);
    const L = GIFT_BOOM[0]![2] / 0.474;
    expect(L).toBeCloseTo(0.38, 3);
    expect([...GIFT_FUSE, ...GIFT_BOOM].map((c) => +(c[2] / L).toFixed(3))).toEqual([1.19, 1.7, 0.25, 0.093, 0.474, 0.222]);
  });
});

describe('playing it (R-JENSEN-GIFT-01)', () => {
  function unit(i: number): HTMLElement {
    const u = document.createElement('div'), c = document.createElement('div');
    u.className = 'unit';
    c.className = 'card';
    c.getBoundingClientRect = () => ({ left: 100 + i * 210, top: 500, width: 190, height: 230, right: 290 + i * 210, bottom: 730, x: 100 + i * 210, y: 500, toJSON: () => ({}) });
    c.animate = vi.fn(() => ({ cancel(): void {} })) as unknown as HTMLElement['animate'];
    u.appendChild(c);
    document.querySelector('[data-zone="warband"]')!.appendChild(u);
    return u;
  }
  beforeEach(() => {
    vi.useFakeTimers();
    fx.sounds.length = 0;
    const z = document.createElement('div'); z.dataset.zone = 'warband'; document.body.appendChild(z);
  });
  afterEach(() => { clearGifts(); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

  it('the fuse waits for the beat that takes the killer off the board, however late, and the blast hides its card', () => {
    const killer = unit(0), jensen = unit(2), h = throwGift(killer, jensen, null, { leadMs: ECHO_BURST_MS });
    expect(h.blowIn()).toBe(ECHO_BURST_MS + GIFT.blow);
    run(ECHO_BURST_MS + GIFT.blow + 600);
    expect(giftsLive()).toBe(1);
    expect(h.blowIn()).toBeLessThan(2);
    expect(killer.hasAttribute('data-blown')).toBe(false);
    expect(fx.sounds).toEqual(['fuse']);
    h.blow();
    expect(killer.getAttribute('data-blown')).toBeTruthy();
    expect(fx.sounds).toEqual(['fuse', 'boom']);
    run(GIFT.end - GIFT.blow + 40);
    expect(giftsLive()).toBe(0);
    expect(killer.hasAttribute('data-blown'), 'cleaned up, so a killer that comes back is whole').toBe(false);
    expect(fx.layers).toBe(0);
  });
  it('a replay opened on the blast plays only the blast; a Skip draws nothing and still answers the clock', () => {
    const killer = unit(0);
    throwGift(killer, null, { x: 300, y: 600, w: 190 }, { due: true });
    expect(killer.getAttribute('data-blown')).toBeTruthy();
    expect(fx.sounds).toEqual(['boom']);
    clearGifts();
    const skip = throwGift(unit(1), null, null, { speed: 40, leadMs: 450 });
    expect(giftsLive()).toBe(0);
    expect(skip.blowIn()).toBeCloseTo((450 + GIFT.blow) / 40, 0);
    expect(() => skip.blow()).not.toThrow();
  });
  it('no killer on the board: nothing is drawn, nothing waits', () => {
    const h = throwGift(null, unit(0), null, { leadMs: 450 });
    expect(giftsLive()).toBe(0);
    expect(h.blowIn()).toBeLessThanOrEqual((450 + GIFT.blow) / 1);
    expect(() => h.blow()).not.toThrow();
  });
});
