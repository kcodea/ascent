import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '@game/core';
import { K } from '../felFire/fireMesh';
import { riseAhead } from '../riseReturn/riseAhead';
import { pairShopRises } from '../riseReturn/shopRises';
import type { BodyPose } from './rebirthBody';
import { drawRebirth, heat, REBIRTH, REBIRTH_FUEL, settle } from './rebirthDraw';
import { REBIRTH_BACK, REBIRTH_BURN } from './rebirthSound';

const src = (f: string): string => readFileSync(new URL(f, import.meta.url), 'utf8');
function shot(t: number, b = t, seen = 1, up = 1): { body: BodyPose; over: number; under: number; strips: number; ok: boolean } {
  let over = 0, under = 0, strips = 0, ok = true;
  const buf = (add: () => void): unknown => ({
    q: (...a: number[]) => { add(); if (!a.every((x) => x === undefined || Number.isFinite(x))) ok = false; },
    strip: (pts: number[][], n: number) => { strips++; if (!pts.slice(0, n).flat().every(Number.isFinite)) ok = false; },
  });
  const body: BodyPose = { x: 0, y: 0, s: 1, rot: 0, white: 0, mode: 1, r: 0, edge: 0 };
  drawRebirth({ u: buf(() => under++), o: buf(() => over++) } as never, t, b, { x: 0, y: 0 }, 1, up, seen, false, body);
  return { body, over, under, strips, ok };
}

describe('the picture (R-REBIRTH-FX-01)', () => {
  it('burns the whole card in to nothing, waits as an ember, and grows it back whole by the landing', () => {
    expect(shot(1).body.r).toBeGreaterThan(1.5);
    expect(shot(REBIRTH.shut).body.r).toBeLessThan(0);
    const wait = shot(REBIRTH.rest, 900);
    expect(wait.body.r).toBeLessThan(0);
    expect(wait.over).toBeGreaterThan(2); // the ember is still lit
    expect(shot(REBIRTH.hit - 0.01).body.r).toBeGreaterThan(1.66); // past every edge of the card, so nothing changes as the real one takes over
  });
  it('the front only ever closes, then only ever opens', () => {
    let last = 9;
    for (let t = 0; t <= REBIRTH.shut; t += 5) { const { r } = shot(t).body; expect(r).toBeLessThanOrEqual(last); last = r; }
    for (let t = REBIRTH.go + 45; t < REBIRTH.hit; t += 5) { const { r } = shot(t).body; expect(r).toBeGreaterThanOrEqual(last); last = r; }
  });
  it('the streams run only on the way back, and both of them', () => {
    expect(shot(200).strips).toBe(0);
    expect(shot(480).strips).toBe(8); // two sides, a wide ribbon and a thin one, each with its core
  });
  it('the ember goes out when nothing brings it back', () => expect(shot(REBIRTH.rest, 640, 0).over).toBe(0));
  it('the card squeezes and cools to rest', () => {
    expect(settle(0)).toBeCloseTo(1.1, 5);
    expect(settle(420)).toBeCloseTo(1, 2);
    expect(heat(0)).toBeLessThanOrEqual(0.5);
    expect(heat(340)).toBe(0);
  });
  it('draws only real numbers, whichever way the blow came', () => {
    for (let t = 0; t < REBIRTH.hit + REBIRTH.glow; t += 7) for (const up of [-1, 0, 1]) expect(shot(t, t, 1, up).ok, String(t)).toBe(true);
  });
  it('is one white for every minion: no tribe reaches it', () => {
    expect(REBIRTH_FUEL.ramp.at(-1)).toBe('#ffffff');
    for (const f of ['./rebirthFx.ts', './rebirthDraw.ts', './rebirthBody.ts']) expect(src(f)).not.toMatch(/tribe/i);
    expect(K.STRIP).toBeDefined();
  });
});

describe('the sound', () => {
  it('lands its slam on the return and begins none of it before the streams could', () => {
    const slam = REBIRTH_BACK.find((c) => c[1] === 'fx/ancient-slam')!;
    expect(Math.abs(slam[0] + (300 - slam[4] * 1000) / slam[3])).toBeLessThan(130); // its loudest point, ms from the landing
    for (const c of REBIRTH_BACK) expect(-c[0]).toBeLessThanOrEqual(REBIRTH.gather);
    expect(REBIRTH_BURN[0]![0]).toBe(0);
  });
});

describe('the fight', () => {
  const replay = src('../useCombatReplay.ts');
  const log = [{ type: 'death', target: 'a', side: 'player', rise: true }, { type: 'reborn', target: 'a', attack: 9, hp: 12, keywords: [], rebirth: true }] as unknown as CombatEvent[];
  it('knows the numbers it comes back with from the log', () => {
    expect(riseAhead(log, 0)).toEqual({ returns: true, summons: false, back: { attack: 9, health: 12 } });
    expect(riseAhead(log.slice(0, 1), 0)).toEqual({ returns: false, summons: false });
  });
  it('runs the streams inside the wait the return already had, and adds nothing to it', () => {
    const at = replay.indexOf("A REBIRTH's white streams"), part = replay.slice(at, replay.indexOf('setBeatIdx((k) => k + 1), d)', at));
    expect(part).toContain('gatherRebirth(uid, Math.min(d, streamMs))');
    expect(part).not.toMatch(/\bd\s*[+-]?=[^=]/);
  });
  it('ends with the Rises: a seek, a new fight, leaving', () => expect(src('./rebirthFx.ts')).toContain('onRiseClear(clearRebirths)'));
});

describe('the Shop', () => {
  it('matches a fallen body to the Rebirth that came back for it, apart from the Rises', () => {
    const cues = [{ kind: 'death', uid: 'a', cardId: 'x', rise: true }, { kind: 'rise', uid: 'a2', cardId: 'x', rebirth: true }, { kind: 'death', uid: 'b', cardId: 'y', rise: true }, { kind: 'rise', uid: 'b2', cardId: 'y' }];
    expect([...pairShopRises(cues, true)]).toEqual([['a', 'a2']]);
    expect([...pairShopRises(cues)]).toEqual([['b', 'b2']]);
  });
});
