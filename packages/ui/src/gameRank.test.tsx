// @vitest-environment jsdom
/**
 * R-GAME-RANK-01 (owner 2026-10-17: "i want to show the rank that the game was in in this page, so it should say Plat 3
 * or w/e"). Pins where a game's rank comes from (the Career's settled `entry.rank.before`, Recent Games' telemetry
 * `rankAtStart`), that nothing is guessed (no stamp, a bare rating, Practice, Versus = no rank), the labels, and that the
 * open game prints it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { convertV1Position, rankLabel } from '@game/sim';
import { careerRunOf } from './careerData';
import { asRecentGameRow, RECENT_GAMES_FAST_SELECT, RECENT_GAMES_SELECTS } from './remoteBoards';
import { careerGameRankOf, divisionIndexOf, telemetryGameRankOf } from './gameRankData';
import { GameRank } from './gameRank';
import { mount, type Mounted } from './renderedText.mount';

HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

// Platinum III = medal 3 (Platinum) x 4 + tier 2 = 14 (four divisions per medal since 2026-11-28).
const PLAT_III = 14;

describe('where a game\'s rank comes from', () => {
  it('a stored division index only, in range', () => {
    expect(divisionIndexOf(0)).toBe(0);
    expect(divisionIndexOf(23)).toBe(23);
    expect(divisionIndexOf('14')).toBe(14);
    expect(divisionIndexOf(24)).toBeNull();
    expect(divisionIndexOf(-1)).toBeNull();
    expect(divisionIndexOf(2.5)).toBeNull();
    expect(divisionIndexOf(null)).toBeNull();
    expect(divisionIndexOf('')).toBeNull();
  });

  it('Career: the position the server settled the game FROM (entry.rank.before), never the rating', () => {
    const before = { divisionIndex: PLAT_III, points: 40, demotionReady: false };
    const detailed = careerRunOf({ id: 1, mode: 'lobby', entry: { mode: 'lobby', seed: 1, rank: { before, after: { divisionIndex: 14, points: 110 } }, ratingBefore: 3540 } });
    expect(detailed.rank).toBe(PLAT_III);
    // The light select projects `entry->rank->before` as `rank_before`.
    expect(careerRunOf({ id: 2, mode: 'lobby', rank_before: before }).rank).toBe(PLAT_III);
    // No stamp: no rank, even with a rating on the row (a rank is never guessed from a bare number).
    expect(careerRunOf({ id: 3, mode: 'lobby', entry: { mode: 'lobby', ratingAfter: 3500, ratingBefore: 3500 } }).rank).toBeNull();
  });

  it('Practice and Versus never carry a rank', () => {
    const before = { divisionIndex: PLAT_III, points: 0 };
    expect(careerGameRankOf(before, 'practice')).toBeNull();
    expect(careerGameRankOf(before, 'versus')).toBeNull();
    expect(careerGameRankOf(before, 'lobby')).toBe(PLAT_III);
    expect(careerRunOf({ id: 4, mode: 'versus', entry: { mode: 'versus', rank: { before } } }).rank).toBeNull();
  });

  it('Recent Games: the telemetry rankAtStart division (every player); a medal-only or absent stamp shows nothing', () => {
    expect(telemetryGameRankOf({ v: 2, medal: 'Platinum', divisionIndex: PLAT_III, division: 'Platinum III', points: 5 })).toBe(PLAT_III);
    expect(telemetryGameRankOf({ v: 1, medal: 'Gold' })).toBeNull();
    expect(telemetryGameRankOf(null)).toBeNull();
    expect(asRecentGameRow({ id: 9, hero_id: 'sable', rank_at_start: { v: 2, medal: 'Platinum', divisionIndex: PLAT_III, points: 5 } }).rank).toBe(PLAT_III);
    expect(asRecentGameRow({ id: 9, hero_id: 'sable' }).rank).toBeNull();
  });

  it('Recent Games: a stamp from the old 18-division ladder reads on the new ladder, like its Career row (R-GAME-RANK-02)', () => {
    // Uploads before 2026-11-28 stamped `v: 1` on the old ladder (3 divisions a medal, 100 points each). Read raw,
    // old Gold II (index 7) would show as Silver IV and old Ascendant III (17) as Diamond II.
    const oldGoldII = { v: 1, medal: 'Gold', divisionIndex: 7, division: 'Gold II', points: 50, rating: 750, seasonId: 3 };
    expect(telemetryGameRankOf(oldGoldII)).toBe(convertV1Position({ divisionIndex: 7, points: 50 }).divisionIndex);
    expect(rankLabel(telemetryGameRankOf(oldGoldII)!)).toBe('Gold III'); // 750 old = 2500 MMR, the middle of Gold
    const oldAscIII = { v: 1, medal: 'Ascendant', divisionIndex: 17, division: 'Ascendant III', points: 340, rating: 2040 };
    expect(rankLabel(telemetryGameRankOf(oldAscIII)!)).toBe('Ascendant IV');
    // A stamp with no `v` at all is old too.
    expect(rankLabel(telemetryGameRankOf({ medal: 'Gold', divisionIndex: 7, points: 50 })!)).toBe('Gold III');
    // The same game's Career row (converted in place by the migration) and its Recent Games row agree.
    const careerBefore = convertV1Position({ divisionIndex: 7, points: 50 });
    expect(careerGameRankOf(careerBefore, 'lobby')).toBe(telemetryGameRankOf(oldGoldII));
    expect(asRecentGameRow({ id: 10, hero_id: 'sable', rank_at_start: oldGoldII }).rank).toBe(careerBefore.divisionIndex);
    // An old stamp that does not fit the old ladder is unknown, never guessed.
    expect(telemetryGameRankOf({ v: 1, medal: 'Diamond', divisionIndex: 20, points: 10 })).toBeNull();
    expect(telemetryGameRankOf({ v: 1, medal: 'Gold', divisionIndex: 7, points: 140 })).toBeNull();
  });

  it('the Recent Games selects that already read `derived` also read the rank path', () => {
    expect(RECENT_GAMES_FAST_SELECT).toContain('rank_at_start:derived->rankAtStart');
    for (const sel of RECENT_GAMES_SELECTS) {
      if (sel.includes('derived->')) expect(sel).toContain('rank_at_start:derived->rankAtStart');
    }
  });
});

describe('the open game prints it', () => {
  let m: Mounted | null = null;
  afterEach(() => { m?.unmount(); m = null; });

  it('crest + "Platinum III", named for assistive tech', () => {
    m = mount(<GameRank divisionIndex={PLAT_III} />);
    const tag = m.container.querySelector('.gamerank')!;
    expect(tag.querySelector('.rankcrest')).not.toBeNull();
    expect(tag.querySelector('.gamerank-l')!.textContent).toBe('Platinum III');
    expect(tag.getAttribute('aria-label')).toBe('Played at Platinum III');
  });

  it('on the banner line of the open game', () => {
    const view = readFileSync(join(__dirname, 'partyHome/pages/gameView.tsx'), 'utf8');
    expect(view).toMatch(/rgp-line[\s\S]{0,400}\{p\.rank != null && <GameRank divisionIndex=\{p\.rank\} \/>\}/);
  });
});
