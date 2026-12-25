// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: [] as string[], renderer: {} as object | null, pins: 0 }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    get renderer() { return fx.renderer; }, getTimeScale: () => 1, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('./axeMesh', () => ({
  NO_SHINE: 9, WHOLE: 9, loadAxe: () => Promise.resolve(), uploadAxe: () => {},
  AxeMesh: class { mesh = {}; reset(): void { fx.pins = 0; } pin(): void { fx.pins++; } commit(): void {} clear(): void {} link(): void {} destroy(): void {} },
}));
vi.mock('../slotFollow', () => ({ followSlot: () => null }));
vi.mock('../sfx', () => ({ sfx: { gallowsAxe: () => { fx.sounds.push('axe'); return { stop: () => { fx.sounds.push('stopped'); } }; }, warmGallowsAxe: () => {} } }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; position = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import { CARD_INDEX } from '@game/content';
import { type BoardMinion, combatSide, type CombatEvent, makeRng, simulate } from '@game/core';
import { compileMoments } from '../choreo/compile';
import { buildBeats } from '../combatBeats';
import { axeAt, drawnAt, sticksAt, type Throw } from './axeDraw';
import { axeStruck, axesLive, clearAxes, freeClock, throwAxes } from './axeFx';
import { AXE_SOUND_AT, AXE_THROW } from './axeMix';
import { AXE, axeHits, axeNumberShift, freeAxes, GALLOWS_ID, isAxeEvent } from './axePlan';

const foe = (health: number, keywords: string[] = [], attack = 0): BoardMinion => ({ cardId: 'stray', attack, health, keywords }) as unknown as BoardMinion;
const gallows = (golden = false, attack = 9, health = 60): BoardMinion => ({ cardId: GALLOWS_ID, attack, health, keywords: ['RL'], golden }) as unknown as BoardMinion;
const swingOf = (events: CombatEvent[]): number => events.findIndex((e, i) => e.type === 'attack' && isAxeEvent(events[i + 1]));

function fight(us: BoardMinion[], them: BoardMinion[], seed = 3) {
  const { events } = simulate(us, them, makeRng(seed), CARD_INDEX);
  const at = swingOf(events), attack = events[at] as Extract<CombatEvent, { type: 'attack' }>;
  const own = events.findIndex((e, i) => i > at && e.type === 'dmg' && e.source === attack.attacker);
  const axe = events.findIndex((e, i) => i > at && isAxeEvent(e));
  return { events, at, attack, own, axe, hits: axeHits(events, at) };
}
/** The moment (or beat) an event belongs to. */
const holds = (list: readonly { start: number; end: number }[], i: number): number => list.findIndex((m) => i >= m.start && i < m.end);

describe('who the axe is thrown at comes from the fight\'s own events (R-GALLOWS-AXE-01)', () => {
  it('the highest-Health enemy, and Gilded the two highest', () => {
    const one = fight([gallows()], [foe(40), foe(90), foe(60)]);
    expect(one.at).toBeGreaterThanOrEqual(0);
    expect(one.hits).toHaveLength(1);
    expect(one.hits[0]).toEqual({ uid: (one.events[one.axe] as { target: string }).target, ward: false });
    expect(fight([gallows(true)], [foe(40), foe(90), foe(60)]).hits).toHaveLength(2);
  });
  it('a Ward takes it: it does not stick', () => {
    const { hits } = fight([gallows()], [foe(40), foe(90, ['DS']), foe(60)]);
    expect(hits).toEqual([{ uid: expect.any(String) as string, ward: true }]);
  });
  it('works the same for an enemy Gallows', () => {
    const f = fight([foe(90), foe(60)], [gallows()], 4);
    expect(f.at).toBeGreaterThanOrEqual(0);
    expect(f.hits).toHaveLength(1);
  });
  it('another minion\'s attack throws nothing', () => {
    const { events } = simulate([foe(60, [], 5)], [foe(60, [], 5)], makeRng(3), CARD_INDEX);
    for (let i = 0; i < events.length; i++) expect(axeHits(events, i)).toEqual([]);
  });
});

describe('the axe and the swing are one blow', () => {
  it.each([['plain', false], ['Gilded', true]] as const)('%s: both numbers belong to one moment and one beat', (_, golden) => {
    const f = fight([gallows(golden)], [foe(40), foe(90), foe(60)]);
    expect(f.own).toBeGreaterThan(f.axe);
    const m = compileMoments(f.events), b = buildBeats(f.events);
    expect(holds(m, f.own)).toBe(holds(m, f.axe));
    expect(holds(b, f.own)).toBe(holds(b, f.axe));
    expect(holds(m, f.at)).not.toBe(-1);
  });
  it('on one enemy, the two numbers never cover each other', () => {
    const f = fight([gallows()], [foe(90)]);
    expect((f.events[f.own] as { target: string }).target).toBe((f.events[f.axe] as { target: string }).target);
    expect(axeNumberShift(f.events, f.axe) - axeNumberShift(f.events, f.own)).toBeGreaterThan(0.6);
  });
  it('a plain attack\'s number does not move', () => {
    const { events } = simulate([foe(60, [], 5)], [foe(60, [], 5)], makeRng(3), CARD_INDEX);
    events.forEach((_, i) => expect(axeNumberShift(events, i)).toBe(0));
  });
});

describe('his Rally set off without a swing (owner 2026-12-24: "this didnt trigger gallows animation")', () => {
  const rallying = (golden: boolean, side: 'player' | 'enemy') => {
    const mods = combatSide({ questMods: { runeRallying: true } } as never), none = combatSide({});
    const his = [gallows(golden)], theirs = [foe(40), foe(90)];
    const { events } = side === 'player' ? simulate(his, theirs, makeRng(3), CARD_INDEX, mods, none) : simulate(theirs, his, makeRng(3), CARD_INDEX, none, mods);
    return { events, moments: compileMoments(events) };
  };
  it.each([[false, 'player', 1], [true, 'player', 2], [false, 'enemy', 1]] as const)('Rallying: he throws before anyone attacks (Gilded %s, %s side)', (golden, side, n) => {
    const { events, moments } = rallying(golden, side);
    const k = moments.findIndex((m) => freeAxes(events, m)), throwIt = freeAxes(events, moments[k]!)!;
    expect(moments[k]!.start).toBeLessThan(events.findIndex((e) => e.type === 'attack'));
    expect(throwIt.hits).toHaveLength(n);
    expect(throwIt.thrower).toBe((events[moments[k]!.start - 1] as { source: string }).source);
    expect(moments[k - 1]!.kind).toBe('scNarrate'); // his Rally line has a wait of its own, for the throw to play in
  });
  it('his own swing is never read as one: each blow has one throw', () => {
    const { events, moments } = rallying(false, 'player');
    for (const [i, e] of events.entries()) if (e.type === 'attack' && axeHits(events, i).length) expect(moments.filter((m) => m.start === i + 1 && freeAxes(events, m))).toEqual([]);
    expect(moments.filter((m) => freeAxes(events, m))).toHaveLength(1);
  });
});

describe('the throw itself', () => {
  const o = (): Throw => ({ k: 0, S: { x: 0, y: 0, s: 1, tilt: 0 }, A: drawnAt({ x: 0, y: 0 }, 0, 1, AXE.throwAt, AXE.draw), T: { x: 200, y: -300, s: 1, tilt: 0 }, up: 1, t0: AXE.draw, ward: false });
  const p = () => ({ x: 0, y: 0, r: 0, s: 1, v: 0 });
  it('sticks in on the hit, and the thud of the sound lands with it', () => {
    const a = axeAt(o(), AXE.hit, p()), c = sticksAt(o().T);
    expect(a.x).toBeCloseTo(c.x, 3); expect(a.y).toBeCloseTo(c.y, 3);
    expect(AXE_SOUND_AT + 390).toBe(AXE.hit);
    expect(AXE_THROW).toHaveLength(1);
    expect(AXE_THROW[0]![2]).toBeLessThanOrEqual(0.35);
  });
  it('never jumps: no step of the flight is longer than twice the average', () => {
    const steps: number[] = []; let last = axeAt(o(), AXE.throwAt, p());
    for (let t = AXE.throwAt + 10; t <= AXE.hit; t += 10) { const n = axeAt(o(), t, p()); steps.push(Math.hypot(n.x - last.x, n.y - last.y)); last = n; }
    const mean = steps.reduce((x, y) => x + y, 0) / steps.length;
    expect(Math.max(...steps)).toBeLessThan(mean * 2);
  });
});

describe('playing it', () => {
  const tick = (ms: number): void => { for (let t = 0; t < ms; t += 16) for (const fn of [...fx.ticks]) fn(16); };
  function card(uid: string, x: number, y: number): HTMLElement {
    const unit = document.createElement('div'), c = document.createElement('div');
    unit.dataset.uid = uid; unit.className = 'unit'; c.className = 'card';
    const r = { left: x - 59, top: y - 70, width: 118, height: 140, right: x + 59, bottom: y + 70, x: x - 59, y: y - 70, toJSON: () => ({}) };
    unit.getBoundingClientRect = c.getBoundingClientRect = () => r;
    unit.appendChild(c); document.body.appendChild(unit);
    return unit;
  }
  const find = (uid: string): Element | null => document.querySelector(`[data-uid="${uid}"]`);
  const clock = (contactS = 0.55) => { const c = { now: 0, tl: { time: () => c.now }, contactS }; return c; };
  beforeEach(() => { vi.useFakeTimers(); fx.sounds.length = 0; fx.renderer = {}; Element.prototype.animate = vi.fn(() => ({ cancel() {}, finished: Promise.resolve(), addEventListener() {} })) as never; });
  afterEach(() => { clearAxes(); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

  it('waits for the swing: held, it stays in his hand; released, it lands and is cleaned up', () => {
    const me = card('g', 400, 500); card('a', 600, 200);
    const c = clock();
    throwAxes(me, [{ uid: 'a', ward: false }], find, c, 1);
    expect(axesLive()).toBe(1);
    expect(axeStruck('a')).toBe(true); expect(axeStruck('g')).toBe(false); // no stock burst on top of the axe
    c.now = 0.1; tick(600);
    expect(fx.sounds).toEqual([]); // held before the throw
    for (; c.now < 0.56; c.now += 0.016) tick(16);
    expect(fx.sounds).toEqual(['axe']);
    tick(1200);
    expect(axeStruck('a')).toBe(false);
    expect(axesLive()).toBe(0); expect(fx.layers).toBe(0); expect(fx.ticks.size).toBe(0);
  });
  it('a stop ends it at once, sound and all; a Skip, no canvas or a missing card draws nothing', () => {
    const me = card('g', 400, 500); card('a', 600, 200);
    const c = clock(); throwAxes(me, [{ uid: 'a', ward: false }], find, c, 1);
    c.now = 0.2; tick(16); clearAxes();
    expect(fx.sounds).toEqual(['axe', 'stopped']); expect(axesLive()).toBe(0);
    throwAxes(me, [{ uid: 'a', ward: false }], find, clock(), 12);
    throwAxes(me, [{ uid: 'gone', ward: false }], find, clock(), 1);
    fx.renderer = null; throwAxes(me, [{ uid: 'a', ward: false }], find, clock(), 1);
    expect(axesLive()).toBe(0); expect(fx.layers).toBe(0);
  });
  it('with no swing under it, it lands after its own flight and is cleaned up', () => {
    let now = 0; const clk = vi.spyOn(performance, 'now').mockImplementation(() => now);
    const me = card('g', 400, 500); card('a', 600, 200);
    throwAxes(me, [{ uid: 'a', ward: false }], find, freeClock(2), 2);
    const step = (ms: number): void => { for (let t = 0; t < ms; t += 16) { now += 16; for (const fn of [...fx.ticks]) fn(16); } };
    step(AXE.hit / 2 - 40); expect(fx.sounds).toEqual(['axe']); expect(axeStruck('a')).toBe(true);
    step(1200); expect(axesLive()).toBe(0); expect(fx.layers).toBe(0); clk.mockRestore();
  });
  it('a swing that is called off lets go of its axe', () => {
    const me = card('g', 400, 500); card('a', 600, 200);
    throwAxes(me, [{ uid: 'a', ward: false }], find, clock(), 1); tick(2600);
    expect(axesLive()).toBe(0);
  });
});
