import { describe, expect, it } from 'vitest';
import { RANK_FIXTURES, fixtureById } from './fixtures';
import { announcement, barFraction, deltaText, outcomeText, placementText, pointsText, rankLabel, signedRp, standingGateText } from './rankFormat';
import { planRankSequence, sequenceDurationMs } from './rankSequence';
import { compareRankDesc, DIVISION_COUNT, isPromotionReady, medalOf, rankPositionOf, rankScalar, standingDemotionReady } from './types';

/**
 * The ONE formatting helper + the sequence planner, pinned per fixture on the MMR ladder (owner 2026-11-28:
 * 250 MMR per division, four divisions per medal, no promotion or demotion games). If any surface ever prints a
 * different label for an index, this is where it fails.
 */
describe('rank index → label (the shared mapping)', () => {
  it('walks Bronze I … Ascendant IV, I → II → III → IV within each medal', () => {
    const labels = Array.from({ length: DIVISION_COUNT }, (_, i) => rankLabel(i));
    expect(DIVISION_COUNT).toBe(24);
    expect(labels.slice(0, 5)).toEqual(['Bronze I', 'Bronze II', 'Bronze III', 'Bronze IV', 'Silver I']);
    expect(labels[9]).toBe('Gold II');
    expect(labels[15]).toBe('Platinum IV');
    expect(labels[23]).toBe('Ascendant IV');
    expect(medalOf(12)).toBe('Platinum');
    expect(medalOf(16)).toBe('Diamond');
  });
  it('clamps out-of-range indices instead of printing undefined', () => {
    expect(rankLabel(-3)).toBe('Bronze I');
    expect(rankLabel(99)).toBe('Ascendant IV');
  });
  it('there are no gates: no position is ever promotion-ready and no standing prints a gate line', () => {
    expect(isPromotionReady({ divisionIndex: 9, points: 249 })).toBe(false);
    expect(standingGateText({ divisionIndex: 9, points: 249 })).toBeNull();
    expect(standingGateText({ divisionIndex: 9, points: 0 }, true)).toBeNull();
  });
  it('MMR is 250 × division + points, and orders exactly like division-then-points', () => {
    expect(rankScalar({ divisionIndex: 9, points: 120 })).toBe(2370);
    expect(rankScalar({ divisionIndex: 23, points: 140 })).toBe(5890);
    const a = { divisionIndex: 9, points: 249 };
    const b = { divisionIndex: 10, points: 0 };
    expect(rankScalar(b) - rankScalar(a)).toBe(1);
    expect(compareRankDesc(a, b)).toBeGreaterThan(0); // b (Gold III) sorts first
    expect(compareRankDesc(b, a)).toBeLessThan(0);
  });
  it('duck-types a position off a RankedProfile or a bare position, never off garbage', () => {
    expect(rankPositionOf({ position: { divisionIndex: 5, points: 40 }, highest: { divisionIndex: 5, points: 40 } })).toEqual({ divisionIndex: 5, points: 40 });
    expect(rankPositionOf({ divisionIndex: 5, points: 40 })).toEqual({ divisionIndex: 5, points: 40 });
    expect(rankPositionOf(1234)).toBeNull();
    expect(rankPositionOf({ divisionIndex: 'x' })).toBeNull();
    expect(rankPositionOf(null)).toBeNull();
  });
  it('`standingDemotionReady` reads only a stored flag (a retired v1 field) and never derives one', () => {
    expect(standingDemotionReady({ position: { divisionIndex: 8, points: 0 }, demotionReady: false })).toBe(false);
    expect(standingDemotionReady({ position: { divisionIndex: 8, points: 0 } })).toBe(false);
    expect(standingDemotionReady(null)).toBe(false);
  });
});

describe('points, placement and delta text', () => {
  it('prints x / 250 below the top and an uncapped MMR counter at Ascendant IV', () => {
    expect(pointsText({ divisionIndex: 9, points: 152 })).toBe('152 / 250');
    expect(pointsText({ divisionIndex: 22, points: 249 })).toBe('249 / 250');
    expect(pointsText({ divisionIndex: 23, points: 400 })).toBe('400 MMR');
    expect(barFraction({ divisionIndex: 23, points: 400 })).toBe(1);
    expect(barFraction({ divisionIndex: 9, points: 125 })).toBe(0.5);
  });
  it('VICTORY for 1st, the upper-case ordinal otherwise', () => {
    expect(placementText(1)).toBe('VICTORY');
    expect(placementText(2)).toBe('2ND');
    expect(placementText(3)).toBe('3RD');
    expect(placementText(8)).toBe('8TH');
  });
  it('signs with a real minus', () => {
    expect(signedRp(16)).toBe('+16 MMR');
    expect(signedRp(-40)).toBe('−40 MMR');
    expect(signedRp(0)).toBe('0 MMR');
  });
  it('the award comes from the STARTING medal\'s table', () => {
    expect(deltaText(fixtureById('gain')!.result!)).toBe('+32 MMR');          // 3rd in Gold
    expect(deltaText(fixtureById('loss')!.result!)).toBe('−32 MMR');          // 6th in Gold
    expect(deltaText(fixtureById('promo-silver')!.result!)).toBe('+100 MMR'); // 1st in Bronze
    expect(deltaText(fixtureById('demo-medal')!.result!)).toBe('−70 MMR');    // 7th in Diamond, though it lands in Platinum
    expect(deltaText(fixtureById('ascendant')!.result!)).toBe('+50 MMR');     // 1st in Ascendant
  });
  it('prints the award at the Bronze floor: no floor flavour, the 0 / 250 readout says it', () => {
    const floor = fixtureById('floor')!.result!;
    expect(floor.after).toEqual({ divisionIndex: 0, points: 0, demotionReady: false });
    expect(floor.appliedDelta).toBe(-10);
    expect(floor.cappedPoints).toBe(50);
    expect(deltaText(floor)).toBe('−60 MMR');
    expect(deltaText(fixtureById('floor-zero')!.result!)).toBe('−42 MMR');
  });
  it('a crossing promotion is the full award (no landing cushion), and prints no outcome line: the crest transition says it', () => {
    const promo = fixtureById('promo-division')!.result!;
    expect(promo.promoted).toBe(true);
    expect(promo.wasPromotionGame).toBe(false);
    expect(promo.after).toMatchObject({ divisionIndex: 10, points: 36 });
    expect(promo.appliedDelta).toBe(56);
    expect(promo.cappedPoints).toBe(0);
    expect(deltaText(promo)).toBe('+56 MMR');
    expect(outcomeText(promo)).toBeNull();
    const medal = fixtureById('promo-medal')!.result!;
    expect(medal.after).toMatchObject({ divisionIndex: 12, points: 30 });
    expect(outcomeText(medal)).toBeNull();
  });
  it('a crossing demotion drops straight away, either a division or a medal, and prints no outcome line', () => {
    const div = fixtureById('demo-division')!.result!;
    expect(div.demoted).toBe(true);
    expect(div.wasDemotionGame).toBe(false);
    expect(div.after).toMatchObject({ divisionIndex: 8, points: 190 });
    expect(div.appliedDelta).toBe(-80);
    expect(outcomeText(div)).toBeNull();
    const medal = fixtureById('demo-medal')!.result!;
    expect(medalOf(medal.before.divisionIndex)).toBe('Diamond');
    expect(medal.after).toMatchObject({ divisionIndex: 15, points: 220 });
    expect(outcomeText(medal)).toBeNull();
  });
  it('no fixture ever carries a gate flag or a lobby-strength bonus', () => {
    for (const f of RANK_FIXTURES) {
      if (!f.result) continue;
      expect(f.result.rulesVersion, f.id).toBe(2);
      expect(f.result.promotionUnlocked || f.result.demotionUnlocked || f.result.wasPromotionGame || f.result.wasDemotionGame, f.id).toBe(false);
      expect(f.result.strengthBonus, f.id).toBe(0);
      expect(outcomeText(f.result), f.id).toBeNull();
    }
  });
  it('Ascendant IV never announces a false promotion', () => {
    const top = fixtureById('ascendant')!.result!;
    expect(top.after).toMatchObject({ divisionIndex: 23, points: 140 });
    expect(top.promoted).toBe(false);
    expect(planRankSequence(top).some((s) => s.kind === 'transition' || s.kind === 'gate')).toBe(false);
  });
  it("the live-region sentence carries placement, delta, the new rank — and SAYS a promotion/demotion (a reader can't see the crest)", () => {
    expect(announcement(3, fixtureById('gain')!.result, 'confirmed')).toBe('Finished 3rd. +32 MMR. Now Gold II, 152 / 250.');
    expect(announcement(1, fixtureById('promo-medal')!.result, 'confirmed')).toBe('Victory. +80 MMR. Now Platinum I, 30 / 250. Promoted to Platinum I.');
    expect(announcement(8, fixtureById('demo-division')!.result, 'confirmed')).toBe('Finished 8th. −80 MMR. Now Gold I, 190 / 250. Demoted to Gold I.');
    expect(announcement(7, fixtureById('demo-medal')!.result, 'confirmed')).toBe('Finished 7th. −70 MMR. Now Platinum IV, 220 / 250. Demoted to Platinum IV.');
    expect(announcement(1, fixtureById('ascendant')!.result, 'confirmed')).toBe('Victory. +50 MMR. Now Ascendant IV, 140 MMR.');
    expect(announcement(2, null, 'pending')).toBe('Finished 2nd. Updating rank.');
    expect(announcement(4, null, 'unrated')).toBe('Finished 4th. Unrated.');
  });
});

describe('the planned sequence per fixture', () => {
  const kinds = (id: string): string[] => planRankSequence(fixtureById(id)!.result!).map((s) => s.kind);
  it('a plain gain / loss: reveal → establish → one bar travel → hold', () => {
    expect(kinds('gain')).toEqual(['reveal', 'establish', 'bar', 'outcome']);
    expect(planRankSequence(fixtureById('gain')!.result!).find((s) => s.kind === 'bar')).toMatchObject({ from: 120, to: 152, divisionIndex: 9, uncapped: false });
    expect(planRankSequence(fixtureById('loss')!.result!).find((s) => s.kind === 'bar')).toMatchObject({ from: 120, to: 88, divisionIndex: 9 });
  });
  it('a crossing promotion: fill to the END of the old division → crest transition up → fill from 0 to the landed points', () => {
    const steps = planRankSequence(fixtureById('promo-division')!.result!);
    expect(steps.map((s) => s.kind)).toEqual(['reveal', 'establish', 'bar', 'transition', 'bar', 'outcome']);
    expect(steps[2]).toMatchObject({ divisionIndex: 9, from: 230, to: 250 });
    expect(steps[3]).toMatchObject({ from: 9, to: 10, direction: 'up', medal: false, ms: 900 }); // the rank-up def's length
    expect(steps[4]).toMatchObject({ divisionIndex: 10, from: 0, to: 36, uncapped: false });
    const medalSteps = planRankSequence(fixtureById('promo-medal')!.result!);
    expect(medalSteps[2]).toMatchObject({ kind: 'bar', divisionIndex: 11, from: 200, to: 250 });
    expect(medalSteps[3]).toMatchObject({ kind: 'transition', from: 11, to: 12, medal: true });
    expect(medalSteps[4]).toMatchObject({ divisionIndex: 12, from: 0, to: 30 });
  });
  it('a promotion into the uncapped Ascendant IV lands on the counter', () => {
    const steps = planRankSequence(fixtureById('promo-ascendant')!.result!);
    expect(steps[2]).toMatchObject({ kind: 'bar', divisionIndex: 22, from: 230, to: 250, uncapped: false });
    expect(steps[4]).toMatchObject({ kind: 'bar', divisionIndex: 23, from: 0, to: 30, uncapped: true });
  });
  it('a crossing demotion inside a medal: drain to 0 → crest/tier transitions down → drain from full to the landed points', () => {
    const steps = planRankSequence(fixtureById('demo-division')!.result!);
    expect(steps.map((s) => s.kind)).toEqual(['reveal', 'establish', 'bar', 'transition', 'bar', 'outcome']);
    expect(steps[2]).toMatchObject({ divisionIndex: 9, from: 20, to: 0 });
    expect(steps[3]).toMatchObject({ from: 9, to: 8, direction: 'down', medal: false, ms: 900 }); // the down-rank def's length
    expect(steps[4]).toMatchObject({ divisionIndex: 8, from: 250, to: 190 });
    expect(steps[5]).toMatchObject({ kind: 'outcome', text: null });
  });
  it('a crossing demotion across a medal line (Diamond I → Platinum IV) takes the same down transition, marked as a medal', () => {
    const steps = planRankSequence(fixtureById('demo-medal')!.result!);
    expect(steps[2]).toMatchObject({ divisionIndex: 16, from: 40, to: 0 });
    expect(steps[3]).toMatchObject({ from: 16, to: 15, direction: 'down', medal: true, ms: 900 });
    expect(steps[4]).toMatchObject({ divisionIndex: 15, from: 250, to: 220 });
  });
  it('no fixture plans a gate lock (there are no set-ups to lock on)', () => {
    for (const f of RANK_FIXTURES) if (f.result) expect(planRankSequence(f.result).some((s) => s.kind === 'gate'), f.id).toBe(false);
  });
  it('the Bronze floor is a plain drain to 0 — never a transition', () => {
    expect(kinds('floor')).toEqual(['reveal', 'establish', 'bar', 'outcome']);
    expect(planRankSequence(fixtureById('floor')!.result!).find((s) => s.kind === 'bar')).toMatchObject({ divisionIndex: 0, from: 10, to: 0 });
  });
  it('every confirmed fixture settles in roughly 2.3–3.4 s', () => {
    // The longest is a crossing: 450 + 250 + 700 + the 900 ms rank-up / down-rank beat + 700 + 400 = 3400.
    for (const f of RANK_FIXTURES) {
      if (!f.result) continue;
      const ms = sequenceDurationMs(planRankSequence(f.result));
      expect(ms, f.id).toBeGreaterThanOrEqual(2200);
      expect(ms, f.id).toBeLessThanOrEqual(3500);
    }
  });
});
