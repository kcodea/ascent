// @vitest-environment jsdom
/**
 * THE LADDER PAGES (owner polish 2026-09-20) — jsdom renders of the ranked Leaderboard (Rankings), the Hall
 * of Champions (Leaderboard) and Recent Games over three-row fixtures from a mocked `remoteBoards`, plus the
 * pure label helpers (`leaderboardData`) and the widened `asRecentGameRow` mapper. Pins: the podium
 * medallions; YOUR row highlighted + scrolled to; the ranked table's columns (# · Player · Rating · Games —
 * NO board tiles since the 2026-09-20 re-lay) with a CAREER PAGE button per row that opens that player's
 * Career; real card tiles (7 slots) for a stored board and a labelled empty plate without one on the banner
 * pages; the VICTORY / ordinal outcome block with date, length and record; the rune emblems + names; the
 * "Partial recording" caption; ONE Watch button per row, live only with a replay; and the designed loading /
 * empty / offline states.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';
import type { BoardSnapshot } from '@game/sim';
import type { HallHistoryFacts, PlayerRow, PracticeGameRow, RecentGameRow, RunFightRecord } from './remoteBoards';

const fetchTopPlayers = vi.fn<() => Promise<PlayerRow[]>>();
const fetchLatestReplayForUser = vi.fn<(id: string) => Promise<unknown>>();
const fetchHallRecords = vi.fn<() => Promise<RunFightRecord[]>>();
const fetchHallHistory = vi.fn<(seeds: number[]) => Promise<Map<string, HallHistoryFacts>>>();
const fetchRunFinalBoards = vi.fn<(runs: unknown[]) => Promise<Map<string, BoardSnapshot>>>();
const fetchRecentGames = vi.fn<() => Promise<RecentGameRow[]>>();
const fetchReplayPayload = vi.fn<(id: number) => Promise<unknown>>();
const fetchPlayerById = vi.fn<(id: string) => Promise<PlayerRow | null>>();
const fetchPracticeGames = vi.fn<() => Promise<PracticeGameRow[]>>();
const fetchPracticeReplay = vi.fn<(id: number) => Promise<unknown>>();
const fetchRecentMatch = vi.fn<(rowId: number | null | undefined, userId: string | null | undefined) => Promise<unknown>>();
const startReplay = vi.fn();
let remote = true;

vi.mock('./remoteBoards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./remoteBoards')>()),
  remoteEnabled: () => remote,
  fetchTopPlayers: () => fetchTopPlayers(),
  fetchLatestReplayForUser: (id: string) => fetchLatestReplayForUser(id),
  fetchHallRecords: () => fetchHallRecords(),
  fetchHallHistory: (seeds: number[]) => fetchHallHistory(seeds),
  fetchRunFinalBoards: (runs: unknown[]) => fetchRunFinalBoards(runs),
  fetchRecentGames: () => fetchRecentGames(),
  fetchReplayPayload: (id: number) => fetchReplayPayload(id),
  fetchPlayerById: (id: string) => fetchPlayerById(id),
  fetchPracticeGames: () => fetchPracticeGames(),
  fetchPracticeReplay: (id: number) => fetchPracticeReplay(id),
  fetchRecentMatch: (rowId: number | null | undefined, userId: string | null | undefined) => fetchRecentMatch(rowId, userId),
}));
// An opened game waits for its board's art; no picture ever loads here, so it reads as in hand.
vi.mock('./partyHome/pages/gameWarm', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./partyHome/pages/gameWarm')>()),
  boardArtReady: () => true,
  warmBoardArt: () => Promise.resolve(),
}));
// The LOBBY STRENGTH readout is hidden behind one switch (owner 2026-09-30); a getter-backed mock lets a test
// flip it on and prove the readout still renders when the switch comes back.
const lobbyDisplay = vi.hoisted(() => ({ show: false }));
vi.mock('./lobbyStrengthDisplay', () => ({ get SHOW_LOBBY_STRENGTH() { return lobbyDisplay.show; } }));
vi.mock('./replay/replayPlayer', () => ({ startReplay: (...a: unknown[]) => startReplay(...a) }));
// The leaderboard's ONE loadout read (owner 2026-10-12: "the portrait skins should show here").
const fetchPortraitLoadouts = vi.fn<(ids: readonly string[]) => Promise<Map<string, unknown>>>();
vi.mock('./progression/progressionRemote', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./progression/progressionRemote')>()),
  fetchPortraitLoadouts: (ids: readonly string[]) => fetchPortraitLoadouts(ids),
}));

import { Rankings } from './Rankings';
import { Leaderboard } from './Leaderboard';
import { RecentGames } from './RecentGames';
import { useGame } from './store';
import { clearSocialCache } from './socialCache';
import { asRecentGameRow, RECENT_GAMES_SELECTS } from './remoteBoards';
import { medalOf, ordinalOf, outcomeOf, partialText, recordOfHistory, recordText, runLengthText } from './leaderboardData';

/* ─────────────────────────────────────────── fixtures ─────────────────────────────────────────── */

const board = (n: number, heroId = 'brackus'): BoardSnapshot => ({
  v: 1, wave: 12, heroId, resolve: 20, tier: 5, triples: 1, tribes: ['beast'], threat: 'none' as never, power: 40, seed: 7,
  minions: Array.from({ length: n }, (_, i) => ({ cardId: i % 2 ? 'stray' : 'alleycat', name: i % 2 ? 'Stray' : 'Alleycat', attack: 3 + i, health: 4 + i })) as never,
  runes: ['rune_spellslinging'],
} as BoardSnapshot);

const PLAYERS: PlayerRow[] = [
  { userId: 'u-top', author: 'Nadja', discriminator: '1001', rating: 782, gamesPlayed: 46, favoriteHero: 'brackus' },
  { userId: 'me-1', author: 'Kev', discriminator: '4821', rating: 763, gamesPlayed: 35, favoriteHero: 'sable' },
  { userId: 'u-three', author: 'Robin', discriminator: '7043', rating: 264, gamesPlayed: 2 },
];

// The `run_fight_records` view, already cut to the top rows by Wilson lower bound with at least 10 fights
// (owner 2026-09-22). Nadja's run is 31-7-1 (a lobby winner); Kev's 12-3 across two lobbies never won its own
// game (3rd); Robin's has no career row and no pool board.
const RECORDS: RunFightRecord[] = [
  { runKey: 'Nadja|brackus|7', fights: 39, wins: 31, losses: 7, draws: 1, lobbies: 4, winRate: 31 / 39, wilsonLb: 0.64, lastFightAt: '2026-09-21T10:00:00Z' },
  { runKey: 'Kev|sable|8', fights: 15, wins: 12, losses: 3, draws: 0, lobbies: 2, winRate: 0.8, wilsonLb: 0.55, lastFightAt: '2026-09-18T14:00:00Z' },
  { runKey: 'Robin|brackus|9', fights: 10, wins: 6, losses: 4, draws: 0, lobbies: 1, winRate: 0.6, wilsonLb: 0.31, lastFightAt: '2026-09-22T09:00:00Z' },
];
// The runs' own career rows, filed by full run key (Nadja's, stamped with its author) or by the legacy seed key
// (Kev's, an older row): the rank held (division index 1 = Bronze II under the ascending numerals), the run's
// OWN record, its placement and its final board (Kev's row has no board → the pool lookup).
const HISTORY = new Map<string, HallHistoryFacts>([
  ['Nadja|brackus|7', { seed: 7, author: 'Nadja', heroId: 'brackus', rank: { divisionIndex: 1, points: 40, demotionReady: false }, record: { wins: 12, losses: 3, draws: 0 }, at: '2026-09-19T14:00:00Z', placement: 1, board: { ...board(7), id: 'b1', quests: [] } as BoardSnapshot }],
  ['seed:8', { seed: 8, author: null, heroId: 'sable', rank: { divisionIndex: 1, points: 40, demotionReady: false }, record: { wins: 9, losses: 5, draws: 0 }, at: '2026-09-18T14:00:00Z', placement: 3, board: null }],
]);
const POOL_BOARDS = new Map<string, BoardSnapshot>([['Kev|sable|8', { ...board(5, 'sable'), id: 'b2' } as BoardSnapshot]]);

const game = (over: Partial<RecentGameRow>): RecentGameRow => ({
  userId: 'u-top', author: 'Nadja', heroId: 'brackus', wins: 9, placement: 1, createdAt: '2026-09-19T14:00:00Z', rowId: 91, hasReplay: true,
  board: board(7), record: { wins: 9, losses: 4, draws: 0 }, durationMs: 18 * 60_000, partial: false, firstRecordedWave: null,
  runes: ['rune_spellslinging', 'rune_happy_birthday'], wave: 15, lobbyStrength: null, ...over,
});
const GAMES: RecentGameRow[] = [
  game({ lobbyStrength: { value: 74, tier: 'Brutal', inputs: [] }, boardStrength: 72 }),
  // A PARTIAL recording (resumed from round 5), 5th place, one draw in the record.
  game({ userId: 'me-1', author: 'Kev', heroId: 'sable', rowId: 90, placement: 5, record: { wins: 4, losses: 5, draws: 1 }, partial: true, firstRecordedWave: 5, durationMs: 7 * 60_000 + 20_000, runes: [], wave: 11 }),
  // A pre-replay row: no board, no record, no length, no replay (Watch must be dead), no player id (not clickable).
  game({ userId: null, author: 'Robin', heroId: 'brackus', rowId: 12, hasReplay: false, board: null, record: null, durationMs: null, placement: 2, wins: 3, runes: [], wave: null }),
];

// Practice games (owner ask 2026-09-24): Nadja's bots game on unlimited Health (no replay, no Watch), and Kev's
// recorded-opponent game on normal Health.
const PRACTICE: PracticeGameRow[] = [
  { ...game({ rowId: 5, hasReplay: false, placement: 3, wave: 15, lobbyStrength: null }), practice: { opponents: 'bots', botDifficulty: 5, health: 'unlimited' } },
  { ...game({ userId: 'me-1', author: 'Kev', heroId: 'sable', rowId: 4, hasReplay: false, placement: 6, record: { wins: 3, losses: 6, draws: 0 }, wave: 9, runes: [] }), practice: { opponents: 'players', botDifficulty: 3, health: 'normal' } },
];

let ui: Mounted;
const scrollIntoView = vi.fn();
const flush = async (): Promise<void> => { await act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); }); };
const text = (sel: string): string[] => [...ui.container.querySelectorAll(sel)].map((n) => (n.textContent ?? '').trim());
const click = (el: Element | null): void => { act(() => { (el as HTMLElement).click(); }); };

const $ = (sel: string): HTMLElement | null => ui.container.querySelector<HTMLElement>(sel);
const $$ = (sel: string): HTMLElement[] => [...ui.container.querySelectorAll<HTMLElement>(sel)];
const empty = (): string => $('.phk-emptytitle')?.textContent ?? '';
// The drawn pages and the nav over them are lazy: load them once, so every mount paints at once.
beforeAll(async () => {
  await import('./partyHome/pages/leaderboard/PhLeaderboard');
  await import('./partyHome/pages/RecentGamesPh');
  await import('./partyHome/shell/PhPageChrome');
}, 120_000);

beforeEach(() => {
  clearSocialCache(); // the ladder lists are cached across opens (socialCache.ts); every case starts cold
  remote = true;
  fetchTopPlayers.mockReset().mockResolvedValue(PLAYERS);
  fetchPortraitLoadouts.mockReset().mockResolvedValue(new Map());
  fetchLatestReplayForUser.mockReset().mockResolvedValue({ version: 2, seed: 1, frames: [{}] });
  fetchHallRecords.mockReset().mockResolvedValue(RECORDS);
  fetchHallHistory.mockReset().mockResolvedValue(HISTORY);
  fetchRunFinalBoards.mockReset().mockResolvedValue(POOL_BOARDS);
  fetchRecentGames.mockReset().mockResolvedValue(GAMES);
  fetchReplayPayload.mockReset().mockResolvedValue({ version: 2, seed: 1, frames: [{}] });
  fetchPlayerById.mockReset().mockResolvedValue(null);
  fetchPracticeGames.mockReset().mockResolvedValue(PRACTICE);
  fetchRecentMatch.mockReset().mockResolvedValue(null);
  fetchPracticeReplay.mockReset().mockResolvedValue({ version: 2, seed: 9, frames: [{}] });
  startReplay.mockReset();
  // jsdom has no scrollIntoView — the own-row scroll must call it exactly once when the list lands.
  scrollIntoView.mockReset();
  (Element.prototype as unknown as { scrollIntoView: unknown }).scrollIntoView = scrollIntoView;
  useGame.setState({
    showRankings: false, showLeaderboard: false, showRecentGames: false, showCareer: false, careerOf: null,
    account: { userId: 'me-1', email: null, anonymous: true, discriminator: '4821' },
  });
});
afterEach(() => { ui?.unmount(); useGame.setState({ showRankings: false, showLeaderboard: false, showRecentGames: false, showCareer: false, careerOf: null }); });

/* ─────────────────────────────────────────── pure helpers ─────────────────────────────────────────── */

describe('leaderboardData — the labels the pages print', () => {
  it('outcomeOf: 1st is VICTORY (green), 2–4 an ordinal in cream, 5–8 an ordinal in red, none is a dash', () => {
    expect(outcomeOf(1)).toEqual({ label: 'VICTORY', cls: 'won' });
    expect(outcomeOf(3)).toEqual({ label: '3RD', cls: 'top4' });
    expect(outcomeOf(7)).toEqual({ label: '7TH', cls: 'lost' });
    expect(outcomeOf(null)).toEqual({ label: '—', cls: 'none' });
    expect(outcomeOf(0)).toEqual({ label: '—', cls: 'none' });
  });
  it('ordinals, run length, record and history folding', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinalOf)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
    expect(runLengthText(null)).toBe('—');
    expect(runLengthText(null, true)).toBe('35+ min');
    expect(runLengthText(20_000)).toBe('<1 min');
    expect(runLengthText(18 * 60_000 + 10_000)).toBe('18 min');
    expect(recordText({ wins: 9, losses: 4, draws: 0 })).toBe('9–4');
    expect(recordText({ wins: 4, losses: 5, draws: 1 })).toBe('4–5–1');
    expect(recordText(null)).toBe('—');
    expect(recordOfHistory('LLWLWWD')).toEqual({ wins: 3, losses: 3, draws: 1 });
    expect(recordOfHistory(undefined)).toBeNull();
  });
  it('medal tiers + the partial caption', () => {
    expect([1, 2, 3, 4].map(medalOf)).toEqual(['gold', 'silver', 'bronze', 'plain']);
    expect(partialText(5)).toBe('Partial recording · from round 5');
    expect(partialText(null)).toBe('Partial recording');
  });
});

describe('asRecentGameRow — the widened light-list mapper', () => {
  const base = { id: 7, user_id: 'u1', author: 'kev', hero_id: 'brackus', wins: 5, placement: 1, created_at: '2026-08-19T00:00:00Z', replay_v2_version: 2 };
  it('reads the banner facts off the JSON-path columns (text scalars included) and keeps the board only when it has minions', () => {
    const row = asRecentGameRow({ ...base, final_board: board(3), record: { wins: 9, losses: 4, draws: 0 }, first_t: '1000', last_t: '61000', partial: 'true', first_wave: '5', picked_runes: ['rune_warding'], final_wave: '15' });
    expect(row.board?.minions).toHaveLength(3);
    expect(row.record).toEqual({ wins: 9, losses: 4, draws: 0 });
    expect(row.durationMs).toBe(60_000);
    expect(row.partial).toBe(true);
    expect(row.firstRecordedWave).toBe(5);
    expect(row.runes).toEqual(['rune_warding']);
    expect(row.wave).toBe(15);
    expect(asRecentGameRow({ ...base, final_board: { ...board(0) } }).board).toBeNull();
    // R-MATCH-LENGTH-01: the replay's ACTIVE time is the length; an older row's span shows up to 35 min, "35+" past it.
    expect(asRecentGameRow({ ...base, first_t: '0', last_t: String(246 * 60_000), final_wave: '16', active_ms: '1860000' }).durationMs).toBe(1_860_000);
    const longLegacy = asRecentGameRow({ ...base, first_t: '0', last_t: String(246 * 60_000), final_wave: '16' });
    expect(longLegacy.durationMs).toBeNull();
    expect(runLengthText(longLegacy.durationMs, longLegacy.lengthOverCap)).toBe('35+ min');
    expect(asRecentGameRow({ ...base, first_t: '0', last_t: String(31 * 60_000), final_wave: '16' }).durationMs).toBe(31 * 60_000);
    expect(asRecentGameRow({ ...base, first_t: '0', last_t: String(31 * 60_000), final_wave: '16' }).lengthOverCap).toBe(false);
    // The lobby-strength stamp (`replay->v2->result->lobbyStrength`, a JSON object): parsed when present, null otherwise.
    expect(asRecentGameRow({ ...base, lobby_strength: { value: 74, tier: 'Brutal', inputs: [] } }).lobbyStrength).toEqual({ value: 74, tier: 'Brutal', inputs: [] });
    expect(asRecentGameRow({ ...base, lobby_strength: null }).lobbyStrength).toBeNull();
    // The board-strength stamp (`replay->v2->result->>boardStrength`, text): a number when present, else null.
    expect(asRecentGameRow({ ...base, board_strength: '72' }).boardStrength).toBe(72);
    expect(asRecentGameRow({ ...base }).boardStrength).toBeNull();
    expect(row.lobbyStrength).toBeNull();
    expect(RECENT_GAMES_SELECTS[0]).toContain('lobby_strength:replay->v2->result->lobbyStrength');
  });
  it('falls back to the board’s own runes when picked_runes is absent, and to nulls on a sparse row', () => {
    expect(asRecentGameRow({ ...base, final_board: board(2) }).runes).toEqual(['rune_spellslinging']);
    const sparse = asRecentGameRow({ hero_id: 'yazzus' });
    expect(sparse).toMatchObject({ board: null, record: null, durationMs: null, partial: false, firstRecordedWave: null, runes: [], wave: null, hasReplay: false });
  });
  it('the select ladder is richest-first and ends at the plain column list', () => {
    expect(RECENT_GAMES_SELECTS[0]).toContain('frames->-1->>tMs');
    expect(RECENT_GAMES_SELECTS[RECENT_GAMES_SELECTS.length - 1]).toBe('id, user_id, author, hero_id, wins, placement, created_at');
    expect(RECENT_GAMES_SELECTS.every((s) => s.startsWith('id, user_id, author, hero_id, wins, placement, created_at'))).toBe(true);
  });
});

/* ─────────────────────────────────────────── Rankings (the Leaderboard) ─────────────────────────────────────────── */

describe('Leaderboard — the Solo board', () => {
  const rankAt = (divisionIndex: number, points = 10) => ({ seasonId: 3, rulesVersion: 2, revision: 2, position: { divisionIndex, points, demotionReady: false }, highest: { divisionIndex, points, demotionReady: false } });
  const show = async (): Promise<void> => { useGame.setState({ showRankings: true }); ui = mount(<Rankings />); await flush(); };
  /** The podium is drawn 2nd, 1st, 3rd; these read it in place order. */
  const pods = (): HTMLElement[] => [1, 2, 3].map((n) => $(`.phl-pod.p${n}`)!);
  const arts = (): string[] => pods().map((n) => n.querySelector('.phl-podart')?.getAttribute('src') ?? '');
  const FOURTH: PlayerRow = { userId: 'u-four', author: 'Mika', rating: 120, gamesPlayed: 3 };

  it('the top three stand as a podium with their MMR and games; the rest are rows', async () => {
    fetchTopPlayers.mockResolvedValue([...PLAYERS, FOURTH]);
    await show();
    expect(pods().map((n) => n.querySelector('.phl-podname')?.textContent)).toEqual(['Nadja', 'Kev', 'Robin']);
    expect(pods().map((n) => [...n.querySelectorAll('.phl-num b')].map((b) => b.textContent))).toEqual([['782', '46'], ['763', '35'], ['264', '2']]);
    expect(text('.phl-row:not(.phl-head) .phl-name')).toEqual(['Mika']);
    expect(text('.phl-row .phl-place')).toEqual(['4']);
  });

  it('highlights YOUR place (by user id, not name) and scrolls it into view once', async () => {
    await show();
    expect($$('.me').map((n) => n.querySelector('.phl-podname')?.textContent)).toEqual(['Kev']);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('a press opens THAT player’s Career, and hands the medal rank over when the row carries one', async () => {
    fetchTopPlayers.mockResolvedValue([{ ...PLAYERS[0]!, rating: 46, rank: rankAt(0, 46) }, PLAYERS[1]!, PLAYERS[2]!]);
    await show();
    const real = useGame.getState().openCareer;
    const openCareer = vi.fn(real);
    act(() => { useGame.setState({ openCareer }); });
    try {
      click(pods()[0]!.querySelector('button'));
      expect(openCareer).toHaveBeenCalledTimes(1);
      expect(openCareer).toHaveBeenLastCalledWith(expect.objectContaining({ userId: 'u-top', author: 'Nadja', rating: 46, gamesPlayed: 46, favoriteHero: 'brackus', rank: rankAt(0, 46) }));
      // A rankless row (pre-migration) hands nothing extra over.
      click(pods()[2]!.querySelector('button'));
      expect(useGame.getState().careerOf?.userId).toBe('u-three');
      expect('rank' in (openCareer.mock.calls[1]![0] as object)).toBe(false);
      expect(startReplay).not.toHaveBeenCalled();
    } finally {
      act(() => { useGame.setState({ openCareer: real }); });
    }
  });

  it('ranked players stand ahead of rankless ones, by medal; a rankless one reads Unranked', async () => {
    fetchTopPlayers.mockResolvedValue([PLAYERS[0]!, { ...PLAYERS[1]!, rank: rankAt(9) }, { ...PLAYERS[2]!, rank: rankAt(21) }]);
    await show();
    expect(pods().map((n) => n.querySelector('.phl-podname')?.textContent)).toEqual(['Robin', 'Kev', 'Nadja']);
    expect(pods()[2]!.querySelector('.phl-podrank')?.textContent).toBe('Unranked');
    expect($$('.phl-pod .rankcrest')).toHaveLength(2);
    expect($$('.rankcrest .pframe-box')).toHaveLength(0); // the medal stands alone (owner 2026-11-19: "Drop the ring")
  });

  it('a portrait is the player’s equipped skin for that hero, read once for the shown players, through the opponent switch', async () => {
    fetchPortraitLoadouts.mockResolvedValue(new Map([['u-top', { heroSkinByHeroId: { brackus: 'skin_brackus_2' } }]]));
    useGame.setState({ showOpponentSkins: true });
    await show();
    expect(fetchPortraitLoadouts).toHaveBeenCalledTimes(1);
    expect(fetchPortraitLoadouts.mock.calls[0]![0]).toEqual(['u-top', 'me-1', 'u-three']);
    expect(arts()[0]).toContain('skin_brackus_2');
    expect(arts()[1]).not.toContain('skin_');
    ui.unmount();
    // "Show opponent skins" off: someone else's place shows the hero's own art.
    clearSocialCache();
    useGame.setState({ showOpponentSkins: false });
    await show();
    expect(arts()[0]).not.toBe('');
    expect(arts()[0]).not.toContain('skin_');
    useGame.setState({ showOpponentSkins: true });
  });

  it('loading, then the board; with no backend it says so', async () => {
    let resolve!: (r: PlayerRow[]) => void;
    fetchTopPlayers.mockReturnValue(new Promise<PlayerRow[]>((r) => { resolve = r; }));
    await show();
    expect(empty()).toBe('Loading the ladder');
    await act(async () => { resolve(PLAYERS); });
    await flush();
    expect($$('.phl-pod')).toHaveLength(3);
    ui.unmount();
    clearSocialCache();
    remote = false;
    await show();
    expect(empty()).toBe('Leaderboard unavailable');
    expect($('.phl-podium')).toBeNull();
  });
});

/* ─────────────────────────────────────────── Hall of Champions ─────────────────────────────────────────── */

describe('Leaderboard — the Hall of Champions banners', () => {
  beforeEach(async () => {
    useGame.setState({ showLeaderboard: true });
    ui = mount(<Leaderboard />);
    await flush();
  });

  it('one banner per view row (top 10, at least 10 fights): medallion · hero frame + author + hero · final team + runes · the record block', () => {
    const rows = [...ui.container.querySelectorAll('.lb-row')];
    expect(rows).toHaveLength(3);
    expect(fetchHallRecords).toHaveBeenCalledTimes(1);
    expect(fetchHallHistory).toHaveBeenCalledWith([7, 8, 9]);
    // The pool lookup only for the runs whose career row carried no board (Kev) or had none (Robin).
    expect(fetchRunFinalBoards).toHaveBeenCalledWith([{ key: 'Kev|sable|8', author: 'Kev', heroId: 'sable', seed: 8 }, { key: 'Robin|brackus|9', author: 'Robin', heroId: 'brackus', seed: 9 }]);
    expect([...ui.container.querySelectorAll('.lb-medal')].map((m) => m.className)).toEqual(['lb-medal gold', 'lb-medal silver', 'lb-medal bronze']);
    expect(rows[0]!.querySelector('.lb-heroframe .hero .f img.heroimg') ?? rows[0]!.querySelector('.lb-heroframe .hero .f svg')).not.toBeNull();
    expect(text('.lb-row-name')).toEqual(['Nadja', 'Kev', 'Robin']);
    expect(text('.lb-row-herosub')).toEqual(['Brackus', 'Sable', 'Brackus']);
    // The left is the player and the hero only (owner 2026-09-22): no pips.
    expect(ui.container.querySelectorAll('.lb-row-record, .lbpip, .runtrophy')).toHaveLength(0);
    expect(rows[0]!.querySelectorAll('.lb-tile .card')).toHaveLength(7);   // from the career row
    expect(rows[1]!.querySelectorAll('.lb-tile .card')).toHaveLength(5);   // from the pool
    expect(rows[1]!.querySelectorAll('.lb-tile.empty')).toHaveLength(2);
    expect(rows[2]!.querySelector('.lb-team-none')?.textContent).toBe('No warband stored for this run');
    // The record across EVERYTHING stands where a verdict would: W–L–D, then the win rate and the lobbies.
    expect(text('.lb-verdict')).toEqual(['31–7–1', '12–3', '6–4']);
    expect(text('.lb-hallrate')).toEqual(['79% win rate · 4 lobbies', '80% win rate · 2 lobbies', '60% win rate · 1 lobby']);
    // The runes read exactly as a Recent Games row shows them.
    expect(rows[0]!.querySelectorAll('.lb-runes .lb-rune, .lb-runes > *').length).toBeGreaterThan(0);
    expect(rows[2]!.querySelector('.lb-runes-none')?.textContent).toBe('No runes taken');
  });

  it('the right side: the run\'s own game, the date of its last fight, and the rank the player held', () => {
    const rows = [...ui.container.querySelectorAll('.lb-row')];
    expect(rows[0]!.querySelector('.lb-hallrecord')?.textContent).toBe('31–7–1');
    // Its OWN game ("12–3", from the career row); Robin's run has no career row, so no own-game line.
    expect(text('.lb-hallown')).toEqual(['Own game 12–3', 'Own game 9–5']);
    expect(rows[0]!.querySelector('.lb-when')?.textContent).toBe('Last fight Sep 21, 2026');
    expect(rows[1]!.querySelector('.lb-when')?.textContent).toBe('Last fight Sep 18, 2026');
    // Division index 1 = Bronze II under the ascending numerals (2026-09-22). Robin's row has no career row,
    // hence no rank line — and a run that never won its own lobby (Kev, 3rd) is a candidate all the same.
    expect(rows[0]!.querySelector('.lb-hallrank')?.textContent).toBe('Bronze II');
    expect(rows[1]!.querySelector('.lb-hallrank')?.textContent).toBe('Bronze II');
    expect(rows[2]!.querySelector('.lb-hallrank')).toBeNull();
  });

  it('Win rate (the Wilson order the view returns) is the default sort (owner 2026-09-22); Most recent re-orders by the last fight', () => {
    const btns = ui.container.querySelectorAll('.lb-seg-btn');
    expect(btns[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(btns[1]!.textContent).toBe('Win rate');
    expect(text('.lb-row-name')).toEqual(['Nadja', 'Kev', 'Robin']);
    click(btns[0]!);
    expect(btns[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(text('.lb-row-name')).toEqual(['Robin', 'Nadja', 'Kev']); // Robin fought most recently (the 22nd)
    expect(ui.container.querySelector('.lbsub')?.textContent).toBe('The 10 warbands with the best record against everyone');
  });

  it('an empty view (pre-migration, or nobody at 10 fights yet) shows the designed empty state', async () => {
    ui.unmount();
    clearSocialCache(); // a cached Hall would (by design) stay up over an empty answer
    fetchHallRecords.mockResolvedValue([]);
    useGame.setState({ showLeaderboard: true });
    ui = mount(<Leaderboard />);
    await flush();
    expect(ui.container.querySelector('.lb-state')?.textContent).toBe('No records yet. A warband enters the Hall after 10 fights.');
    expect(fetchHallHistory).toHaveBeenCalledWith([]);
  });
});

/* ─────────────────────────────────────────── Recent Games ─────────────────────────────────────────── */

describe('RecentGames', () => {
  const show = async (): Promise<void> => { useGame.setState({ showRecentGames: true }); ui = mount(<RecentGames />); await flush(); };
  const pick = async (i: number): Promise<void> => { click($$('.rgp-item')[i]!); await flush(); };
  const tab = async (name: string): Promise<void> => { click($$('.phk-pagetabs .phk-tab').find((t) => t.textContent === name)!); await flush(); };
  const names = (): string[] => text('.rgp-item .phk-rowtitle');
  const facts = (): Record<string, string> => Object.fromEntries($$('.rgp-facts .phk-stat').map((n) => [n.querySelector('.phk-statlbl')!.textContent!, n.querySelector('.phk-statval')!.textContent!]));
  const btn = (kind: RegExp): HTMLButtonElement | undefined => ($$('.rgp-bannerbtns .phk-btn') as HTMLButtonElement[]).find((b) => kind.test(b.textContent ?? ''));
  const record = (): string => ($('.rgp-record')?.textContent ?? '').replace(/\D+/g, ' ').trim();

  it('one row per game, and the newest open in full: who, record, facts, the board as real cards, the runes', async () => {
    await show();
    expect(names()).toEqual(['Nadja', 'Kev', 'Robin']);
    expect($$('.rgp-detail')).toHaveLength(1); // only the open game mounts its board
    expect($('.rgp-name')?.textContent).toBe('Nadja');
    expect(record()).toBe('9 4');
    expect(facts()).toMatchObject({ Length: '18 min', Rounds: '15' });
    expect(facts()).not.toHaveProperty('Lobby'); // SHOW_LOBBY_STRENGTH is off (owner 2026-09-30)
    expect($$('.rgp-board .card')).toHaveLength(7);
    expect(text('.rgp-runes .lb-rune-name').slice(0, 2)).toEqual(['Spellslinging', 'Happy Birthday']);
    await pick(1);
    expect(record()).toBe('4 5 1');
    expect(facts()).toMatchObject({ Length: '7 min', Rounds: '11' });
    expect($('.rgp-runes .lb-runes-none')?.textContent).toBe('No runes taken');
    expect($('.rgp-partial')?.textContent).toBe('Partial recording · from round 5');
    await pick(2);
    expect($('.rgp-partial')).toBeNull();
    expect($('.rgp-detail')!.textContent).toContain('No board recorded for this game');
    expect($$('.rgp-board .card')).toHaveLength(0);
  });

  it('a ranked game loads its lobby on demand (the player’s career row); another player’s seat is their name, never "You" (R-LOBBY-PICKER-VIEWER-01)', async () => {
    const seats = Array.from({ length: 8 }, (_, j) => ({ id: `s${j}`, name: j === 0 ? 'Nadja' : `P${j}`, heroId: 'brackus', ...(j === 0 ? { self: true } : {}), placement: j + 1, health: 0, armor: 0, board: { round: 9, tier: 4, minions: board(3).minions, runes: [] } }));
    fetchRecentMatch.mockResolvedValue({ v: 1, endRound: 12, placement: 1, eliminated: false, seats });
    await show();
    expect(fetchRecentMatch).toHaveBeenCalledWith(91, 'u-top');
    expect($$('.rgp-lobby .lp-tile')).toHaveLength(8);
    expect(text('.rgp-lobby .lp-chip-name')).not.toContain('You');
    expect($('.lp-showing-v')?.textContent).toBe("Nadja's final board");
  });

  it('with SHOW_LOBBY_STRENGTH on, the Lobby % returns, only on a game that carries the stamp', async () => {
    lobbyDisplay.show = true;
    try {
      await show();
      expect(facts().Lobby).toBe('74%');
      await pick(1);
      expect(facts()).not.toHaveProperty('Lobby');
    } finally { lobbyDisplay.show = false; }
  });

  it('Replay works only where a replay is stored; a press fetches THAT game’s recording and starts the viewer', async () => {
    await show();
    await pick(2);
    expect(btn(/replay/i)!.disabled).toBe(true);
    await pick(0);
    expect(btn(/replay/i)!.disabled).toBe(false);
    click(btn(/replay/i)!);
    await flush();
    expect(fetchReplayPayload).toHaveBeenCalledWith(91);
    expect(startReplay).toHaveBeenCalledTimes(1);
    expect(useGame.getState().showCareer).toBe(false);
  });

  it('Career opens that player with the medal rank their profile carries; a game from before accounts has no button', async () => {
    const rank = { seasonId: 3, rulesVersion: 2, revision: 2, position: { divisionIndex: 0, points: 46, demotionReady: false }, highest: { divisionIndex: 0, points: 46, demotionReady: false } };
    fetchPlayerById.mockResolvedValue({ userId: 'u-top', author: 'Nadja', rating: 46, gamesPlayed: 46, favoriteHero: 'brackus', rank });
    await show();
    await pick(2);
    expect(btn(/^Career/)).toBeUndefined();
    await pick(0);
    click(btn(/^Career/)!);
    await flush();
    expect(fetchPlayerById).toHaveBeenCalledWith('u-top');
    expect(useGame.getState().showCareer).toBe(true);
    expect(useGame.getState().careerOf).toMatchObject({ userId: 'u-top', rating: 46, rank });
  });

  it('a portrait wears the skin recorded with the game; "Show opponent cosmetics" off strips other players’, never your own', async () => {
    const skinned = (over: Partial<RecentGameRow>, heroId: string, skin: string): RecentGameRow => game({ ...over, heroId, board: { ...board(5, heroId), cosmetics: { heroSkinByHeroId: { [heroId]: skin } } } as BoardSnapshot });
    fetchRecentGames.mockResolvedValue([skinned({}, 'brackus', 'skin_brackus_2'), skinned({ userId: 'me-1', author: 'Kev', rowId: 90 }, 'albus', 'skin_albus_1')]);
    const arts = (): string[] => $$('.rgp-itemart').map((n) => n.getAttribute('src') ?? '');
    useGame.setState({ showOpponentSkins: true });
    await show();
    expect(arts()[0]).toContain('skin_brackus_2');
    expect(arts()[1]).toContain('skin_albus_1');
    act(() => { useGame.getState().setShowOpponentSkins(false); });
    await flush();
    expect(arts()[0]).not.toContain('skin_');
    expect(arts()[1]).toContain('skin_albus_1');
    useGame.setState({ showOpponentSkins: true });
  });

  describe('the Practice tab (owner ask 2026-09-24)', () => {
    it('opens on Ranked; switching tabs keeps each list, each feed read once', async () => {
      await show();
      expect(text('.phk-pagetabs .phk-tab')).toEqual(['Ranked', 'Practice', 'Duos']);
      expect($('.phk-pagetabs .phk-tab.on')?.textContent).toBe('Ranked');
      await tab('Practice');
      expect(names()).toEqual(['Nadja', 'Kev']);
      await tab('Ranked');
      expect(names()).toEqual(['Nadja', 'Kev', 'Robin']);
      await tab('Practice');
      expect(names()).toEqual(['Nadja', 'Kev']);
      expect(fetchRecentGames).toHaveBeenCalledTimes(1);
      expect(fetchPracticeGames).toHaveBeenCalledTimes(1);
    });

    it('shows the practice options as facts; Replay only on a game that carries one, read from the practice table', async () => {
      fetchPracticeGames.mockResolvedValue([{ ...PRACTICE[0]!, hasReplay: true }, PRACTICE[1]!]);
      await show();
      await tab('Practice');
      expect(facts()).toMatchObject({ Length: '18 min', Rounds: '15', Opponents: 'Bots Lv 5', Health: 'Unlimited' });
      click(btn(/replay/i)!);
      await flush();
      expect(fetchPracticeReplay).toHaveBeenCalledWith(5);
      expect(fetchReplayPayload).not.toHaveBeenCalled();
      expect(startReplay).toHaveBeenCalledTimes(1);
      await pick(1);
      expect(facts()).toMatchObject({ Rounds: '9', Opponents: 'Players', Health: 'Normal' });
      expect(btn(/replay/i)).toBeUndefined();
    });

    it('its Career button opens the player’s Career without focusing a run (practice is not in their match history)', async () => {
      await show();
      await tab('Practice');
      click(btn(/^Career/)!);
      await flush();
      expect(useGame.getState().careerOf?.userId).toBe('u-top');
      expect(useGame.getState().careerOf?.focus).toBeUndefined();
    });
  });
});
