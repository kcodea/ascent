// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cssEase, followSlot, slotOffset } from './slotFollow';
import replaySrc from './useCombatReplay.ts?raw';

/** R-FX-ECHO-FOLLOW-01: a dying minion's Echo effect rides its slot as the row closes up (Mike, 2026-12-17). */
const W = 100;
const GAP = 20;

afterEach(() => { document.body.innerHTML = ''; });

function row(n: number): { row: HTMLElement; units: HTMLElement[]; add: (before: number, cls?: string) => HTMLElement } {
  const r = document.createElement('div');
  r.className = 'row warband';
  r.style.columnGap = `${GAP}px`;
  document.body.append(r);
  const make = (cls = 'unit you'): HTMLElement => {
    const u = document.createElement('div');
    u.className = cls;
    Object.defineProperty(u, 'offsetWidth', { value: W, configurable: true });
    return u;
  };
  const units = Array.from({ length: n }, () => { const u = make(); r.append(u); return u; });
  return { row: r, units, add: (before, cls) => { const u = make(cls); r.insertBefore(u, r.children[before] ?? null); return u; } };
}

/** Give a slot one of the two reflow animations, with a clock the test sets. */
function animate(el: HTMLElement, name: 'dyingcollapse' | 'summonexpand', delay = 0): { currentTime: number | null } {
  const a = { animationName: name, currentTime: 0 as number | null, effect: { getComputedTiming: () => ({ delay, duration: 320 }) } };
  Object.defineProperty(el, 'getAnimations', { value: () => [a], configurable: true });
  el.className += name === 'dyingcollapse' ? ' dying dr' : ' summoned';
  return a;
}

describe('the slot an Echo effect rides', () => {
  it('matches a centred row: full slots sit a pitch apart, a closed slot swallows its gap', () => {
    expect([0, 1, 2].map((i) => slotOffset([1, 1, 1], i, W, GAP))).toEqual([-120, 0, 120]);
    expect(slotOffset([1, 0, 1], 0, W, GAP)).toBe(-60);
    expect(slotOffset([1, 0, 1], 2, W, GAP)).toBe(60);
    expect(cssEase(0)).toBe(0);
    expect(cssEase(1)).toBe(1);
    expect(cssEase(0.5)).toBeCloseTo(0.8024, 3); // what a browser gives for `ease` at half time
  });

  it('two dying bodies with a summon opening between them both slide outward, mirrored', () => {
    const b = row(2);
    const [l, r] = b.units.map((u) => followSlot(u)!);
    expect([l!(), r!()]).toEqual([0, 0]);
    const a = animate(b.add(1), 'summonexpand');
    expect([l!(), r!()]).toEqual([0, 0]);
    a.currentTime = 160;
    expect(l!()).toBeCloseTo(-60 * 0.8024, 1);
    expect(r!()).toBeCloseTo(60 * 0.8024, 1);
    a.currentTime = null; // finished, no fill
    expect([l!(), r!()]).toEqual([-60, 60]);
  });

  it('a slot already on its way that is retimed (the fight speeds up) is where the browser now has it', () => {
    const b = row(2), f = followSlot(b.units[0])!;
    const a = animate(b.units[1]!, 'dyingcollapse') as { currentTime: number | null; effect: { getComputedTiming: () => { delay: number; duration: number } } };
    a.currentTime = 80;
    f();
    a.effect.getComputedTiming = () => ({ delay: 0, duration: 160 });
    expect(f()).toBeCloseTo(60 * 0.8024, 1);
  });

  it('several deaths at once: each waits for the delay, then closes toward the living', () => {
    const b = row(3);
    const f = b.units.map((u) => followSlot(u)!);
    const a = [b.units[0]!, b.units[2]!].map((u) => animate(u, 'dyingcollapse', 380));
    a.forEach((x) => { x.currentTime = 300; });
    expect(f.map((g) => g())).toEqual([0, 0, 0]);
    a.forEach((x) => { x.currentTime = 700; });
    // A closed slot has no width, and the gap it swallows is the one after it, so the two ends differ by that gap.
    expect(f.map((g) => g())).toEqual([70, 0, -50]);
  });

  it('holds the last known place once the body is gone, and never jumps', () => {
    const b = row(2);
    const f = followSlot(b.units[0])!;
    const a = animate(b.units[1]!, 'dyingcollapse');
    a.currentTime = 320;
    expect(f()).toBe(60);
    b.units[0]!.remove();
    expect(f()).toBe(60);
    b.units[1]!.remove();
    expect(f()).toBe(60);
  });

  it('a held slot (a summon will land in it) and a Rise body do not move', () => {
    const b = row(3);
    const f = followSlot(b.units[1])!;
    b.units[1]!.className = 'unit you dying dr holdslot';
    b.units[0]!.className = 'unit you dying rising';
    expect(f()).toBe(0);
  });

  it('reads layout once, not per frame', () => {
    const b = row(3);
    let reads = 0;
    for (const u of b.units) {
      Object.defineProperty(u, 'offsetWidth', { get: () => { reads++; return W; }, configurable: true });
      u.getBoundingClientRect = () => { reads++; return new DOMRect(); };
    }
    const f = followSlot(b.units[0])!;
    const first = reads;
    for (let i = 0; i < 50; i++) f();
    expect(reads).toBe(first);
  });

  it('outside a row there is nothing to follow', () => {
    expect(followSlot(null)).toBeNull();
    expect(followSlot(document.createElement('div'))).toBeNull();
  });

  it('both combat skulls ride their slot, the attacker that died on its own swing included', () => {
    expect(replaySrc.match(/pixiFx\.deathrattle\(/g)).toHaveLength(2);
    expect(replaySrc.match(/pixiFx\.deathrattle\([^\n]*followSlot\(/g)).toHaveLength(2);
  });
});
