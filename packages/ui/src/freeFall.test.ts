// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { FREE_FALL, REF_W, fallLandMs, fallMotion, releaseVelocity, resetFallConfig, sampleTimes, setFallValue, type FallInput } from './freeFallMotion';
import { abandonFall, afterFall, armFall, fallLeadMs, freeFallOn, grabbed, isFalling, isGrabLocked, onPlayed, onTouchdown, resetFallsForTests, setFastDrop, setFreeFallOn, startFall, type HeldMinion } from './freeFall';
import { noteShopAction, resetShopActionPressure } from './fx/actionPressure';
import { shopDestroyBeatRemainingMs, startShopDestroyBeat } from './fx/shopDestroyFx';
import { clearShopTimeout, shopTimeout } from './fx/shopHurry';
import { holdStat, releaseStat, scheduleFor } from './fx/statHold';

/** R-PLAY-FREE-FALL-01: a minion played from the hand hangs, then free falls; what it does waits for it to land. */
const src = (f: string): string => readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), f), 'utf8').replace(/\r\n/g, '\n');
const drop = (o: Partial<FallInput> = {}): FallInput => ({ x: 0, y: -200, scale: 1.39, vx: 0, vy: 0, cardW: REF_W, ...o });
const LAND = FREE_FALL.hangMs + FREE_FALL.fallMs;

describe('the motion', () => {
  it('plays the settings the owner signed off on', () => {
    expect(FREE_FALL).toMatchObject({ hangMs: 55, fallMs: 48, height: 0.04, tilt: 29, tiltStart: 0.2, sideLift: 12, shadow: 121, throw: 0.05, pull: 0.4, brakePast: 10, brake: 0.9, press: 0.03, pressMs: 110, rapidMs: 60, playMs: 60, grabMs: 40, speed: 1 });
  });
  it('starts exactly where it was let go, and lands flat, at board size, on its slot', () => {
    for (const o of [{}, { x: 500, y: 120, vx: 2, vy: -3 }, { x: -700, rapid: true }]) {
      const at = fallMotion(drop(o)), a = at(0), b = at(fallLandMs(o.rapid, Math.hypot(drop(o).x, drop(o).y)));
      expect(a.x).toBeCloseTo(drop(o).x, 3); expect(a.y).toBeCloseTo(drop(o).y, 3); expect(a.scale).toBeCloseTo(1.39, 3);
      for (const v of [b.x, b.y, b.rx, b.ry, b.rz, b.z]) expect(Math.abs(v)).toBeLessThan(1e-6);
      expect(b.scale).toBeCloseTo(1, 6);
    }
  });
  it('hangs, then falls faster and faster', () => {
    const at = fallMotion(drop());
    expect(at(FREE_FALL.hangMs).z).toBe(1);
    const h = [0, 0.25, 0.5, 0.75, 1].map((u) => at(FREE_FALL.hangMs + u * FREE_FALL.fallMs).z);
    const steps = h.slice(1).map((z, i) => h[i]! - z);
    for (let i = 1; i < steps.length; i++) expect(steps[i]!).toBeGreaterThan(steps[i - 1]!);
  });
  it('lifts the top toward you, and the side it moves toward, both while it hangs', () => {
    const late = FREE_FALL.hangMs * 0.8, left = fallMotion(drop({ x: 400 }))(late), right = fallMotion(drop({ x: -400 }))(late);
    expect(left.rx).toBeLessThan(0);
    expect(left.ry).toBeGreaterThan(1); expect(right.ry).toBeLessThan(-1);
    expect(Math.abs(fallMotion(drop())(late).ry)).toBeLessThan(1e-6);
    expect(Math.abs(fallMotion(drop({ x: 400 }))(FREE_FALL.hangMs * FREE_FALL.tiltStart).rx)).toBeLessThan(1e-6);
  });
  it('keeps the hand\'s speed toward the slot, and never carries a flick away from it or sideways past it', () => {
    const mid = FREE_FALL.hangMs / 2, still = fallMotion(drop({ x: 150 }))(mid).x, thrown = fallMotion(drop({ x: 150, vx: -1 }))(mid).x;
    expect(thrown).toBeLessThan(still - 1); // a light throw since 2026-12-31 (5%)
    for (const rapid of [false, true]) for (const [x, y] of [[150, -200], [-150, -20], [0, -300], [40, 120]] as const) for (const [vx, vy] of [[60, -60], [-60, -60], [3, -5], [-3, 4]] as const) {
      const at = fallMotion(drop({ x, y, vx, vy, rapid })), end = fallLandMs(rapid, Math.hypot(x, y));
      for (const t of sampleTimes(end)) {
        const p = at(t);
        expect(Math.abs(p.x)).toBeLessThanOrEqual(Math.abs(x) + 1e-6);
        expect(x * p.x).toBeGreaterThanOrEqual(-1e-6);
        if (y < 0) expect(p.y).toBeGreaterThanOrEqual(y - 1e-6);
      }
    }
  });
  it('brakes when it is thrown up past its slot from below', () => {
    setFallValue('throw', 1); // at the owner's light 5% throw it never gets past its slot, so the brake is tried with a full one
    const thrown = fallMotion(drop({ y: 20, vy: -6 }));
    resetFallConfig();
    const top = Math.min(...sampleTimes(LAND, 5).map((t) => thrown(t).y));
    expect(top).toBeLessThan(0);
    expect(top).toBeGreaterThan(-FREE_FALL.brakePast - 21);
  });
  it('a quick drop from far off takes a little longer, and a near one keeps its own length', () => {
    expect(fallLandMs(true)).toBe(FREE_FALL.rapidMs);
    expect(fallLandMs(true, 100)).toBe(FREE_FALL.rapidMs);
    expect(fallLandMs(true, 900)).toBe(FREE_FALL.rapidMs + 100);
    expect(fallLandMs(false, 900)).toBe(LAND);
  });
  it('a flicked card, still big from being picked up, ends its hang at the size of a slowly dropped one', () => {
    const grip = 1.3, slow = fallMotion(drop()), flick = fallMotion(drop({ scale: 1.39 * grip, grip }));
    expect(flick(0).scale).toBeCloseTo(1.39 * grip, 6); // no jump at the release
    for (const t of sampleTimes(LAND)) {
      expect(flick(t).scale).toBeLessThanOrEqual(1.39 * grip + 1e-6);
      if (t >= FREE_FALL.hangMs) expect(flick(t).scale).toBeCloseTo(slow(t).scale, 6);
    }
    expect(flick(FREE_FALL.hangMs).ease).toBeCloseTo(1 / grip, 6);
    expect(fallMotion(drop({ scale: 1.39 * grip, grip, rapid: true }))(fallLandMs(true, 200)).scale).toBeCloseTo(1, 6);
  });
  it('reads the throw off the last 100 ms: a hand that stopped throws nothing', () => {
    expect(releaseVelocity([{ x: 0, y: 0, t: 0 }, { x: 90, y: 0, t: 60 }], 90).vx).toBeCloseTo(1, 5);
    expect(releaseVelocity([{ x: 0, y: 0, t: 0 }, { x: 90, y: 0, t: 60 }], 400)).toEqual({ vx: 0, vy: 0 });
  });
});

describe('the switch', () => {
  const held: HeldMinion = { frame: { left: 100, top: 100, width: 240, height: 290 }, card: { left: 130, top: 130, width: 180, height: 180 }, plate: null, el: null, width: 149, vx: 0, vy: 0 };
  it('ships on', () => { expect(freeFallOn()).toBe(true); });
  it('off, nothing falls, and what a play does starts at once', () => {
    setFreeFallOn(false);
    expect(armFall('a', held)).toBe(false);
    expect([isFalling('a'), fallLeadMs(), shopDestroyBeatRemainingMs()]).toEqual([false, 0, 0]);
    const ran: string[] = [];
    onTouchdown('a', () => ran.push('a'));
    expect(ran).toEqual(['a']);
    expect(startFall('a', document.createElement('div'))).toBe(false);
    setFreeFallOn(true);
  });
  it('falls in front of every neighbour, one lifted for its medallion or a triple hint too', () => {
    const css = src('styles.css'), z = (re: RegExp): number => Number(re.exec(css)![1]);
    const falling = z(/\.card\[data-falling\] \{ z-index: (\d+)/), layer = z(/\.fall-layer \{[^}]*z-index: (\d+)/);
    const highest = z(/> \.card\[data-bz\] \{ z-index: calc\((\d+) \+/) + 6; // seven minions: `badgeLevels` never needs more than six steps
    expect(layer).toBeGreaterThan(highest);
    expect(falling).toBeGreaterThan(layer);
    // Landed, the card is an ordinary one again: what is left of the shadow goes under it.
    expect(z(/\.fall-layer\[data-down\] \{ z-index: (\d+)/)).toBeLessThan(5);
    expect(src('freeFall.ts')).toMatch(/removeAttribute\('data-falling'\);\s*layer\.setAttribute\('data-down'/);
  });
});

describe('the landing', () => {
  const held: HeldMinion = { frame: { left: 100, top: 100, width: 240, height: 290 }, card: { left: 130, top: 130, width: 180, height: 180 }, plate: null, el: null, width: 149, vx: 0, vy: 0 };
  let ends: (() => void)[] = [];
  const native = Element.prototype.animate as unknown;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    ends = []; setFreeFallOn(true); setFastDrop(false);
    Element.prototype.animate = function () {
      return { addEventListener: (k: string, fn: () => void) => { if (k === 'finish') ends.push(fn); }, cancel: () => undefined } as unknown as Animation;
    };
    Element.prototype.getAnimations = () => [];
    resetFallsForTests(); resetShopActionPressure();
  });
  afterEach(() => { resetFallsForTests(); setFastDrop(false); vi.useRealTimers(); Element.prototype.animate = native as Element['animate']; document.body.innerHTML = ''; });
  const board = (): HTMLElement => {
    document.body.innerHTML = '<div class="row warband"><div class="card" data-uid="a"></div></div>';
    const card = document.querySelector<HTMLElement>('.card')!, row = card.parentElement!;
    Object.defineProperty(card, 'offsetParent', { value: row });
    card.getBoundingClientRect = () => new DOMRect(400, 400, 140, 140);
    return card;
  };
  if (typeof DOMRect === 'undefined') (globalThis as { DOMRect?: unknown }).DOMRect = class { constructor(public left = 0, public top = 0, public width = 0, public height = 0) {} };

  it('holds what the play causes, locks the card, and lets everything go on the frame it lands', () => {
    const card = board(), ran: string[] = [];
    expect(armFall('a', held)).toBe(true);
    onTouchdown('a', () => ran.push('sound'));
    expect(startFall('a', card)).toBe(true);
    onTouchdown('a', () => ran.push('dust'));
    expect(card.hasAttribute('data-falling')).toBe(true);
    expect(isFalling('a')).toBe(true);
    expect(fallLeadMs()).toBeCloseTo(FREE_FALL.playMs, 0);
    expect(shopDestroyBeatRemainingMs()).toBeCloseTo(FREE_FALL.playMs, 0);
    expect(ran).toEqual([]);
    ends[0]!();
    expect(ran).toEqual(['sound', 'dust']);
    expect(card.hasAttribute('data-falling')).toBe(false);
    expect(card.parentElement!.hasAttribute('data-fallrow')).toBe(false);
    expect(isFalling('a')).toBe(false);
    vi.advanceTimersByTime(2000);
    expect(fallLeadMs()).toBe(0);
    expect(ran).toHaveLength(2); // the backstop never lands it twice
    expect(document.querySelector('.fall-layer')).toBeNull();
  });
  it('never loses a cue: a card that never arrives lands at once, a missed commit lands on the backstop', () => {
    const ran: string[] = [];
    armFall('a', held); onTouchdown('a', () => ran.push('a')); abandonFall('a');
    armFall('b', held); onTouchdown('b', () => { throw new Error('x'); }); onTouchdown('b', () => ran.push('b'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.advanceTimersByTime(LAND + 401);
    warn.mockRestore();
    expect(ran).toEqual(['a', 'b']);
    onTouchdown('c', () => ran.push('c')); // nothing falling: now
    expect(ran).toEqual(['a', 'b', 'c']);
  });
  it.each([[40, 'before'], [600, 'after']] as const)('starts what the play sets off %s ms after release, apart from the landing', (ms, when) => {
    setFallValue('playMs', ms);
    const card = board(), ran: string[] = [];
    armFall('a', held); startFall('a', card);
    onTouchdown('a', () => ran.push('thump')); onPlayed('a', () => ran.push('shout'));
    afterFall(() => ran.push('burst'));
    expect(fallLeadMs()).toBeCloseTo(ms, 0);
    vi.advanceTimersByTime(ms - 1);
    if (when === 'after') ends[0]!();
    expect(ran).toEqual(when === 'after' ? ['thump'] : []);
    vi.advanceTimersByTime(2);
    expect(ran).toEqual(when === 'after' ? ['thump', 'shout', 'burst'] : ['shout', 'burst']);
    ends[0]!();
    expect(ran.filter((x) => x === 'thump')).toHaveLength(1);
    onPlayed('a', () => ran.push('late')); // its moment is past: now
    expect(ran.at(-1)).toBe('late');
    resetFallConfig();
  });
  it.each([[40, true], [600, false]] as const)('can be picked up again %s ms after release, apart from the landing', (ms, inTheAir) => {
    setFallValue('grabMs', ms);
    const card = board();
    armFall('a', held);
    expect(isGrabLocked('a')).toBe(true);
    startFall('a', card);
    vi.advanceTimersByTime(ms - 1);
    if (!inTheAir) ends[0]!();
    expect(isGrabLocked('a')).toBe(true); expect(card.hasAttribute('data-nograb')).toBe(true);
    vi.advanceTimersByTime(2);
    expect(isGrabLocked('a')).toBe(false); expect(card.hasAttribute('data-nograb')).toBe(false);
    expect(isFalling('a')).toBe(inTheAir);
    resetFallConfig();
  });
  it('picked up early, it sets off at once everything its play still had to show, in the same order and spacing', () => {
    setFallValue('playMs', 900);
    const card = board(), ran: string[] = [], before = shopTimeout(() => ran.push('older'), 1000);
    vi.advanceTimersByTime(5);
    armFall('a', held); noteShopAction('play'); startFall('a', card);
    onTouchdown('a', () => ran.push('thump')); onPlayed('a', () => ran.push('shout'));
    const lead = fallLeadMs();
    afterFall(() => ran.push('burst'));
    shopTimeout(() => ran.push('second'), lead + 200);
    const gone = shopTimeout(() => ran.push('cancelled'), lead + 210);
    holdStat('b', { attack: 2 }, { origin: 'cue', startAt: lead + 100 });
    startShopDestroyBeat(lead + 300);
    vi.advanceTimersByTime(60);
    grabbed('a');
    expect(ran).toEqual(['thump', 'shout']);
    expect([isFalling('a'), fallLeadMs()]).toEqual([false, 0]);
    expect(scheduleFor('b')!.startAt - 60).toBeCloseTo(100, 0);
    expect(shopDestroyBeatRemainingMs()).toBeCloseTo(300, 0);
    vi.advanceTimersByTime(1);
    expect(ran).toEqual(['thump', 'shout', 'burst']);
    clearShopTimeout(gone);
    vi.advanceTimersByTime(197);
    expect(ran).toHaveLength(3);
    vi.advanceTimersByTime(20);
    expect(ran.at(-1)).toBe('second'); // and an earlier action's own steps keep their time
    ends[0]!(); grabbed('a');
    expect(ran).toHaveLength(4);
    clearShopTimeout(before); releaseStat('b'); resetFallConfig();
  });
  it('leaves the effects of whatever was done after it alone', () => {
    setFallValue('playMs', 900);
    const card = board(), ran: string[] = [];
    armFall('a', held); noteShopAction('play'); startFall('a', card);
    noteShopAction('buy');
    shopTimeout(() => ran.push('later action'), 400);
    grabbed('a');
    vi.advanceTimersByTime(300);
    expect(ran).toEqual([]);
    vi.advanceTimersByTime(101);
    expect(ran).toEqual(['later action']);
    resetFallConfig();
  });
  it('ships with the effects and the grab both in the air, before the landing', () => {
    expect(FREE_FALL.playMs).toBeLessThan(LAND);
    expect(FREE_FALL.grabMs).toBeLessThan(LAND);
  });
  it('has the fast drop switched off: a quick play hangs and falls like any other', () => {
    for (let i = 0; i < 4; i++) noteShopAction('play');
    armFall('a', held);
    expect(fallLeadMs()).toBeCloseTo(FREE_FALL.playMs, 0);
  });
  it('with the fast drop on, is short under rapid input, and then nothing waits for it', () => {
    setFastDrop(true);
    for (let i = 0; i < 4; i++) noteShopAction('play');
    armFall('a', held);
    expect(fallLeadMs()).toBe(0);
    expect(fallLandMs(true)).toBeLessThan(LAND);
  });
  it('does not fall under reduced motion', () => {
    const mm = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: /reduce/.test(q) })) as unknown as typeof window.matchMedia;
    expect(armFall('a', held)).toBe(false);
    window.matchMedia = mm;
  });
});

describe('the wiring', () => {
  const recruit = src('./Recruit.tsx'), css = src('./styles.css');
  it('arms the fall before the play is dispatched, and only for a minion from the hand', () => {
    const arm = recruit.indexOf('armFall(d.uid, dropRectsRef.current.held)');
    expect(arm).toBeGreaterThan(0);
    expect(recruit.slice(arm, arm + 260)).toContain('playWithSummonDelay({');
    expect(recruit).toContain("const handMinionDrop = d.source === 'hand' && !d.view.spell && !d.view.ruby && zone !== 'hand'");
  });
  it('never shows the minion in its slot for a frame before the fall starts', () => {
    expect(src('./freeFall.ts')).toContain("card.animate(body, { duration: landMs, fill: 'backwards' })");
  });
  it('a card just dropped takes no pointer and cannot be picked up until its grab moment', () => {
    expect(css).toMatch(/\.card\[data-nograb\] \{ pointer-events: none !important; \}/);
    expect(recruit).toContain('if (isGrabLocked(uid)) return;');
    expect(recruit).toContain('      grabbed(uid);\n');
  });
  it('its sounds and dust wait for the landing, its Shout for the on-play moment', () => {
    expect(src('./store.ts')).toContain('onTouchdown(action.uid, sounds);');
    expect(src('./store.ts')).toContain('if (card) onPlayed(action.uid, () => {');
    expect(recruit).toContain('if (isFalling(a.uid)) { onTouchdown(a.uid, () => puffOnBoard(a.uid)); return; }');
    expect(recruit).toContain('afterFall(announce, true);');
  });
});
