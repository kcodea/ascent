// @vitest-environment jsdom
/**
 * DUOS MATCH HISTORY (owner 2026-10-29, R-DUOS-HISTORY-01): Recent Games' DUOS tab over a mocked read. Pins: the tab
 * reads only when picked, and only YOUR games (by your user id); each list row is your team's placement ("2nd" banded as
 * a good finish of 4, a loss of 2), your team name (or the mode), your hero with your teammate, the rank it was played at
 * and the points it moved; the detail card shows your board AND your teammate's, the lobby grouped by team with every
 * team's place and fate, and picking a player shows their board alone until "Back to yours". Plus the pure record parser,
 * builder, fit and view helpers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { ALL_CARDS } from '@game/content';
import { HEROES, buildDuosHistory, duosBoardOfSide, duosBoardOfSnapshot, fitDuosHistory, parseDuosHistory, type DuosHistoryRecord } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';
import { countTribes } from '../gamesSummary';
import { rankLabel } from '../rank/types';
import { playedAtText } from '../leaderboardData';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });
const fetchMyDuosGames = vi.fn<(id: string | null | undefined) => Promise<unknown>>();
const fetchRecentDuosGames = vi.fn<() => Promise<unknown>>();
vi.mock('./duosHistoryData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./duosHistoryData')>()),
  fetchMyDuosGames: (id: string | null | undefined) => fetchMyDuosGames(id),
  fetchRecentDuosGames: () => fetchRecentDuosGames(),
}));
vi.mock('../remoteBoards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../remoteBoards')>()),
  remoteEnabled: () => true,
  fetchRecentGames: async () => [],
  fetchPracticeGames: async () => [],
}));

import { RecentGames } from '../RecentGames';
import { useGame } from '../store';
import { clearSocialCache } from '../socialCache';
import { asDuosGameRow, duosBand, duosGameView, duosHeroIds, duosRowText, duosSummaryOf, teamPlaceText, type DuosGameRow } from './duosHistoryData';

const ME = 'me-1';
const MATE = 'mate-2';
const MINIONS = ALL_CARDS.filter((c) => !c.token).slice(0, 7).map((c) => c.id);
const H = HEROES.slice(0, 8).map((h) => h.id);
const board = (n: number, round: number) => ({ round, tier: 3, minions: MINIONS.slice(0, n).map((cardId, i) => ({ cardId, attack: i + 1, health: i + 2 })) });

const ranked: DuosHistoryRecord = buildDuosHistory({
  mode: 'ranked_duos', endRound: 9, startedAt: '2026-10-29T10:00:00Z', endedAt: '2026-10-29T10:21:00Z',
  teams: [
    { team: 'a', kind: 'live', name: 'CITRUS', placement: 2, outRound: 9, members: [
      { seat: 'p1', userId: ME, name: 'Kev', heroId: H[0]!, board: board(5, 9) },
      { seat: 'p2', userId: MATE, name: 'Lemon', heroId: H[1]!, board: board(3, 9) },
    ] },
    { team: 'b', kind: 'duo', name: 'Goats', placement: 1, members: [{ seat: 'b0', name: 'Ann', heroId: H[2]!, board: board(7, 9) }, { seat: 'b1', name: 'Bob', heroId: H[3]!, board: board(6, 9) }] },
    { team: 'c', kind: 'pair', placement: 3, outRound: 7, members: [{ seat: 'c0', name: 'Cy', heroId: H[4]!, board: board(2, 7) }, { seat: 'c1', name: 'Di', heroId: H[5]!, board: null }] },
    { team: 'd', kind: 'generated', placement: 4, outRound: 5, members: [{ seat: 'd0', name: 'Ed', heroId: H[6]!, board: board(1, 5) }, { seat: 'd1', name: 'Flo', heroId: H[7]!, board: board(0, 5) }] },
  ],
});
const versus: DuosHistoryRecord = buildDuosHistory({
  mode: 'versus_duos', endRound: 6, startedAt: '2026-10-28T09:00:00Z', endedAt: '2026-10-28T09:12:00Z',
  teams: [
    { team: 'b', kind: 'live', placement: 1, members: [{ seat: 'p3', userId: 'x3', name: 'Gus', heroId: H[2]!, board: board(4, 6) }, { seat: 'p4', userId: 'x4', name: 'Hal', heroId: H[3]!, board: board(4, 6) }] },
    { team: 'a', kind: 'live', placement: 2, outRound: 6, members: [{ seat: 'p1', userId: ME, name: 'Kev', heroId: H[0]!, board: board(2, 6) }, { seat: 'p2', userId: 'x2', name: 'Ivy', heroId: H[1]!, board: board(1, 6) }] },
  ],
});
const ROWS: DuosGameRow[] = [
  asDuosGameRow({ match_id: 'm-ranked', mode: 'ranked_duos', started_at: '2026-10-29T10:00:00Z', completed_at: '2026-10-29T10:21:00Z', end_round: 9,
    rank: { divisionBefore: 4, pointsBefore: 50, divisionAfter: 4, pointsAfter: 61, delta: 11, promoted: false, demoted: false }, record: ranked })!,
  asDuosGameRow({ match_id: 'm-versus', mode: 'versus_duos', started_at: '2026-10-28T09:00:00Z', completed_at: '2026-10-28T09:12:00Z', end_round: 6, rank: null, record: versus })!,
];

/** Someone else's Ranked Duos game (the public feed): the live team came 2nd to a recorded duo. */
const others: DuosHistoryRecord = buildDuosHistory({
  mode: 'ranked_duos', endRound: 11, startedAt: '2026-12-03T20:00:00Z', endedAt: '2026-12-03T20:30:00Z',
  teams: [
    { team: 'b', kind: 'duo', name: 'Goats', placement: 1, members: [{ seat: 'b0', name: 'Ann', heroId: H[2]!, board: board(7, 11) }, { seat: 'b1', name: 'Bob', heroId: H[3]!, board: board(6, 11) }] },
    { team: 'a', kind: 'live', placement: 2, outRound: 11, members: [
      { seat: 'p1', userId: 'lime', name: 'IonLime', heroId: H[4]!, board: board(5, 11) },
      { seat: 'p2', userId: 'sam', name: 'iamsam', heroId: H[5]!, board: board(4, 11) },
    ] },
    { team: 'c', kind: 'pair', placement: 3, outRound: 8, members: [{ seat: 'c0', name: 'Cy', heroId: H[6]!, board: board(2, 8) }, { seat: 'c1', name: 'Di', heroId: H[7]!, board: board(1, 8) }] },
  ],
});
const PUBLIC: DuosGameRow[] = [
  asDuosGameRow({ match_id: 'm-others', mode: 'ranked_duos', started_at: '2026-12-03T20:00:00Z', completed_at: '2026-12-03T20:30:00Z', end_round: 11,
    rank: { divisionBefore: 6, pointsBefore: 10, divisionAfter: 6, pointsAfter: 21, delta: 11, promoted: false, demoted: false }, record: others })!,
  ROWS[0]!, // a game of yours is in the public feed too: it still reads as yours
];

let ui: Mounted;
const flush = async (): Promise<void> => { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); };
const text = (sel: string): string[] => [...ui.container.querySelectorAll(sel)].map((n) => (n.textContent ?? '').trim());
const click = (el: Element | null): void => { act(() => { (el as HTMLElement).click(); }); };

beforeEach(() => {
  clearSocialCache();
  fetchMyDuosGames.mockReset().mockResolvedValue(ROWS);
  // The public read is not on this backend (the SQL is not applied): the tab falls back to your own games.
  fetchRecentDuosGames.mockReset().mockResolvedValue(null);
  (Element.prototype as unknown as { scrollIntoView: unknown }).scrollIntoView = () => {};
  useGame.setState({ showRecentGames: false, account: { userId: ME, email: null, anonymous: true, discriminator: '4821' } });
});
afterEach(() => { ui?.unmount(); useGame.setState({ showRecentGames: false }); });

describe('the stored record (pure)', () => {
  it('parses back what it builds, and drops what it cannot read', () => {
    expect(parseDuosHistory(JSON.parse(JSON.stringify(ranked)))).toEqual(ranked);
    expect(parseDuosHistory({ v: 2, teams: [] })).toBeNull();
    expect(parseDuosHistory({ v: 1, teams: [{ nope: 1 }] })).toBeNull();
    // Table order: by team placement.
    expect(ranked.teams.map((t) => t.team)).toEqual(['b', 'a', 'c', 'd']);
  });

  it('compacts a side and a snapshot to the card-render fields', () => {
    const side = { board: [{ cardId: 'abc', attack: 3, health: 4, uid: 'u1', buffs: [{ a: 1 }], golden: true, keywords: ['taunt'] }], state: { tier: 4 }, config: {} };
    expect(duosBoardOfSide(side, 6, ['r1'])).toEqual({ round: 6, tier: 4, minions: [{ cardId: 'abc', attack: 3, health: 4, golden: true, keywords: ['taunt'] }], runes: ['r1'] });
    expect(duosBoardOfSnapshot({ minions: [{ cardId: 'x', attack: 1, health: 1, text: 'long' }], tier: 2, runes: ['q'] }, 3)).toEqual({ round: 3, tier: 2, minions: [{ cardId: 'x', attack: 1, health: 1 }], runes: ['q'] });
    expect(duosBoardOfSide(null, 1)).toBeNull();
  });

  it('fits an oversized record by emptying recorded boards first, never the live players\'', () => {
    const fit = fitDuosHistory(ranked, JSON.stringify(ranked).length - 50);
    expect(fit.teams.find((t) => t.team === 'a')!.members.every((m) => (m.board?.minions.length ?? 0) > 0)).toBe(true);
    expect(fit.teams.some((t) => t.kind !== 'live' && t.members.some((m) => m.board && m.board.minions.length === 0))).toBe(true);
  });

  it('a game you were not in features its live team (the one whose rating moved), never a recorded winner', () => {
    const v = duosGameView(others, ME);
    expect([v.spectator, v.me?.name, v.mate?.name, v.place]).toEqual([true, 'IonLime', 'iamsam', 2]);
    expect(duosRowText(PUBLIC[0]!, v)).toEqual({ title: 'IonLime and iamsam', sub: `${HEROES[4]!.name} and ${HEROES[5]!.name}` });
    expect(duosHeroIds(PUBLIC[0]!, ME)).toEqual([H[4], H[5]]);
    // No live team at all: the winners.
    const recorded = { ...others, teams: others.teams.map((t) => ({ ...t, kind: 'duo' as const })) };
    expect(duosGameView(recorded, ME).me?.name).toBe('Ann');
    expect(duosGameView(ranked, ME).spectator).toBe(false);
  });

  it('the Duos summary bar: average team place, Top 2, wins, most played hero and top tribe, the marks oldest first', () => {
    const s = duosSummaryOf(ROWS, ME);
    expect([s.games, s.avgPlace, s.top, s.topLabel, s.wins, s.scale, s.cut]).toEqual([2, 2, 0.5, 'Top 2', 0, 4, 2]);
    // Kev played H[0] in both games; his teammates' heroes count once each.
    expect(s.hero).toEqual({ id: H[0], n: 2 });
    // The top tribe counts both teammates' boards (neutral cards skipped).
    const tribed = ALL_CARDS.find((c) => !c.token && c.tribe && c.tribe !== 'neutral')!;
    const tally = new Map<string, number>();
    countTribes([{ cardId: tribed.id }, { cardId: tribed.id }, { cardId: 'no-such-card' }], tally);
    expect([...tally]).toEqual([[tribed.tribe, 2]]);
    const withTribe = asDuosGameRow({ match_id: 't', mode: 'ranked_duos', record: { ...ranked, teams: ranked.teams.map((t) => (t.team !== 'a' ? t : {
      ...t, members: t.members.map((m) => ({ ...m, board: { round: 9, tier: 3, minions: [{ cardId: tribed.id, attack: 1, health: 1 }] } })),
    })) } })!;
    expect(duosSummaryOf([withTribe], ME).tribe).toEqual({ id: tribed.tribe, n: 2 });
    // Oldest first: the Versus Duos game (2nd of 2, the loss), then the Ranked Duos one (2nd of 4, a good finish).
    expect(s.marks).toEqual([{ place: 2, band: 'lost' }, { place: 2, band: 'top4' }]);
    // The public feed reads each game from its featured team: IonLime and iamsam's 2nd of 3 is the loss half.
    const pub = duosSummaryOf(PUBLIC, ME);
    expect([pub.games, pub.wins, pub.top]).toEqual([2, 0, 0.5]);
    expect(pub.marks.map((m) => m.band)).toEqual(['top4', 'lost']);
    // A win counts; an unplaced game is in the count but not the averages; no games is all blanks.
    const won = asDuosGameRow({ match_id: 'w', mode: 'ranked_duos', record: { ...ranked, teams: ranked.teams.map((t) => ({ ...t, placement: t.team === 'a' ? 1 : t.team === 'b' ? 2 : t.placement })) } })!;
    const open = asDuosGameRow({ match_id: 'o', mode: 'ranked_duos', record: { ...ranked, teams: ranked.teams.map((t) => (t.team === 'a' ? { ...t, placement: undefined } : t)) } })!;
    const mixed = duosSummaryOf([won, open], ME);
    expect([mixed.games, mixed.avgPlace, mixed.top, mixed.wins, mixed.marks]).toEqual([2, 1, 1, 1, [{ place: 1, band: 'won' }]]);
    const none = duosSummaryOf([], ME);
    expect([none.games, none.avgPlace, none.top, none.hero, none.marks]).toEqual([0, null, null, null, []]);
  });

  it('finds you and your teammate; bands a team placement by the table size', () => {
    const v = duosGameView(ranked, ME);
    expect([v.me?.name, v.mate?.name, v.place, v.teamCount]).toEqual(['Kev', 'Lemon', 2, 4]);
    expect(teamPlaceText(2, 4)).toBe('2nd of 4 teams');
    expect([duosBand(1, 4), duosBand(2, 4), duosBand(3, 4), duosBand(2, 2), duosBand(null, 2)]).toEqual(['won', 'top4', 'lost', 'lost', 'none']);
  });
});

describe('Recent Games — the DUOS tab', () => {
  beforeEach(async () => {
    useGame.setState({ showRecentGames: true });
    ui = mount(<RecentGames />);
    await flush();
  });
  const tabs = (): HTMLButtonElement[] => [...ui.container.querySelectorAll<HTMLButtonElement>('[role="tab"]')];

  it('reads only when picked; with no public feed on the backend, quietly your own games (no Everyone / Mine switch)', async () => {
    expect(fetchMyDuosGames).not.toHaveBeenCalled();
    expect(fetchRecentDuosGames).not.toHaveBeenCalled();
    click(tabs()[2]!);
    await flush();
    expect(fetchRecentDuosGames).toHaveBeenCalled();
    expect(fetchMyDuosGames).toHaveBeenCalledWith(ME);
    expect(ui.container.querySelector('.lbempty')).toBeNull(); // never an error
    expect(ui.container.querySelector('.rg-duos-scope')).toBeNull();
    expect(ui.container.querySelector('.lbsub')?.textContent).toBe('Your last 50 Duos games');
    expect(text('.gs-item .gs-place')).toEqual(['2nd', '2nd']);
    // 2nd of 4 is a good finish (green), 2nd of 2 the loss (red).
    expect([...ui.container.querySelectorAll('.gs-item')].map((n) => n.className.match(/gc-(\w+)/)![1])).toEqual(['top4', 'lost']);
    expect(text('.gs-item .gs-title')).toEqual(['CITRUS', 'You and Ivy']);
    expect(text('.gs-item .gs-sub')[0]).toBe('You and Lemon');
    expect(text('.gs-item .gs-delta')).toEqual(['+11']);
    expect(ui.container.querySelectorAll('.gs-item .gamerank')).toHaveLength(1);
    // The hero filter lists the heroes you and your teammates played.
    expect(ui.container.querySelector('.rg-filters')).not.toBeNull();
  });

  it('the detail card: both boards, the lobby by team, and a picked player\'s board alone', async () => {
    click(tabs()[2]!);
    await flush();
    const card = (): Element => ui.container.querySelector('.gs-detail .dh-card')!;
    // THE SAME DETAIL AS THE PARTY HOME (round 3): the team line (medallion, "Name · Hero"), Place and Rank as the first
    // pills, one "Team" row, and each board its own seat card with a medallion.
    expect(card().querySelector('.lb-row-record')).toBeNull();
    expect(text('.gs-detail .gc-sub .rgp-matename')).toEqual(['You', 'Lemon']);
    expect(text('.gs-detail .gc-sub .rgp-matehero')).toEqual([HEROES[0]!.name, HEROES[1]!.name]);
    expect(card().querySelectorAll('.gc-sub img.rgp-medal')).toHaveLength(2);
    expect(card().querySelector('.lp-showing-v')?.textContent).toBe('Team');
    expect(card().querySelector('.dh-boards.dh-seats')).not.toBeNull();
    expect(card().querySelectorAll('.dh-seats .dh-board-l img.rgp-medal')).toHaveLength(2);
    expect(card().classList.contains('ph-tokens')).toBe(true);
    expect(text('.gs-detail .dh-board-who')).toEqual(['You', 'Lemon']);
    expect(card().querySelectorAll('.dh-board')[0]!.querySelectorAll('.cv2-tile:not(.empty)')).toHaveLength(5);
    expect(card().querySelectorAll('.dh-board')[1]!.querySelectorAll('.cv2-tile:not(.empty)')).toHaveLength(3);
    expect(text('.gs-detail .dh-team-head .lp-chip-place')).toEqual(['1st', '2nd', '3rd', '4th']);
    expect(text('.gs-detail .dh-team-head .lp-tile-out')).toEqual(['Winner', 'Out on Round 9', 'Out on Round 7', 'Out on Round 5']);
    expect(text('.gs-detail .dh-team-name')).toEqual(['Goats', 'CITRUS (your team)', 'Cy and Di', 'Ed and Flo']);
    // THE STATS ROW ABOVE THE BOARDS, in the Ranked page's order where they overlap (R-DUOS-GAME-TEAM-BOARDS-01).
    expect(text('.gs-detail .lb-fact-l')).toEqual(['Place', 'Rank', 'Played', 'Length', 'Rounds', 'Mode', 'Points']);
    expect(text('.gs-detail .lb-fact-v')).toEqual(['2nd of 4', rankLabel(4), playedAtText(ROWS[0]!.completedAt), '21 min', '9', 'Ranked Duos', '+11']);
    const stats = card().querySelector('.dh-stats')!;
    expect(stats.compareDocumentPosition(card().querySelector('.dh-boards')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card().querySelector('.gc-meta .lb-facts')).toBeNull();
    // Pick Ann (team Goats): BOTH of Goats' boards, their card lit, then Back to yours.
    const ann = [...card().querySelectorAll('.dh-tile')].find((b) => b.textContent?.includes('Ann'))!;
    click(ann);
    expect(text('.gs-detail .dh-board-who')).toEqual(['Ann', 'Bob']);
    expect(card().querySelector('.lp-showing-l')?.textContent).toBe('Showing');
    expect(card().querySelector('.lp-showing-v')?.textContent).toBe('Goats, winner');
    expect(text('.gs-detail .dh-team.on .dh-team-name')).toEqual(['Goats']);
    expect(text('.gs-detail .lb-fact-v')).toEqual(['1st of 4', playedAtText(ROWS[0]!.completedAt), '21 min', '9', 'Ranked Duos']);
    click(card().querySelector('.lp-back'));
    expect(text('.gs-detail .dh-board-who')).toEqual(['You', 'Lemon']);
    expect(text('.gs-detail .dh-team.on .dh-team-name')).toEqual(['CITRUS (your team)']);
    // The Versus Duos game: 2 teams, no rank, no points.
    click(ui.container.querySelectorAll('.gs-item')[1]!);
    expect(text('.gs-detail .lb-fact-v')).toEqual(['2nd of 2', playedAtText(ROWS[1]!.completedAt), '12 min', '6', 'Versus Duos']);
    expect(text('.gs-detail .dh-board-who')).toEqual(['You', 'Ivy']);
  });

  it('no games yet: a designed empty state', async () => {
    fetchMyDuosGames.mockResolvedValue([]);
    click(tabs()[2]!);
    await flush();
    expect(ui.container.querySelector('.lbempty')?.textContent).toContain('No Duos games yet');
  });
});

describe('Recent Games — the DUOS tab, everyone\'s Ranked Duos games (R-DUOS-RECENT-FEED-01)', () => {
  const tabs = (): HTMLButtonElement[] => [...ui.container.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const scopeBtn = (label: string): HTMLButtonElement => [...ui.container.querySelectorAll<HTMLButtonElement>('.rg-duos-scope button')].find((b) => b.textContent === label)!;
  beforeEach(async () => {
    fetchRecentDuosGames.mockResolvedValue(PUBLIC);
    useGame.setState({ showRecentGames: true });
    ui = mount(<RecentGames />);
    await flush();
    click(tabs()[2]!);
    await flush();
  });

  it('lists other players\' games, each from its live team\'s side', () => {
    expect(fetchMyDuosGames).not.toHaveBeenCalled(); // the public feed answered: no personal read
    expect(ui.container.querySelector('.lbsub')?.textContent).toBe('The last 200 Ranked Duos games across every player');
    // The Ranked tab's summary bar, on the Duos table's scale.
    expect(text('.rg-summary .rg-sum-stat .rg-sum-l')).toEqual(['Games', 'Avg placement', 'Top 2', 'Wins']);
    expect(text('.rg-summary .rg-sum-stat .rg-sum-v')).toEqual(['2', '2.0', '50%', '0']);
    expect(text('.rg-summary .rg-ax')).toEqual(['1st', '2nd', '4th']);
    expect(ui.container.querySelectorAll('.rg-summary .rg-pt')).toHaveLength(2);
    expect(ui.container.querySelector('.rg-filterbar .rg-duos-scope + .rg-filters')).not.toBeNull(); // the switch beside the hero filter
    expect(text('.gs-item .gs-title')).toEqual(['IonLime and iamsam', 'CITRUS']);
    expect(text('.gs-item .gs-place')).toEqual(['2nd', '2nd']);
    expect(text('.gs-item .gs-delta')).toEqual(['+11', '+11']);
    // BOTH HEROES (owner 2026-12-03): each row's portrait and the card's hero show the two teammates' heroes, first player first.
    const alts = (sel: string): string[] => [...ui.container.querySelectorAll(`${sel} .dh-pairframes .heroimg`)].map((i) => i.getAttribute('alt') ?? '');
    expect(alts('.gs-item:first-child')).toEqual([HEROES[4]!.name, HEROES[5]!.name]);
    expect(alts('.gs-detail .gc-hero')).toEqual([HEROES[4]!.name, HEROES[5]!.name]);
    // The detail card names their players where it would say "You".
    expect(text('.gs-detail .dh-board-who')).toEqual(['IonLime', 'iamsam']);
    expect(ui.container.querySelector('.gs-detail .lp-showing-v')?.textContent).toBe('Team');
    expect(text('.gs-detail .gc-sub .rgp-matename')).toEqual(['IonLime', 'iamsam']);
    expect(text('.gs-detail .dh-team-name').join('|')).not.toContain('your team');
    expect(text('.gs-detail .dh-tile .lp-chip-name')).not.toContain('You');
    // Your own game in the feed still reads as yours.
    click(ui.container.querySelectorAll('.gs-item')[1]!);
    expect(text('.gs-detail .dh-board-who')).toEqual(['You', 'Lemon']);
  });

  it('Mine brings back your own Duos games, Versus Duos included; Everyone goes back', async () => {
    expect(scopeBtn('Everyone').getAttribute('aria-pressed')).toBe('true');
    click(scopeBtn('Mine'));
    await flush();
    expect(fetchMyDuosGames).toHaveBeenCalledWith(ME);
    expect(scopeBtn('Mine').getAttribute('aria-pressed')).toBe('true');
    expect(ui.container.querySelector('.lbsub')?.textContent).toBe('Your last 50 Duos games');
    expect(text('.gs-item .gs-title')).toEqual(['CITRUS', 'You and Ivy']);
    click(scopeBtn('Everyone'));
    await flush();
    expect(text('.gs-item .gs-title')).toEqual(['IonLime and iamsam', 'CITRUS']);
  });

  it('an empty public feed says so', async () => {
    ui.unmount();
    clearSocialCache();
    fetchRecentDuosGames.mockResolvedValue([]);
    useGame.setState({ showRecentGames: false });
    useGame.setState({ showRecentGames: true });
    ui = mount(<RecentGames />);
    await flush();
    click(tabs()[2]!);
    await flush();
    expect(ui.container.querySelector('.lbempty')?.textContent).toContain('No Ranked Duos games yet');
  });
});
