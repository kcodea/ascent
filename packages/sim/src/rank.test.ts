import { describe, expect, it } from 'vitest';
import {
  DUOS_RANK_RULES, RANK_MEDALS, RANK_RULES, RANK_RULES_V1, RANK_SEASON,
  compareRank, convertV1Position, divisionTierOf, initialRankedProfile, isPromotionReady, isRankPosition, isRankedProfile, medalOf,
  parseRankResult, parseRankedProfile, placementAwardsAt, positionFromMmr, rankDivisionCount, rankLabel, rankRulesFor, rankScalar,
  rankTopDivision, rankedRunIdOf, resolveRank, settleRank,
  type RankPosition, type RankResult,
} from './rank';

/**
 * THE MMR LADDER — the rules, pinned (owner 2026-11-28, R-RANK-MMR-01).
 *
 * Owner: "every rank be equivalent to 1000 MMR … bronze would be 0 to 1000, silver would be 1000 to 2000 …
 * 4 divisions per rank so that they can cleanly happen at the 250 MMR mark … There is no padding or floor for any
 * of the ranks. So if you become diamond and you lose your next game, you may drop back down into platinum." The
 * award is the table of the medal the game STARTED in. No promotion games, no strength bonus.
 *
 * These same fixtures drive the server mirror in packages/ui/src/lobbyRatingParity.test.ts.
 */

/** Division index by label — the fixtures read like the owner's words. */
const D = (label: string): number => {
  const [medal, tier] = label.split(' ');
  const m = RANK_MEDALS.indexOf(medal as (typeof RANK_MEDALS)[number]);
  const t = { I: 0, II: 1, III: 2, IV: 3 }[tier as 'I' | 'II' | 'III' | 'IV'];
  if (m < 0 || t === undefined) throw new Error(`bad label ${label}`);
  return m * 4 + t;
};
const at = (label: string, points: number): RankPosition => ({ divisionIndex: D(label), points, demotionReady: false });

/** [before, placement, after, appliedDelta, flags, note] */
type Row = [RankPosition, number, RankPosition, number, Partial<Pick<RankResult, 'promoted' | 'demoted' | 'cappedPoints'>>, string];
export const RANK_FIXTURES: Row[] = [
  // ── the owner's per-medal 1st / 8th values ──
  [at('Bronze II', 100), 1, at('Bronze II', 200), 100, {}, 'Bronze 1st: +100'],
  [at('Bronze II', 100), 8, at('Bronze II', 40), -60, {}, 'Bronze 8th: −60'],
  [at('Silver II', 100), 1, at('Silver II', 190), 90, {}, 'Silver 1st: +90'],
  [at('Silver II', 100), 8, at('Silver II', 30), -70, {}, 'Silver 8th: −70'],
  [at('Gold II', 100), 1, at('Gold II', 180), 80, {}, 'Gold 1st: +80'],
  [at('Gold II', 100), 8, at('Gold II', 20), -80, {}, 'Gold 8th: −80'],
  [at('Platinum II', 100), 1, at('Platinum II', 170), 70, {}, 'Platinum 1st: +70'],
  [at('Platinum II', 100), 8, at('Platinum II', 10), -90, {}, 'Platinum 8th: −90'],
  [at('Diamond II', 100), 1, at('Diamond II', 160), 60, {}, 'Diamond 1st: +60'],
  [at('Diamond II', 120), 8, at('Diamond II', 20), -100, {}, 'Diamond 8th: −100'],
  [at('Ascendant II', 100), 1, at('Ascendant II', 150), 50, {}, 'Ascendant 1st: +50'],
  [at('Ascendant II', 120), 8, at('Ascendant II', 10), -110, {}, 'Ascendant 8th: −110'],
  // ── crossing a 250 line moves the division at once, both ways (no gates, no padding) ──
  [at('Gold II', 200), 1, at('Gold III', 30), 80, { promoted: true }, 'crossing 250 promotes immediately'],
  [at('Gold II', 249), 4, at('Gold III', 11), 12, { promoted: true }, 'a 4th that crosses the line promotes too'],
  [at('Gold II', 10), 5, at('Gold I', 248), -12, { demoted: true }, 'a loss below 0 into the division demotes immediately'],
  [at('Gold IV', 200), 1, at('Platinum I', 30), 80, { promoted: true }, 'a medal line is just a division line: Gold IV → Platinum I on any crossing'],
  [at('Platinum I', 30), 8, at('Gold IV', 190), -90, { demoted: true }, 'the very next loss can drop straight back (Platinum award applies: −90)'],
  [at('Diamond I', 10), 5, at('Platinum IV', 245), -15, { demoted: true }, 'owner: "if you become diamond and you lose your next game, you may drop back down into platinum"'],
  [at('Silver I', 0), 8, at('Bronze IV', 180), -70, { demoted: true }, 'Silver I at 0: the SILVER table applies (the medal the game started in)'],
  [at('Bronze IV', 240), 1, at('Silver I', 90), 100, { promoted: true }, 'the Bronze table carries a player into Silver'],
  [at('Diamond IV', 230), 1, at('Ascendant I', 40), 60, { promoted: true }, 'Diamond IV → Ascendant I'],
  [at('Ascendant I', 50), 8, at('Diamond IV', 190), -110, { demoted: true }, 'Ascendant I can drop into Diamond (Ascendant award −110)'],
  // ── the one floor, the uncapped top ──
  [at('Bronze I', 30), 8, at('Bronze I', 0), -30, { cappedPoints: 30 }, 'Bronze I floors at 0'],
  [at('Bronze I', 0), 8, at('Bronze I', 0), 0, { cappedPoints: 60 }, 'Bronze I at 0 applies nothing'],
  [at('Ascendant IV', 240), 1, at('Ascendant IV', 290), 50, {}, 'Ascendant IV is uncapped'],
  [at('Ascendant IV', 600), 8, at('Ascendant IV', 490), -110, {}, 'and an uncapped standing loses normally'],
  [at('Ascendant IV', 40), 8, at('Ascendant III', 180), -110, { demoted: true }, 'Ascendant IV drops to III below its line'],
  // ── the middle of the table ──
  [at('Gold II', 100), 2, at('Gold II', 140), 40, {}, 'Gold 2nd +40'],
  [at('Gold II', 100), 3, at('Gold II', 120), 20, {}, 'Gold 3rd +20'],
  [at('Ascendant II', 120), 4, at('Ascendant II', 123), 3, {}, 'Ascendant 4th +3 (owner 2026-12-05)'],
  [at('Ascendant II', 120), 5, at('Ascendant II', 96), -24, {}, 'Ascendant 5th −24'],
  [at('Ascendant II', 120), 6, at('Ascendant II', 64), -56, {}, 'Ascendant 6th −56'],
  [at('Ascendant II', 120), 7, at('Ascendant II', 30), -90, {}, 'Ascendant 7th −90'],
  [at('Gold II', 100), 4, at('Gold II', 112), 12, {}, 'Gold 4th +12'],
  [at('Gold II', 100), 5, at('Gold II', 88), -12, {}, 'Gold 5th −12'],
  [at('Gold II', 100), 6, at('Gold II', 68), -32, {}, 'Gold 6th −32'],
  [at('Gold II', 100), 7, at('Gold II', 44), -56, {}, 'Gold 7th −56'],
];

describe('rank — the configuration', () => {
  it('24 divisions, 250 MMR each, 1000 per medal; Bronze 0–999 … Ascendant 5000+', () => {
    expect(rankDivisionCount()).toBe(24);
    expect(rankTopDivision()).toBe(23);
    expect(RANK_RULES.divisionPoints).toBe(250);
    expect(RANK_RULES.divisionsPerMedal).toBe(4);
    expect(RANK_RULES.rulesVersion).toBe(2);
    expect(RANK_SEASON, 'the internal counter: 4 is "Season 0 - Pre Alpha" (owner 2026-12-14)').toBe(4);
    for (const [mmr, label] of [[0, 'Bronze I'], [249, 'Bronze I'], [250, 'Bronze II'], [999, 'Bronze IV'], [1000, 'Silver I'], [2000, 'Gold I'], [3000, 'Platinum I'], [4000, 'Diamond I'], [5000, 'Ascendant I'], [5750, 'Ascendant IV'], [9000, 'Ascendant IV']] as const) {
      expect(rankLabel(positionFromMmr(mmr)), `${mmr}`).toBe(label);
    }
  });

  it('the owner\'s 1st / 8th values per medal, and the curve shape between them (retune 2026-12-05, R-RANK-MMR-01 amended)', () => {
    const firstLast = RANK_RULES.placementAwardsByMedal.map((r) => [r[0], r[7]]);
    expect(firstLast).toEqual([[100, -60], [90, -70], [80, -80], [70, -90], [60, -100], [50, -110]]);
    const roundAway = (x: number): number => Math.sign(x) * Math.round(Math.abs(x));
    RANK_RULES.placementAwardsByMedal.forEach((row, m) => {
      const win = row[0]!; const loss = row[7]!;
      // 2nd / 3rd pay 0.5 / 0.25 of 1st everywhere; Ascendant's 4th to 7th are the owner's hand-set +3 / −24 / −56 / −90
      const mid = m === 5 ? [3, -24, -56, -90] : [roundAway(0.15 * win), roundAway(0.15 * loss), roundAway(0.4 * loss), roundAway(0.7 * loss)];
      expect(row).toEqual([win, roundAway(0.5 * win), roundAway(0.25 * win), ...mid, loss]);
      for (let i = 1; i < row.length; i++) expect(row[i]!, 'a better placement always pays more').toBeLessThan(row[i - 1]!);
    });
    expect(RANK_RULES.placementAwardsByMedal[5]).toEqual([50, 25, 13, 3, -24, -56, -90, -110]);
  });

  it('Duos: the solo table averaged in pairs, rounded half away from zero', () => {
    const roundAway = (x: number): number => Math.sign(x) * Math.round(Math.abs(x));
    RANK_RULES.placementAwardsByMedal.forEach((solo, m) => {
      const pairs = [0, 2, 4, 6].map((i) => roundAway((solo[i]! + solo[i + 1]!) / 2));
      expect(DUOS_RANK_RULES.placementAwardsByMedal[m], RANK_MEDALS[m]).toEqual(pairs);
    });
    expect(DUOS_RANK_RULES.placementAwardsByMedal[2]).toEqual([60, 16, -22, -68]);
    expect(DUOS_RANK_RULES.placementAwardsByMedal[5]).toEqual([38, 8, -40, -100]);
  });

  it('labels: I → II → III → IV within a medal, then the next medal', () => {
    expect(rankLabel(0)).toBe('Bronze I');
    expect(rankLabel(3)).toBe('Bronze IV');
    expect(rankLabel(4)).toBe('Silver I');
    expect(rankLabel(23)).toBe('Ascendant IV');
    expect(medalOf(11)).toBe('Gold');
    expect(divisionTierOf(11)).toBe(4);
  });

  it('the scalar IS the MMR and orders exactly like compareRank; there is never a promotion game', () => {
    for (let a = 0; a < 6200; a += 37) {
      const pa = positionFromMmr(a);
      expect(rankScalar(pa)).toBe(a);
      expect(isPromotionReady(pa)).toBe(false);
      const pb = positionFromMmr(a + 13);
      expect(compareRank(pa, pb)).toBeLessThan(0);
    }
  });

  it('the award reads the medal the game STARTED in', () => {
    expect(placementAwardsAt(at('Silver I', 0))[7]).toBe(-70);
    expect(placementAwardsAt(at('Bronze IV', 249))[7]).toBe(-60);
  });
});

describe('rank — the fixture table', () => {
  it.each(RANK_FIXTURES)('%#: %s', (before, placement, after, applied, flags, note) => {
    const out = resolveRank(before, placement);
    expect(out.after, note).toEqual(after);
    expect(out.appliedDelta, note).toBe(applied);
    expect(out.promoted, note).toBe(flags.promoted ?? false);
    expect(out.demoted, note).toBe(flags.demoted ?? false);
    expect(out.cappedPoints, note).toBe(flags.cappedPoints ?? 0);
    expect(out.wasPromotionGame || out.wasDemotionGame || out.promotionUnlocked || out.demotionUnlocked, 'no gates').toBe(false);
    expect(out.strengthBonus, 'no strength bonus').toBe(0);
  });
});

describe('rank — boundaries + properties', () => {
  it('rejects bad placements, malformed positions, and resolving the retired ladder', () => {
    expect(() => resolveRank(at('Gold I', 0), 0)).toThrow();
    expect(() => resolveRank(at('Gold I', 0), 9)).toThrow();
    expect(() => resolveRank(at('Gold I', 0), 1.5)).toThrow();
    expect(() => resolveRank({ divisionIndex: 8, points: 250 }, 1), '250 below the top is the next division').toThrow();
    expect(() => resolveRank({ divisionIndex: 24, points: 0 }, 1)).toThrow();
    expect(() => resolveRank(at('Gold I', 0), 1, RANK_RULES_V1)).toThrow();
    expect(() => resolveRank(at('Gold I', 0), 5, DUOS_RANK_RULES), 'Duos has four places').toThrow();
  });

  it('a better placement never lands lower; never more than one division moved; cappedPoints only at the floor', () => {
    for (let mmr = 0; mmr < 6200; mmr += 23) {
      const before = positionFromMmr(mmr);
      let prev: RankPosition | null = null;
      for (let p = 8; p >= 1; p--) {
        const out = resolveRank(before, p);
        if (prev) expect(compareRank(out.after, prev)).toBeGreaterThanOrEqual(out.cappedPoints > 0 || rankScalar(prev) === 0 ? 0 : 1);
        prev = out.after;
        expect(Math.abs(out.after.divisionIndex - before.divisionIndex)).toBeLessThanOrEqual(1);
        expect(out.appliedDelta).toBe(rankScalar(out.after) - mmr);
        if (out.cappedPoints > 0) expect(out.after).toEqual(positionFromMmr(0));
      }
    }
  });

  it('settleRank: revision +1, highest never decreases, season pinned, deterministic', () => {
    let profile = initialRankedProfile();
    const order = [1, 1, 8, 2, 8, 8, 1, 4, 5, 1, 1, 1, 7, 3];
    let best = 0;
    order.forEach((p, i) => {
      const { result, profile: next } = settleRank(profile, p, `r${i}`);
      expect(next.revision).toBe(profile.revision + 1);
      expect(result.rulesVersion).toBe(2);
      best = Math.max(best, rankScalar(next.position));
      expect(rankScalar(next.highest)).toBe(best);
      expect(settleRank(profile, p, `r${i}`)).toEqual({ result, profile: next });
      profile = next;
    });
  });

  it('Duos settles over four places with its own table', () => {
    const out = resolveRank(at('Gold II', 100), 1, DUOS_RANK_RULES);
    expect(out.appliedDelta).toBe(60);
    expect(resolveRank(at('Platinum I', 10), 4, DUOS_RANK_RULES).after).toEqual(at('Gold IV', 183));
  });
});

describe('rank — the v1 conversion (owner 2026-11-28: convert in place)', () => {
  it('MMR = round(v1 scalar × 10 / 3): the same fraction through the same medal', () => {
    const v1 = (medal: number, tier: number, points: number): RankPosition => ({ divisionIndex: medal * 3 + tier, points });
    expect(rankScalar(convertV1Position(v1(0, 0, 0)))).toBe(0);
    expect(rankScalar(convertV1Position(v1(2, 1, 50)))).toBe(2500);           // Gold II 50/100 → the middle of Gold
    expect(rankLabel(convertV1Position(v1(2, 1, 50)))).toBe('Gold III');
    expect(rankScalar(convertV1Position(v1(1, 0, 0)))).toBe(1000);            // Silver I 0 → Silver I 0
    expect(rankScalar(convertV1Position(v1(1, 2, 100)))).toBe(2000);          // Silver III at the old gate → Gold I 0
    expect(rankScalar(convertV1Position(v1(5, 2, 340)))).toBe(Math.round(2040 * 10 / 3)); // uncapped Ascendant III (v1 scalar 1700 + 340)
    for (let d = 0; d < 18; d++) {
      for (const p of [0, 1, 50, 99, 100]) {
        const c = convertV1Position(v1(Math.floor(d / 3), d % 3, p));
        expect(medalOf(c.divisionIndex), 'never changes medal (except an old gate at 100 on a medal\'s top division, which lands on the next medal\'s 0)').toBe(
          d % 3 === 2 && p === 100 && d < 17 ? RANK_MEDALS[Math.floor(d / 3) + 1] : RANK_MEDALS[Math.floor(d / 3)],
        );
      }
    }
  });

  it('a cached v1 profile mirror is converted on parse; a stored v1 result still parses and labels under its own rules', () => {
    const v1Profile = { seasonId: 3, rulesVersion: 1, revision: 12, position: { divisionIndex: 7, points: 0, demotionReady: true }, highest: { divisionIndex: 8, points: 100 } };
    const parsed = parseRankedProfile(v1Profile)!;
    expect(parsed.rulesVersion).toBe(2);
    expect(rankScalar(parsed.position)).toBe(Math.round(700 * 10 / 3));
    expect(parsed.position.demotionReady).toBe(false);
    expect(rankScalar(parsed.highest)).toBe(3000);
    const v1Result = { runId: 'old', seasonId: 3, rulesVersion: 1, revisionBefore: 1, revisionAfter: 2, placement: 1, before: { divisionIndex: 8, points: 100 }, after: { divisionIndex: 9, points: 10 }, baseDelta: 40, strengthBonus: 3, lobbyStrength: 60, appliedDelta: 10, cappedPoints: 0, wasPromotionGame: true, promotionKind: 'medal', requiredFinish: 1, promotionUnlocked: false, promoted: true, wasDemotionGame: false, demotionUnlocked: false, demoted: false, highestAfter: { divisionIndex: 9, points: 10 } };
    const r = parseRankResult(v1Result)!;
    expect(r.promotionKind).toBe('medal');
    expect(rankLabel(r.after, rankRulesFor(r.rulesVersion))).toBe('Platinum I');
  });
});

describe('rank — parsers + identity', () => {
  it('parseRankResult round-trips a settled result and rejects junk', () => {
    const { result } = settleRank(initialRankedProfile(), 2, 'abc');
    expect(parseRankResult(JSON.parse(JSON.stringify(result)))).toEqual(result);
    expect(parseRankResult({ ...result, after: { divisionIndex: 99, points: 0 } })).toBeNull();
    expect(parseRankResult({ ...result, after: { divisionIndex: 3, points: 250 } }), '250 below the top is out of range').toBeNull();
    expect(parseRankResult({ rating: 548, delta: 71 })).toBeNull();
    expect(parseRankResult(null)).toBeNull();
  });

  it('parseRankedProfile round-trips and rejects a malformed profile', () => {
    const p = initialRankedProfile();
    expect(parseRankedProfile(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(parseRankedProfile({ ...p, position: { divisionIndex: 3, points: 250 } })).toBeNull();
    expect(parseRankedProfile({ ...p, revision: -1 })).toBeNull();
    expect(parseRankedProfile({ ...p, position: { divisionIndex: 7, points: 0, demotionReady: true } }), 'the MMR ladder never arms a gate').toBeNull();
    expect(isRankPosition({ divisionIndex: 23, points: 4000 })).toBe(true);
    expect(isRankedProfile(p)).toBe(true);
  });

  it('rankedRunIdOf: the persisted UUID, else the pre-medal String(seed)', () => {
    expect(rankedRunIdOf({ seed: 4242 })).toBe('4242');
    expect(rankedRunIdOf({ seed: 4242, runId: 'uuid-1' })).toBe('uuid-1');
  });
});
