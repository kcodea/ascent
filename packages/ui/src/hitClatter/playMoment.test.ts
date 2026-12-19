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
const defs = (): string[] => vi.mocked(playDef).mock.calls.map((c) => c[0]);
const hit = (uid: string, delayMs = 0, strength = 0.5): ClatterHit => ({ uid, delayMs, input: { strength, dir: { x: 0, y: -1 }, lever: { x: 0, y: 0 }, seed: 1 } });
const plan = (tier: ClatterPlan['tier']): ClatterPlan => ({ hits: [hit('a', 0, 0.8), hit('b')], aftershock: [hit('c', 45), hit('d', 90)], tier, centre: { x: 10, y: 20 }, topUid: 'a' });
const els: Record<string, Element> = Object.fromEntries(['a', 'b', 'c', 'd'].map((u) => [u, { u } as unknown as Element]));
const onShake = vi.fn();
const speed = (): number => 2;
const row = { animate: vi.fn() };
const slotOf = vi.fn(() => ({ cx: 5, cy: 6 }));
const run = (p: ClatterPlan, o: Partial<Parameters<typeof playMomentClatter>[1]> = {}): void =>
  playMomentClatter(p, { findEl: (u) => els[u] ?? null, slotH: 200, speed, baseDelayMs: 0, extras: true, onShake, rows: () => [row as unknown as Element], slotOf, ...o });
const clips = (): string[] => sound.mock.calls.map((c) => c[0]);
/** The slap callback handed to the n-th `playClatter` call of the last run. */
const slapOf = (n: number): ((gain: number, index: number) => void) => play.mock.calls[n]![3].onSlap!;

beforeEach(() => { vi.clearAllMocks(); resetClackLimiter(); });
afterEach(() => { vi.restoreAllMocks(); resetHitClatterConfig(); });

describe('playMomentClatter', () => {
  it('plays every hit, then the aftershock with its delays added to baseDelayMs', () => {
    run(plan('large'), { baseDelayMs: 100 });
    expect(play.mock.calls.map((c) => [c[0], c[1], c[3].delayMs])).toEqual([[els.a, 200, 100], [els.b, 200, 100], [els.c, 200, 145], [els.d, 200, 190]]);
    expect(play.mock.calls[0]![3].speed).toBe(speed);
  });
  it('a harder hit slaps more times', () => {
    run({ ...plan('massive'), hits: [hit('a', 0, 0.3), hit('b', 0, 0.5), hit('c', 0, 0.65), hit('d', 0, 0.9)] });
    expect(play.mock.calls.slice(0, 4).map((c) => c[3].maxSlaps)).toEqual([1, 2, 3, 4]);
  });
  it('small: the card moves and slaps, nothing else', () => {
    run({ ...plan('small'), aftershock: [] });
    slapOf(0)(0.5, 0);
    expect(clips()).toEqual(['fx/chess-knock']);
    for (const fn of [pixiFx.flashBloom, playDef, row.animate, onShake]) expect(fn).not.toHaveBeenCalled();
    expect(play).toHaveBeenCalledTimes(2); // no aftershock cards planned for it, and none invented
  });
  it('medium: a topple, and dust as each struck card slams back down', () => {
    run({ ...plan('medium'), aftershock: [] });
    expect(sound.mock.calls).toEqual([['fx/chess-topple', { gain: 0.4, rate: 0.9, delayMs: 5, bus: 'combat' }]]);
    slapOf(0)(0.8, 0);
    slapOf(0)(0.5, 1);
    slapOf(1)(0.8, 0);
    expect(defs()).toEqual(['landing-dust', 'landing-dust']);
    for (const fn of [pixiFx.flashBloom, row.animate, onShake]) expect(fn).not.toHaveBeenCalled();
  });
  it('the dust sizes to the card (it keeps clear of the card face); a heavier hit kicks up more of it', () => {
    const big = { u: 'a', offsetWidth: 444 } as unknown as Element;
    run({ ...plan('medium'), aftershock: [] }, { findEl: (u) => (u === 'a' ? big : els[u] ?? null) });
    slapOf(0)(0.8, 0);
    expect(vi.mocked(playDef).mock.calls[0]![2]).toMatchObject({ scale: 2 * 1.05, intensity: 0.9 });
    vi.mocked(playDef).mockClear();
    run({ ...plan('massive'), aftershock: [] }, { findEl: (u) => (u === 'a' ? big : els[u] ?? null) });
    slapOf(play.mock.calls.length - 2)(0.8, 0);
    expect(vi.mocked(playDef).mock.calls.find((c) => c[0] === 'landing-dust')![2]).toMatchObject({ scale: 2 * 1.05, intensity: 1.5 });
  });
  it('large: a flash, stone chips, the board kicked along the blow, a thump then a crash', () => {
    run(plan('large'));
    expect(pixiFx.flashBloom).toHaveBeenCalledTimes(1);
    expect(vi.mocked(pixiFx.flashBloom).mock.calls[0]![2]).toMatchObject({ flashMs: 60 });
    const [frames, opts] = row.animate.mock.calls[0]! as [Keyframe[], KeyframeAnimationOptions];
    expect(frames[1]!.transform).toMatch(/^translate\(0\.0px, -\d/); // up the screen, the way the blow went
    expect(opts).toMatchObject({ composite: 'add', duration: 140 }); // 280 ms at 2x
    expect(defs()).toEqual(['ancient-slam-sparks']);
    expect(sound.mock.calls.map((c) => [c[0], c[1]!.delayMs])).toEqual([['fx/wrestle-thud', 0], ['fx/chess-crash', 20]]);
    expect(onShake).not.toHaveBeenCalled();
    expect(pixiFx.impactPulse).not.toHaveBeenCalled(); // the hit's own effects own the ring
  });
  it('massive: the shake, the heavy impact, a crash and a rumble in turn, and a ground slam as the card lands', () => {
    run(plan('massive'));
    expect(onShake).toHaveBeenCalledTimes(1);
    expect(sound.mock.calls.map((c) => [c[0], c[1]!.delayMs])).toEqual([['fx/heavy-rock-impact', 7.5], ['fx/chess-crash', 30], ['fx/chess-rumble', 75]]);
    expect(defs()).toEqual(['ancient-slam-sparks']);
    slapOf(0)(0.9, 0);
    slapOf(1)(0.9, 0); // the attacker landing: dust, but the slam is the struck card's
    expect(defs()).toEqual(['ancient-slam-sparks', 'landing-dust', 'ground-slam', 'landing-dust']);
  });
  it('massive hits back to back: the shake, heavy impact and ground slam rest; the aftershock never does', () => {
    const t = vi.spyOn(performance, 'now');
    t.mockReturnValue(1000);
    run(plan('massive'));
    vi.clearAllMocks();
    t.mockReturnValue(1500);
    run(plan('massive'));
    expect(play).toHaveBeenCalledTimes(4); // both struck cards and both aftershock cards
    expect(onShake).not.toHaveBeenCalled();
    expect(clips()).toEqual(['fx/wrestle-thud', 'fx/chess-crash']);
    slapOf(0)(0.9, 0);
    expect(vi.mocked(playDef).mock.calls.find((c) => c[0] === 'ground-slam')![2]).toMatchObject({ scale: 1.1 * 1.6 }); // a small one
    vi.clearAllMocks();
    t.mockReturnValue(2500);
    run(plan('massive'));
    expect(onShake).toHaveBeenCalledTimes(1);
  });
  it('slaps alternate two sounds and climb in pitch; quiet ones never machine-gun, a loud one always sounds', () => {
    const t = vi.spyOn(performance, 'now');
    t.mockReturnValue(1000);
    run(plan('small'));
    const slap = slapOf(0);
    slap(0.8, 0);
    slap(0.3, 1); // quiet and inside the limiter's window: dropped
    slap(0.5, 1); // loud: sounds anyway
    t.mockReturnValue(1100);
    slap(0.3, 2);
    expect(clips()).toEqual(['fx/chess-knock', 'fx/chess-set', 'fx/chess-knock']);
    const rates = sound.mock.calls.map((c) => c[1]!.rate!);
    expect(rates[1]).toBeGreaterThan(rates[0]!);
    expect(rates[2]).toBeGreaterThan(rates[1]!);
    expect(sound.mock.calls[0]![1]).toMatchObject({ gain: 0.55 * 0.8, bus: 'combat' });
    expect(play.mock.calls[1]![3].onSlap).toBeDefined();
  });
  it('an aftershock card makes no sound of its own', () => {
    run(plan('large'));
    expect(play.mock.calls[2]![3].onSlap).toBeUndefined();
  });
  it('extras false plays hits only (a Skip that has not landed)', () => {
    run(plan('massive'), { extras: false });
    expect(play.mock.calls.map((c) => c[0])).toEqual([els.a, els.b]);
    expect(play.mock.calls[0]![3].onSlap).toBeUndefined();
    for (const fn of [pixiFx.flashBloom, onShake, sound, playDef, row.animate]) expect(fn).not.toHaveBeenCalled();
  });
  it('the extras wait for the impact too', () => {
    run(plan('massive'), { baseDelayMs: 90 });
    expect(onShake).not.toHaveBeenCalled();
    const [ms, sp, fn] = vi.mocked(afterClatter).mock.calls[0]!;
    expect([ms, sp]).toEqual([90, speed]);
    fn();
    expect(onShake).toHaveBeenCalledTimes(1);
  });
  it('every extra has an off switch', () => {
    for (const k of ['shakeOn', 'thudGain', 'kickPx', 'flashAlpha', 'knockGain', 'slamScale', 'clackGain', 'puffScale', 'crashGain'] as const) setHitClatterValue(k, 0);
    run(plan('massive'));
    slapOf(0)(0.8, 0);
    for (const fn of [onShake, sound, row.animate, pixiFx.flashBloom, playDef]) expect(fn).not.toHaveBeenCalled();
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
  it('the board kick moves the CARDS, never a row: a transform on a row would give each board its own stacking context and break attacker-over-defender ordering (styles.css, the combat z-order note)', () => {
    const block = src.slice(src.indexOf('THE CLATTER (R-HIT-CLATTER-01)'), src.indexOf('EVERY HELD NUMBER GETS A DELIVERER'));
    expect(block).toContain(`.unit .card')`);
    expect(block).not.toMatch(/\.row['"\]]/);
  });
  it('a swing is named whenever the moment resolves one, even when a slot could not be measured, so the counter-blow never sizes it', () => {
    const block = src.slice(src.indexOf('THE CLATTER (R-HIT-CLATTER-01)'), src.indexOf('EVERY HELD NUMBER GETS A DELIVERER'));
    expect(block).toContain('pair ? { attacker: pair.attacker, lever: lever ?? { x: 0, y: 0 } } : undefined');
  });
  it('a seek or reset, and the unmount, cancel every clatter', () => {
    const reset = src.slice(src.indexOf('const resetTo = useCallback'), src.indexOf('setBeatIdx(index);'));
    expect(reset).toContain('cancelClatters()');
    const unmount = src.slice(src.indexOf('A PARKED SWING NEVER OUTLIVES'));
    expect(unmount.slice(0, unmount.indexOf('}, []);'))).toContain('cancelClatters()');
  });
});
