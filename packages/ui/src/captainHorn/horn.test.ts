// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, horns: [] as boolean[] }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, rendererFor: () => ({}), getTimeScale: () => 1, ensureUnderSlot: async () => null, ensureAboveSlot: async () => null, onRendererReady: () => {},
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
  class CutCard { mesh = { position: { set(): void {} }, rotation: 0 }; setCard(): void {} drawLit(): void {} clear(): void {} link(): void {} destroy(): void {} }
  return { ...(await real<typeof import('../shardStream/cardCut')>()), CutCard, cardReady: () => false };
});
vi.mock('../sfx', () => ({ sfx: { captainHorn: (_speed: number, heard: boolean) => { fx.horns.push(heard); return null; }, warmCaptainHorn: () => {} } }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import { CARD_INDEX } from '@game/content';
import type { CombatEvent } from '@game/core';
import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { hornBeatMs, hornFires, hornsBySource, isHorn } from '../choreo/captainHorn';
import type { BuffCast } from '../choreo/channels/buffCast';
import { CHAIN_LINK_PACING } from '../choreographer/compileTimeline';
import { planShoutChain, SHOP_CHAIN_SLOT_MS } from '../choreo/shoutChain';
import { coalesceBuffFxByTarget } from '../buffFxConfig';
import { fireBuffFx } from '../buffFxRender';
import { heldFor, holdStat, releaseStat } from '../fx/statHold';
import { planSotBeats } from '../sotBeats';
import { captainPose, drawHorn, dwarfPose, struck, type Pt } from './hornDraw';
import { askHorn, clearHorns, hornAlone, hornsLive, soundHorn } from './hornFx';
import { bringToHorn, expectHorns, holdForHorn, hornNumber } from './hornNumber';
import { CAPTAIN_ID, HORN, hornGap, hornHitAt, hornReadMs } from './hornTiming';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
/** The picture's clock and the timers, together. */
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) { tick(16); vi.advanceTimersByTime(16); } };
/** A board card `i` places along, 190 wide (so one play unit is one pixel). */
function card(i: number, uid = `u${i}`): HTMLElement {
  const unit = document.createElement('div'), c = document.createElement('div');
  unit.dataset.uid = uid;
  c.className = 'card';
  c.getBoundingClientRect = () => ({ left: 100 + i * 210, top: 500, width: 190, height: 230, right: 290 + i * 210, bottom: 730, x: 100 + i * 210, y: 500, toJSON: () => ({}) });
  c.animate = vi.fn() as unknown as HTMLElement['animate'];
  unit.appendChild(c);
  (document.querySelector('[data-zone="warband"]') ?? document.body).appendChild(unit);
  return unit;
}
const warband = (): void => { const z = document.createElement('div'); z.dataset.zone = 'warband'; document.body.appendChild(z); };

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] }); fx.horns.length = 0; });
afterEach(() => { clearHorns(); for (const u of ['u0', 'u1', 'u2', 'u3']) releaseStat(u); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('the picture (R-CAPTAIN-HORN-01)', () => {
  const S: Pt = { x: 300, y: 800 };
  const row = (n: number): ReturnType<typeof struck>[] => Array.from({ length: n }, (_, i) => struck(S, { x: 300 + (i + 1) * 210, y: 800 }, i));
  const draw = (t: number, n = 2): { u: FireBuf; m: FireBuf } => { const u = new FireBuf(), m = new FireBuf(); drawHorn(u, m, t, S, row(n)); return { u, m }; };
  it('he rears back before the light leaves, and is flat at home again at the end', () => {
    expect(captainPose(140).flash).toBe(0);
    expect(Math.abs(captainPose(140).rot)).toBeGreaterThan(0.02);
    expect(captainPose(HORN.blow + 10).flash).toBeGreaterThan(0.4);
    const end = captainPose(HORN.card);
    expect(Math.abs(end.s - 1) + Math.abs(end.rot) + Math.abs(end.x) + Math.abs(end.y)).toBeLessThan(0.02);
  });
  it('the nearer Dwarf is struck first, none before the light can have reached it, and a full row in time', () => {
    const hits = row(6).map((d) => d.hit);
    expect(hits[0]).toBeGreaterThan(HORN.hit);
    expect(hits).toEqual([...hits].sort((a, b) => a - b));
    expect(hits[5]!).toBeLessThan(HORN.card);
    expect(dwarfPose(-40).flash).toBe(0);
    expect(dwarfPose(10).flash).toBeGreaterThan(0.5);
  });
  it('is a pure function of time, is gone at its end, and a full row fits the picture budget', () => {
    expect([...draw(330).u.v.subarray(0, 200)]).toEqual([...draw(330).u.v.subarray(0, 200)]);
    const gone = draw(HORN.end + 120, 1);
    expect([gone.u.n, gone.m.n]).toEqual([0, 0]);
    for (let t = 0; t <= HORN.end; t += 10) { const d = draw(t, 6); expect(d.u.n).toBeLessThan(MAX_PICTURES); expect(d.m.n).toBeLessThan(MAX_PICTURES); }
  });
});

describe('playing it', () => {
  it('one Shout: one thump however many Dwarves, each struck at its own time, and it ends', () => {
    const hits = soundHorn(card(0), [{ el: card(1) }, { el: card(3) }])!;
    expect(hits.map((h) => h.length)).toEqual([1, 1]);
    expect(hits[1]![0]! - hornHitAt(0)).toBeCloseTo(3 * (hits[0]![0]! - hornHitAt(0)), 6); // three times as far away
    run(HORN.end + 200);
    expect(fx.horns).toEqual([true]);
    expect([hornsLive(), fx.layers]).toEqual([0, 0]);
  });
  it('fired twice (Drakko) he blows twice, the next horn leaving as the light of the one before lands, and every card moves twice', () => {
    const captain = card(0), dwarf = card(1), hits = soundHorn(captain, [{ el: dwarf, count: 2 }])!;
    expect(hits[0]![1]! - hits[0]![0]!).toBe(HORN.gap);
    expect(HORN.gap).toBeLessThanOrEqual(hornHitAt(900)); // they overlap, they never queue (owner 2026-12-20)
    expect(HORN.gap).toBeGreaterThanOrEqual(HORN.hit); // …and the first is struck before the second leaves
    run(HORN.gap + HORN.end + 200);
    expect(fx.horns).toEqual([true, true]);
    for (const el of [captain, dwarf]) expect((el.querySelector('.card') as HTMLElement).animate).toHaveBeenCalledTimes(2);
    expect(hornsLive()).toBe(0);
  });
  it('blown again while he is still leaning, he goes on from there: never a jump to flat', () => {
    const captain = card(0), el = captain.querySelector('.card') as HTMLElement;
    soundHorn(captain, [{ el: card(1), count: 2 }]);
    run(HORN.gap + 60);
    const second = vi.mocked(el.animate).mock.calls[1]![0] as Keyframe[], was = captainPose(HORN.gap);
    expect(Math.abs(Number(second[0]!.scale) - was.s)).toBeLessThan(0.02);
    expect(Number(second.at(-1)!.scale)).toBe(1);
  });
  it('blown again while a Dwarf is still punching (so measured wider), it is drawn on the same scale: every ring stays on its card', () => {
    const captain = card(0), dwarf = card(4), first = soundHorn(captain, [{ el: dwarf }])![0]![0]!;
    run(HORN.gap);
    const el = dwarf.querySelector('.card') as HTMLElement, r = el.getBoundingClientRect();
    el.getBoundingClientRect = () => ({ left: r.left - 19, top: r.top - 23, width: r.width + 38, height: r.height + 46 }) as DOMRect;
    expect(soundHorn(captain, [{ el: dwarf }])![0]![0]!).toBeCloseTo(first, 0); // the same distance as before, not a shorter one
  });
  it('a long run closes up, but each Shout keeps its own start', () => {
    expect(hornGap(4)).toBe(HORN.gap);
    expect(hornGap(9)).toBeGreaterThanOrEqual(HORN.gapMin);
    expect(hornReadMs(0)).toBe(0);
    expect(hornReadMs(3)).toBeGreaterThan(hornReadMs(2));
  });
  it('with no other Dwarf he blows it alone, without the ting', () => {
    warband(); card(0);
    hornAlone('u0', 1);
    run(HORN.end + 60);
    expect(fx.horns).toEqual([false]);
    expect(hornsLive()).toBe(0);
  });
  it('a Skip draws nothing and still says when the numbers go up', () => {
    const dwarves = [{ el: card(1) }, { el: card(2), count: 2 }], c = card(0), skipped = soundHorn(c, dwarves, { speed: 16 });
    expect(hornsLive()).toBe(0);
    expect(skipped).toEqual(soundHorn(c, dwarves));
  });
  it('a reset ends it; a Captain who is not on screen plays nothing', () => {
    soundHorn(card(0), [{ el: card(1) }]);
    clearHorns();
    expect([hornsLive(), fx.layers]).toEqual([0, 0]);
    expect(soundHorn(document.createElement('div'), [{ el: card(1) }])).toBeNull();
  });
});

describe('outside a fight the gains arrive one at a time', () => {
  it('a Dwarf asked for a moment later joins the Shout under way: one Shout, one thump', () => {
    warband(); card(0); card(1); card(3);
    const first = askHorn('u0', 'u1')!;
    run(48);
    const second = askHorn('u0', 'u3')!;
    expect(hornsLive()).toBe(1);
    expect(second[0]! + 48).toBeGreaterThan(first[0]!);
    run(HORN.end + 100);
    expect(fx.horns).toHaveLength(1);
  });
  it('a row still making room for him: each Dwarf is lit where its card will come to rest', () => {
    warband(); const captain = card(0), dwarf = card(1), still = soundHorn(captain, [{ el: dwarf }], { shop: true })![0]![0]!;
    clearHorns();
    dwarf.style.translate = '-100px';
    Object.defineProperty(dwarf, 'offsetParent', { value: document.body });
    Object.defineProperty(dwarf, 'offsetLeft', { value: 500 }); // at rest it is further from him than it is now
    dwarf.getBoundingClientRect = () => ({ left: 310, top: 500, width: 190, height: 230 }) as DOMRect;
    expect(soundHorn(captain, [{ el: dwarf }], { shop: true })![0]![0]!).toBeGreaterThan(still + 2);
    expect(soundHorn(captain, [{ el: dwarf }])![0]![0]!).toBeGreaterThan(0); // a fight reads the card where it is
  });
  it('a Dwarf it already gave to is a new Shout, after this one', () => {
    warband(); card(0); card(1);
    const first = askHorn('u0', 'u1')!;
    expect(askHorn('u0', 'u1')![0]! - first[0]!).toBeCloseTo(HORN.gap, 6);
    expect(askHorn('u0', 'u9')).toBeNull();
  });
  const fire = (shout?: { fires: number; gain: number }): number =>
    fireBuffFx({ source: { x: 1, y: 1 }, target: { x: 2, y: 2 }, cardId: CAPTAIN_ID, tribe: 'dwarf', sourceless: false, uids: { source: 'u0', target: 'u1' }, ...(shout ? { shout } : {}) });
  it('replaces the Dwarf ribbon in fireBuffFx, and the number goes up in two steps when he fired twice', () => {
    warband(); card(0); card(1);
    holdStat('u1', { attack: 6, health: 4 }, { origin: 'cue', startAt: HORN.hit });
    const land = fire({ fires: 2, gain: 10 });
    expect(hornsLive()).toBe(1);
    expect(land).toBeGreaterThan(HORN.hit);
    run(land - 40);
    expect(heldFor('u1')).toEqual({ attack: 6, health: 4 });
    run(440); // the first has landed and rolled, the second has not
    expect(heldFor('u1')).toEqual({ attack: 3, health: 2 });
    run(HORN.gap + 400);
    expect(heldFor('u1')).toBeNull();
  });
  it('a gain his Shout did not give keeps the ribbon', () => {
    warband(); card(0); card(1);
    fire();
    expect(hornsLive()).toBe(0);
  });
  it('a chain that sets him off twice hands the number over link by link', () => {
    holdStat('u1', { attack: 6, health: 4 }, { origin: 'cue', startAt: 600 });
    expectHorns('u1', [5, 5], 2000);
    hornNumber('u1', [100], 5);
    run(600);
    expect(heldFor('u1')).toEqual({ attack: 3, health: 2 });
    hornNumber('u1', [100], 5);
    run(800);
    expect(heldFor('u1')).toBeNull();
  });
  it('a repeat that comes while the number is still counting: the first part finishes, and the second waits for its own light', () => {
    holdForHorn('u2', { attack: 6, health: 4 }, 350);
    hornNumber('u2', [350], 10);
    run(416); // 66 ms into the first count
    bringToHorn('u2', { attack: 6, health: 4 }, 350);
    hornNumber('u2', [350], 10);
    run(304); // 720: the first one has landed whole, the second one's light has not
    expect(heldFor('u2')).toEqual({ attack: 6, health: 4 });
    run(800);
    expect(heldFor('u2')).toBeNull();
  });
  it('two Captains: the second one\'s gain is withheld on top of what the first still delivers', () => {
    holdForHorn('u3', { attack: 6, health: 4 }, 100);
    hornNumber('u3', [100, 720], 1);
    run(500);
    expect(heldFor('u3')).toEqual({ attack: 3, health: 2 });
    holdForHorn('u3', { attack: 3, health: 2 }, 400);
    expect(heldFor('u3')).toEqual({ attack: 6, health: 4 });
    hornNumber('u3', [400], 1);
    run(1200);
    expect(heldFor('u3')).toBeNull();
  });
});

describe('which buffs are his, and how long they take', () => {
  const cards = new Map([['c', CAPTAIN_ID], ['g', 'dw_gangplank'], ['a', 'dw_piggy'], ['b', 'dw_piggy']]);
  const cast = (o: Partial<BuffCast>): BuffCast => ({ source: 'c', target: 'a', attack: 3, health: 2, ...o }) as BuffCast;
  it('the Attack and Health he gives himself: not a spell, not an Ancient, not another minion', () => {
    expect(isHorn(cast({}), cards)).toBe(true);
    for (const o of [{ source: 'g' }, { spellId: 'sp_dragonflame' }, { label: 'Bonds' }, { health: 0 }, { attack: 0 }]) expect(isHorn(cast(o), cards)).toBe(false);
    expect([...hornsBySource([cast({}), cast({ count: 2, attack: 6, health: 4 }), cast({ target: 'b' })], cards)]).toEqual([['c', [{ target: 'a', count: 3, gain: 15 }, { target: 'b', count: 1, gain: 5 }]]]);
  });
  it('a beat in a fight lasts until every Shout has been seen, also when no Dwarf hears it', () => {
    const shout = { type: 'shout', source: 'g', target: 'c' } as unknown as CombatEvent, buff = { type: 'buff', source: 'c', target: 'a', attack: 3, health: 2 } as unknown as CombatEvent;
    const beat = (...l: CombatEvent[]): number => hornBeatMs(hornFires(l, { start: 0, end: l.length }, cards));
    expect(beat()).toBe(0);
    expect([beat(shout), beat(shout, buff)]).toEqual([hornReadMs(1), hornReadMs(1)]);
    expect(beat(shout, buff, shout, buff)).toBe(hornReadMs(2));
  });
  const gave = (targetUid: string, o: object = {}) => ({ sourceUid: 'c', targetUid, kind: 'minion' as const, attack: 3, health: 2, sourceCardId: CAPTAIN_ID, shoutFires: 1, ...o });
  it('one wave of Shop gains: his add up per Dwarf and never swallow anyone else\'s', () => {
    const out = coalesceBuffFxByTarget([gave('a'), gave('a', { shoutFires: 2, attack: 6, health: 4 }), { ...gave('a'), sourceUid: 'g', sourceCardId: 'dw_gangplank', shoutFires: undefined }]);
    expect(out).toHaveLength(2);
    expect(out).toContainEqual(expect.objectContaining({ sourceUid: 'c', attack: 9, health: 6, shoutFires: 3 }));
  });
  it('a Shout chain waits for his horn before the next link, and other links keep their slot', () => {
    // Mykel's links go one at a time (Dawnclaw's share a call since R-DAWNCLAW-WRAP-01).
    const link = (toUid: string, fxStart: number, fxEnd: number) => ({ fromUid: 'd', fromCardId: 'dw_brisbane', toUid, fxStart, fxEnd });
    const at = (buffs: object[]): number => planShoutChain([link('c', 0, 1), link('x', 1, 1)] as never, buffs as never).links[1]!.linkAtMs;
    expect(at([gave('a', { sourceCardId: 'dw_gangplank', shoutFires: undefined })])).toBe(SHOP_CHAIN_SLOT_MS);
    expect(at([gave('a', { shoutFires: 2 })])).toBe(CHAIN_LINK_PACING.deliveryMs + hornReadMs(2));
  });
  it('a Start of Turn beat an Ancient set him off in stays up for every Shout', () => {
    const beat = (buffFx: object[]) => ({ source: { kind: 'hero', label: 'Time' }, gains: [{ uid: 'a', attack: 6, health: 4 }], buffFx });
    const ms = (b: object): number => planSotBeats([b] as never).durationMs;
    expect(ms(beat([gave('a', { shoutFires: 2 })])) - ms(beat([]))).toBeGreaterThanOrEqual(HORN.gap); // room for the second one
  });
  it('the card it is bound to is still Warhorn Captain, and his Shout still gives Attack and Health to the other Dwarves', () => {
    const c = CARD_INDEX[CAPTAIN_ID]!;
    expect(c.name).toBe('Warhorn Captain');
    expect(c.effects.some((e) => e.on === 'onPlay')).toBe(true);
  });
});
