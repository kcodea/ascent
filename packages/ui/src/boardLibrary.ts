/**
 * Persisted board library — the player's own finished-run boards, saved to localStorage and loaded back
 * into the opponent pool at startup, so future runs face boards you actually built (the groundwork for
 * async PvP, which swaps localStorage for a shared backend).
 *
 * Replay-safe by construction: boards are loaded ONCE at startup (a static pool for the session, the way
 * `OPPONENT_POOL` requires) and only *written* when a run ends — never mutated mid-run. Capture is
 * deterministic: a finished run is `{ seed, heroId, actions }`, and `replayRun` re-derives its per-wave
 * boards byte-identically, so we store the replay's snapshots rather than capturing live.
 */
import { replayRun, scopeCosmetics, type BoardSnapshot, type Replay, type RunState } from '@game/sim';

const KEY = 'ascent.boards';
const CAP = 300; // keep the most recent N captured boards (≈ 15–30 runs); FIFO so the pool stays fresh

/** A stable identity for a board, so re-imports / duplicate captures collapse to one. The run's seed is part of it:
 *  two runs' EMPTY round-1 boards on one hero (every Disco Dan's turn 1) are different rounds, not one board. */
const signature = (s: BoardSnapshot): string =>
  `${s.wave}|${s.heroId}|${s.seed ?? ''}|${s.minions.map((m) => `${m.cardId}:${m.attack}/${m.health}:${(m.keywords ?? []).slice().sort().join('')}${m.golden ? 'g' : ''}`).sort().join(',')}`;

const dedupe = (boards: BoardSnapshot[]): BoardSnapshot[] => {
  const seen = new Set<string>();
  return boards.filter((s) => {
    const k = signature(s);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

/** Load the player's persisted boards. Best-effort: returns [] on any missing/parse/shape problem. */
export function loadStoredBoards(): BoardSnapshot[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr: unknown = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    // Drop anything that isn't a current-schema snapshot (migration = bump BoardSnapshot.v + drop here).
    return (arr as BoardSnapshot[]).filter((s) => s && s.v === 1 && Array.isArray(s.minions));
  } catch {
    return [];
  }
}

/** Stamp a finished run's per-wave boards with provenance and append them to the stored library, capped to the
 *  most recent CAP. Shared by both capture paths (replayed and live-captured) so they can't drift.
 *  `setId` is the set the RUN was played under, not the live one — a run finishing after a set flip captured
 *  boards made of its own set's cards, and that is what makes them servable later. */
/** A v4 id for a captured board. `crypto.randomUUID` exists only in a SECURE context: a phone playing a LAN build over
 *  plain http (`npm run phone:preview`) has none, and the run's end must not throw there. UI-side randomness. */
function boardId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch { /* fall through */ }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function storeBoards(snapshots: readonly BoardSnapshot[], setId: BoardSnapshot['setId'], author?: string): BoardSnapshot[] {
  // EVERY round is kept, an EMPTY board included (owner 2026-10-17, R-LOBBY-08: "empty boards are never uploaded is a
  // problem. this has to be fixed"). Dropping them made a run whose round 1 was empty (every Disco Dan: turn 1 is a
  // pure Setlist) look like it started at round 2, and a lobby seat then served its round-2 board in round 1. An
  // empty board is never a per-wave opponent (`pickOpponent` skips it); a lobby seat serves it as that run's round.
  const capturedAt = new Date().toISOString().slice(0, 10);
  const patch = `${__APP_VERSION__}+${__BUILD_SHA__}`; // the build these boards were captured under (for pruning old patches)
  const fresh = snapshots
    .filter((s) => Array.isArray(s.minions))
    // Stamp a stable id per captured board — the key the fight-result ledger attributes wins/losses to once
    // this board is served as someone's opponent. crypto.randomUUID is fine here (UI layer, not the
    // Math.random-banned sim). Each wave's board is its own trackable entity.
    .map((s) => ({ ...s, id: boardId(), origin: 'self' as const, ...(author ? { author } : {}), capturedAt, patch,
      setId: setId ?? 'set1' }));
  if (fresh.length === 0) return [];
  // localStorage write is its own best-effort step, so a quota/availability failure still returns the fresh
  // boards (the remote upload in store.ts must run even when local persistence is unavailable).
  try { localStorage.setItem(KEY, JSON.stringify(dedupe([...loadStoredBoards(), ...fresh]).slice(-CAP))); } catch { /* ignore */ }
  return fresh; // hand the captured boards back so the caller can also push them to the remote pool
}

/** Capture a finished run's per-wave boards (deterministically, via `replayRun`) and append them to the
 *  stored library. Stamps your attribution (origin:'self' + name + date) so these boards carry "by you" when
 *  served — and so they can be exported with provenance for a friend's pool.
 *  Best-effort — board capture never blocks the game.
 *
 *  NOT for lobby runs — see `saveCapturedBoards`. Replaying a lobby run re-simulates all seven opponent seats
 *  from scratch, which measured at ~20 SECONDS of blocked main thread on a 12-round run. */
export function saveRunBoards(replay: Replay, author?: string, cosmetics?: RunState['cosmetics']): BoardSnapshot[] {
  try {
    // A lobby replay without its seats attached diverges from the first combat and captures boards that were
    // never played. Refusing it is deliberate: attaching them costs ~20 s, and the caller already has the real
    // boards. Silently capturing the wrong ones is the failure this guard exists to make impossible.
    if (replay.mode === 'lobby') return [];
    // A GAUNTLET run never feeds the pool (and is a lobby too, so it could not be replayed faithfully anyway).
    if (replay.mode === 'gauntlet') return [];
    const { final, snapshots } = replayRun(replay);
    // ONLY persist a run that actually FINISHED — won (victory) or lost (gameover). The caller already gates
    // on the gameover/victory transition; this guard makes it impossible for an in-progress / abandoned run
    // to be snapshotted even if anything ever calls this wrongly.
    if (final.phase !== 'gameover' && final.phase !== 'victory') return [];
    // SKINS: a replayed run is rebuilt from (seed, actions) and never carries the recorded skins, so the live run's
    // are stamped back on here, scoped per board exactly as `snapshotBoard` scopes a live capture.
    const skinned = cosmetics
      ? snapshots.map((b) => { const c = scopeCosmetics(cosmetics, [b.heroId], b.minions.map((m) => m.cardId)); return c ? { ...b, cosmetics: c } : b; })
      : snapshots;
    return storeBoards(skinned, final.setId, author);
  } catch {
    return []; // capture is best-effort, never fatal
  }
}

/**
 * Persist boards that were captured AS THE RUN WAS PLAYED, rather than re-derived from its action log.
 *
 * The replay path exists because a run is `(seed, action-log)` and re-deriving its boards is cheaper than
 * storing them. That trade inverts for a LOBBY run: replaying one re-runs seven opponent seats through every
 * round, each of them a live bot doing a fight-grounded search per shop turn — measured at ~20 s of synchronous
 * main-thread work, right as the end screen appeared. The boards are identical either way (`replayRun` captures
 * `snapshotBoard` at exactly the point the store does), so the lobby simply keeps them as it goes.
 */
export function saveCapturedBoards(snapshots: readonly BoardSnapshot[], setId: BoardSnapshot['setId'], author?: string): BoardSnapshot[] {
  try {
    return storeBoards(snapshots, setId, author);
  } catch {
    return []; // capture is best-effort, never fatal
  }
}

