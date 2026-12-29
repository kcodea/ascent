// @vitest-environment jsdom
/**
 * R-ANCIENT-AWAKENING-01 (owner 2026-12-29: the Awakening, picked on the concept page). On a PC the rune rings lock round the
 * hero power, the ring opens on six dark Ancients, their eyes light, the light comes up, and the three on offer grow into the
 * choice, all on one canvas; the title and the words arrive with the last beat of the owner's own sound mix.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

interface Played { offer: readonly string[]; from?: number; onLost: () => void }
const h = vi.hoisted(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
  Element.prototype.animate = (() => ({ cancel: () => undefined, finished: Promise.resolve(), onfinish: null })) as unknown as Element['animate'];
  Element.prototype.getAnimations = (() => []) as unknown as Element['getAnimations'];
  return { state: 'ready', play: vi.fn(), pick: vi.fn(), focus: vi.fn(), drop: vi.fn(), score: vi.fn(() => () => undefined) };
});
vi.mock('../wipeFx', () => ({ wipeFx: { warm: () => {}, charge: () => {}, inhale: () => {}, grind: () => {}, spray: () => {} } }));
vi.mock('./ancientPickSlam', async (orig) => ({ ...(await orig<typeof import('./ancientPickSlam')>()), warmPickBurst: () => {}, playPickSlam: () => {} }));
vi.mock('./awakening/awakeningStage', () => ({
  awakeningState: () => h.state, warmAwakening: () => Promise.resolve(h.state === 'ready'), dropAwakening: h.drop,
  playAwakening: h.play, pickInAwakening: h.pick, focusInAwakening: h.focus, stopAwakening: () => {},
}));
vi.mock('./awakening/awakeningSound', async (orig) => ({ ...(await orig<typeof import('./awakening/awakeningSound')>()), playScore: h.score, warmScore: () => {} }));

import { ANCIENTS, createRun, enableAncients, type Action, type AncientId, type RunState } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';
import { AncientGate } from './AncientGate';
import { AncientOfferOverlay } from './AncientOffer';
import { getAwakenStage, markRingSettled, setAwakenCanvas, setAwakenStage } from './ancientsFx';
import { AWAKEN_SCORE } from './awakening/awakeningSound';
import { AWAKEN_TIMES, CAST, LOCKS } from './awakening/show';
import { FS_FX } from './awakening/shaders';

/** Out of order on purpose: the run offers its three in any order (`ancientOfferFor`). */
const OFFER: AncientId[] = ['bonds', 'death', 'war'], STANDING: AncientId[] = ['death', 'war', 'bonds'];
const offerRun = (): RunState => {
  const r = enableAncients({ ...createRun(7, 'indy'), phase: 'recruit' } as RunState);
  return { ...r, ancients: { ...r.ancients!, points: r.ancients!.cost, offer: OFFER, offerSeq: 1, awakenedWave: 1 } } as RunState;
};
const count = (sel: string): number => document.querySelectorAll(sel).length;
const tick = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };
const dispatch = vi.fn<(a: Action) => void>();
const open = (): void => {
  const run = offerRun();
  m = mount(<><AncientGate run={run} /><AncientOfferOverlay held={false} run={run} dispatch={dispatch} /></>);
};

let m: Mounted | null = null;
beforeEach(() => {
  vi.useFakeTimers(); h.state = 'ready'; setAwakenStage('idle', 0); setAwakenCanvas(null); markRingSettled(1);
  for (const f of [h.play, h.pick, h.drop, h.score, dispatch]) f.mockClear();
});
afterEach(() => { m?.unmount(); m = null; vi.useRealTimers(); document.body.className = ''; });

it('plays on the canvas from the first lock to the choice, with the score, and none of the older panels', () => {
  open();
  expect(h.play).toHaveBeenCalledTimes(1);
  expect((h.play.mock.calls[0]![0] as Played).offer).toEqual(OFFER);
  expect(h.score).toHaveBeenCalledTimes(1);
  expect(document.body.classList.contains('ancawaken')).toBe(true);
  expect([count('.anc-pn'), count('.anc-offer .anc-card')]).toEqual([0, 0]);
  tick(AWAKEN_TIMES.pick - 20);
  expect([getAwakenStage().stage, count('.anc-pn'), count('.anc-offer .anc-card')]).toEqual(['title', 0, 0]);
  tick(40);
  expect([getAwakenStage().stage, count('.anc-offer .anc-card')]).toEqual(['reveal', 3]);
  expect(document.querySelector('.anc-title')?.textContent).toBe('Choose an Ancient');
});

it('takes a pick only once the three stand, hands it to the canvas and the run, then lets the pictures go', () => {
  open();
  tick(AWAKEN_TIMES.pick + 10);
  const card = (): HTMLElement => document.querySelectorAll<HTMLElement>('.anc-offer .anc-card')[1]!;
  act(() => { card().click(); });
  expect(dispatch).not.toHaveBeenCalled();
  tick(AWAKEN_TIMES.done - AWAKEN_TIMES.pick + 1500);
  expect(getAwakenStage().stage).toBe('settled');
  act(() => { card().click(); });
  expect(dispatch).toHaveBeenCalledWith({ type: 'pickAncient', id: STANDING[1] });
  expect(h.pick).toHaveBeenCalledWith(STANDING[1], expect.any(Number));
  tick(2000);
  expect(h.drop).toHaveBeenCalled();
});

it('the words and buttons stand in the order the canvas draws, whatever order the run offers (R-ANCIENT-TARGET-01)', () => {
  open();
  tick(AWAKEN_TIMES.pick + 10);
  expect(Array.from(document.querySelectorAll('.anc-offer .anc-cardx-name')).map((n) => n.textContent)).toEqual(STANDING.map((id) => ANCIENTS[id].name));
  expect(CAST.map((c) => c.id).filter((id) => OFFER.includes(id))).toEqual(STANDING);
});

it('the Ancient under the pointer is the lit one; leaving it lights them all again', () => {
  open();
  tick(AWAKEN_TIMES.pick + 10);
  tick(AWAKEN_TIMES.done - AWAKEN_TIMES.pick + 1500);
  const card = document.querySelectorAll<HTMLElement>('.anc-offer .anc-card')[2]!;
  act(() => { card.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
  expect(h.focus).toHaveBeenLastCalledWith(STANDING[2]);
  act(() => { card.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); });
  expect(h.focus).toHaveBeenLastCalledWith(null);
});

it('without WebGL 2 the older six panels play, and the choice still comes', () => {
  h.state = 'failed';
  open();
  expect(h.play).not.toHaveBeenCalled();
  tick(2500);
  expect(count('.anc-pn')).toBe(6);
  tick(6000);
  expect(count('.anc-offer .anc-card')).toBe(3);
});

it('losing the canvas mid-way still ends in the choice', () => {
  open();
  tick(1000);
  act(() => { (h.play.mock.calls[0]![0] as Played).onLost(); });
  tick(AWAKEN_TIMES.pick);
  expect(count('.anc-offer .anc-card')).toBe(3);
});

it('the sound lands on the picture: a slam per lock, the blast on the burst, the title on the words', () => {
  const at = (clip: string): number[] => AWAKEN_SCORE.filter((s) => s.clip.endsWith(clip)).map((s) => s.at);
  const slams = at('gateslam');
  LOCKS.forEach((l, i) => expect(Math.abs(slams[i]! - (AWAKEN_TIMES.charge + l))).toBeLessThanOrEqual(150));
  expect(at('ancient-hp-explosion')).toEqual([AWAKEN_TIMES.burst]);
  expect(slams[3]).toBe(AWAKEN_TIMES.text);
  expect(CAST).toHaveLength(6);
});

it('the dark cut between two panels is drawn with a smoothed edge, never a stepped one', () => {
  const cut = FS_FX.slice(FS_FX.indexOf('k==13'));
  expect(cut.slice(0, cut.indexOf('}'))).toMatch(/fwidth\(u\.x\).*smoothstep/s);
});

it('every clip in the mix is a real file, and the ring and the eyes play the owner\'s own two', () => {
  for (const { clip } of AWAKEN_SCORE) expect(existsSync(resolve(__dirname, `../audio/${clip}.mp3`)), clip).toBe(true);
  expect(AWAKEN_SCORE.filter((s) => /ring-grind|eyes-ding/.test(s.clip)).map((s) => [s.at, s.v, s.p])).toEqual([[1580, 0.72, 0.6], [2920, 0.09, -3.2], [3074, 0.09, -8.4], [3178, 0.1, -10.4]]);
});
