import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CombatEvent } from '@game/core';
import { buildAuthoredTimeline } from '../combatRampConfig';
import { deathWaitMs } from '../hitClatter/hitClatterConfig';
import { sfx } from '../sfx';
import { playDef } from '../fx/playDef';
import { playMomentSfx } from './channels/sfx';
import { compileMoments, type Moment } from './compile';
import { deathWaitHoldMs, impactHoldMs } from './deathWait';
import { swingHitStopMs } from '../hitClatter/hitWeight';
import { holdMs } from './clock';
import { runMomentCues } from './score';
import { resetBindings, setBinding } from './bindings';

vi.mock('../fx/playDef', () => ({ playDef: vi.fn(() => () => {}), canPlayDefs: vi.fn(() => true) }));
vi.mock('../fx/combatAnchors', () => ({ anchorsForUnits: vi.fn(() => ({ target: { x: 5, y: 7 } })) }));

const attack = (attacker: string, defender: string): CombatEvent => ({ type: 'attack', attacker, defender, swing: 0 });
const dmg = (target: string, amount: number, source = 'p1'): CombatEvent => ({ type: 'dmg', target, amount, remainingHp: -1, source });
const death = (target: string): CombatEvent => ({ type: 'death', target, side: target[0] === 'p' ? 'player' : 'enemy' });
const waits = (ev: CombatEvent[]): (number | undefined)[] => compileMoments(ev).map((m) => m.deathWaitMs);

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); resetBindings(); });

describe('the death wait stamp', () => {
  it('stamps a short lethal hold below 150 (R-HIT-OOMPH-01), and none on a moment with no death', () => {
    expect(waits([attack('p1', 'e1'), dmg('e1', 149), death('e1')])).toEqual([undefined, deathWaitMs(149)]);
    expect(deathWaitMs(149)).toBeGreaterThan(0);
    expect(waits([attack('p1', 'e1'), dmg('e1', 900)])).toEqual([undefined, undefined]);
    expect(waits([attack('p1', 'e1'), dmg('e1', 900), death('e2')])).toEqual([undefined, undefined]);
  });
  it('one wait for three deaths, the longest', () => {
    const ev = [attack('p1', 'e1'), dmg('e1', 200), dmg('e2', 700), dmg('e3', 20), death('e1'), death('e2'), death('e3')];
    expect(waits(ev)).toEqual([undefined, deathWaitMs(700)]);
  });
  it('never stamps the wind-up, and a dying impact attacker does not count', () => {
    const both = [attack('p1', 'e1'), dmg('e1', 10), dmg('p1', 900, 'e1'), death('p1')];
    expect(waits(both)).toEqual([undefined, undefined]);
    const mutual = [attack('p1', 'e1'), dmg('e1', 160), dmg('p1', 900, 'e1'), death('e1'), death('p1')];
    expect(waits(mutual)).toEqual([undefined, deathWaitMs(160)]);
  });
});

describe('the beat clock', () => {
  const ev = (n: number): CombatEvent[] => [attack('p1', 'e1'), dmg('e1', n), death('e1'), attack('p2', 'e2')];
  it('the deaths wait for the hit-stop, then the ring-out, at 1x and 2x', () => {
    const shown = compileMoments(ev(600))[1]!;
    expect(shown.hitStopMs).toBe(swingHitStopMs(600));
    expect(deathWaitHoldMs(shown, 1)).toBe(swingHitStopMs(600) + deathWaitMs(600));
    // At 2x the ring-out halves; the freeze divides by the punch divisor (1.2 at 2x), not the speed.
    expect(deathWaitHoldMs(shown, 2)).toBeCloseTo(swingHitStopMs(600) / 1.2 + deathWaitMs(600) / 2, 6);
    // The replay's exact figure (it built the lunge) replaces the moment's own.
    expect(deathWaitHoldMs(shown, 1, 85)).toBe(85 + deathWaitMs(600));
    expect(deathWaitHoldMs(undefined, 1)).toBe(0);
  });
  it('the authored timeline includes the hit-stop on every swing and the wait on every kill', () => {
    const total = (n: number, extra: boolean): number => buildAuthoredTimeline(
      compileMoments(ev(n)), (next, prev) => holdMs(next, prev, 1) + (extra ? impactHoldMs(prev, 1) : 0), 100).totalMs;
    expect(total(600, true)).toBeCloseTo(total(600, false) + swingHitStopMs(600) + deathWaitMs(600), 6);
    expect(total(40, true)).toBeCloseTo(total(40, false) + swingHitStopMs(40) + deathWaitMs(40), 6);
    // A swing that kills nothing still holds for its freeze.
    const noKill = compileMoments([attack('p1', 'e1'), dmg('e1', 40), attack('p2', 'e2')]);
    expect(noKill.map((m) => impactHoldMs(m, 1))).toEqual([0, swingHitStopMs(40), 0]);
  });
  const src = readFileSync(new URL('../useCombatReplay.ts', import.meta.url), 'utf8');
  it('the replay adds it after the spray and lead holds, to the final hold and to the authored timeline', () => {
    const sched = src.slice(src.indexOf('const echoHold = Math.max('), src.indexOf('const held = heldLungeRef.current;\n    if (parkedCommitLead'));
    expect(sched.indexOf('d += impactHoldMs(shown, combatSpeedRef.current, impactStopRealMs(beatIdx - 1))')).toBeGreaterThan(sched.indexOf('if (lead) d += lead'));
    expect(src).toContain('holdMs(next, prev, 1) + impactHoldMs(prev, 1)');
    expect(src).toContain('+ impactHoldMs(last, combatSpeed, impactStopRealMs(beats.length - 1))');
    // The deaths and the cue runner use the same exact freeze the lunge was built with.
    expect(src).toContain('deathWaitHoldMs(beat, combatSpeedRef.current, impactStopRealMs(beatIdx - 1))');
    expect(src).toContain('hitStopRealMs: impactStopRealMs(beatIdx - 1)');
  });
});

describe('what waits', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  const run = (events: CombatEvent[], combatSpeed = 1): { c: Parameters<typeof runMomentCues>[1]; stop: () => void } => {
    const beat = compileMoments(events)[1]!;
    const c = {
      events, combatSpeed, onShake: vi.fn(), slotRectOf: () => ({ cx: 0, cy: 0, w: 100, h: 140 }), attackerUid: 'p1', meleePair: null,
      onFloats: vi.fn(), onDeathFloats: vi.fn(), onAuraBurst: vi.fn(), onShieldBreak: vi.fn(), onReborn: vi.fn(), onBuffCasts: vi.fn(),
      onSelfBuffs: vi.fn(), onImprove: vi.fn(), onMaxGold: vi.fn(), onDamageFx: vi.fn(), onSummonFx: vi.fn(), onAscend: vi.fn(), onExecuteFx: vi.fn(),
      cardIds: new Map([['e1', 'alley']]),
    };
    return { c, stop: runMomentCues(beat, c) };
  };
  const kill = (n: number): CombatEvent[] => [attack('p1', 'e1'), dmg('e1', n), death('e1')];
  const waitOf = (n: number, speed = 1): number => deathWaitHoldMs(compileMoments(kill(n))[1], speed);

  it('death sound, voiceline, aura burst and shake fire after the wait, the float does not move', () => {
    const snd = vi.spyOn(sfx, 'death').mockImplementation(() => {});
    const vo = vi.spyOn(sfx, 'cardDeath').mockImplementation(() => {});
    const { c } = run(kill(200), 2);
    const floats = vi.mocked(c.onDeathFloats).mock.calls.length + vi.mocked(c.onFloats).mock.calls.length;
    expect(floats).toBeGreaterThan(0);
    vi.advanceTimersByTime(waitOf(200, 2) - 1);
    for (const fn of [snd, vo, c.onAuraBurst, c.onShake]) expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    for (const fn of [snd, vo, c.onAuraBurst, c.onShake]) expect(fn).toHaveBeenCalledTimes(1);
  });
  it('a massive kill drops the kill shake: its hit already shook', () => {
    vi.spyOn(sfx, 'death').mockImplementation(() => {});
    const { c } = run(kill(600));
    vi.advanceTimersByTime(2000);
    expect(c.onAuraBurst).toHaveBeenCalledTimes(1);
    expect(c.onShake).not.toHaveBeenCalled();
  });
  it('the dying card\'s On Death effect waits too', () => {
    vi.spyOn(sfx, 'death').mockImplementation(() => {});
    setBinding('alley', 'death', { def: 'some-death' });
    const fired = (): boolean => vi.mocked(playDef).mock.calls.some((c) => c[0] === 'some-death');
    vi.mocked(playDef).mockClear();
    run(kill(200));
    expect(fired()).toBe(false);
    vi.advanceTimersByTime(waitOf(200) + 1);
    expect(fired()).toBe(true);
  });
  it('leaving the beat drops what was waiting', () => {
    const snd = vi.spyOn(sfx, 'death').mockImplementation(() => {});
    const { stop } = run(kill(200));
    stop();
    vi.advanceTimersByTime(2000);
    expect(snd).not.toHaveBeenCalled();
  });
  it('a small kill holds briefly too (R-HIT-OOMPH-01): the hit-stop, then the lethal hold', () => {
    const snd = vi.spyOn(sfx, 'death').mockImplementation(() => {});
    const { c } = run(kill(40));
    expect(waitOf(40)).toBe(swingHitStopMs(40) + deathWaitMs(40));
    expect(snd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(waitOf(40) + 1);
    expect(snd).toHaveBeenCalledTimes(1);
    expect(c.onAuraBurst).toHaveBeenCalledTimes(1);
    expect(c.onShake).toHaveBeenCalledTimes(1);
  });
  it('the sound channel splits into the hit half and the death half', () => {
    const snd = vi.spyOn(sfx, 'death').mockImplementation(() => {});
    const buff = vi.spyOn(sfx, 'buff').mockImplementation(() => {});
    const events: CombatEvent[] = [{ type: 'buff', target: 'a', attack: 1, health: 1, source: 'x' }, death('e1')];
    const m: Moment = { start: 0, end: 2, primary: events[0]!, stepGroups: [[]], kind: 'damage' };
    expect(playMomentSfx(m, events, undefined, 1, 'hit')).toEqual({ shake: false });
    expect([snd.mock.calls.length, buff.mock.calls.length]).toEqual([0, 1]);
    expect(playMomentSfx(m, events, undefined, 1, 'death')).toEqual({ shake: true });
    expect([snd.mock.calls.length, buff.mock.calls.length]).toEqual([1, 1]);
  });
});
