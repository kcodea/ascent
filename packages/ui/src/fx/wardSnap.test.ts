// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLATES, SNAP_FLOATS, SNAP_MAX_QUADS, SnapBuffer, cardSwell, glare, shellSize, writeWardSnap, type WardSnapShot } from './wardSnapDraw';
import { WARD_BREAK_END_MS, WARD_BREAK_HOLD_MS, WARD_DROP_MS, WARD_FORM_READ_MS, WARD_GAIN_END_MS, WARD_GROWN_MS, WARD_HIT_MS, WARD_SEAT_MS, WARD_SHOTS_END_MS, wardSnapEndMs } from './wardSnapClock';
import { claimWard, clearWardSnaps, releaseWard, wardInFlight, wardLands, wardLeaves, wardLost, wardSounding } from './wardSnapLive';
import { WARD_MIX, WARD_MIXES, wardGroupLevel } from './wardMix';
import { isWardHeld } from './wardHold';
import { swellFrames, wardSnapPrimitive } from './primitives/wardSnap';
import { Container } from 'pixi.js';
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
        expect(b.data.subarray(0, b.quads * 4 * SNAP_FLOATS).every(Number.isFinite), `${mode} ${half} ${t}`).toBe(true);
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
  it('is one move: up past its size, a hang, then down into place in about a twentieth of a second', () => {
    expect(shellSize(WARD_HIT_MS)).toBeLessThan(0.3);
    for (let t = WARD_HIT_MS; t < WARD_GROWN_MS; t += 4) expect(shellSize(t + 4)).toBeGreaterThanOrEqual(shellSize(t));
    expect(shellSize(WARD_GROWN_MS)).toBeGreaterThan(1.35);
    expect(shellSize(WARD_DROP_MS)).toBeGreaterThan(1.35);
    expect(shellSize(WARD_SEAT_MS)).toBe(1);
    expect(WARD_SEAT_MS - WARD_DROP_MS).toBeLessThanOrEqual(60);
  });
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
