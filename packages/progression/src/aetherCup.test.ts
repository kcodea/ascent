import { describe, expect, it } from 'vitest';
import { DEFAULT_AETHER_CUP, bandLabel, bandOfRank, competitionRanks, cupPointsFor, cupWeekAt, parseCupStandings } from './aetherCup';

describe('the Aether Cup rules (R-CUP-01..05)', () => {
  it('1st is 3, 2nd to 4th is 1, 5th to 8th is 0; Duos read the team placement', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((p) => cupPointsFor('solo', p))).toEqual([3, 1, 1, 1, 0, 0, 0, 0]);
    expect([1, 2, 3, 4].map((p) => cupPointsFor('duos', p))).toEqual([3, 1, 1, 1]);
    expect(cupPointsFor('solo', 9)).toBe(0);
    expect(cupPointsFor('duos', 5)).toBe(0);
  });

  it('ties tie up (standard competition ranking)', () => {
    expect(competitionRanks([5, 3, 3, 1])).toEqual([1, 2, 2, 4]);
    expect(competitionRanks([0, 0, 0])).toEqual([1, 1, 1]);
    expect(competitionRanks([1, 9, 9, 4])).toEqual([4, 1, 1, 3]);
  });

  it('bands: the top band always holds someone, no band is skipped, and everyone who played is in a band', () => {
    expect(bandOfRank(1, 1)?.id).toBe('top1');
    expect(bandOfRank(2, 2)?.id, 'no empty band (R-CUP-BANDS-CASCADE-01): rank 2 is always Top 10%').toBe('top10');
    expect(bandOfRank(2, 7)?.id).toBe('top10');
    expect(bandOfRank(5, 7)?.id).toBe('all');
    expect(bandOfRank(2, 20)?.id).toBe('top10');
    expect(bandOfRank(3, 20)?.id).toBe('top25');
    expect(bandOfRank(10, 20)?.id).toBe('top50');
    expect(bandOfRank(11, 20)?.id).toBe('all');
    expect(DEFAULT_AETHER_CUP.bands.map(bandLabel)).toEqual(['Top 1%', 'Top 10%', 'Top 25%', 'Top 50%', 'Every player']);
  });

  it('the week: Tuesday 10:00 Eastern to Monday 23:59, then a gap', () => {
    const GENERAL = { ...DEFAULT_AETHER_CUP, opensAt: undefined };
    const w = cupWeekAt(Date.UTC(2026, 11, 2, 12), GENERAL);
    expect(w.weekId).toBe('2026-12-01');
    expect(new Date(w.startsAt).toISOString()).toBe('2026-12-01T15:00:00.000Z');
    expect(new Date(w.endsAt).toISOString()).toBe('2026-12-08T05:00:00.000Z');
    expect(new Date(w.nextStartsAt).toISOString()).toBe('2026-12-08T15:00:00.000Z');
    expect(w.live).toBe(true);
    expect(cupWeekAt(Date.UTC(2026, 11, 8, 8), GENERAL).live).toBe(false);
    // Summer: Eastern is UTC-4.
    expect(new Date(cupWeekAt(Date.UTC(2026, 6, 15), GENERAL).startsAt).toISOString()).toBe('2026-07-14T14:00:00.000Z');
  });

  it('THE LAUNCH (R-CUP-07): nothing is live before Thu 2026-12-03 10:00 Eastern; the first week is Thursday to Monday', () => {
    const pre = cupWeekAt(Date.UTC(2026, 11, 3, 14, 59));
    expect(pre.live).toBe(false);
    expect(pre.weekId).toBe('2026-12-03');
    expect(new Date(pre.nextStartsAt).toISOString()).toBe('2026-12-03T15:00:00.000Z');
    expect(cupWeekAt(Date.UTC(2026, 10, 20)).live).toBe(false);
    const first = cupWeekAt(Date.UTC(2026, 11, 3, 15, 0));
    expect(first.live).toBe(true);
    expect(first.weekId).toBe('2026-12-03');
    expect(new Date(first.startsAt).toISOString()).toBe('2026-12-03T15:00:00.000Z');
    expect(new Date(first.endsAt).toISOString()).toBe('2026-12-08T05:00:00.000Z');
    expect(new Date(first.nextStartsAt).toISOString()).toBe('2026-12-08T15:00:00.000Z');
    const second = cupWeekAt(Date.UTC(2026, 11, 9, 12));
    expect([second.weekId, second.live]).toEqual(['2026-12-08', true]);
    expect(cupWeekAt(Date.UTC(2026, 11, 8, 8)).weekId).toBe('2026-12-03');
  });

  it('parses the standings answer and refuses a malformed one', () => {
    const ok = parseCupStandings({
      week: { weekId: '2026-12-01', startsAt: '2026-12-01T15:00:00Z', endsAt: '2026-12-08T05:00:00Z', nextStartsAt: '2026-12-08T15:00:00Z', live: true },
      settled: false, players: 2,
      bands: [{ id: 'top1', topPercent: 1, aether: 1000, cutoff: 1 }, { id: 'all', topPercent: 100, aether: 50, cutoff: 2 }],
      rows: [{ rank: 1, userId: 'u1', author: 'A', points: 6, games: 2, bandId: 'top1' }, { rank: 'x' }],
      me: { rank: 2, points: 1, games: 1, bandId: 'all' },
      lastWeek: null,
    });
    expect(ok?.rows).toHaveLength(1);
    expect(ok?.me).toEqual({ rank: 2, points: 1, games: 1, bandId: 'all' });
    expect(ok?.week.live).toBe(true);
    expect(parseCupStandings(null)).toBeNull();
    expect(parseCupStandings({ week: {}, players: 1 })).toBeNull();
  });
});
