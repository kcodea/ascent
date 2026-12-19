/** R-FX-SUNMANE-WAVE-01: which buffs the Solar Wave carries, when each Beast lights, and when the strike may connect. */
import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '@game/core';
import { SUNPONY_FLAG, WAVE, hitAt, planSwing, solarWavesIn, waveBuffIndices, waveCues, windupHoldMs, arcLevel } from './wavePlan';
import { sunArcsAt } from './arcStore';

const atk = (attacker: string): CombatEvent => ({ type: 'attack', attacker, defender: 'e1' } as CombatEvent);
const buff = (source: string, target: string, attack: number, rallyStack?: number): CombatEvent =>
  ({ type: 'buff', source, target, attack, health: 0, ...(rallyStack !== undefined ? { rallyStack } : {}) } as CombatEvent);
const rune = (): CombatEvent => ({ type: 'questTrigger', flag: SUNPONY_FLAG, side: 'player' } as CombatEvent);

describe('solarWavesIn', () => {
  it('reads one wave off a carrier swing, and nothing off a log from before the stamp', () => {
    const ev = [atk('s'), buff('s', 'a', 3, 1), buff('s', 'b', 3, 2)];
    expect(solarWavesIn({ start: 0, end: 3 }, ev)).toEqual([
      { source: 's', fromRune: false, targets: [{ uid: 'a', stack: 1, attack: 3 }, { uid: 'b', stack: 2, attack: 3 }] },
    ]);
    const old = [atk('s'), buff('s', 'a', 3), buff('s', 'b', 3)];
    expect(solarWavesIn({ start: 0, end: 3 }, old)).toEqual([]);
    expect(waveBuffIndices({ start: 0, end: 3 }, old).size).toBe(0);
  });
  it('the rune opens a wave of its own, after the carrier wave, and other buffs ride no wave', () => {
    const ev = [atk('s'), buff('s', 'a', 3, 1), buff('w', 'a', 1), rune(), buff('s', 's', 1, 1), buff('s', 'a', 1, 2)];
    const waves = solarWavesIn({ start: 0, end: ev.length }, ev);
    expect(waves.map((w) => [w.fromRune, w.targets.map((t) => t.uid)])).toEqual([[false, ['a']], [true, ['s', 'a']]]);
    expect(waves[1]!.triggerIdx).toBe(3);
    expect([...waveBuffIndices({ start: 0, end: ev.length }, ev)]).toEqual([1, 4, 5]);
  });
  it('a Beast reached again starts a new wave (a Rally that fired twice)', () => {
    const ev = [atk('s'), buff('s', 'a', 3, 1), buff('s', 'a', 3, 2)];
    expect(solarWavesIn({ start: 0, end: 3 }, ev)).toHaveLength(2);
  });
});

describe('the timing', () => {
  it('a Beast lights when the ring, out at 3 px a ms from 140 ms, reaches its arc', () => {
    expect(hitAt({ x: 0, y: 0 }, { x: 30, y: 0 })).toBe(WAVE.go);
    expect(hitAt({ x: 0, y: 0 }, { x: 340, y: 0 })).toBe(WAVE.go + 100);
  });
  it('the strike waits for the first Beast + 150 (and the attacker\'s own gain + 90); the rune leaves 110 after the last', () => {
    const ev = [atk('s'), buff('s', 'a', 3, 1), buff('s', 'b', 3, 1), rune(), buff('s', 's', 1, 1)];
    const waves = solarWavesIn({ start: 0, end: ev.length }, ev);
    const plan = planSwing(waves, [
      { src: { x: 0, y: 0 }, apexes: [{ x: 340, y: 0 }, { x: 640, y: 0 }] },
      { src: { x: 0, y: 300 }, apexes: [{ x: 0, y: 0 }] },
    ], 's');
    expect(plan.hits[0]).toEqual([240, 340]);
    expect(plan.starts[1]).toBe(340 + WAVE.runeGap);
    const self = plan.starts[1]! + WAVE.go + (300 - WAVE.near) / WAVE.v;
    expect(plan.hits[1]![0]).toBeCloseTo(self);
    expect(plan.gate).toBeCloseTo(Math.max(240 + WAVE.firstLit, self + WAVE.selfLit));
    expect(windupHoldMs(plan, 9999)).toBe(0);
  });
  it('the sound is the round 5 mix: the call, a soft whoosh, then a punch a step higher per Beast', () => {
    const c = waveCues([300, 200], false);
    expect(c.map((x) => x.clip)).toEqual(['vo', 'whoosh', 'punch', 'punch']);
    expect(c[0]).toMatchObject({ gain: 0.6, rate: 1 });
    expect(c[2]!.at).toBe(200);
    expect(c[3]!.rate).toBeCloseTo(1 + 0.07 + 0.05);
    expect(waveCues([], true)[0]).toMatchObject({ gain: 0.38, rate: 1.08 });
  });
  it('the arc thickens at +4 and +9', () => {
    expect([1, 3, 4, 8, 9].map(arcLevel)).toEqual([0, 0, 1, 1, 2]);
  });
});

describe('sunArcsAt (the arcs a seek rebuilds)', () => {
  it('keeps the last count per unit and what it carries, and a death clears it', () => {
    const ev = [buff('s', 'a', 3, 1), buff('s', 'a', 3, 2), buff('s', 'b', 3, 1), { type: 'death', target: 'b' } as CombatEvent];
    const m = sunArcsAt(ev, ev.length);
    expect(m.get('a')).toEqual({ stack: 2, carried: 6 });
    expect(m.has('b')).toBe(false);
    expect(sunArcsAt(ev, 3).get('b')).toEqual({ stack: 1, carried: 3 });
  });
});
