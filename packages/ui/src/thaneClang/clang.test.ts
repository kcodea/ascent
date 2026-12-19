// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, clangs: [] as { hits: readonly number[]; again: boolean }[], lateHits: [] as number[] }));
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
vi.mock('./swordMesh', () => ({ loadSword: async () => null, uploadSword: () => {}, SwordMesh: class { mesh = {}; link(): void {} draw(): void {} clear(): void {} destroy(): void {} } }));
vi.mock('../sfx', () => ({ sfx: {
  thaneClang: (hits: readonly number[], _speed: number, again: boolean) => { fx.clangs.push({ hits, again }); return null; },
  thaneClangHit: (at: number) => { fx.lateHits.push(at); return null; }, warmThaneClang: () => {},
} }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import { CARD_INDEX } from '@game/content';
import type { CombatEvent } from '@game/core';
import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { clangBeatMs, clangsBySource, clangSwings, clangWindupExtraMs, isClang } from '../choreo/thaneClang';
import type { BuffCast } from '../choreo/channels/buffCast';
import { fireBuffFx } from '../buffFxRender';
import { heldFor, holdStat, releaseStat, scheduleFor } from '../fx/statHold';
import { allyPose, bladeAt, CLANG, clangPasses, drawPass, hitAt, planPass, STOP, thanePose, type Caster } from './clangDraw';
import { askClang, clangsLive, clearThaneClangs, thaneClang } from './clangFx';
import { CLANG_READ_MS, THANE_ID } from './clangTiming';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) tick(16); };
const S: Caster = { x: 300, y: 800, k: 1, up: 1 };
const row = (...i: number[]): { x: number; y: number }[] => i.map((n) => ({ x: 300 + n * 210, y: 800 }));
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

beforeEach(() => { vi.useFakeTimers(); fx.clangs.length = 0; fx.lateHits.length = 0; });
afterEach(() => { clearThaneClangs(); for (const u of ['u0', 'u1', 'u2', 'u3']) releaseStat(u); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('the picture (R-THANE-CLANG-01)', () => {
  const draw = (t: number, at = row(1, 3), up: 1 | -1 = 1): { u: FireBuf; m: FireBuf; sword: ReturnType<typeof drawPass> } => {
    const u = new FireBuf(), m = new FireBuf();
    return { u, m, sword: drawPass(u, m, t, { ...S, up }, planPass(S, at)) };
  };
  it('the sword starts point down, swings round once and stops dead at the pose, a little past the row', () => {
    const p = planPass(S, row(1, 3));
    expect(Math.sin(bladeAt(1, S, p).rot)).toBeGreaterThan(0.9); // down the table
    const still = bladeAt(CLANG.clang + 250, S, p).rot, later = bladeAt(CLANG.clang + 300, S, p).rot;
    expect(Math.abs(still - STOP)).toBeLessThan(0.05);
    expect(Math.abs(later - still)).toBeLessThan(0.02);
  });
  it('the enemy swing is the same one turned top to bottom', () => {
    const p = planPass(S, row(1, 3));
    for (const t of [40, 150, 250, 320, 480]) expect(Math.sin(bladeAt(t, { ...S, up: -1 }, p).rot)).toBeCloseTo(-Math.sin(bladeAt(t, S, p).rot), 6);
  });
  it('no ally is struck before the blow, the nearer one first, and all in time', () => {
    const far = 6 * 210, hits = [1, 2, 3, 4, 5, 6].map((n) => hitAt(n * 210, far));
    expect(hits[0]).toBeGreaterThan(CLANG.clang);
    expect(hits).toEqual([...hits].sort((a, b) => a - b));
    expect(hits[5]! + 100).toBeLessThanOrEqual(CLANG_READ_MS);
  });
  it('is a pure function of time, is gone at its end, and a full row fits the picture budget', () => {
    expect([...draw(330).m.v.subarray(0, 200)]).toEqual([...draw(330).m.v.subarray(0, 200)]);
    expect(draw(CLANG.end).sword).toBeNull();
    for (let t = 0; t <= CLANG.end; t += 10) { const d = draw(t, row(5, 6)); expect(d.u.n).toBeLessThan(MAX_PICTURES); expect(d.m.n).toBeLessThan(MAX_PICTURES); }
  });
  it('a struck card goes white hot at the hit and settles; Thane\'s own card settles too', () => {
    expect(allyPose(-60, 1).flash).toBe(0);
    expect(allyPose(10, 1).flash).toBeGreaterThan(0.9);
    expect(allyPose(CLANG.hitEnd, 1).flash).toBeLessThan(0.02);
    expect(Math.abs(thanePose(CLANG.card).s - 1) + Math.abs(thanePose(CLANG.card).rot)).toBeLessThan(0.02);
  });
  it('sorts gains into swings: two allies a swing, never the same one twice in a swing', () => {
    expect(clangPasses([1, 1])).toEqual([[0], [0]]);
    expect(clangPasses([2, 2])).toEqual([[0, 1], [0, 1]]); // Gilded, the same two both times
    expect(clangPasses([2, 1, 1])).toEqual([[0, 1], [0], [1]]); // Gilded, one ally picked twice
    expect(clangPasses([])).toEqual([]);
  });
});

describe('playing it', () => {
  it('one swing strikes both allies: one clang, each number at its own hit, and it ends', () => {
    const hits = thaneClang(card(0), [{ el: card(1) }, { el: card(3) }])!;
    expect(hits[0]![0]).toBeLessThan(hits[1]![0]!);
    expect(clangsLive()).toBe(1);
    run(CLANG.end + 60);
    expect(fx.clangs).toEqual([{ hits: [hits[0]![0], hits[1]![0]], again: false }]);
    expect([clangsLive(), fx.layers]).toEqual([0, 0]);
  });
  it('a Gilded Thane swings twice, and an ally picked twice is struck by both', () => {
    const hits = thaneClang(card(0), [{ el: card(1), count: 2 }, { el: card(2), count: 2 }])!;
    expect(hits[0]![1]! - hits[0]![0]!).toBeCloseTo(CLANG.gap, 6);
    run(CLANG.gap + CLANG.end + 60);
    expect(fx.clangs.map((c) => c.again)).toEqual([false, true]);
    expect(clangsLive()).toBe(0);
  });
  it('each struck card is moved once, as its wave arrives', () => {
    const a = card(1), inner = a.querySelector('.card') as HTMLElement;
    const at = thaneClang(card(0), [{ el: a }])![0]![0]!;
    run(at - 90);
    expect(inner.animate).not.toHaveBeenCalled();
    run(120);
    expect(inner.animate).toHaveBeenCalledTimes(1);
  });
  it('a Skip draws nothing and still says when the numbers go up', () => {
    const allies = [{ el: card(1) }, { el: card(2) }], t = card(0);
    const skipped = thaneClang(t, allies, { speed: 16 });
    expect(clangsLive()).toBe(0);
    expect(skipped).toEqual(thaneClang(t, allies));
  });
  it('a reset ends it; a Thane who is not on screen plays nothing', () => {
    thaneClang(card(0), [{ el: card(1) }]);
    clearThaneClangs();
    expect([clangsLive(), fx.layers]).toEqual([0, 0]);
    const gone = document.createElement('div');
    expect(thaneClang(gone, [{ el: card(1) }])).toBeNull();
  });
});

describe('outside a fight the gains arrive one at a time', () => {
  it('an ally asked for a moment later joins the swing under way: one swing, one clang', () => {
    warband(); card(0); card(1); card(3);
    const first = askClang('u0', 'u1')!;
    run(48); // an End of Turn beat hands its gains out 45 ms apart
    const second = askClang('u0', 'u3')!;
    expect(clangsLive()).toBe(1);
    expect(second + 48).toBeGreaterThan(first);
    run(CLANG.end);
    expect(fx.clangs).toHaveLength(1);
    expect(fx.lateHits).toEqual([second]);
  });
  it('after the blow, or for an ally it already strikes, it is a new swing', () => {
    warband(); card(0); card(1); card(2);
    const first = askClang('u0', 'u1')!;
    expect(askClang('u0', 'u1')! - first).toBeCloseTo(CLANG.gap, 6);
    expect(askClang('u0', 'u9')).toBeNull();
  });
  it('replaces the Dwarf ribbon in fireBuffFx, and the withheld number waits for the wave', () => {
    warband(); card(0); card(1);
    holdStat('u1', { attack: 9 }, { origin: 'cue', startAt: 0 });
    const land = fireBuffFx({ source: { x: 1, y: 1 }, target: { x: 2, y: 2 }, cardId: THANE_ID, tribe: 'dwarf', sourceless: false, uids: { source: 'u0', target: 'u1' } });
    expect(clangsLive()).toBe(1);
    expect(land).toBeGreaterThan(CLANG.clang);
    expect(scheduleFor('u1')?.startAt).toBe(land);
    expect(heldFor('u1')).toEqual({ attack: 9, health: 0 });
  });
});

describe('which buffs are his', () => {
  const cards = new Map([['t', THANE_ID], ['g', 'dw_gangplank'], ['a', 'dw_piggy'], ['b', 'dw_piggy']]);
  const cast = (o: Partial<BuffCast>): BuffCast => ({ source: 't', target: 'a', attack: 9, health: 0, ...o }) as BuffCast;
  it('Attack he gives himself: not a spell, not an Ancient, not Health, not another minion', () => {
    expect(isClang(cast({}), cards)).toBe(true);
    for (const o of [{ source: 'g' }, { spellId: 'sp_dragonflame' }, { label: 'Bonds' }, { health: 2 }, { attack: 0 }]) expect(isClang(cast(o), cards)).toBe(false);
    expect([...clangsBySource([cast({}), cast({}), cast({ target: 'b' })], cards)]).toEqual([['t', [{ target: 'a', count: 2, attack: 18 }, { target: 'b', count: 1, attack: 9 }]]]);
  });
  it('a beat that is only his swing waits for it, and a third swing holds his strike back', () => {
    const buff = (target: string): CombatEvent => ({ type: 'buff', source: 't', target, attack: 9, health: 0 }) as unknown as CombatEvent;
    const one = [buff('a'), buff('b')];
    expect(clangSwings(one, { start: 0, end: one.length }, cards)).toBe(1);
    expect(clangSwings([], { start: 0, end: 0 }, cards)).toBe(0);
    expect([clangBeatMs(0), clangBeatMs(1), clangBeatMs(2)]).toEqual([0, CLANG_READ_MS, CLANG_READ_MS + CLANG.gap]);
    expect([1, 2, 3].map(clangWindupExtraMs)).toEqual([0, 0, CLANG.gap]);
  });
  it('the card it is bound to is still Lieutenant Thane, and his Rally still gives Attack to two others', () => {
    const c = CARD_INDEX[THANE_ID]!;
    expect(c.name).toBe('Lieutenant Thane');
    expect(c.effects).toContainEqual(expect.objectContaining({ on: 'onAttack', do: 'rallyGiveAttackToOthers', params: expect.objectContaining({ count: 2 }) }));
  });
});
