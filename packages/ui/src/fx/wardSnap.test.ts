// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SNAP_FLOATS, SNAP_MAX_QUADS, SnapBuffer, WardTrail, cardSwell, landFlash, rimReach, shellSize, wardGainEndMs, writeWardSnap, type WardSnapShot } from './wardSnapDraw';
import { WARD_BREAK_END_MS, WARD_BREAK_HOLD_MS, WARD_DROP_MS, WARD_FORM_READ_MS, WARD_GAIN_END_MS, WARD_GROWN_MS, WARD_HIT_MS, WARD_MELT_MS, WARD_MIST_MS, WARD_SCATTER_MS, WARD_SEAT_MS, WARD_SHOTS_END_MS, wardSnapEndMs } from './wardSnapClock';
import { claimWard, clearWardSnaps, noteMelt, releaseWard, wardInFlight, wardLands, wardLeaves, wardLost, wardSounding } from './wardSnapLive';
import { WARD_MIX, WARD_MIXES, wardGroupLevel } from './wardMix';
import { isWardHeld } from './wardHold';
import { giveFrames, swellFrames, wardSnapPrimitive } from './primitives/wardSnap';
import { Container } from 'pixi.js';
import type { CombatEvent } from '@game/core';
import { bindingFor } from '../choreo/bindings';
import { KEYWORD_BEAMS } from './keywordBeam';
import { extraWardGainsIn, givesItselfWard, isOwnWard } from '../choreo/channels/wardGiven';
import { getDef } from './fxDefs';
import { forgetLandingSpots, noteSoldSpot } from '../landingSpot';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// THE WARD SNAP (R-FX-WARD-SNAP-01): one clock for the drawing, the hand-over to the card's own Ward and the sounds.
const shot = (o: Partial<WardSnapShot> = {}): WardSnapShot => ({ mode: 'gain', x: 500, y: 300, k: 1, resilient: false, seated: false, aim: Math.PI / 2, sx: -300, sy: 40, lead: true, tilt: 0, sold: -1, trail: null, ...o });

describe('the drawing', () => {
  it('fits its buffer at every moment of every mode, on both canvases, and is over when it says it is', () => {
    for (const mode of ['gain', 'melt', 'shots', 'break'] as const) for (const resilient of [false, true]) for (const half of ['over', 'under'] as const) {
      const b = new SnapBuffer();
      for (let t = 0; t <= wardSnapEndMs(mode); t += 4) {
        writeWardSnap(b, half, t, shot({ mode, resilient, seated: mode === 'gain' && t >= WARD_SEAT_MS }));
        expect(b.quads, `${mode} ${half} ${t}`).toBeLessThan(SNAP_MAX_QUADS);
        expect(b.data.subarray(0, b.quads * 4 * SNAP_FLOATS).every(Number.isFinite), `${mode} ${half} ${t}`).toBe(true);
      }
      writeWardSnap(b, half, wardSnapEndMs(mode), shot({ mode, resilient, seated: true }));
      expect(b.quads, `${mode} ${half} at its end`).toBe(0);
    }
  });
  it('sold at any moment: it still fits, the streams in the air play to their end, and then it is over', () => {
    for (let sold = 0; sold <= WARD_GAIN_END_MS; sold += 50) {
      const b = new SnapBuffer(), end = wardGainEndMs(sold), s = (t: number): WardSnapShot => shot({ sold: t < sold ? -1 : sold, seated: sold >= WARD_SEAT_MS && t >= WARD_SEAT_MS });
      expect(end).toBeGreaterThanOrEqual(sold + WARD_SCATTER_MS);
      for (let t = 0; t < end; t += 16) { writeWardSnap(b, 'over', t, s(t)); expect(b.quads, `${sold} ${t}`).toBeLessThan(SNAP_MAX_QUADS); }
      writeWardSnap(b, 'over', end, s(end)); expect(b.quads).toBe(0);
    }
    const b = new SnapBuffer();
    writeWardSnap(b, 'over', 260, shot({ sold: 200 })); // 60 ms after the sale there is still plenty of it
    expect(b.quads).toBeGreaterThan(100);
  });
  it('what a forming Ward lets go of stays there while the glass goes on with the card', () => {
    const trail = new WardTrail();
    trail.add(0, 100, 100, 1); trail.add(200, 100, 100, 1); trail.add(300, 500, 100, 1);
    expect({ ...trail.find(100) }).toEqual({ x: 100, y: 100, k: 1 });
    expect(trail.find(250).x).toBeCloseTo(300);
    expect(trail.find(900).x).toBe(500);
  });
  it('the flash fades without a step, and is out before the effect is (owner: "needs an eased fade")', () => {
    let last = landFlash(WARD_SEAT_MS);
    expect(last).toBeGreaterThan(0.7);
    for (let t = WARD_SEAT_MS + 4; t <= WARD_GAIN_END_MS; t += 4) { const v = landFlash(t); expect(v).toBeLessThanOrEqual(last + 1e-6); expect(last - v).toBeLessThan(0.05); last = v; }
    expect(last).toBeLessThan(0.01);
  });
  it('is one move: up past its size, a hang, then down into place', () => {
    for (let t = 0; t < WARD_GROWN_MS; t += 4) expect(shellSize(t + 4)).toBeGreaterThanOrEqual(shellSize(t));
    expect(shellSize(WARD_GROWN_MS)).toBeCloseTo(1.204);
    expect(shellSize(WARD_DROP_MS)).toBeCloseTo(1.204);
    expect(shellSize(WARD_SEAT_MS)).toBe(1);
    expect(WARD_SEAT_MS, 'the owner\'s time to form').toBe(400);
  });
  it('the two lights only climb, and the glass is whole before the card takes over', () => {
    for (let t = 0; t < WARD_SEAT_MS; t += 5) expect(rimReach(t + 5)).toBeGreaterThanOrEqual(rimReach(t));
    expect([rimReach(0), rimReach(WARD_SEAT_MS)]).toEqual([0, 1]);
  });
  it('the warded card only swells: it never leaves its place, and ends at rest', () => {
    const f = swellFrames();
    expect(f[f.length - 1]!.transform).toBe('scale(1.0000)');
    for (const k of f) expect(k.transform).toMatch(/^scale\([\d.]+\)$/);
    for (let t = 0; t < WARD_GAIN_END_MS; t += 5) expect(Math.abs(cardSwell(t) - 1)).toBeLessThan(0.12);
  });
  it('a break lets go of its light well before it ends, so nothing blinks off', () => {
    const b = new SnapBuffer();
    writeWardSnap(b, 'over', WARD_BREAK_END_MS - 2, shot({ mode: 'break' })); expect(b.quads).toBe(0);
    writeWardSnap(b, 'over', WARD_BREAK_HOLD_MS + WARD_MIST_MS, shot({ mode: 'break' })); expect(b.quads, 'the glass is gone and its mist and motes are out').toBeGreaterThan(60);
  });
  it('what comes off a broken Ward is blown away from the hit, and stays where it broke', () => {
    /** The middle of everything drawn `t` ms in, glass aside. */
    const mid = (aim: number, trail: WardTrail | null, x = 500): { x: number; y: number } => {
      const b = new SnapBuffer(); writeWardSnap(b, 'over', 600, shot({ mode: 'break', aim, trail, x }));
      let sx = 0; let sy = 0; const n = b.quads * 4;
      for (let i = 0; i < n; i++) { sx += b.data[i * SNAP_FLOATS]!; sy += b.data[i * SNAP_FLOATS + 1]!; }
      return { x: sx / n, y: sy / n };
    };
    expect(mid(-Math.PI / 2, null).y, 'hit from above').toBeGreaterThan(304);
    expect(mid(Math.PI / 2, null).y, 'hit from below').toBeLessThan(296);
    const trail = new WardTrail(); trail.add(0, 500, 300, 1); trail.add(WARD_BREAK_HOLD_MS, 500, 300, 1); trail.add(300, 500, 300, 1); trail.add(600, 900, 300, 1);
    expect(Math.abs(mid(-Math.PI / 2, trail, 900).x - 500), 'the card went home, its light did not').toBeLessThan(60);
  });
  it('the card that lost its Ward gives away from the blow and ends at rest', () => {
    const f = giveFrames(-Math.PI / 2, 1).map((k) => Number(/, (-?[\d.]+)px/.exec(String(k.transform))![1]));
    expect(f[0]).toBeCloseTo(0); expect(f[f.length - 1]).toBeCloseTo(0);
    expect(Math.max(...f)).toBeGreaterThan(8); expect(Math.max(...f)).toBeLessThan(18); expect(Math.min(...f)).toBeGreaterThanOrEqual(-0.5);
  });
});

describe('who has the Ward', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { clearWardSnaps(); vi.useRealTimers(); });
  it('hides the card\'s own Ward until the effect hands it back', () => {
    const o = { cancel: vi.fn() };
    claimWard('a', o, 2000); expect(isWardHeld('a')).toBe(true);
    releaseWard('a', o); expect(isWardHeld('a')).toBe(false);
  });
  it('a newer effect cancels the older, and the older cannot take the hold away from it', () => {
    const gain = { cancel: vi.fn() }; const brk = {};
    claimWard('b', gain, 2000); claimWard('b', brk, 1000);
    expect(gain.cancel).toHaveBeenCalledTimes(1);
    releaseWard('b', gain); expect(isWardHeld('b')).toBe(true);
    releaseWard('b', brk, true); expect(isWardHeld('b'), 'a broken Ward has nothing to show again').toBe(true);
    vi.advanceTimersByTime(1100); expect(isWardHeld('b')).toBe(false);
  });
  it('a Ward broken on its way never lands, and the rest of its sound stops', () => {
    const flight = wardLeaves('c', 500); const stop = vi.fn(); wardSounding('c', stop);
    expect(wardInFlight('c')).toBe(true);
    wardLost('c');
    expect(wardInFlight('c')).toBe(false); expect(wardLands('c', flight)).toBe(false); expect(stop).toHaveBeenCalledTimes(1);
  });
});

describe('nothing is left behind', () => {
  const play = (mode: 'gain' | 'break', uid: string) => {
    const container = new Container();
    const it = wardSnapPrimitive.spawn({ container, uids: { source: null, target: uid } } as never, { mode, resilient: false });
    it.setHead?.(300, 300);
    return { it, drawn: () => container.children.some((m) => m.visible) };
  };
  // jsdom has no Web Animations: the card's swell has nothing to run on here.
  beforeEach(() => { HTMLElement.prototype.animate ??= (() => ({ pause() {}, cancel() {}, currentTime: 0 })) as never; });
  beforeEach(() => { document.body.innerHTML = '<div data-zone="warband"><div data-uid="n1"></div></div>'; });
  it('a minion that leaves while its Ward forms takes the forming Ward with it at once', () => {
    const { it: fx, drawn } = play('gain', 'n1');
    fx.update(300); expect(drawn()).toBe(true);
    document.body.innerHTML = '';
    fx.update(110); expect(drawn()).toBe(false); expect(fx.isComplete?.()).toBe(true);
    fx.destroy();
  });
  it('sold while it forms: the Ward is let go of, and what is in the air plays on', () => {
    noteSoldSpot('n1', { x: 300, y: 300, w: 100 });
    const { it: fx, drawn } = play('gain', 'n1');
    fx.update(200); document.body.innerHTML = '';
    fx.update(60); expect(isWardHeld('n1')).toBe(false); expect(drawn()).toBe(true); expect(fx.isComplete?.()).toBe(false);
    fx.update(WARD_GAIN_END_MS); expect(fx.isComplete?.()).toBe(true);
    fx.destroy(); forgetLandingSpots();
  });
  it('a minion sold with its Ward on: the Ward melts where it was let go', () => {
    noteMelt('sold-1', { x: 300, y: 300, w: 120, tilt: 0, resilient: false });
    const container = new Container(), fx = wardSnapPrimitive.spawn({ container, uids: { source: null, target: 'sold-1' } } as never, { mode: 'melt', resilient: false });
    fx.setHead?.(300, 300); fx.update(100);
    expect(container.children.some((m) => m.visible)).toBe(true);
    fx.update(WARD_MELT_MS); expect(fx.isComplete?.()).toBe(true);
    fx.destroy();
  });
  it('the held copy of a card waits for its Ward too, so there are never two (R-FX-WARD-HELD-01)', () => {
    expect(readFileSync(join(__dirname, '../Recruit.tsx'), 'utf8')).toMatch(/<Card card=\{drag\.view\}[^>]*copyOf=\{drag\.uid\}/);
    expect(readFileSync(join(__dirname, '../Card.tsx'), 'utf8')).toContain('const id = uid ?? copyOf; return id ? isWardHeld(id) : false;');
  });
  it('a Ward broken while it forms: the forming one is gone and only the break is drawn', () => {
    const a = play('gain', 'n1');
    a.it.update(300);
    const b = play('break', 'n1');
    expect(a.drawn()).toBe(false);
    b.it.update(100); expect(b.drawn()).toBe(true);
    a.it.destroy(); b.it.destroy();
  });
});

describe('the sounds are on the effect\'s clock', () => {
  it('the game\'s own Ward sounds lead: the gain peaks as the shield snaps down, the break as it bursts', () => {
    expect(WARD_MIX).toBe('todayPlus');
    const lead = WARD_MIXES.todayPlus.gain(false, false, false)[0]!;
    expect([lead.clip, lead.at, lead.lead]).toEqual(['shieldgain', WARD_SEAT_MS, 540]);
    expect(lead.gain, 'as loud as it has always been').toBeCloseTo(1);
    const brk = WARD_MIXES.todayPlus.break[0]!;
    expect([brk.clip, brk.at]).toEqual(['divineshieldbreak', WARD_BREAK_HOLD_MS]);
  });
  it('in both mixes everything that lands, lands with the shield, and the second of a pair is the quieter', () => {
    for (const mix of Object.values(WARD_MIXES)) for (const given of [false, true]) for (const resilient of [false, true]) {
      for (const c of mix.gain(given, resilient, false)) expect([WARD_HIT_MS, WARD_GROWN_MS, WARD_SEAT_MS]).toContain(c.at);
    }
    expect(WARD_MIXES.todayPlus.gain(true, false, true)[0]!.gain).toBeLessThan(WARD_MIXES.todayPlus.gain(true, false, false)[0]!.gain);
  });
  it('a Ward a minion gives itself is half as loud, and lands with the shield', () => {
    const [own, big] = [WARD_MIXES.todayPlus.own, WARD_MIXES.todayPlus.gain(false, false, false)];
    expect(own).toHaveLength(1);
    expect([own[0]!.clip, own[0]!.at]).toEqual(['shieldgain', WARD_SEAT_MS]);
    expect(own[0]!.gain / big[0]!.gain).toBeCloseTo(0.526, 2);
  });
  it('a group is heard once, twice when one minion gives them', () => {
    expect([0, 1, 2].map((n) => wardGroupLevel(n, false))).toEqual([1, 0, 0]);
    expect([0, 1, 2].map((n) => wardGroupLevel(n, true))).toEqual([1, 0.7, 0]);
  });
});

describe('where it plays', () => {
  it('every Ward gained forms by the snap, and a minion that gives one sends the twin shot', () => {
    expect(bindingFor(null, 'shieldGain')?.def).toBe('ward-gain-snap');
    expect(bindingFor('n2_lastlight', 'wardGiven')?.def).toBe('ward-twin-shot');
    expect(KEYWORD_BEAMS.DS.def).toBe('ward-twin-shot');
  });
  it('a minion that gives ITSELF Ward is heard softer, in the Shop and in a fight; a Ward from anything else is as loud as ever', () => {
    for (const id of ['dw_orin', 's6_u_blackice', 'k_gembastion', 'dw3_foamguard', 'u3_revenant']) expect(givesItselfWard(id), id).toBe(true);
    for (const id of ['n2_lastlight', 'dw_brunni', null]) expect(givesItselfWard(id), String(id)).toBe(false);
    const up = (key?: string): CombatEvent => ({ type: 'shieldUp', target: 'a', ...(key ? { key, srcCard: 'dw_orin' } : {}) });
    expect(isOwnWard(up('dw_orin:battlecryGainKeyword:battlecry'))).toBe(true);
    expect(isOwnWard(up('n2_lastlight:deathrattleGrantWardRandom:onDeath'))).toBe(false);
    expect(isOwnWard(up())).toBe(false);
    const events = [up(), up('dw_orin:battlecryGainKeyword:battlecry')];
    const gains = extraWardGainsIn({ kind: 'shout', start: 0, end: 2 } as never, events, new Map([['a', 'dw_orin']]), () => false);
    expect(gains.map((g) => g.own === true)).toEqual([false, true]);
    expect(getDef('ward-melt')).toBeTruthy();
  });
  it('a Ward about to break is seated first', () => { expect(WARD_FORM_READ_MS).toBeGreaterThan(WARD_SEAT_MS); expect(WARD_SHOTS_END_MS).toBeGreaterThan(0); });
});
