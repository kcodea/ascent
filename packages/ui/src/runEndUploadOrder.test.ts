// @vitest-environment jsdom
/**
 * THE RUN-END UPLOAD ORDER (review fix 2026-09-22, the fight-ledger branch).
 *
 * `settle_rank` stamps the confirmed rank (and its own lobby-strength value) onto the run's `run_history` row
 * with a best-effort UPDATE by seed when the settlement commits, and the client has no re-stamp path (the table
 * is insert-only for clients). So the history insert must be ISSUED in the same synchronous tick as the rank
 * request and AHEAD of it — never after a network round trip. The first cut of the fight ledger held the insert
 * behind the lobby-strength fetch (up to the 4 s fetch timeout on a dead view), which let the settlement run
 * before the row existed: those runs would have shown no rank on the Career and dropped out of the MMR trend.
 *
 * Pinned here against the REAL store (`dispatch({ type: 'resolveCombat' })` on a hand-built last combat, the
 * `finalBoardPostSettle.test.ts` pattern) with the upload seams mocked and the strength fetch held open:
 *   1. `uploadRunHistory` is called before the rank request is queued / flushed;
 *   2. it is called while the strength fetch is still pending, with the `author` stamp and no `lobbyStrength`
 *      (the server's settle stamps that);
 *   3. the TELEMETRY row (Recent Games) does not wait either (R-RECENT-GAMES-NO-WAIT-01, owner 2026-12-03): it goes
 *      in the same run-end tick with no Lobby Strength stamp. That number is shown nowhere (SHOW_LOBBY_STRENGTH is
 *      off) and `settle_rank` stamps it on the history row on the server. The fetch still runs, in the background,
 *      and stamps only the local `lastReplay`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CombatResult } from '@game/core';
import { createLobbyRun, type BoardCard, type LobbyStrength, type RunState } from '@game/sim';

const calls: string[] = [];
let resolveStrength: (s: LobbyStrength | null) => void = () => {};

vi.mock('./remoteBoards', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./remoteBoards')>();
  return {
    ...mod,
    remoteEnabled: () => true,
    uploadBoards: vi.fn(async () => {}),
    uploadVictory: vi.fn(async () => {}),
    uploadRunTelemetry: vi.fn(async () => { calls.push('telemetry'); }),
    uploadRunHistory: vi.fn(async () => { calls.push('history'); }),
    uploadPlayerProfile: vi.fn(async () => {}),
    fetchRunHistory: vi.fn(async () => null),
    fetchCareerTotals: vi.fn(async () => null),
    recordLobbyFights: vi.fn(async () => { calls.push('fights'); }),
    fetchLobbyStrength: vi.fn(() => { calls.push('strength'); return new Promise<LobbyStrength | null>((r) => { resolveStrength = r; }); }),
    refreshOpponentPoolAndRecords: vi.fn(),
  };
});

vi.mock('./rank/rankSubmission', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./rank/rankSubmission')>();
  return {
    ...mod,
    enqueuePendingRank: vi.fn((req: unknown) => { calls.push('rank-queued'); return { ...(req as object), userId: 'me', at: 'now', attempts: 0 }; }),
    flushPendingRanks: vi.fn(async () => { calls.push('rank-sent'); }),
    installRankRetryTriggers: vi.fn(),
  };
});

import { useGame } from './store';
import { fetchCareerTotals, fetchLobbyStrength, uploadPlayerProfile, uploadRunHistory, uploadRunTelemetry } from './remoteBoards';
import { enqueuePendingRank } from './rank/rankSubmission';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const alley = (): BoardCard => ({ uid: 'e', cardId: 'alley', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false });

/** A hand-built last combat the player wins (the lobby finishes on it, see below). */
function lastCombat(): CombatResult {
  return {
    result: 'win', playerDamage: 0, enemyDamage: 5, playerDeathrattles: 0, enemyDeaths: 0,
    events: [{ type: 'attack', attacker: 'c1', defender: 'x1' } as unknown as CombatResult['events'][number]],
    initial: { player: [{ uid: 'c1', cardId: 'alley', name: 'Alleycat', tribe: 'beast', attack: 1, health: 1, keywords: [] }], enemy: [] },
  };
}

/** A real lobby run at its last combat: only the player and s1 stand, s1 at 1 Resolve, so the win finishes it. */
function finishingLobbyRun(seed: number): RunState {
  const base = createLobbyRun(seed, 'brackus');
  // A RATED table: one recorded player run seated (an all-generated lobby is unrated, owner 2026-09-28). With no
  // pool in the test the seat's driver falls back to a hybrid, exactly as a restored seat without its run does.
  const lobby = { ...base.lobby!, unrated: undefined, seats: base.lobby!.seats.map((s) => (s.id === 's2' ? { ...s, kind: 'snapshot' as const, runKey: 'Rival|drakko|99' } : { ...s })) };
  for (const s of lobby.seats) if (s.id !== 's0' && s.id !== 's1') { s.alive = false; s.placement = 3; }
  const s1 = lobby.seats.find((s) => s.id === 's1')!;
  s1.resolve = 1; s1.armor = 0;
  return { ...base, lobby, phase: 'combat', combatSettled: false, board: [alley()], lastCombat: lastCombat() };
}

describe('the run-end uploads: the history insert goes first and never waits on the strength fetch', () => {
  beforeEach(() => {
    calls.length = 0;
    vi.mocked(uploadRunHistory).mockClear();
    vi.mocked(uploadRunTelemetry).mockClear();
    vi.mocked(fetchLobbyStrength).mockClear();
    vi.mocked(enqueuePendingRank).mockClear();
    localStorage.clear();
    useGame.setState({ playerName: 'Kev', run: finishingLobbyRun(7), showTitle: false, replaying: false, replayActions: [], capturedBoards: [], lastReplay: null });
  });
  afterEach(() => { resolveStrength(null); });

  it('history is issued in the run-end tick, ahead of the rank request, while the strength fetch is still open; telemetry does not wait either', async () => {
    useGame.getState().dispatch({ type: 'resolveCombat' });
    const after = useGame.getState().run;
    expect(after.phase).toBe('gameover');
    expect(after.lobby?.finished).toBe(true);
    expect(after.lobby?.seats[0]!.placement).toBe(1);

    await sleep(30); // the run-end block is a deferred setTimeout(0)
    expect(vi.mocked(fetchLobbyStrength)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(uploadRunHistory), 'the history insert did not wait for the strength fetch').toHaveBeenCalledTimes(1);
    // The order of the issued calls: the strength fetch starts, the history insert goes, THEN the rank request.
    expect(calls.indexOf('history')).toBeGreaterThan(calls.indexOf('strength'));
    expect(calls.indexOf('history')).toBeLessThan(calls.indexOf('rank-queued'));
    expect(calls.indexOf('rank-queued')).toBeLessThan(calls.indexOf('rank-sent'));
    // The entry carries the author stamp (the Hall's join key) and NO client strength: the server stamps that.
    const entry = vi.mocked(uploadRunHistory).mock.calls[0]![0];
    expect(entry.author).toBe('Kev');
    expect(entry.seed).toBe(7);
    expect(entry.placement).toBe(1);
    expect(entry).not.toHaveProperty('lobbyStrength');
    // The rank request rode the seven seat keys.
    const req = vi.mocked(enqueuePendingRank).mock.calls[0]![0];
    expect(req.seatKeys).toHaveLength(7);
    // THE RECENT GAMES ROW DOES NOT WAIT (R-RECENT-GAMES-NO-WAIT-01): telemetry is out while the fetch is still open,
    // with no client stamp.
    expect(vi.mocked(uploadRunTelemetry), 'the telemetry row waited for the strength fetch').toHaveBeenCalledTimes(1);
    expect(calls.indexOf('telemetry')).toBeGreaterThan(calls.indexOf('history'));
    const meta = vi.mocked(uploadRunTelemetry).mock.calls[0]![1] as { replay: { v2: { result: Record<string, unknown> } } };
    expect(meta.replay.v2.result).not.toHaveProperty('lobbyStrength');

    // The fetch lands later: only the local copy is stamped; nothing is uploaded again.
    resolveStrength({ value: 74, tier: 'Brutal', inputs: [] });
    await sleep(30);
    expect(useGame.getState().lastReplay?.result.lobbyStrength).toEqual({ value: 74, tier: 'Brutal', inputs: [] });
    expect(vi.mocked(uploadRunTelemetry)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(uploadRunHistory)).toHaveBeenCalledTimes(1);
  });

  it('a strength fetch that never answers (dead view) costs the telemetry row nothing', async () => {
    useGame.getState().dispatch({ type: 'resolveCombat' });
    await sleep(30);
    expect(vi.mocked(uploadRunHistory)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(uploadRunTelemetry)).toHaveBeenCalledTimes(1); // the fetch is still open
    resolveStrength(null);
    await sleep(30);
    expect(vi.mocked(uploadRunTelemetry)).toHaveBeenCalledTimes(1);
    expect(useGame.getState().lastReplay?.result).not.toHaveProperty('lobbyStrength');
    const meta = vi.mocked(uploadRunTelemetry).mock.calls[0]![1] as { replay: { v2: { result: Record<string, unknown> } } };
    expect(meta.replay.v2.result).not.toHaveProperty('lobbyStrength');
  });
});

describe('the profile write counts EVERY game (owner 2026-10-12: "is this page broken and only showing 50 games max?")', () => {
  beforeEach(() => {
    vi.mocked(uploadPlayerProfile).mockClear();
    vi.mocked(fetchCareerTotals).mockReset();
    localStorage.clear();
    useGame.setState({ playerName: 'Kev', run: finishingLobbyRun(8), showTitle: false, replaying: false, replayActions: [], capturedBoards: [], lastReplay: null });
  });
  afterEach(() => { resolveStrength(null); });

  it('games_played is the full run_history total (137), never the newest-50 window, with the most-played hero', async () => {
    vi.mocked(fetchCareerTotals).mockResolvedValue({ runs: 137, favoriteHero: 'sable' });
    useGame.getState().dispatch({ type: 'resolveCombat' });
    await sleep(30);
    expect(vi.mocked(fetchCareerTotals)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(uploadPlayerProfile)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(uploadPlayerProfile).mock.calls[0]![0]).toMatchObject({ author: 'Kev', gamesPlayed: 137, favoriteHero: 'sable' });
  });

  it('a failed totals read skips the profile write (never a short count over a real one)', async () => {
    vi.mocked(fetchCareerTotals).mockResolvedValue(null);
    useGame.getState().dispatch({ type: 'resolveCombat' });
    await sleep(30);
    expect(vi.mocked(uploadPlayerProfile)).not.toHaveBeenCalled();
  });
});
