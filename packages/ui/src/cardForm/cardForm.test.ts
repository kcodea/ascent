// @vitest-environment jsdom
/**
 * R-FX-COALESCE-01: how cards form and burn away, the builds Mike sent on 2026-12-30 ("very happy with this"). Above all: however it ends, a
 * card that forms ends visible, and the copy that burns is gone.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardFollow as Follow } from '../cardFollow';
import { FireBuf, frag } from '../felFire/fireMesh';

const updaters = new Set<(dt: number) => void>();
let renderer: object | null = {};
let mounted = 0;
vi.mock('../pixiFx', () => ({
  pixiFx: {
    get renderer() { return renderer; },
    mountLayer: () => { mounted++; return () => { mounted--; }; },
    addUpdater: (f: (dt: number) => void) => { updaters.add(f); return () => updaters.delete(f); },
    onRendererReady: () => undefined,
  },
}));
const { BUILDS } = await import('./formConfig');
const { ALL, cutAt, cutOf, CUTS, drawForm, FORM_BLUE, FORM_FUEL, FORM_MAX, NOTHING, planForm, poseAt } = await import('./formDraw');
type Pose = import('./formDraw').Pose;
const { burnCopy, burnMs, burnPlace, clearForms, formCard, formMs, formsLive } = await import('./formFx');
const { braidGoldMs, braidHoldMs } = await import('../gildBraid/braidFx');

const here = dirname(fileURLToPath(import.meta.url));
const src = (f: string): string => readFileSync(join(here, '..', f), 'utf8');
const blank = (): Pose => ({ front: 0, white: 0, line: 0, glow: 0, pulse: 0, pulseR: 0, smoke: 0, smokeT: 0, grow: 1 });
type Name = keyof typeof BUILDS;
const INTO: Name[] = ['hand', 'reward', 'turn', 'pass'], AWAY: Name[] = ['drop', 'cast', 'aimed', 'whisper', 'pass'];

let frames: { id: number; cb: FrameRequestCallback }[] = [];
let ids = 0;
beforeEach(() => {
  frames = []; renderer = {};
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frames.push({ id: ++ids, cb }); return ids; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames = frames.filter((f) => f.id !== id); });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 100, width: 224, height: 348, right: 324, bottom: 448, x: 100, y: 100 } as DOMRect);
});
afterEach(() => {
  clearForms(); vi.runAllTimers();
  expect(formsLive()).toBe(0);
  expect(mounted).toBe(0); // nothing of it is left on the page
  vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks();
  document.body.innerHTML = '';
});
/** The browser's next frame, then `ms` of the effects' own clock. */
function run(ms: number): void {
  const now = frames; frames = [];
  for (const f of now) f.cb(0);
  for (let t = 0; t < ms; t += 16) for (const f of [...updaters]) f(16);
}
const card = (cls = 'card', attr = ''): HTMLElement => {
  const host = document.createElement('div');
  host.innerHTML = `<div class="${cls}" ${attr} style="width:149px"><img class="cardplate"></div>`;
  const el = host.firstElementChild as HTMLElement;
  document.body.append(el);
  return el;
};
const seen = (el: HTMLElement): boolean => el.style.opacity === '' && !/mask/.test(el.getAttribute('style') ?? '');

describe('the builds', () => {
  it('each moment is as he sent it', () => {
    expect(BUILDS.hand).toMatchObject({ way: 'out', edge: 1.25, art: 100, artMs: 195, speed: 1, smoke: { amt: 0.95, reach: 1.25, wild: 0.05, end: 730 } });
    expect(BUILDS.drop).toMatchObject({ way: 'in', edge: 1.52, detail: 1.95, art: 0, artMs: 65, speed: 0.9, body: 0.8, sparks: { amt: 1.7 }, smoke: { amt: 0.95, spd: 2.3, at: -90, end: 865, fade: 315, dir: -55 } });
    expect(BUILDS.aimed).toMatchObject({ way: 'in', edge: 2, art: 0, artMs: 150, pulse: { amt: 0.1, size: 2.2 } });
    expect(BUILDS.whisper).toEqual({ ...BUILDS.aimed, art: 100, artMs: 195 });
    expect(BUILDS.pass).toMatchObject({ way: 'in', edge: 1.85, pulse: { amt: 0.15 } });
    expect(formMs()).toBeCloseTo(295); // "art starts 100 ms, art fade 195 ms"
    expect(burnMs('drop')).toBeCloseTo(65 / 0.9);
  });
  it('a card that forms ends all there, one that burns ends all gone, and no light is left at the end', () => {
    for (const [names, dir, end] of [[INTO, 1, ALL], [AWAY, -1, NOTHING]] as const) for (const n of names) {
      const p = planForm(BUILDS[n], dir);
      expect(poseAt(p, 0, blank()).front, n).toBe(dir > 0 ? poseAt(p, 0, blank()).front : ALL);
      const o = poseAt(p, p.ms, blank());
      expect(o.front, n).toBe(end);
      for (const k of ['line', 'glow', 'pulse', 'smoke', ...(dir > 0 ? ['white'] as const : [])] as const) // a burned card's white went with it
        expect(o[k], `${n} ${k}`).toBeLessThan(0.02);
      if (dir > 0) expect(o.grow, n).toBeCloseTo(1, 2);
    }
  });
  it('every build burns in a pattern that is painted, none falls back to another', () => {
    for (const [names, dir] of [[INTO, 1], [AWAY, -1]] as const) for (const n of names) { const p = planForm(BUILDS[n], dir); expect(CUTS[cutOf(p)], n).toEqual({ rim: p.rim, detail: p.b.detail }); }
  });
  it('which way it runs: Center outward shows the middle first, and burns it first', () => {
    const middleFirst = (n: Name, dir: 1 | -1): boolean => {
      const c = CUTS[cutOf(planForm(BUILDS[n], dir))]!, mid = cutAt(c.rim, 0, 0.5), side = cutAt(c.rim, 0.6, 0.5);
      return dir > 0 ? mid > side : mid < side; // `front` falls as a card forms and climbs as it burns
    };
    expect([middleFirst('hand', 1), middleFirst('pass', 1)]).toEqual([true, false]);
    expect([middleFirst('drop', -1), middleFirst('cast', -1), middleFirst('aimed', -1), middleFirst('whisper', -1)]).toEqual([false, true, false, false]);
  });
  it('works its smoke and specks out once: a card costs the same however many frames it is shown in, and looks the same', () => {
    const spot = () => ({ x: 500, y: 500, w: 248, tilt: 0, shape: 'plate' as const, set: FORM_BLUE, seed: 0.3, pattern: 0 });
    for (const [b, dir] of [[BUILDS.hand, 1], [BUILDS.drop, -1], [BUILDS.pass, 1]] as const) {
      const plan = planForm(b, dir), one = spot(), buf = new FireBuf(FORM_MAX), fresh = new FireBuf(FORM_MAX), at = plan.ms * 0.45;
      // Every knot's way is walked 16 steps, four cosines each. Walked again on every frame it was over a million.
      const cos = vi.spyOn(Math, 'cos');
      for (let t = 0; t < plan.ms; t += 2) { buf.reset(); drawForm(buf, plan, one, t); }
      const air = cos.mock.calls.length;
      cos.mockRestore();
      expect(air).toBeLessThan(100_000);
      buf.reset(); fresh.reset();
      drawForm(buf, plan, one, at); drawForm(fresh, plan, spot(), at);
      expect(buf.n).toBe(fresh.n);
      expect(buf.v.slice(0, buf.n * 20)).toEqual(fresh.v.slice(0, fresh.n * 20));
    }
  });
  it('ten cards at once are one draw that fits', () => {
    const buf = new FireBuf(FORM_MAX + 4000);
    let most = 0;
    for (let t = 0; t < planForm(BUILDS.hand, 1).ms; t += 16) {
      buf.reset();
      for (let i = 0; i < 10; i++) drawForm(buf, planForm(BUILDS.hand, 1), { x: 100 * i, y: 500, w: 248, tilt: 0, shape: 'plate', set: FORM_BLUE, seed: i / 10, pattern: i % 2 }, t, 0.6, 1);
      expect(buf.v.slice(0, buf.n * 20).every(Number.isFinite)).toBe(true);
      most = Math.max(most, buf.n);
    }
    expect(most).toBeGreaterThan(100);
    expect(most).toBeLessThan(FORM_MAX);
    expect(frag(FORM_FUEL)).toContain('k == 18');
  });
});

describe('a card that forms', () => {
  it('is out of sight from the moment it is asked for, and there once it has formed', () => {
    const el = card();
    formCard(el);
    expect(el.style.opacity).toBe('0');
    run(48);
    expect(formsLive()).toBe(1);
    run(400);
    expect(seen(el)).toBe(true);
    run(3000);
    expect(formsLive()).toBe(0);
  });
  it('once it is all there it is left alone, though its light goes on: a card hidden since stays hidden', () => {
    const el = card();
    formCard(el);
    run(450);
    expect(seen(el)).toBe(true);
    expect(formsLive()).toBe(1);
    el.style.opacity = '0'; // it burns away, as a copy
    run(4000);
    expect(formsLive()).toBe(0);
    expect(el.style.opacity).toBe('0');
  });
  it('several at once: each frame finds every card before it changes any (each change makes the page work its styles out again)', async () => {
    const { CardFollow } = await import('../cardFollow');
    const cards = [card(), card(), card()], order: string[] = [], real = CardFollow.prototype.update;
    const look = vi.spyOn(CardFollow.prototype, 'update').mockImplementation(function (this: Follow) { order.push('look'); return real.call(this); });
    for (const el of cards) formCard(el);
    run(120);
    order.length = 0;
    for (const el of cards) for (const k of ['setProperty', 'removeProperty'] as const) { const was = el.style[k].bind(el.style) as (...a: string[]) => string; el.style[k] = ((...a: string[]) => { order.push('change'); return was(...a); }) as never; }
    for (const f of [...updaters]) f(16);
    look.mockRestore();
    expect(order.filter((x) => x === 'look')).toHaveLength(3);
    expect(order).toContain('change');
    expect(order.lastIndexOf('look')).toBeLessThan(order.indexOf('change'));
  });
  it('waits its turn when something comes before it', () => {
    const el = card();
    formCard(el, 'reward', { after: 660 });
    run(640);
    expect(el.style.opacity).toBe('0');
    run(420);
    expect(seen(el)).toBe(true);
  });
  it('picked up as it forms, the card is all there at once and its light stays behind and plays to its end', () => {
    const a = card(), b = card();
    formCard(a); formCard(b);
    run(200);
    a.dispatchEvent(new Event('pointerdown'));
    b.classList.add('dragsrc');
    run(16);
    expect([seen(a), seen(b)]).toEqual([true, true]);
    b.remove(); // and it can leave
    run(300);
    expect(formsLive()).toBe(2);
    run(2000);
    expect(formsLive()).toBe(0);
  });
  it('is simply there when touched, when the effects are cleared, and when frames stop', () => {
    const [a, b, c] = [card(), card(), card()] as const;
    for (const el of [a, b, c]) formCard(el);
    run(48);
    a.dispatchEvent(new Event('pointerdown'));
    expect(seen(a)).toBe(true);
    vi.advanceTimersByTime(2000); // no frame came
    expect([seen(b), seen(c)]).toEqual([true, true]);
    const d = card(); formCard(d); run(48); clearForms();
    expect(seen(d)).toBe(true);
  });
  it('with reduced motion or no graphics it simply appears', () => {
    renderer = null;
    const a = card(); formCard(a); expect(seen(a)).toBe(true);
    renderer = {};
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const b = card(); formCard(b); expect(seen(b)).toBe(true);
    expect(formsLive()).toBe(0);
  });
});

describe('a card that burns', () => {
  it('the copy is taken away with it, and says so once', () => {
    const el = card(), gone = vi.fn();
    burnCopy(el, el, 'cast', { onGone: gone });
    run(160);
    expect(el.isConnected).toBe(true);
    run(400);
    expect(el.isConnected).toBe(false);
    run(3000);
    expect(gone).toHaveBeenCalledTimes(1);
  });
  it('stopped early, or with nothing to draw on, the copy goes at once', () => {
    const a = card(); burnCopy(a, a, 'drop')(); expect(a.isConnected).toBe(false);
    renderer = null;
    const b = card(); burnCopy(b, b, 'drop'); expect(b.isConnected).toBe(false);
  });
  it('its smoke and specks can come off a smaller card, while what lies on the card keeps the card\'s size', () => {
    const at = (body: number) => { const f = new FireBuf(FORM_MAX); drawForm(f, planForm({ ...BUILDS.drop, body }, -1), { x: 0, y: 0, w: 200, tilt: 0, shape: 'plate', set: 0, seed: 0.4, pattern: 0 }, 60); return f; };
    const rows = (f: InstanceType<typeof FireBuf>): number[][] => Array.from({ length: f.n }, (_, i) => Array.from(f.v.slice(i * 20, i * 20 + 13)));
    const small = rows(at(0.8)), full = rows(at(1)), kinds = new Set<string>();
    expect(small.length).toBe(full.length);
    small.forEach((q, i) => {
      const r = full[i]!, what = q[4] === 18 ? 'off it' : `lies ${q[10]! & 7}`; // x, y, half width, half height, kind ... what to draw
      kinds.add(what);
      if (q[4] === 18) { expect(q[0]).toBeCloseTo(r[0]! * 0.8, 3); expect(q[1]).toBeCloseTo(r[1]! * 0.8, 3); }
      else expect(q[2]! / r[2]!, what).toBeCloseTo(what === 'lies 3' || what === 'lies 5' ? 0.8 : 1, 4); // the glow and the smoke, not the lit card or its burning edge
    });
    expect([...kinds]).toEqual(expect.arrayContaining(['off it', 'lies 0', 'lies 1', 'lies 3']));
  });
  it('a place with no copy plays its light alone', () => {
    burnPlace({ left: 0, top: 0, width: 224, height: 348 }, 'drop');
    expect(formsLive()).toBe(1);
    run(3000);
    expect(formsLive()).toBe(0);
  });
});

describe('a minion picked up right after its drop', () => {
  it('the smoke of its plate plays to its end, and nothing of the drop is left (Mike 2026-12-31: "this should always play in full no matter what comes after")', async () => {
    const { armFall, grabbed, resetFallsForTests, startFall } = await import('../freeFall');
    const animate = Element.prototype.animate, had = Element.prototype.getAnimations;
    Element.prototype.animate = (() => ({ addEventListener: () => undefined, cancel: () => undefined })) as never;
    Element.prototype.getAnimations = () => [];
    const at = { left: 100, top: 100, width: 224, height: 348 }, row = document.createElement('div'), minion = card('card', 'data-uid="a"');
    document.body.append(row); row.append(minion);
    Object.defineProperty(minion, 'offsetParent', { value: row });
    expect(armFall('a', { frame: at, card: at, plate: at, el: card(), width: 149, vx: 0, vy: 0 })).toBe(true);
    startFall('a', minion);
    run(48);
    expect(formsLive()).toBe(1);
    grabbed('a'); minion.remove(); // in the hand again, and sold
    run(400);
    expect(formsLive()).toBe(1);
    run(1000);
    expect(formsLive()).toBe(0);
    vi.runAllTimers();
    expect(document.querySelector('.fall-shadow')).toBeNull();
    resetFallsForTests(); Element.prototype.animate = animate; Element.prototype.getAnimations = had;
  });
});

describe('R-FX-TRIPLE-FIRST-01: the triple first, then its Triple Reward', () => {
  it('the Triple Reward starts as the Gilded card turns gold: 660 ms, and after the last of several', () => {
    expect(Math.round(braidGoldMs(3) / 10) * 10).toBe(660);
    expect(braidGoldMs(3)).toBeGreaterThan(braidHoldMs(3));
    expect(braidGoldMs(3, 2)).toBeGreaterThan(braidGoldMs(3) + 300);
  });
  it('the hand is told to wait for it, and only the Triple Reward waits', () => {
    const r = src('Recruit.tsx');
    expect(r).toContain('rewardAfter = Math.max(rewardAfter, braidGoldMs(g.sources.length, ++n))');
    expect(r).toContain("formCard(card, 'hand', { after: c.cardId === 'discoverspell' ? rewardAfter : 0 })");
  });
});

describe('every moment is wired', () => {
  it('each plays its own build', () => {
    const r = src('Recruit.tsx');
    expect(r).toContain("formCard(el, 'turn')");
    expect(r).toContain("burnHeld(held, 'whisper')");
    expect(r).toContain("burnPlace(a.plate, 'drop')");
    expect(r.match(/burnHeld\(spentCard, 'aimed'\)/g)?.length).toBe(2); // Devour, and every other aimed spell: after the cast went through
    expect(src('freeFall.ts')).toContain("burnCopy(shell, drift, 'drop', { clear })");
    expect(src('moveFx/moveFx.ts')).toContain("burnCopy(card, root, 'cast')");
    expect(src('versus/passLob.ts')).toContain("burnCopy(f, outer, 'pass')");
    expect(src('versus/passLob.ts')).toContain("formCard(card, 'pass')");
    expect(src('useCombatReplay.ts')).toContain('PICK.land / combatSpeedRef.current : formMs()'); // the result waits for the arrival
  });
});

describe('the mask on the card itself', () => {
  it('puts an outline on with its first picture, not before (Chrome re-measures how far the card reaches), and takes it all off', async () => {
    vi.stubGlobal('CSS', { supports: () => true });
    const { CardMask, primeMasksForTests } = await import('./formMask');
    primeMasksForTests();
    const el = document.createElement('div'), mask = CardMask.on(el, { x: 50, y: 50, w: 100, own: 100, tall: 100, ox: 50, oy: 50 }, 0, 0)!;
    expect(el.style.getPropertyValue('outline')).toBe('');
    const set = vi.spyOn(el.style, 'setProperty');
    for (const front of [0.1, 0.5, 1]) mask.show(front);
    const names = set.mock.calls.map((c) => c[0]);
    expect(names.filter((n) => n === 'outline')).toHaveLength(1);
    expect(names.indexOf('outline')).toBeLessThan(names.indexOf('-webkit-mask-box-image-slice'));
    expect(names.filter((n) => n.endsWith('-source')).length).toBeGreaterThan(1); // small sheets, one after another
    mask.off();
    expect(el.style.getPropertyValue('outline')).toBe('');
    primeMasksForTests(false);
    vi.unstubAllGlobals();
  });
});
