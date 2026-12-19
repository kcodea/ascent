/**
 * The post-game rank sequence as DATA (blueprint §7: Reveal → Establish → Apply → Resolve → Hold), planned
 * from a confirmed `RankResult`. Pure and node-testable; `rankTimeline.ts` turns the plan into a GSAP timeline
 * and `RankScreen.tsx` renders it. Keeping the plan separate is what lets a test assert "a demotion drains to
 * zero, transitions, then drains from full" without a DOM or a clock.
 */
import { isUncapped, POINTS_PER_DIVISION, medalOf, type RankResult } from './types';
import { outcomeText } from './rankFormat';

export type RankStep =
  /** Placement text + the pre-match crest settle in. */
  | { kind: 'reveal'; ms: number }
  /** Old label, old points and the actual awarded delta show. */
  | { kind: 'establish'; ms: number }
  /** The bar travels `from` → `to` inside one division; the counter follows. `uncapped` = counter only. */
  | { kind: 'bar'; ms: number; divisionIndex: number; from: number; to: number; uncapped: boolean }
  /** RETIRED with the gates (2026-11-28): the bar LOCKED on a promotion / demotion set-up (owner 2026-11-27), gold or red. The
   *  MMR ladder never sets one up, so this only plans for a result carrying the retired v1 flags. */
  | { kind: 'gate'; ms: number; tone: 'gold' | 'red' }
  /** Crest / tier swap between two divisions (a medal change when the medals differ). */
  | { kind: 'transition'; ms: number; from: number; to: number; direction: 'up' | 'down'; medal: boolean }
  /** The outcome line appears and the sequence holds. */
  | { kind: 'outcome'; ms: number; text: string | null };

export const RANK_BEAT_MS = {
  reveal: 450,
  establish: 250,
  bar: 1200,
  /** Each half of a two-bar sequence (promotion / demotion) — shorter so the whole thing stays ~3 s. */
  barHalf: 700,
  gate: 500,
  /** An UP transition is the owner's `rank-up` FX: 280 ms ring collapse → hit → the burst's tail (900 ms def). */
  transitionUp: 900,
  /** A DOWN transition is the owner's `down-rank` FX (2026-09-21): shockwave at 60 ms → the shard fall at the
   *  90 ms hit → its tail (900 ms def). Both demotion kinds (division and medal) take it. */
  transitionDown: 900,
  outcome: 400,
} as const;

/** Plan the beats for one confirmed result. */
export function planRankSequence(r: RankResult): RankStep[] {
  const steps: RankStep[] = [
    { kind: 'reveal', ms: RANK_BEAT_MS.reveal },
    { kind: 'establish', ms: RANK_BEAT_MS.establish },
  ];
  const text = outcomeText(r);
  const medalChange = medalOf(r.before.divisionIndex) !== medalOf(r.after.divisionIndex);
  if (r.promoted) {
    // A CROSSING PROMOTION (the MMR ladder, owner 2026-11-28: no promotion games, a 250 line crossed moves the
    // division at once): the old bar fills to the END of its division, the crest/tier transitions up, then the
    // NEW division fills from 0 to wherever the game landed. No multi-division jump exists (the largest award is
    // under one division), so one transition always covers it.
    steps.push({ kind: 'bar', ms: RANK_BEAT_MS.barHalf, divisionIndex: r.before.divisionIndex, from: r.before.points, to: POINTS_PER_DIVISION, uncapped: false });
    steps.push({ kind: 'transition', ms: RANK_BEAT_MS.transitionUp, from: r.before.divisionIndex, to: r.after.divisionIndex, direction: 'up', medal: medalChange });
    steps.push({ kind: 'bar', ms: RANK_BEAT_MS.barHalf, divisionIndex: r.after.divisionIndex, from: 0, to: r.after.points, uncapped: isUncapped(r.after.divisionIndex) });
  } else if (r.demoted) {
    // A CROSSING DEMOTION, the mirror (no demotion games either): drain the old division to 0, transition the
    // crest down, then the division below drains from FULL to the landed points.
    steps.push({ kind: 'bar', ms: RANK_BEAT_MS.barHalf, divisionIndex: r.before.divisionIndex, from: r.before.points, to: 0, uncapped: false });
    steps.push({ kind: 'transition', ms: RANK_BEAT_MS.transitionDown, from: r.before.divisionIndex, to: r.after.divisionIndex, direction: 'down', medal: medalChange });
    steps.push({ kind: 'bar', ms: RANK_BEAT_MS.barHalf, divisionIndex: r.after.divisionIndex, from: POINTS_PER_DIVISION, to: r.after.points, uncapped: false });
  } else {
    steps.push({ kind: 'bar', ms: RANK_BEAT_MS.bar, divisionIndex: r.before.divisionIndex, from: r.before.points, to: r.after.points, uncapped: isUncapped(r.after.divisionIndex) });
    // RETIRED gate lock (rules version 1 only): the MMR ladder never sets these flags, so this never plans.
    if (r.promotionUnlocked) steps.push({ kind: 'gate', ms: RANK_BEAT_MS.gate, tone: 'gold' });
    else if (r.demotionUnlocked) steps.push({ kind: 'gate', ms: RANK_BEAT_MS.gate, tone: 'red' });
  }
  steps.push({ kind: 'outcome', ms: RANK_BEAT_MS.outcome, text });
  return steps;
}

/** Total planned duration, for tests and the DEV panel's readout. */
export function sequenceDurationMs(steps: readonly RankStep[]): number {
  return steps.reduce((n, s) => n + s.ms, 0);
}
