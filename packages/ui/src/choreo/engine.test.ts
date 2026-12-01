import { afterEach, describe, expect, it, vi } from 'vitest';
import gsap from 'gsap';
import type { CombatEvent } from '@game/core';
import type { Moment } from './compile';
import { sfx } from '../sfx';
import { SCORE_DEFAULTS } from './score';
import { runAttackExchangeCues, runRiseReturn } from './engine';
import { RALLY_PROC_STRIDE_MS } from './channels/rallyFired';
import * as impact from './channels/impact';

// Node env (no jsdom) — use a stubbed attacker Element (see lunge.test.ts). `defender` is null here, so the
// impact channel skips getBoundingClientRect; the attacker stub only needs the fields playLunge reads.
const fakeEl = (): Element => ({
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 80, height: 100 }),
  classList: { contains: () => false },
  querySelector: () => null,
  getAttribute: () => null, // the impact reads the attacker's `data-card` (milestone-hit per-card rows)
}) as unknown as Element;

const attackMoment = (swing: number): Moment => ({
  start: 0, end: 1,
  primary: { type: 'attack', attacker: 'a', defender: 'b', swing } as CombatEvent,
  stepGroups: [[0]], kind: 'attackExchange',
});
const nonAttackMoment: Moment = { start: 0, end: 1, primary: { type: 'dmg', target: 'b', amount: 1, remainingHp: 1 }, stepGroups: [[0]], kind: 'damage' };

afterEach(() => vi.restoreAllMocks());

describe('runAttackExchangeCues', () => {
  it('a non-attack moment is a no-op: no timeline, advance never called', () => {
    const advance = vi.fn();
    const tl = runAttackExchangeCues(nonAttackMoment, fakeEl(), null, 10, 0, { combatSpeed: 1, advance });
    expect(tl).toBeNull();
    expect(advance).not.toHaveBeenCalled();
  });

  it('an attack moment, seeked to completion: fires the hit sound and advance exactly once', () => {
    const hit = vi.spyOn(sfx, 'hit').mockImplementation(() => {});
    const advance = vi.fn();
    const tl = runAttackExchangeCues(attackMoment(5), fakeEl(), null, 10, 0, { combatSpeed: 1, advance });
    expect(tl).not.toBeNull();
    tl!.progress(1);
    expect(hit).toHaveBeenCalledTimes(1);
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('applies the impact cue offset to the contact fire position (fire-once preserved)', () => {
    const sc = SCORE_DEFAULTS.attackExchange.find((c) => c.ch === 'impact')!;
    const prev = sc.offset; sc.offset = 40; // mutate the in-memory default for this test
    try {
      const hit = vi.spyOn(sfx, 'hit').mockImplementation(() => {});
      const advance = vi.fn();
      const tl = runAttackExchangeCues(attackMoment(5), fakeEl(), null, 10, 0, { combatSpeed: 1, advance });
      tl!.progress(1);
      // A positive offset defers the smack via gsap.delayedCall (a global-timeline tween), so seeking the
      // returned lunge timeline advances `advance` (fired AT contact) but not the delayed impact — flush the
      // global timeline to fire the pending smack, then assert the fire-once contract holds for both.
      gsap.globalTimeline.progress(1);
      expect(hit).toHaveBeenCalledTimes(1);
      expect(advance).toHaveBeenCalledTimes(1);
    } finally { sc.offset = prev; }
  });

  // Distance scaling is only LIVE between the clamps: at the shipped `targetSpeed` 400 with
  // `minStrikeDur` 0.16 / `maxStrikeDur` 0.35, that window is travel ~64px to ~140px. Outside it a strike is
  // clamped to a fixed duration BY DESIGN, so this asserts the property where it actually operates (the old
  // 200 vs 3000 both sat past the ceiling once the owner's slower speed shipped, and compared two clamps).
  it('scales the timeline duration with attack distance, inside the clamp window', () => {
    vi.spyOn(sfx, 'hit').mockImplementation(() => {});
    const near = runAttackExchangeCues(attackMoment(5), fakeEl(), null, 0, 80, { combatSpeed: 1, advance: vi.fn() });
    const far = runAttackExchangeCues(attackMoment(5), fakeEl(), null, 0, 130, { combatSpeed: 1, advance: vi.fn() });
    expect(far!.duration()).toBeGreaterThan(near!.duration());
  });

  it('clamps both ends: travel past the ceiling shares one duration, and so does travel below the floor', () => {
    vi.spyOn(sfx, 'hit').mockImplementation(() => {});
    const run = (d: number) => runAttackExchangeCues(attackMoment(5), fakeEl(), null, 0, d, { combatSpeed: 1, advance: vi.fn() })!.duration();
    expect(run(600)).toBeCloseTo(run(3000), 5); // both at maxStrikeDur
    expect(run(5)).toBeCloseTo(run(40), 5);     // both at minStrikeDur
  });
});

/** R-HIT-CLATTER-01: the hit effects read the damage the swing landed, not its Flurry swing index. */
describe('runAttackExchangeCues: hit effects follow the damage', () => {
  const landed = (hitDamage: number | undefined): { power: number; damage: number | undefined } => {
    const spy = vi.spyOn(impact, 'playContactImpact').mockImplementation(() => {});
    const tl = runAttackExchangeCues(attackMoment(1), fakeEl(), fakeEl(), 10, 0, { combatSpeed: 1, advance: () => {}, hitDamage });
    tl!.progress(1);
    const call = spy.mock.calls[0]!;
    return { power: call[3], damage: call[15] };
  };
  it('passes damage, not the Flurry swing index', () => {
    expect(landed(5000)).toEqual({ power: 1.7, damage: 5000 });
  });
  it('a blocked or unknown hit plays at the smallest size', () => {
    expect(landed(0)).toEqual({ power: 0.45, damage: 0 });
    expect(landed(undefined)).toEqual({ power: 0.45, damage: 0 });
  });
});

describe('runRiseReturn', () => {
  it('pulls the risen attacker home, firing onLanded exactly once at the tween end', () => {
    const el = fakeEl();
    const onLanded = vi.fn();
    const tl = runRiseReturn(el, 1, onLanded);
    expect(onLanded).not.toHaveBeenCalled();
    tl.progress(1);
    expect(onLanded).toHaveBeenCalledTimes(1);
  });
});

/**
 * THE WIND-UP MAKES ROOM FOR EXTRA PROCS (owner call 2026-08-05).
 *
 * The Rally hold was sized for ONE pulse. Once the medallion pulses per proc, a gilded Echohorn's second
 * pulse→sparkle pair needs another `RALLY_PROC_STRIDE_MS` — without it the pair spills past contact and reads
 * as detached from the swing that caused it. Measured off the timeline's own duration rather than by
 * inspecting a private constant, so it pins the OUTCOME.
 */
describe('runAttackExchangeCues — the Rally hold scales with the proc count', () => {
  const withProcs = (rallyProcs?: number): number => {
    const tl = runAttackExchangeCues(attackMoment(0), fakeEl(), null, 10, 0, {
      combatSpeed: 1, advance: vi.fn(), onRallyPulse: () => {}, rallyProcs,
    });
    return tl!.duration();
  };

  it('one proc holds exactly as long as it always did', () => {
    expect(withProcs(1)).toBeCloseTo(withProcs(undefined), 5);   // absent = the single-proc hold
  });

  /** An absorbed forced Echo (not parked) gets the parked swing's post-Echo stillness folded into the hold. */
  it('windupSettleMs lengthens the hold by exactly that much, on top of the procs', () => {
    const settled = runAttackExchangeCues(attackMoment(0), fakeEl(), null, 10, 0, {
      combatSpeed: 1, advance: vi.fn(), onRallyPulse: () => {}, rallyProcs: 1, windupSettleMs: 260,
    })!.duration();
    expect(settled - withProcs(1)).toBeCloseTo(0.26, 3);
  });

  it('two procs hold one stride longer', () => {
    expect(withProcs(2) - withProcs(1)).toBeCloseTo(RALLY_PROC_STRIDE_MS / 1000, 3);
  });

  it('three procs hold two strides longer — it scales, not just a special case for gilded', () => {
    expect(withProcs(3) - withProcs(1)).toBeCloseTo((2 * RALLY_PROC_STRIDE_MS) / 1000, 3);
  });

  /** A swing with no Rally at all must be untouched: 0 procs is "no Rally", not "negative hold". */
  it('never shortens the hold below the single-proc case', () => {
    expect(withProcs(0)).toBeCloseTo(withProcs(1), 5);
  });

  /**
   * UNCAPPED, by owner decision (2026-08-06: *"i want the full wind-up stretch, no matter how long it
   * takes"*), and this is the case that makes that a real choice rather than a formality.
   *
   * PR #897 rewrote Echohorn's proc loop from `mul(self)` to `(1 + echoExtras) * mul(self)`, so Sylus the
   * Reaper now multiplies it: a gilded Echohorn beside two gilded Sylus procs TEN times. Every proc is its
   * own pulse, so the swing holds for roughly three extra seconds. That is the intended behaviour — the
   * alternative (capping the pulses) was offered and declined — so it is pinned here rather than left to be
   * rediscovered as a hang.
   */
  it('scales linearly all the way up — ten procs holds nine strides longer, uncapped', () => {
    expect(withProcs(10) - withProcs(1)).toBeCloseTo((9 * RALLY_PROC_STRIDE_MS) / 1000, 3);
  });
});
