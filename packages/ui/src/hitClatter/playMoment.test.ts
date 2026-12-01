import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../pixiFx', () => ({ pixiFx: { impactPulse: vi.fn(), flashBloom: vi.fn(), addUpdater: () => () => {}, getTimeScale: () => 1 } }));
vi.mock('../sfx', () => ({ playFxSound: vi.fn(), sfx: { warmClips: vi.fn() } }));
vi.mock('../fx/playDef', () => ({ playDef: vi.fn(() => null), canPlayDefs: () => true }));
vi.mock('./clatterPlayer', () => ({ playClatter: vi.fn(), afterClatter: vi.fn((ms: number, _s: unknown, fn: () => void) => { if (ms <= 0) fn(); }) }));

import { pixiFx } from '../pixiFx';
import { playFxSound } from '../sfx';
import { playDef } from '../fx/playDef';
import { afterClatter, playClatter } from './clatterPlayer';
import { resetHitClatterConfig, setHitClatterValue } from './hitClatterConfig';
import type { ClatterHit, ClatterPlan } from './clatterPlan';
import { leadCorner, playMomentClatter, resetClackLimiter } from './playMoment';

const play = vi.mocked(playClatter);
const sound = vi.mocked(playFxSound);
const hit = (uid: string, delayMs = 0, strength = 0.5): ClatterHit => ({ uid, delayMs, input: { strength, dir: { x: 0, y: -1 }, lever: { x: 0, y: 0 }, seed: 1 } });
const plan = (tier: ClatterPlan['tier']): ClatterPlan => ({ hits: [hit('a', 0, 0.8), hit('b')], aftershock: [hit('c', 45), hit('d', 90)], tier, centre: { x: 10, y: 20 }, topUid: 'a' });
const els: Record<string, Element> = Object.fromEntries(['a', 'b', 'c', 'd'].map((u) => [u, { u } as unknown as Element]));
const onShake = vi.fn();
const speed = (): number => 2;
const row = { animate: vi.fn() };
const run = (p: ClatterPlan, o: Partial<Parameters<typeof playMomentClatter>[1]> = {}): void =>
  playMomentClatter(p, { findEl: (u) => els[u] ?? null, slotH: 200, speed, baseDelayMs: 0, extras: true, onShake, rows: () => [row as unknown as Element], ...o });
const clips = (): string[] => sound.mock.calls.map((c) => c[0]);

beforeEach(() => { vi.clearAllMocks(); resetClackLimiter(); });
afterEach(() => { vi.restoreAllMocks(); resetHitClatterConfig(); });

describe('playMomentClatter', () => {
  it('plays every hit, then the aftershock with its delays added to baseDelayMs', () => {
    run(plan('large'), { baseDelayMs: 100 });
    expect(play.mock.calls.map((c) => [c[0], c[1], c[3].delayMs])).toEqual([[els.a, 200, 100], [els.b, 200, 100], [els.c, 200, 145], [els.d, 200, 190]]);
    expect(play.mock.calls[0]![3].speed).toBe(speed);
  });
  it('massive fires the ring, the shake, the thud and the ground slam once', () => {
    run(plan('massive'));
    expect(pixiFx.impactPulse).toHaveBeenCalledTimes(1);
    expect(pixiFx.impactPulse).toHaveBeenCalledWith(10, 20, 2);
    expect(onShake).toHaveBeenCalledTimes(1);
    expect(sound).toHaveBeenCalledWith('fx/heavy-rock-impact', { gain: 0.35, bus: 'combat' });
    expect(vi.mocked(playDef).mock.calls.map((c) => c[0])).toEqual(['ground-slam', 'ancient-slam-sparks']);
  });
  it('large kicks the board along the blow, throws chips and knocks, with no ring, shake or thud', () => {
    run(plan('large'));
    expect(row.animate).toHaveBeenCalledTimes(1);
    const [frames, opts] = row.animate.mock.calls[0]! as [Keyframe[], KeyframeAnimationOptions];
    expect(frames[1]!.transform).toMatch(/^translate\(0\.0px, -\d/); // up the screen, the way the blow went
    expect(opts).toMatchObject({ composite: 'add', duration: 140 }); // 280 ms at 2x
    expect(vi.mocked(playDef).mock.calls.map((c) => c[0])).toEqual(['ancient-slam-sparks']);
    expect(clips()).toEqual(['fx/wrestle-thud']);
    expect(pixiFx.impactPulse).not.toHaveBeenCalled();
    expect(onShake).not.toHaveBeenCalled();
  });
  it('medium flashes the struck card and knocks; small does neither', () => {
    run(plan('medium'));
    expect(pixiFx.flashBloom).toHaveBeenCalledTimes(1);
    expect(clips()).toEqual(['fx/chess-knock']);
    expect(row.animate).not.toHaveBeenCalled();
    vi.clearAllMocks();
    run(plan('small'));
    run(plan(null));
    expect(pixiFx.flashBloom).not.toHaveBeenCalled();
    expect(sound).not.toHaveBeenCalled();
    expect(playDef).not.toHaveBeenCalled();
  });
  it('the struck cards clack as they slap flat, quieter each time and never in a burst', () => {
    run(plan('medium'));
    sound.mockClear();
    const slapA = play.mock.calls[0]![3].onSlap!;
    slapA(0.8);
    slapA(0.4); // inside the limiter's window: dropped
    expect(sound).toHaveBeenCalledTimes(1);
    expect(sound.mock.calls[0]![0]).toBe('fx/chess-knock');
    expect(sound.mock.calls[0]![1]).toMatchObject({ gain: 0.5 * 0.8, bus: 'combat' });
    expect(play.mock.calls[2]![3].onSlap).toBeUndefined(); // an aftershock card makes no sound of its own
  });
  it('a hard-hit card puffs dust once, as it slams back down', () => {
    const slotOf = vi.fn(() => ({ cx: 5, cy: 6 }));
    run(plan('large'), { slotOf });
    vi.mocked(playDef).mockClear();
    const slapA = play.mock.calls[0]![3].onSlap!;
    slapA(0.8);
    slapA(0.5);
    play.mock.calls[1]![3].onSlap!(0.8); // not the card that took the big hit
    expect(vi.mocked(playDef).mock.calls.map((c) => [c[0], c[1]])).toEqual([['landing-dust', { source: { x: 5, y: 6 }, target: { x: 5, y: 6 } }]]);
    vi.mocked(playDef).mockClear();
    run(plan('medium'), { slotOf });
    play.mock.calls.at(-4)![3].onSlap!(0.8);
    expect(playDef).not.toHaveBeenCalled();
  });
  it('extras false plays hits only (a Skip that has not landed)', () => {
    run(plan('massive'), { extras: false });
    expect(play.mock.calls.map((c) => c[0])).toEqual([els.a, els.b]);
    expect(play.mock.calls[0]![3].onSlap).toBeUndefined();
    for (const fn of [pixiFx.impactPulse, pixiFx.flashBloom, onShake, sound, playDef, row.animate]) expect(fn).not.toHaveBeenCalled();
  });
  it('the extras wait for the impact too', () => {
    run(plan('massive'), { baseDelayMs: 90 });
    expect(onShake).not.toHaveBeenCalled();
    const [ms, sp, fn] = vi.mocked(afterClatter).mock.calls[0]!;
    expect([ms, sp]).toEqual([90, speed]);
    fn();
    expect(onShake).toHaveBeenCalledTimes(1);
    expect(pixiFx.impactPulse).toHaveBeenCalledTimes(1);
  });
  it('every extra has an off switch', () => {
    for (const k of ['shakeOn', 'thudGain', 'kickPx', 'flashAlpha', 'knockGain', 'slamScale', 'clackGain', 'puffScale'] as const) setHitClatterValue(k, 0);
    run(plan('massive'));
    play.mock.calls[0]![3].onSlap?.(0.8);
    for (const fn of [onShake, sound, row.animate, pixiFx.flashBloom, playDef]) expect(fn).not.toHaveBeenCalled();
    expect(pixiFx.impactPulse).toHaveBeenCalledTimes(1);
  });
  it('a missing element is skipped', () => {
    const p = plan('large');
    p.hits.unshift(hit('gone'));
    run(p);
    expect(play).toHaveBeenCalledTimes(4);
  });
});

describe('leadCorner', () => {
  it('is the forward corner the lunge leads with, fading to the edge middle straight ahead', () => {
    expect(leadCorner(300, -200, 100)).toEqual({ x: 1, y: -1 });
    expect(leadCorner(-300, 200, 100)).toEqual({ x: -1, y: 1 });
    expect(leadCorner(50, -200, 100)).toEqual({ x: 0.5, y: -1 });
    expect(leadCorner(0, -200, 100)).toEqual({ x: 0, y: -1 });
    expect(leadCorner(30, 0, 0)).toEqual({ x: 1, y: -1 });
  });
});

describe('the replay hook (source)', () => {
  const src = readFileSync(new URL('../useCombatReplay.ts', import.meta.url), 'utf8');
  it('a seek or reset, and the unmount, cancel every clatter', () => {
    const reset = src.slice(src.indexOf('const resetTo = useCallback'), src.indexOf('setBeatIdx(index);'));
    expect(reset).toContain('cancelClatters()');
    const unmount = src.slice(src.indexOf('A PARKED SWING NEVER OUTLIVES'));
    expect(unmount.slice(0, unmount.indexOf('}, []);'))).toContain('cancelClatters()');
  });
});
