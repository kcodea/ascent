/**
 * THE VERSUS RESUME MARKER (desktop launcher design: "A Versus match waiting to be resumed outranks the update gate").
 *
 * The launcher asks, before the player clicks Enter Ascent and before any network, whether a running Versus match is
 * waiting to be resumed. Versus keeps nothing else on disk, so the store leaves this one small note while this client
 * holds a PLAYER seat in an in-game room, refreshes it as the match moves, and clears it when the match is over for me.
 * The note only ever lights the launcher's Enter before an update install; it never drives any Versus behaviour, so a
 * stale one costs at most "the player may enter before installing". Storage can throw: every access is guarded.
 * The marker is per DEVICE (this browser profile's storage), not per account: a different account signing in on the same
 * device sees it until it is cleared or goes stale.
 */
import { concededHere } from './concededMatches';
import type { VersusMatch, VersusRoom } from './versusRemote';

export const RESUME_MARKER_KEY = 'ascent.versus.resume.v1';
/** A marker older than this is stale (a match does not run this long). */
export const RESUME_MARKER_MAX_AGE_MS = 3 * 60 * 60 * 1000;
/** While seated, the marker's `at` is rewritten at most this often (match updates can come every beat). */
export const RESUME_MARKER_REFRESH_MS = 60_000;

let lastWrite = 0;
/** Whether a marker may be in storage (set on a write and on a read that found one; cleared on clear). Unknown at boot,
 *  so it starts true: the first clear always reaches storage. */
let maybePresent = true;

export function writeResumeMarker(now: number = Date.now()): void {
  lastWrite = now;
  maybePresent = true;
  try { localStorage.setItem(RESUME_MARKER_KEY, JSON.stringify({ at: now })); } catch { /* storage blocked: no marker */ }
}

export function clearResumeMarker(): void {
  lastWrite = 0;
  if (!maybePresent) return; // nothing known to be there: skip the storage call (this runs on every room change)
  maybePresent = false;
  try { localStorage.removeItem(RESUME_MARKER_KEY); } catch { /* storage blocked */ }
}

/** True when a marker exists, parses and is fresh. A stale or malformed one is removed. Never throws. */
export function freshResumeMarker(now: number = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(RESUME_MARKER_KEY);
    if (raw === null) { maybePresent = false; return false; }
    maybePresent = true;
    const at = (JSON.parse(raw) as { at?: unknown } | null)?.at;
    if (typeof at === 'number' && Number.isFinite(at) && at <= now && now - at <= RESUME_MARKER_MAX_AGE_MS) return true;
    localStorage.removeItem(RESUME_MARKER_KEY);
    maybePresent = false;
    return false;
  } catch {
    try { localStorage.removeItem(RESUME_MARKER_KEY); } catch { /* storage blocked */ }
    return false;
  }
}

/** The same test `resumeVersusMatch` applies: an in-game room, my seat a player one, not conceded here, not over. */
export function holdsResumableSeat(room: VersusRoom | null, match: VersusMatch | null, me: string | null): boolean {
  if (!me || !room || room.status !== 'in_game') return false;
  const role = room.members.find((m) => m.userId === me)?.role;
  if (!role || role === 'spectator' || concededHere(room.current_match_id)) return false;
  return !(match && match.id === room.current_match_id && match.phase === 'complete');
}

/**
 * Keep the marker in step with the store (called on every room / match change). Seated in a running match: write it
 * (refreshed at most once a minute). Holding a room that is not a running match of mine (a lobby, the stands, a
 * conceded or finished match), or leaving a room: clear it. No room before and none now: leave it alone (a reload
 * before the resume has answered must not forget the match).
 */
export function syncResumeMarker(
  room: VersusRoom | null, match: VersusMatch | null, prevRoom: VersusRoom | null, me: string | null, now: number = Date.now(),
): void {
  if (holdsResumableSeat(room, match, me)) {
    if (now - lastWrite >= RESUME_MARKER_REFRESH_MS) writeResumeMarker(now);
    return;
  }
  if (room || prevRoom) clearResumeMarker();
}

/** Tests: forget the refresh clock. */
export function resetResumeMarkerForTests(): void {
  lastWrite = 0;
  maybePresent = true;
}
