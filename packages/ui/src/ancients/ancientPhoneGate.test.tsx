// @vitest-environment jsdom
/**
 * R-ANCIENT-PHONE-MEMORY-01 (owner 2026-12-18: "game is still crashing at ancients"). On a phone the awakening goes from the
 * hero power's explosion straight to the three cards: the six panels, the heaviest moment of the whole game, never mount,
 * and none of the Pixi they lead with is started. A PC still plays all of it.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
  Element.prototype.animate = (() => ({ cancel: () => undefined, finished: Promise.resolve(), onfinish: null })) as unknown as Element['animate'];
  Element.prototype.getAnimations = (() => []) as unknown as Element['getAnimations'];
  return { lite: false, charge: vi.fn(), inhale: vi.fn(), warm: vi.fn() };
});
vi.mock('../phoneArt', async (orig) => ({ ...(await orig<typeof import('../phoneArt')>()), get LITE_ART() { return h.lite; } }));
vi.mock('../wipeFx', () => ({ wipeFx: { warm: () => {}, charge: h.charge, inhale: h.inhale, grind: () => {}, spray: () => {} } }));
vi.mock('./ancientPickSlam', async (orig) => ({ ...(await orig<typeof import('./ancientPickSlam')>()), warmPickBurst: h.warm }));

import { act } from 'react';
import { ANCIENT_IDS, createRun, enableAncients, type RunState } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';
import { AncientGate, PHONE_ERUPTION_MS } from './AncientGate';
import { getAwakenStage, markRingSettled, setAwakenStage } from './ancientsFx';
import { getAncientsConfig } from './ancientsConfig';

const offerRun = (): RunState => {
  const r = enableAncients({ ...createRun(7, 'indy'), phase: 'recruit' } as RunState);
  return { ...r, ancients: { ...r.ancients!, points: r.ancients!.cost, offer: ANCIENT_IDS.slice(0, 3), offerSeq: 1, awakenedWave: 1 } } as RunState;
};
const count = (sel: string): number => document.querySelectorAll(sel).length;
const tick = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };

let m: Mounted | null = null;
beforeEach(() => { vi.useFakeTimers(); setAwakenStage('idle', 0); markRingSettled(1); for (const f of [h.charge, h.inhale, h.warm]) f.mockClear(); });
afterEach(() => { m?.unmount(); m = null; vi.useRealTimers(); document.body.className = ''; });

it('a phone: the omen, the explosion, then the three cards, with no panels at any point', () => {
  h.lite = true;
  m = mount(<AncientGate run={offerRun()} />);
  expect(getAwakenStage().stage).toBe('omen');
  expect([count('.anc-omen-vignette'), count('.anc-omen-ring'), count('.anc-omen-ember')]).toEqual([1, 0, 0]);
  tick(getAncientsConfig().omenMs + 10);
  expect(getAwakenStage().stage).toBe('eruption');
  expect([count('.anc-erupt-flash'), count('.anc-pn')]).toEqual([1, 0]);
  tick(PHONE_ERUPTION_MS);
  expect(getAwakenStage()).toEqual({ stage: 'reveal', seq: 1 });
  expect(count('.anc-pn')).toBe(0);
  expect([h.charge, h.inhale, h.warm].map((f) => f.mock.calls.length)).toEqual([0, 0, 0]);
});

it('a PC still plays the six panels, with everything that leads into them', () => {
  h.lite = false;
  m = mount(<AncientGate run={offerRun()} />);
  expect(count('.anc-omen-ring')).toBe(1);
  tick(getAncientsConfig().omenMs + PHONE_ERUPTION_MS + 20);
  expect(getAwakenStage().stage).not.toBe('reveal');
  expect(count('.anc-pn')).toBe(6);
  expect([h.charge, h.inhale, h.warm].every((f) => f.mock.calls.length > 0)).toBe(true);
});
