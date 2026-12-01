import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  updaters: [] as ((dt: number) => void)[],
  timeScale: 1,
  reduced: false,
  hardStop: [] as (() => void)[],
}));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    addUpdater: (fn: (dt: number) => void) => {
      h.updaters.push(fn);
      return () => { const i = h.updaters.indexOf(fn); if (i >= 0) h.updaters.splice(i, 1); };
    },
    getTimeScale: () => h.timeScale,
  },
}));
vi.mock('../heroAttack/easing', () => ({ prefersReducedMotion: () => h.reduced }));
vi.mock('../combatHardStop', () => ({ onCombatHardStop: (cb: () => void) => { h.hardStop.push(cb); return () => {}; } }));

import { setCombatHeld } from '../combatHold';
import { clatterLengthMs, clatterSlaps, type ClatterInput } from './clatterPose';
import { HIT_CLATTER_DEFAULTS } from './hitClatterConfig';
import { afterClatter, cancelClatters, clatterKeyframes, clattersLive, playClatter } from './clatterPlayer';

const IN: ClatterInput = { strength: 0.8, dir: { x: 0, y: -1 }, lever: { x: 0, y: 0 }, seed: 7 };
const step = (dt: number): void => { for (const fn of [...h.updaters]) fn(dt); };
const one = (): number => 1;

interface FakeAnim { currentTime: number; pause: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn>; frames: Keyframe[]; opts: KeyframeAnimationOptions }
/** A `.unit` wrapper whose inner `.card` records what is animated on it. */
function fakeUnit(): { unit: Element; anims: FakeAnim[]; unitAnimate: ReturnType<typeof vi.fn>; state: { connected: boolean }; style: Record<string, string> } {
  const anims: FakeAnim[] = [];
  const state = { connected: true };
  const style: Record<string, string> = {};
  const card = {
    style,
    get isConnected() { return state.connected; },
    animate: (frames: Keyframe[], opts: KeyframeAnimationOptions) => {
      const a: FakeAnim = { currentTime: 0, pause: vi.fn(), cancel: vi.fn(), frames, opts };
      anims.push(a);
      return a;
    },
  };
  const unitAnimate = vi.fn();
  const unit = { animate: unitAnimate, querySelector: (s: string) => (s === '.card' ? card : null) };
  return { unit: unit as unknown as Element, anims, unitAnimate, state, style };
}

beforeEach(() => { h.timeScale = 1; h.reduced = false; });
afterEach(() => { cancelClatters(); setCombatHeld(false); });

describe('playClatter', () => {
  it('plays paused and additive on the inner card, with no inline style', () => {
    const f = fakeUnit();
    playClatter(f.unit, 200, IN, { speed: one });
    expect(f.anims).toHaveLength(1);
    expect(f.unitAnimate).not.toHaveBeenCalled();
    expect(f.anims[0]!.pause).toHaveBeenCalled();
    expect(f.anims[0]!.opts).toMatchObject({ composite: 'add', fill: 'none' });
    expect(f.style).toEqual({});
  });
  it('its playhead follows the FX clock at the live speed', () => {
    const f = fakeUnit();
    let speed = 2;
    playClatter(f.unit, 200, IN, { speed: () => speed });
    step(16);
    expect(f.anims[0]!.currentTime).toBeCloseTo(32, 6);
    speed = 1;
    step(16);
    expect(f.anims[0]!.currentTime).toBeCloseTo(48, 6);
  });
  it('does not count a Skip twice: the FX clock already races', () => {
    const f = fakeUnit();
    h.timeScale = 10;
    playClatter(f.unit, 200, IN, { speed: () => 10 }); // base 1, raced to 10: the clock hands over 160 ms a frame
    step(160);
    expect(f.anims[0]!.currentTime).toBeCloseTo(160, 6);
  });
  it('waits its delay', () => {
    const f = fakeUnit();
    playClatter(f.unit, 200, IN, { delayMs: 45, speed: one });
    step(30);
    expect(f.anims).toHaveLength(0);
    step(30);
    expect(f.anims).toHaveLength(1);
    expect(f.anims[0]!.currentTime).toBeCloseTo(15, 6);
  });
  it('cancels its animation and leaves the clock at its end', () => {
    const f = fakeUnit();
    playClatter(f.unit, 200, IN, { speed: one });
    step(clatterLengthMs(0.8) + 1);
    expect(f.anims[0]!.cancel).toHaveBeenCalled();
    expect(clattersLive()).toBe(0);
    expect(h.updaters).toHaveLength(0);
  });
  it('a second clatter adds; a third drops the oldest', () => {
    const f = fakeUnit();
    for (let i = 0; i < 3; i++) playClatter(f.unit, 200, { ...IN, seed: i }, { speed: one });
    expect(clattersLive()).toBe(2);
    expect(f.anims[0]!.cancel).toHaveBeenCalled();
    expect(f.anims[1]!.cancel).not.toHaveBeenCalled();
  });
  it('one dropped by a delayed start in the same frame is not written to again', () => {
    const f = fakeUnit();
    playClatter(f.unit, 200, IN, { delayMs: 10, speed: one });
    playClatter(f.unit, 200, IN, { speed: one });
    playClatter(f.unit, 200, IN, { speed: one });
    step(16);
    expect(f.anims[0]!.cancel).toHaveBeenCalled();
    expect(f.anims[0]!.currentTime).toBe(0);
    expect(clattersLive()).toBe(2);
  });
  it('a hard stop cancels everything, delayed ones included', () => {
    const a = fakeUnit(), b = fakeUnit();
    playClatter(a.unit, 200, IN, { speed: one });
    playClatter(b.unit, 200, IN, { delayMs: 200, speed: one });
    expect(h.hardStop.length).toBeGreaterThan(0);
    for (const cb of h.hardStop) cb();
    expect(a.anims[0]!.cancel).toHaveBeenCalled();
    expect(clattersLive()).toBe(0);
    expect(h.updaters).toHaveLength(0);
    expect(b.anims).toHaveLength(0);
  });
  it('afterClatter runs now, or after its delay on the same clock, and never after a cancel', () => {
    const fn = vi.fn();
    afterClatter(0, one, fn);
    expect(fn).toHaveBeenCalledTimes(1);
    afterClatter(90, one, fn);
    step(60);
    expect(fn).toHaveBeenCalledTimes(1);
    step(60);
    step(60);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(h.updaters).toHaveLength(0);
    afterClatter(90, one, fn);
    cancelClatters();
    step(200);
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('reports each slap as the playhead passes it, and only the last when the clock races past several', () => {
    const f = fakeUnit(), g = fakeUnit();
    const strong = { ...IN, strength: 1 };
    const slaps = clatterSlaps(strong);
    const heard: number[] = [];
    playClatter(f.unit, 200, strong, { speed: one, onSlap: (gain) => heard.push(gain) });
    step(slaps[0]!.t - 1);
    expect(heard).toEqual([]);
    step(2);
    expect(heard).toEqual([slaps[0]!.gain]);
    const raced: [number, number][] = [];
    playClatter(g.unit, 200, strong, { speed: one, onSlap: (gain, index) => raced.push([gain, index]) });
    step(slaps[2]!.t + 1);
    expect(raced).toEqual([[slaps[2]!.gain, 2]]);
    const capped = fakeUnit();
    const few: number[] = [];
    playClatter(capped.unit, 200, strong, { speed: one, maxSlaps: 1, onSlap: (gain) => few.push(gain) });
    step(clatterLengthMs(1) - 5);
    expect(few).toHaveLength(1);
  });
  it('drops a card that left the board, without throwing', () => {
    const f = fakeUnit(), late = fakeUnit();
    playClatter(f.unit, 200, IN, { speed: one });
    playClatter(late.unit, 200, IN, { delayMs: 40, speed: one });
    f.state.connected = false;
    late.state.connected = false;
    step(50);
    expect(f.anims[0]!.cancel).toHaveBeenCalled();
    expect(late.anims).toHaveLength(0);
    expect(clattersLive()).toBe(0);
  });
  it('does nothing for a missing unit, no animate support, no strength, reduced motion or a held combat', () => {
    const f = fakeUnit();
    playClatter(null, 200, IN, { speed: one });
    playClatter({ querySelector: () => ({ isConnected: true }) } as unknown as Element, 200, IN, { speed: one });
    playClatter(f.unit, 200, { ...IN, strength: 0 }, { speed: one });
    h.reduced = true;
    playClatter(f.unit, 200, IN, { speed: one });
    h.reduced = false;
    setCombatHeld(true);
    playClatter(f.unit, 200, IN, { speed: one });
    expect(f.anims).toHaveLength(0);
    expect(clattersLive()).toBe(0);
  });
});

describe('clatterKeyframes', () => {
  it('smears along the blow: taller for a blow up the board, wider for one across it', () => {
    const scaleAt = (dir: { x: number; y: number }): [number, number] => {
      const m = /scale\(([\d.]+), ([\d.]+)\)/.exec(String(clatterKeyframes(200, { ...IN, dir })[1]!.transform))!;
      return [Number(m[1]), Number(m[2])];
    };
    const [upX, upY] = scaleAt({ x: 0, y: -1 });
    expect(upY).toBeGreaterThan(upX);
    const [acrossX, acrossY] = scaleAt({ x: 1, y: 0 });
    expect(acrossX).toBeGreaterThan(acrossY);
  });
  it('starts and ends at rest, offsets rising 0 to 1, transform only', () => {
    const k = clatterKeyframes(200, IN);
    expect(k[0]!.offset).toBe(0);
    expect(k[k.length - 1]!.offset).toBe(1);
    expect(k[0]!.transform).toBe(k[k.length - 1]!.transform);
    expect(k[0]!.transform).toBe(`perspective(${HIT_CLATTER_DEFAULTS.perspective}px) translate(0.00px, 0.00px) rotateX(0.00deg) rotateY(0.00deg) rotate(0.00deg) scale(1.0000, 1.0000)`);
    for (let i = 1; i < k.length; i++) expect(Number(k[i]!.offset)).toBeGreaterThan(Number(k[i - 1]!.offset));
    for (const f of k) expect(Object.keys(f).sort()).toEqual(['offset', 'transform']);
    expect(new Set(k.map((f) => f.transform)).size).toBeGreaterThan(20);
  });
});
