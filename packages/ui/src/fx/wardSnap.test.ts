import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLATES, SNAP_MAX_QUADS, SnapBuffer, cardSwell, glare, writeWardSnap, type WardSnapShot } from './wardSnapDraw';
import { WARD_BREAK_END_MS, WARD_CLOSE_MS, WARD_FORM_READ_MS, WARD_GAIN_END_MS, WARD_RETURN_MS, WARD_SEAT_MS, WARD_SHOTS_END_MS, wardSnapEndMs } from './wardSnapClock';
import { claimWard, clearWardSnaps, releaseWard, wardInFlight, wardLands, wardLeaves, wardLost, wardSounding } from './wardSnapLive';
import { WARD_BREAK_MIX, wardGainMix, wardGroupLevel } from './wardMix';
import { isWardHeld } from './wardHold';
import { swellFrames } from './primitives/wardSnap';
import { bindingFor } from '../choreo/bindings';
import { KEYWORD_BEAMS } from './keywordBeam';

// THE WARD SNAP (R-FX-WARD-SNAP-01): one clock for the drawing, the hand-over to the card's own Ward and the sounds.
const shot = (o: Partial<WardSnapShot> = {}): WardSnapShot => ({ mode: 'gain', x: 500, y: 300, k: 1, resilient: false, seated: false, aim: Math.PI / 2, sx: -300, sy: 40, lead: true, ...o });

describe('the drawing', () => {
  it('fits its buffer at every moment of every mode, on both canvases, and is over when it says it is', () => {
    for (const mode of ['gain', 'shots', 'break'] as const) for (const resilient of [false, true]) for (const half of ['over', 'under'] as const) {
      const b = new SnapBuffer();
      for (let t = 0; t <= wardSnapEndMs(mode); t += 4) {
        writeWardSnap(b, half, t, shot({ mode, resilient, seated: mode === 'gain' && t >= WARD_SEAT_MS }));
        expect(b.quads, `${mode} ${half} ${t}`).toBeLessThan(SNAP_MAX_QUADS);
        expect(b.data.subarray(0, b.quads * 48).every(Number.isFinite), `${mode} ${half} ${t}`).toBe(true);
      }
      writeWardSnap(b, half, wardSnapEndMs(mode), shot({ mode, resilient, seated: true }));
      expect(b.quads, `${mode} ${half} at its end`).toBe(0);
    }
  });
  it('the glare fades without a step, and is out before the effect is (owner: "needs an eased fade")', () => {
    let last = glare(0); // it counts from the seat
    expect(last).toBeGreaterThan(0.8);
    for (let t = 4; t <= WARD_GAIN_END_MS - WARD_SEAT_MS; t += 4) { const v = glare(t); expect(v).toBeLessThanOrEqual(last + 1e-6); expect(last - v).toBeLessThan(0.05); last = v; }
    expect(last).toBeLessThan(0.01);
  });
  it('the ring returns fast: about a twentieth of a second', () => { expect(WARD_SEAT_MS - WARD_RETURN_MS).toBeLessThanOrEqual(60); });
  it('the warded card only swells: it never leaves its place, and ends at rest', () => {
    const f = swellFrames();
    expect(f[f.length - 1]!.transform).toBe('scale(1.0000)');
    for (const k of f) expect(k.transform).toMatch(/^scale\([\d.]+\)$/);
    for (let t = 0; t < WARD_GAIN_END_MS; t += 5) expect(Math.abs(cardSwell(t) - 1)).toBeLessThan(0.12);
  });
  it('has plates', () => { expect(PLATES.length).toBeGreaterThan(6); });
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

describe('the sounds are on the effect\'s clock', () => {
  it('the seal lands as the shell closes and the low seal as the ring seats', () => {
    for (const given of [false, true]) {
      const mix = wardGainMix(given, false);
      expect(mix[1]!.at + 60 / mix[1]!.rate).toBeCloseTo(WARD_CLOSE_MS);
      expect(mix[2]!.at + 180 / mix[2]!.rate).toBeCloseTo(WARD_SEAT_MS);
    }
  });
  it('only the approved clips play', () => {
    expect(new Set([...wardGainMix(true, true), ...WARD_BREAK_MIX].map((c) => c.clip))).toEqual(new Set(['fx/ward-seal1', 'fx/ward-seal2', 'fx/glass-pop']));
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
  it('a Ward about to break is seated first', () => { expect(WARD_FORM_READ_MS).toBeGreaterThan(WARD_SEAT_MS); expect(WARD_BREAK_END_MS).toBeLessThan(700); expect(WARD_SHOTS_END_MS).toBeGreaterThan(0); });
});
