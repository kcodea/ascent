// @vitest-environment jsdom
/**
 * R-SPECTATE-ANCIENT-01 (owner report 2026-12-02: "hopping into spectate during an ancient selection got caught here
 * until the player picked an ancient"). A watch screen that joins while the Ancient choice is open shows that choice
 * at once, and the awakening never sits in its omen with the Shop row hidden.
 *
 * The freeze: once this page had seen an awakening, the meter ring counted as settled, so a newly mounted gate started
 * its sequence in its FIRST effect pass. Dev StrictMode then ran the gate's unmount cleanup (which cleared the omen's
 * timers) and its effects again on the same instance, whose `seqRef` still named the offer: the gate read it as
 * handled and stayed in the omen (`body.ancgate`, the Shop row at opacity 0, no choice) until the pick closed it.
 */
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { ANCIENT_IDS, createRun, enableAncients, type RunState } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';
import { AncientGate } from './AncientGate';
import { awakeningEntry, getAwakenStage, isWatchScreenRun, markRingSettled, setAwakenStage } from './ancientsFx';
import { getAncientsConfig } from './ancientsConfig';
import { panelTimeline } from './panelClock';

vi.hoisted(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
  // jsdom has no Web Animations: the gate's one-shot beats animate through this no-op.
  const anim = { cancel: () => undefined, finished: Promise.resolve(), onfinish: null };
  Element.prototype.animate = (() => anim) as unknown as Element['animate'];
  Element.prototype.getAnimations = (() => []) as unknown as Element['getAnimations'];
});

/** A run in the Shop with the awakening's choice open (offer #1), as the player's screen or a watch screen holds it. */
const offerRun = (runId?: string): RunState => {
  const r = enableAncients({ ...createRun(7, 'indy'), phase: 'recruit' } as RunState);
  return { ...r, ...(runId ? { runId } : {}), ancients: { ...r.ancients!, points: r.ancients!.cost, offer: ANCIENT_IDS.slice(0, 3), offerSeq: 1, awakenedWave: 1 } } as RunState;
};

let m: Mounted | null = null;
beforeEach(() => { vi.useFakeTimers(); setAwakenStage('idle', 0); });
afterEach(() => {
  m?.unmount(); m = null;
  vi.useRealTimers();
  document.body.className = '';
});

describe('awakeningEntry: how the awakening opens on this screen', () => {
  it('a watch screen that found the choice already open goes straight to it; everyone else waits for the ring', () => {
    expect(awakeningEntry({ watching: true, offerSeq: 1, joinedOpenSeq: 1, ringSettled: 0 })).toBe('reveal');
    expect(awakeningEntry({ watching: true, offerSeq: 2, joinedOpenSeq: 1, ringSettled: 1 })).toBe('wait'); // a later awakening it watched happen
    expect(awakeningEntry({ watching: true, offerSeq: 1, joinedOpenSeq: null, ringSettled: 1 })).toBe('full');
    expect(awakeningEntry({ watching: false, offerSeq: 1, joinedOpenSeq: 1, ringSettled: 0 })).toBe('wait');
    expect(awakeningEntry({ watching: false, offerSeq: 1, joinedOpenSeq: null, ringSettled: 1 })).toBe('full');
  });

  it('a watch screen run is the one the spectate screen builds', () => {
    expect(isWatchScreenRun({ runId: 'spectate:g-1:p1' })).toBe(true);
    expect(isWatchScreenRun({ runId: 'r-123' })).toBe(false);
    expect(isWatchScreenRun({})).toBe(false);
  });
});

describe('R-SPECTATE-ANCIENT-01: joining mid-choice', () => {
  // First in the file: the ring has never settled in this module, as on a spectator who saw no awakening yet.
  it('a spectator joining with the choice open is shown it at once, without waiting for a ring it never saw fill', () => {
    m = mount(<StrictMode><AncientGate run={offerRun('spectate:g-1:p1')} /></StrictMode>);
    expect(getAwakenStage()).toEqual({ stage: 'reveal', seq: 1 });
    expect(document.body.classList.contains('ancgate')).toBe(true);
    // Leaving the watch screen hands no beat to the next one (its first offer has the same seq).
    m.unmount(); m = null;
    expect(getAwakenStage()).toEqual({ stage: 'idle', seq: 0 });
    expect(document.body.classList.contains('ancgate')).toBe(false);
  });

  it('a gate that starts at mount (the ring already settled this session) plays through under StrictMode', () => {
    markRingSettled(1);
    const c = getAncientsConfig();
    m = mount(<StrictMode><AncientGate run={offerRun()} /></StrictMode>);
    expect(getAwakenStage().stage).toBe('omen');
    // Before the fix the omen's timers were cleared by the re-mount and nothing restarted them: stuck in the omen.
    act(() => { vi.advanceTimersByTime(c.omenMs + panelTimeline(c).revealAt + 50); });
    expect(getAwakenStage()).toEqual({ stage: 'reveal', seq: 1 });
  });

  it('the same join on a later screen (the ring settled earlier) still opens at the choice', () => {
    m = mount(<StrictMode><AncientGate run={offerRun('spectate:g-2:p1')} /></StrictMode>);
    expect(getAwakenStage()).toEqual({ stage: 'reveal', seq: 1 });
  });
});
