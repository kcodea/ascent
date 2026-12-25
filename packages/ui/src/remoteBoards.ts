/**
 * Remote board sync — the live shared opponent pool (async-PvP step 5), behind a Supabase Postgres table.
 * Mirrors `boardLibrary.ts` but over the network instead of localStorage: finished-run boards POST here
 * (fire-and-forget) and a curated, patch-matched pool is fetched ONCE at startup and registered into the
 * static opponent pool. This kills the manual Export → `docs/board-exports/` → `npm run pool` round-trip for
 * the live game — you and a friend automatically pool each other's boards.
 *
 * No-ops gracefully when `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are unset (no project configured) — so
 * the build, the headless tests, and offline play are all unaffected. The committed `OPPONENT_POOL_DATA` stays
 * the offline FLOOR; this is purely additive fresh boards on top.
 *
 * Determinism: like the committed pool, the remote pool is fetched once at boot and kept static for the session
 * (`registerOpponents` is never called mid-run), so replays stay faithful within a session. Daily/shareable
 * seeds should still pin to the committed pool only (see docs/board-pool.md).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SETS, activeSet, liveSets, snapshotFallbackOf, type SetId } from '@game/content';
import type { FightRow, LobbyStrength, MatchDetails, StrengthInput } from '@game/sim';
import { NAME_BLOCKED, STRENGTH_BANDS, STRENGTH_REF_VERSION, STRENGTH_SETS, strengthRefVersionOf, trialById, parseBoardStrength, type RunStrengthHistogramEntry, type StrengthBand, type StrengthHistogram, type StrengthScore } from '@game/sim';
import { RANK_SEASON, initialRankedProfile, lobbyStrengthOf, excludeOwnFights, parseLobbyStrength, parseMatchDetails, parseRankResult, parseRankedProfile, parseRankAtStart, registerOpponentRuns, type BoardSnapshot, type DerivedRun, type PlayerKeyBasis, type RankedProfile, type ReplayV2, type RunTelemetry, type RunTelemetryRow, type TelemetrySource, type TelemetryCapture, type RunRegime, type LobbyPoolTelemetry, isRankPosition, type RankPosition } from '@game/sim';
import { SUSPENDED_SIGN_IN_TEXT, setMutedFromToken, setSuspendedNotice, suspensionOf } from './moderation/sanctions';
import { isMobileShell } from './mobileShell';
import { currentIdentity, currentUserId, identitySettled, setIdentity, type AuthProvider, type Identity } from './identity';
import type { RankSubmitOutcome, RankSubmitRequest } from './rank/types';
import { createPoolLoader, STARTUP_LOAD, type PoolLoader } from './opponentPool/poolLoader';
import { POOL_PATCH_PREFIX } from './opponentPool/poolPatch';
import { idbPoolCache } from './opponentPool/poolCache';
import { fetchPoolRuns, type PoolApi, type PoolFetchSession } from './opponentPool/poolFetch';
import { createTrialPool, unrankedPoolRequest, type TrialPool, type TrialPoolState } from './opponentPool/trialPool';
import { careerRunOf, joinTelemetry, lengthFieldsOf, type CareerRun, type RunHistoryRowLike, type TelemetryProbeRow } from './careerData';
import { telemetryGameRankOf } from './gameRankData';
import { hallHistoryKeyOf, ownGameRecordsOf, type HallLedgerFight, type HallOwnRecord } from './leaderboardData';
import { fetchAllRows } from './supabaseRows';
import { kvDel, kvGet, kvSet, maxId, mergeNewestFirst } from './net/idbKv';
import { cachedSample, idbRunCache, type DeltaRpc, type DeltaStats } from './opponentPool/poolRunCache';
import { OWN_ENOUGH, fetchBorrowed, fetchLivePool, setTakesBand } from './opponentPool/livePool';
import { createOutbox, idbOutboxStore, type Outbox, type OutboxItem, type OutboxKind } from './net/runOutbox';
import { careerTotalsOf } from './runHistory';
import { matchLength } from './activePlayClock';
import { loadStoredReplay, storeReplay } from './replayStorage';
import { knownSessionGame, lastSessionGame, mirrorRpc, prefetchSessionConfig, sessionCall } from './session/sessionRemote';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const TABLE = 'boards';
const FETCH_TIMEOUT_MS = 4000; // never block boot on a slow / absent network
/** A list read that no longer blocks a page (the Career's telemetry join streams in behind the painted rows) may wait
 *  longer: before the replay-facts SQL a rich probe can take ~3 s and fail, then retry. */
const BACKGROUND_TIMEOUT_MS = 9000;

/**
 * REPLAY FACTS (perf 2026-10-09, `supabase/migrations/2026-10-09-replay-facts.sql`). The list reads used to pull a few
 * scalars out of each row's replay jsonb, which made Postgres decompress and parse every listed replay whole (0.6-3.5 s,
 * sometimes a statement timeout). The SQL adds STORED generated `tp_*` columns holding those facts. A list read asks
 * for them first; an error (the SQL not run yet) flips this to false for the session and every later read goes straight
 * to the old JSON-path selects. null = not asked yet. Exported for the tests and the idle prefetch (which only warms
 * the heavy reads once the cheap columns are known to exist).
 */
const replayFacts: Record<'run_telemetry' | 'practice_games', boolean | null> = { run_telemetry: null, practice_games: null };
export const replayFactsState = (table: 'run_telemetry' | 'practice_games'): boolean | null => replayFacts[table];

/** Run `fast` when the facts columns may exist, falling back to `slow` (and remembering) when they don't. */
async function withReplayFacts<T extends { error: unknown } | null>(
  table: 'run_telemetry' | 'practice_games', fast: () => Promise<T>, slow: () => Promise<T>,
): Promise<T> {
  if (replayFacts[table] === false) return slow();
  const r = await fast();
  if (r && !r.error) { replayFacts[table] = true; return r; }
  if (r && r.error) { replayFacts[table] = false; return slow(); }
  return r; // a timeout says nothing about the columns
}

/** True when a backend is configured (both env vars present). */
export const remoteEnabled = (): boolean => !!(SUPABASE_URL && SUPABASE_KEY);

let cachedClient: SupabaseClient | null | undefined;
function client(): SupabaseClient | null {
  if (cachedClient === undefined) {
    cachedClient =
      SUPABASE_URL && SUPABASE_KEY
        // ACCOUNTS C1: the session is PERSISTED now. It used to be off (`persistSession: false`), which was
        // correct while auth was unused — but an anonymous identity that doesn't survive a reload would mint a
        // new `user_id` on every load, orphaning the player's boards and rating each time.
        ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } })
        : null;
  }
  return cachedClient;
}

/**
 * SESSION-FIRST READS (security pass 2026-11-07, docs/design/2026-10-28-supabase-cleanup.md S2). The large shared
 * tables (boards, run_telemetry, practice_games, runs, lobby_fights, board_results, pool_runs) and the pool /
 * strength RPCs answer only a signed-in session (an anonymous guest counts) once
 * `supabase/migrations/2026-11-09-security-reads-need-session.sql` is applied. A first-time visitor has no stored
 * session, so a read fired at boot would go out as the bare `anon` role before `signInAnonymously` lands. Those reads
 * wait here for the boot's sign-in, bounded by SESSION_WAIT_MS so an offline boot is never held. One wait per app
 * load: a later read with no session (sign-in failed) goes straight out, as before.
 */
const SESSION_WAIT_MS = 6000;
let sessionWaited = false;
export async function sessionReady(): Promise<void> {
  try {
    if (sessionWaited || currentUserId()) return;
    const settled = identitySettled();
    if (!settled) return; // no boot sign-in in this process (tools, tests): nothing to wait for
    await Promise.race([settled.catch(() => null), new Promise((r) => setTimeout(r, SESSION_WAIT_MS))]);
    sessionWaited = true;
  } catch { /* the gate never blocks a read: on any surprise the read goes out as before */ }
}
async function sessionClient(): Promise<SupabaseClient | null> {
  const c = client();
  if (c) await sessionReady();
  return c;
}

/** BUG REPORTER (PR 2): the reporter's Edge Function upload rides THIS client — same persisted session and
 *  access token as every other write — so `bug-report/` never builds a second client. Null when no backend
 *  is configured (the queue then simply retains reports). Exported narrowly for that one caller. */
export const supabaseClient = (): SupabaseClient | null => client();

/**
 * PHONE CRASH REPORTS, the second route (R-TOUCH-CRASH-REPORT-02, 2026-10-23: two real iPhone crashes reached nothing).
 * A plain PostgREST insert with ONLY the publishable key: role anon, no auth client, no session refresh, no
 * navigator.locks. crashReport.ts uses it when the client insert errors or hangs. Insert-only (`return=minimal`), so
 * the table's lack of a select policy does not matter. Null when no backend is configured. Never rejects.
 */
export function anonRestInsert(table: string): ((row: object) => Promise<{ error: unknown }>) | null {
  if (!SUPABASE_URL || !SUPABASE_KEY || typeof fetch !== 'function') return null;
  const url = `${String(SUPABASE_URL).replace(/\/+$/, '')}/rest/v1/${table}`;
  return async (row) => {
    try {
      const body = JSON.stringify(row);
      const headers: Record<string, string> = { apikey: SUPABASE_KEY, 'content-type': 'application/json', prefer: 'return=minimal' };
      // A legacy anon key is a JWT and goes in Authorization too; a publishable key (`sb_publishable_`) must not.
      if (/^eyJ/.test(SUPABASE_KEY)) headers.authorization = `Bearer ${SUPABASE_KEY}`;
      // keepalive lets the request finish if the page goes away; browsers cap a keepalive body at 64 KB.
      const r = await fetch(url, { method: 'POST', headers, body, keepalive: body.length < 60_000 });
      return { error: r.ok ? null : `http ${r.status}` };
    } catch (e) { return { error: e }; }
  };
}

/**
 * A PostgREST RPC sent as a KEEPALIVE fetch, signed as the player (`token`): it finishes even when the page is being
 * closed, which a supabase-js call does not promise. Fire and forget; false when it could not be sent at all. Used by
 * the Friends presence's "I left" beat on `pagehide` (R-FRIENDS-PRESENCE-GAP-01).
 */
export function keepaliveRpc(fn: string, args: Record<string, unknown>, token: string): boolean {
  if (!SUPABASE_URL || !SUPABASE_KEY || !token || typeof fetch !== 'function') return false;
  try {
    const url = `${String(SUPABASE_URL).replace(/\/+$/, '')}/rest/v1/rpc/${fn}`;
    void fetch(url, {
      method: 'POST', keepalive: true, body: JSON.stringify(args),
      headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json', prefer: 'return=minimal' },
    }).catch(() => undefined);
    return true;
  } catch { return false; }
}

/** A Supabase auth user → our provider-agnostic `Identity`. `is_anonymous` flips false once an email is
 *  confirmed on the account, so it is the single source of truth for "real account vs device-bound session".
 *  `displayName` is left to the caller (it comes from local storage / the profile, never from auth). */
type SbUser = { id: string; is_anonymous?: boolean; email?: string; app_metadata?: unknown };
const toIdentity = (user: SbUser, displayName = ''): Identity => ({
  userId: user.id,
  displayName,
  anonymous: user.is_anonymous ?? false,
  email: user.email ?? null,
});

// ── MUTE AND SUSPEND, the player's side of sign-in (R-MOD-SANCTION-01; the rest is moderation/sanctions.ts) ──
/** The refresh token of the last signed-in ACCOUNT (never a guest), so a forced sign-out can ask why. */
let lastAccountToken: string | null = null;
let signingOut = false;
type SbSession = { refresh_token?: string; user?: SbUser | null } | null | undefined;
function noteSession(session: SbSession): void {
  const user = session?.user;
  if (user) {
    lastAccountToken = user.is_anonymous ? null : session?.refresh_token ?? null;
    setMutedFromToken(user.app_metadata);
  } else {
    lastAccountToken = null;
    setMutedFromToken(null);
  }
}
/** The refresh token of an ACCOUNT session Supabase stored on this device, read before the client tries to renew it. */
function storedAccountToken(): string | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !/^sb-.+-auth-token$/.test(k)) continue;
      const v = JSON.parse(localStorage.getItem(k) ?? 'null') as { refresh_token?: unknown; user?: { is_anonymous?: unknown } } | null;
      if (v && typeof v.refresh_token === 'string' && v.user && v.user.is_anonymous !== true) return v.refresh_token;
    }
  } catch { /* no storage, or not JSON: nothing to ask about */ }
  return null;
}
async function checkSuspension(c: SupabaseClient, token: string): Promise<void> {
  try {
    // rows: suspension_notice returns ONE jsonb value ({ suspended, permanent, until }), never a table (R-NET-01).
    const { data, error } = await c.rpc('suspension_notice', { p_token: token });
    if (!error) setSuspendedNotice(suspensionOf(data));
  } catch { /* offline: the player is a guest either way */ }
}

/** Raw Supabase auth errors are terse and sometimes leak internals; map the ones a player can actually hit to
 *  something calm. Anything unrecognised falls through verbatim so we never hide a real signal in dev.
 *  Exported for the regression test (the "{}" braces bug) — not part of the module's public surface. */
export function friendlyAuthError(message: string): string {
  const raw = (message ?? '').trim();
  // gotrue/@supabase/auth-js builds an error message from `JSON.stringify(body)` when the error response has no
  // readable field — an EMPTY body yields the literal string "{}" (Mike's OTP failure 2026-08-11 surfaced two
  // red braces). Any opaque, non-human message (empty, "{}", "[object Object]", a bare JSON blob) is a server /
  // transport problem the player can't act on, so show a calm generic instead of raw braces.
  if (!raw || raw === '{}' || raw === '[object Object]' || raw.startsWith('{') || raw.startsWith('[')) {
    return 'The sign-in service didn’t respond properly. Wait a moment and try again.';
  }
  const m = raw.toLowerCase();
  // A moderator suspended the account (R-MOD-SANCTION-01): Supabase Auth answers "User is banned".
  if (m.includes('banned')) return SUSPENDED_SIGN_IN_TEXT;
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Wait a minute and try again.';
  if (m.includes('invalid') && m.includes('email')) return 'That doesn’t look like a valid email address.';
  // "Signups not allowed for otp" / "not authorized" / "disabled" all mean the Supabase project hasn't enabled
  // email sign-in (or has signups off) — a config the PLAYER can't fix, so don't imply they did something wrong.
  if (m.includes('signups not allowed') || m.includes('not authorized') || m.includes('disabled')) {
    return 'Email sign-in isn’t enabled for this build yet.';
  }
  return raw;
}

/** True when an `updateUser({ email })` failure means the email already belongs to ANOTHER account — the one
 *  case where "convert in place" must give way to "sign into the existing account". Every other failure is a
 *  real error to surface, not a reason to fall through. */
const emailAlreadyRegistered = (message: string): boolean => {
  const m = message.toLowerCase();
  return m.includes('already registered') || m.includes('already been registered') || m.includes('already exists');
};

/**
 * ACCOUNTS C1 + C2 — the Supabase implementation of the `AuthProvider` seam.
 *
 * C1: `restore()` reuses a persisted session or signs in ANONYMOUSLY, so every install has a real `user_id`
 * with no login screen. Anonymous sign-in must be enabled in the Supabase dashboard (Authentication →
 * Providers → Anonymous); if it is not, this resolves null and the app uploads nothing — the same graceful
 * degradation as an unconfigured backend.
 *
 * C2: `signInWithEmail()` turns that anonymous session into a permanent, portable account via a MAGIC LINK,
 * and `onChange()` reports the upgrade landing after the emailed link is opened. The player never sees a
 * password (there isn't one), and the upgrade keeps the same `user_id`, so all their boards / runs / rating
 * carry over. "Email sign-ins" (magic links) must be enabled in the dashboard for C2 to work.
 */
export const supabaseAuthProvider: AuthProvider = {
  async restore() {
    const c = client();
    if (!c) return null;
    try {
      // A SUSPENDED account's stored session cannot renew, so `getSession` comes back empty and the device would
      // quietly become a new guest. Remember the token first, and ask why afterwards (R-MOD-SANCTION-01).
      const hadAccount = storedAccountToken();
      const existing = await c.auth.getSession();
      const session = existing.data.session;
      const user = session?.user;
      if (user) { noteSession(session); return toIdentity(user); }
      if (hadAccount) void checkSuspension(c, hadAccount);
      const fresh = await c.auth.signInAnonymously();
      if (fresh.error || !fresh.data.user) return null;
      return toIdentity(fresh.data.user);
    } catch {
      return null; // no session → uploads skip for the session; play is unaffected
    }
  },
  async setDisplayName(name) {
    // The display name is local (it rides on rows as `author`, for rendering). C2b moves it onto the profile
    // with a server-assigned discriminator; this shape is here so callers don't change then.
    const id = currentIdentity();
    if (!id) return null;
    const next = { ...id, displayName: name };
    setIdentity(next);
    return next;
  },
  async signInWithEmail(email) {
    const c = client();
    if (!c) return { ok: false, error: 'No account backend is configured for this build.' };
    const trimmed = email.trim();
    if (!trimmed) return { ok: false, error: 'Enter your email address.' };
    // The emailed LINK returns the player to THIS running app — but only a real http(s) origin can be a valid
    // redirect. In the packaged exe the origin is `file://` (no server), which isn't a whitelistable redirect,
    // so we omit it there and the player completes sign-in with the CODE instead (`verifyEmailCode`).
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    // The phone app's Android origin IS https (https://ascent), but it is not a web address anyone can open, so the
    // app signs in with the CODE too (R-MOBILE-SHELL-01).
    const emailRedirectTo = /^https?:\/\//.test(origin) && !isMobileShell() ? origin : undefined;
    try {
      const cur = await c.auth.getUser();
      const anonymous = cur.data.user?.is_anonymous ?? true;
      if (anonymous) {
        // PRIMARY PATH — convert this anonymous session in place. Same `user_id`, so nothing is orphaned.
        const upd = await c.auth.updateUser({ email: trimmed }, { emailRedirectTo });
        if (!upd.error) return { ok: true };
        // ONLY when the email already belongs to another account do we switch tactics: this is a RETURNING
        // player on a fresh device, so sign into that existing account. The throwaway anonymous user on this
        // device is abandoned. Since account progression (2026-09-27) a guest can hold SERVER data too (XP, crates),
        // which stays on the guest, so `existing` tells the account panel to say so before the code is entered.
        // Any OTHER updateUser error (config, network, invalid email) is surfaced as-is — falling through
        // blindly used to mislabel a "signups disabled" config as an OTP problem.
        if (!emailAlreadyRegistered(upd.error.message)) return { ok: false, error: friendlyAuthError(upd.error.message) };
        const otp = await c.auth.signInWithOtp({ email: trimmed, options: { shouldCreateUser: false, emailRedirectTo } });
        return otp.error ? { ok: false, error: friendlyAuthError(otp.error.message) } : { ok: true, existing: true };
      }
      // Already a real account (re-auth, or switching accounts on this device).
      const otp = await c.auth.signInWithOtp({ email: trimmed, options: { emailRedirectTo } });
      return otp.error ? { ok: false, error: friendlyAuthError(otp.error.message) } : { ok: true };
    } catch {
      return { ok: false, error: 'Could not reach the server. Check your connection and try again.' };
    }
  },
  async verifyEmailCode(email, code) {
    const c = client();
    if (!c) return { ok: false, error: 'No account backend is configured for this build.' };
    const trimmed = email.trim();
    const token = code.replace(/\D/g, ''); // the email shows a 6-digit code; tolerate spaces the player types
    if (!token) return { ok: false, error: 'Enter the code from your email.' };
    // We don't track WHICH send path ran, so try both token types: `email_change` is what an anonymous→email
    // upgrade (`updateUser`) issues; `email` is what a `signInWithOtp` (existing-account sign-in) issues. The
    // wrong type just errors with no side effect, so trying both is safe. On success `onAuthStateChange` fires
    // and the identity updates exactly as it does for a clicked link.
    try {
      for (const type of ['email_change', 'email'] as const) {
        const res = await c.auth.verifyOtp({ email: trimmed, token, type });
        if (!res.error) return { ok: true };
        if (/banned/i.test(res.error.message ?? '')) return { ok: false, error: SUSPENDED_SIGN_IN_TEXT };
      }
      return { ok: false, error: 'That code didn’t match. Check it and try again, or resend.' };
    } catch {
      return { ok: false, error: 'Could not reach the server. Check your connection and try again.' };
    }
  },
  onChange(fn) {
    const c = client();
    if (!c) return () => {};
    // Supabase fires this on the magic-link redirect (SIGNED_IN / USER_UPDATED), on token refresh, and on a
    // sign-out in another tab. We keep the live display name across the transition — it comes from local
    // state, never from auth — and push the mapped identity into the module so `currentUserId()` stays fresh
    // for every fire-and-forget upload path.
    const { data } = c.auth.onAuthStateChange((_event, session) => {
      // Signed out without asking to be (a suspended account's session could not renew): say why (R-MOD-SANCTION-01).
      if (!session && lastAccountToken && !signingOut) void checkSuspension(c, lastAccountToken);
      noteSession(session);
      const user = session?.user;
      const next = user ? toIdentity(user, currentIdentity()?.displayName ?? '') : null;
      setIdentity(next);
      fn(next);
    });
    return () => data.subscription.unsubscribe();
  },
  async signOut() {
    const c = client();
    setIdentity(null);
    signingOut = true;
    lastAccountToken = null;
    try { await c?.auth.signOut(); } catch { /* best-effort */ } finally { signingOut = false; }
  },
};

// ── ACCOUNTS C2 — offline upload queue ────────────────────────────────────────────────────────────────────
// C1 establishes an anonymous session at boot, so `currentUserId()` is almost always set by the time a run
// ends — but not if Supabase was unreachable at boot, or a run finished in the split second before the
// handshake. Those uploads used to silently no-op and the run was lost. Now they QUEUE to localStorage and
// replay when a session next establishes, tagged UNRATED (a run finished with no live session doesn't move the
// ladder — see `uploadPlayerProfile`). Fire-and-forget throughout, like the rest of this seam.
type QueueKind = 'boards' | 'victory' | 'telemetry' | 'profile' | 'history' | 'fight' | 'seat' | 'fights';
interface QueuedItem { kind: QueueKind; payload: unknown; at: string }
const QUEUE_KEY = 'ascent.uploadqueue';
const QUEUE_MAX = 100; // a hard cap so a long offline stretch can't grow localStorage without bound

function loadQueue(): QueuedItem[] {
  try { const raw = localStorage.getItem(QUEUE_KEY); const a: unknown = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? (a as QueuedItem[]) : []; }
  catch { return []; }
}
function saveQueue(q: QueuedItem[]): void {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-QUEUE_MAX))); } catch { /* ignore */ }
}
/** Persist an upload that had no session to run under. Only meaningful with a backend configured. */
function enqueueUpload(kind: QueueKind, payload: unknown): void {
  if (!remoteEnabled() || typeof localStorage === 'undefined') return;
  const q = loadQueue();
  q.push({ kind, payload, at: new Date().toISOString() });
  saveQueue(q);
}

let flushing = false;
/**
 * Replay every queued upload now that a session exists — each tagged UNRATED, since it happened offline. Takes
 * ownership of the queue up front (clears it) so a concurrent finish can't double-send; matches the module's
 * fire-and-forget norm (no per-item retry — flush only runs right after a successful handshake, so the network
 * is up). Called from the identity boot + onChange in the store.
 */
export async function flushUploadQueue(): Promise<void> {
  if (flushing || !remoteEnabled() || !currentUserId()) return;
  const q = loadQueue();
  if (q.length === 0) { await flushRunOutbox(); return; }
  flushing = true;
  saveQueue([]);
  try {
    for (const item of q) {
      try {
        switch (item.kind) {
          // The four run-end writes now live in the durable outbox (R-NET-OUTBOX-01): an item left here by an older
          // build moves into it as a session-less item (boards therefore UNRATED, exactly as this flush sent them).
          case 'boards':    await uploadBoards(item.payload as BoardUpload[], { unrated: true, offline: true }); break;
          case 'victory':   await uploadVictory({ ...(item.payload as Parameters<typeof uploadVictory>[0]), unrated: true }); break;
          case 'telemetry': { const p = item.payload as { t: RunTelemetry; meta: Parameters<typeof uploadRunTelemetry>[1] }; await uploadRunTelemetry(p.t, p.meta, { offline: true }); break; }
          case 'profile':   await uploadPlayerProfile({ ...(item.payload as Parameters<typeof uploadPlayerProfile>[0]), unrated: true }); break;
          case 'history':   await uploadRunHistory(item.payload as Parameters<typeof uploadRunHistory>[0], { offline: true }); break;
          case 'fight':     break; // the retired board_results ledger (2026-10-14, R-LEDGER-01): a row queued before it is dropped
          case 'seat':      break; // the retired knockout ledger (2026-09-22): a row queued before the fight ledger is dropped
          case 'fights':    await recordLobbyFights(item.payload as Parameters<typeof recordLobbyFights>[0], { offline: true }); break;
        }
      } catch { /* best-effort: victory / profile keep their old one-shot contract */ }
    }
  } finally {
    flushing = false;
  }
  await flushRunOutbox();
}

// ── The run-end outbox (R-NET-OUTBOX-01, Supabase cleanup 2.4) ────────────────────────────────────────────────
// Boards, telemetry, Career and fight-ledger rows: durable, account-bound, idempotent, retried, and a permanent
// rejection is reported to the server's failure log. Policy + stores in `net/runOutbox.ts`; this is the wiring.
let outboxSingleton: Outbox | null = null;
let outboxTimer: ReturnType<typeof setTimeout> | null = null;
let outboxTimerAt = Infinity;
function runOutbox(): Outbox {
  if (outboxSingleton) return outboxSingleton;
  const ob = createOutbox({
    store: idbOutboxStore(),
    async send(table, rows, conflict, item) {
      const c = client();
      if (!c) return { error: { message: 'no backend' } };
      const put = (rs: Record<string, unknown>[]) => (conflict
        ? c.from(table).upsert(rs, { onConflict: conflict, ignoreDuplicates: true })
        : c.from(table).insert(rs));
      // THE GAME SESSION (R-SESSION-CF-01): a session game's run-end write goes to its session on the hub, which writes
      // it to Supabase with the game's other end writes, once. The replay still goes to Storage from here first (the
      // Worker holds no Storage credential). Anything but a clean accept (unreachable, refused) sends it directly below,
      // exactly as before: the rows are idempotent on their own keys, so a write the session also lands is stored once.
      if (item?.session) {
        const viaSession = table === 'run_telemetry' ? (await withStoredReplay(c, rows)) ?? rows : rows;
        const sent = await sessionCall(item.session, 'write', {
          item: { key: item.key, kind: item.kind, table, rows: viaSession.map(({ user_id: _u, ...r }) => r), ...(conflict ? { conflict } : {}) },
        });
        if (sent && sent.status === 200) return { error: null };
      }
      // REPLAYS IN STORAGE (R-REPLAY-STORAGE-01, replayStorage.ts): a telemetry row's replay goes to the `replays` bucket
      // and the row carries the pointer + head instead. ANY failure of that variant (no bucket / column yet, refused,
      // offline) falls straight back to the inline row in this same send, so the outbox's missing-column handling only
      // ever sees the inline row and can never drop the pointer of a replay it no longer carries.
      if (table === 'run_telemetry') {
        const stored = await withStoredReplay(c, rows);
        if (stored && !(await put(stored)).error) return { error: null };
      }
      const res = await put(rows);
      if (!res.error) return { error: null };
      const e = res.error as { code?: string; message?: string };
      return { error: { code: e.code, message: e.message, status: (res as { status?: number }).status } };
    },
    async report(kind, key, error, detail) {
      // rows: a write-only RPC returning void (nothing is read back).
      try { await client()?.rpc('report_write_failure', { p_kind: kind, p_key: key, p_error: error, p_detail: detail }); } catch { /* best-effort */ }
    },
    currentUserId,
    now: () => Date.now(),
    schedule(at) {
      if (typeof setTimeout === 'undefined' || at >= outboxTimerAt) return;
      if (outboxTimer) clearTimeout(outboxTimer);
      outboxTimerAt = at;
      outboxTimer = setTimeout(() => { outboxTimer = null; outboxTimerAt = Infinity; void flushRunOutbox(); }, Math.max(1000, at - Date.now()));
    },
  });
  if (typeof window !== 'undefined') window.addEventListener('online', () => { void ob.flush({ force: true }); });
  return (outboxSingleton = ob);
}

/** The telemetry rows with each replay moved into Storage (`<user_id>/...`), or null when there is nothing to move or
 *  any upload failed (the caller then sends the rows as they are). */
async function withStoredReplay(c: SupabaseClient, rows: Record<string, unknown>[]): Promise<Record<string, unknown>[] | null> {
  if (!rows.some((r) => r.replay != null)) return null;
  const out: Record<string, unknown>[] = [];
  for (const r of rows) {
    if (r.replay == null) { out.push(r); continue; }
    if (typeof r.user_id !== 'string') return null;
    const stored = await storeReplay(c, r.user_id, r.replay);
    if (!stored) return null;
    out.push({ ...r, replay: null, ...stored });
  }
  return out;
}

/** Retry every due run-end write of the current account (boot, identity, network return, the timer). */
export function flushRunOutbox(): Promise<void> {
  if (!remoteEnabled() || !currentUserId()) return Promise.resolve();
  return runOutbox().flush();
}

/** The run-end writes still waiting (tests, diagnostics). */
export const pendingRunWrites = (): Promise<OutboxItem[]> => (remoteEnabled() ? runOutbox().pending() : Promise.resolve([]));

/** Hand one run-end write to the outbox: stored, sent now when a session is live, retried until it lands. A write
 *  made with NO session (`offline`, or none live) waits for the next session and is adopted by it. Never throws. */
async function submitRunWrite(
  kind: OutboxKind, key: string, table: string, rows: Record<string, unknown>[], conflict: string | undefined, offline = false,
): Promise<void> {
  if (!remoteEnabled() || rows.length === 0) return;
  try {
    const session = !offline && currentUserId() ? lastSessionGame() : null;
    await runOutbox().submit({ kind, key, table, rows, ...(conflict ? { conflict } : {}), ...(offline || !currentUserId() ? { userId: null } : {}), ...(session ? { session } : {}) });
  } catch { /* storage trouble: the send above already went out when it could; never disrupt the end screen */ }
}

/** A DB row: the full `BoardSnapshot` lives in the `snapshot` jsonb column; the rest are denormalized so the
 *  dashboard can index / sort / patch-prune (`delete from boards where patch <> '…'`). */
const toRow = (b: BoardSnapshot) => ({
  // ACCOUNTS C1: the row's OWNER. RLS accepts an insert only when this equals `auth.uid()`, so a client can
  // no longer write rows attributed to anyone else. `author` below is now display-only — nothing joins on it.
  user_id: currentUserId(),
  patch: b.patch ?? 'unknown',
  wave: b.wave,
  hero_id: b.heroId,
  power: b.power,
  rating: b.rating ?? null,
  origin: b.origin ?? 'self',
  author: b.author ?? null,
  tribes: b.tribes ?? [],
  captured_at: b.capturedAt ?? null,
  seed: b.seed ?? null,
  snapshot: b, // the board's fight-ledger id travels inside here (b.id) — no separate column needed
});

/** A board on its way up, with its BOARD STRENGTH score (R-LOBBY-09) riding beside the snapshot. The score goes into
 *  its own columns (`strength_raw` / `strength_ref` / `strength_wave`), never into the snapshot jsonb, and it
 *  survives the offline queue with the board. */
export type BoardUpload = BoardSnapshot & {
  strengthScore?: StrengthScore;
  /** Strength v2 (2026-11-16): on the run's FINAL board only, its raw score against every later reference round
   *  (`boards.strength_carried`). */
  strengthCarried?: { ref: string; rounds: Record<string, number> };
  /** The board's ROUND SCORE (R-LOBBY-23, 2026-12-01): the fights it won or tied out of 100 against the 100 random
   *  boards of its own round, and the version of those sets (`boards.round_wins` / `boards.round_ref`). The server
   *  derives a recorded game's Mid Game and Final Board Strength from them. */
  roundScore?: { ref: string; wins: number };
};

/**
 * Upload a finished run's boards through the durable outbox (R-NET-OUTBOX-01). Never throws, never blocks the game.
 * IDEMPOTENT: the server's `boards.upload_key` is the board's own id (`snapshot.id`, stamped once at capture), unique
 * per account, so a retry after a timeout that committed stores nothing twice. NO DOWNGRADE: the row always carries
 * its `unrated` tag and its strength columns (the old ladder re-sent an UNRATED board without the tag on ANY error,
 * timeouts included, and it landed rated).
 */
export async function uploadBoards(boards: BoardUpload[], opts?: { unrated?: boolean; offline?: boolean; queue?: 'ranked' | 'unranked' }): Promise<void> {
  if (!client() || boards.length === 0) return;
  const rows = boards.map((b) => {
    const snap: BoardUpload = { ...b };
    delete snap.strengthScore;
    delete snap.strengthCarried;
    delete snap.roundScore;
    // `queue` (R-UNRANKED-04, `2026-12-12-unranked-queue.sql`) is named only when the caller knows it: the outbox drops a column
    // a server from before that SQL lacks, and the board's own snapshot carries `queue` for Unranked anyway.
    const row: Record<string, unknown> = { ...toRow(snap), unrated: opts?.unrated ?? false, ...(opts?.queue ? { queue: opts.queue } : {}) };
    delete row.user_id; // stamped at send time from the account the run was played under
    const s = b.strengthScore;
    const scored = s ? { ...row, strength_raw: s.raw, strength_ref: s.ref, strength_wave: s.wave } : row;
    // Only a board that has them names the column: a server from before 2026-11-23-strength-v2.sql has no such column,
    // and a short or unfinished run's upload must keep working against it.
    const carried = b.strengthCarried ? { ...scored, strength_carried: b.strengthCarried } : scored;
    // The same for the round score: only a board that has one names the columns (a server from before
    // 2026-12-11-round-score-bands.sql has neither, so that SQL must be applied before this client ships).
    return b.roundScore ? { ...carried, round_wins: b.roundScore.wins, round_ref: b.roundScore.ref } : carried;
  });
  const first = boards[0]!;
  const key = `boards:${first.id ?? `${first.author ?? 'anon'}|${first.heroId}|${first.seed ?? ''}|${first.capturedAt ?? ''}`}:${boards.length}`;
  // Boards without a client id (legacy captures) cannot be deduped by key: a plain insert, as before.
  const keyed = boards.every((b) => typeof b.id === 'string' && b.id.length > 0);
  await submitRunWrite('boards', key, TABLE, rows, keyed ? 'user_id,upload_key' : undefined, opts?.offline);
}

// ── The shared opponent pool ──────────────────────────────────────────────────────────────────────────────
// 2026-09-28: per-request timeout + retry, a last-good IndexedDB cache, a background retry, and a lobby launch
// that waits for it (`opponentPool/poolGate.ts`).
// 2026-09-29 (R-LOBBY-08): the pool is a uniform random sample of WHOLE RUNS, chosen server-side by the
// `pool_runs_sample` RPC (one row per run, every board of it), with a client-side whole-run fallback until the
// owner has run supabase/migrations/2026-09-29-pool-whole-runs.sql. It replaces the per-wave pull (newest 120
// boards of each wave), which cut older runs in half: their early waves fell outside the cut, and a lobby seat
// served a wave-10 board on round 5. See `opponentPool/poolFetch.ts`.
let poolLoaderSingleton: PoolLoader | null = null;

/** The player's matchmaking band (R-LOBBY-09), provided by the store once it exists (`setPoolBandProvider`); before
 *  that, `bandFallback` (the stored profile) answers, so the startup load already asks for the right band. */
let poolBandProvider: (() => StrengthBand | null) | null = null;
let bandFallback: () => StrengthBand | null = () => null;
export function setPoolBandProvider(fn: () => StrengthBand | null, fallback?: () => StrengthBand | null): void {
  poolBandProvider = fn;
  if (fallback) bandFallback = fallback;
}
export function setPoolBandFallback(fn: () => StrengthBand | null): void { bandFallback = fn; }
const currentPoolBand = (): StrengthBand | null => {
  try { return (poolBandProvider ?? bandFallback)(); } catch { return null; }
};

/** The pool's band. A set with few games of its own (`setTakesBand`) asks for ALL of them, whatever the player's rank
 *  (owner 2026-12-12: "favor all cascades snapshots"); with none that takes a band, the pool has none. */
const liveSetPoolBand = (): StrengthBand | null => (liveSets().some((s) => setTakesBand(s.id)) ? currentPoolBand() : null);

/** What the pool mirror answered this session (R-POOL-MIRROR-01; the measurement probe and the tests read it). */
export const poolMirrorStats = { keys: 0, boards: 0, fallbacks: 0 };

/** DEV: what the per-run pool cache did this session (`window.__ascentPoolCache`). */
export const poolRunCacheStats: DeltaStats = { calls: 0, runs: 0, hits: 0, fetched: 0, fallbacks: 0 };

const poolErr = (e: { code?: string; message: string } | null) => (e ? { code: e.code, message: e.message } : null);
/** The boards of named runs: the hub's mirror first, then Supabase. */
const poolBoards = (c: SupabaseClient): DeltaRpc['boards'] => async (ids, signal) => {
  if (await prefetchSessionConfig()) {
    const m = await mirrorRpc<never>('boards', { ids });
    if (!m.error) { poolMirrorStats.boards += 1; return m; }
    poolMirrorStats.fallbacks += 1;
  }
  // rows: one per id asked for (POOL_BOARDS_CHUNK = 100 at a time; the RPC refuses more than 300).
  const res = await c.rpc('pool_runs_boards', { p_ids: ids }).abortSignal(signal);
  return { data: (res.data ?? null) as never, error: poolErr(res.error) };
};

function poolApi(c: SupabaseClient): PoolApi {
  const err = poolErr;
  // SUPABASE CLEANUP P1.5 (owner 2026-10-28, "yes, cache them"): the same draw as `pool_runs_sample`, but only the runs
  // this device does not already hold cross the wire (`opponentPool/poolRunCache.ts`). Falls back to the whole-run
  // sample on a server without the delta SQL.
  const sample = cachedSample({
    async keys(args, signal) {
      // THE POOL MIRROR (R-POOL-MIRROR-01): with the session switch on, the hub answers the same draw from its copy of
      // the pool (no Supabase read). A cold or unreachable mirror falls through to Supabase, as before.
      if (await prefetchSessionConfig()) {
        const m = await mirrorRpc<never>('keys', args as unknown as Record<string, unknown>);
        if (!m.error) { poolMirrorStats.keys += 1; return m; }
        poolMirrorStats.fallbacks += 1;
      }
      // rows: one per RUN (at most p_limit, the RPC caps itself at 300): ids, strengths and the content rev, no boards.
      const res = await c.rpc('pool_runs_sample_keys', args).abortSignal(signal);
      return { data: (res.data ?? null) as never, error: err(res.error) };
    },
    boards: poolBoards(c),
    async sample(args, signal) {
      // rows: one row per RUN, at most p_limit (POOL_SAMPLE_RUNS = 150; the RPC caps itself at 300), each run whole.
      const res = await c.rpc('pool_runs_sample', args).abortSignal(signal);
      return { data: (res.data ?? null) as never, error: err(res.error) };
    },
  }, idbRunCache(), {}, () => Date.now(), poolRunCacheStats);
  if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __ascentPoolCache?: DeltaStats }).__ascentPoolCache = poolRunCacheStats;
  return {
    sample,
    async lightPage(patchPrefix, from, to, signal) {
      const res = await c.from(TABLE).select('author,hero_id,seed,wave,user_id,set_id:snapshot->>setId')
        .like('patch', `${patchPrefix}%`).order('id', { ascending: true }).range(from, to).abortSignal(signal);
      return { data: (res.data ?? null) as never, error: res.error ? { code: res.error.code, message: res.error.message } : null };
    },
    async boardsForSeeds(patchPrefix, seeds, signal) {
      // EVERY board of these runs (R-NET-01): 40 runs x up to ~20 boards can pass the 1,000-row cap.
      const res = await fetchAllRows<{ snapshot: BoardSnapshot; user_id: string | null }>((from, to) => c.from(TABLE).select('snapshot,user_id')
        .like('patch', `${patchPrefix}%`).in('seed', seeds).order('id', { ascending: true }).range(from, to).abortSignal(signal));
      return { data: res.data as never, error: res.error ? { code: res.error.code, message: res.error.message } : null };
    },
  };
}

/** The session's pool loader, or null when no backend is configured (offline builds, tests). */
export function opponentPoolLoader(patchPrefix = POOL_PATCH_PREFIX): PoolLoader | null {
  if (poolLoaderSingleton) return poolLoaderSingleton;
  const c = client();
  if (!c) return null;
  const api = poolApi(c);
  const session: PoolFetchSession = { rpcMissing: false };
  const loader = createPoolLoader({
    patchPrefix,
    // The pool answers only a session (sessionReady above): a first boot waits for its sign-in before sampling.
    fetchRuns: async (signal) => {
      await sessionReady();
      const got = await fetchLivePool(api, { patchPrefix, random: Math.random, band: liveSetPoolBand() }, signal, session);
      // SNAPSHOT FALLBACK (R-LOBBY-FALLBACK-01): the live set's fill games arrive with its own sample, so a pool that
      // reports ready can seat a whole table. Best effort: without them the table fills with generated seats.
      // Each Season 1 place short of games of its own borrows here too (R-SEASON-04).
      await Promise.all(liveSets().map((s) => ensureSnapshotFallbackPool(s.id, patchPrefix, got.own.get(s.id))));
      return got;
    },
    band: liveSetPoolBand,
    registerRuns: registerOpponentRuns,
    cache: idbPoolCache(),
    setId: () => activeSet().id,
    keepSets: () => liveSets().map((s) => s.id),
    now: () => Date.now(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    schedule: (fn, ms) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); },
  });
  if (typeof window !== 'undefined') window.addEventListener('online', () => loader.onOnline());
  poolLoaderSingleton = loader;
  return loader;
}

let trialPoolSingleton: TrialPool | null = null;

/** THE UNRANKED POOL (R-UNRANKED-06): the session's fetcher of the all-lanes Unranked sample, or null without a backend. */
export function opponentTrialPool(patchPrefix = POOL_PATCH_PREFIX): TrialPool | null {
  if (trialPoolSingleton) return trialPoolSingleton;
  const c = client();
  if (!c) return null;
  const api = poolApi(c);
  const session: PoolFetchSession = { rpcMissing: false };
  trialPoolSingleton = createTrialPool({
    // No band: seat selection applies the player's band to what arrives (R-UNRANKED-02); an Unranked run has no
    // percentile strength to band the draw by anyway (it is judged by its round scores at the table).
    fetchRuns: async (pool, setId, signal) => {
      await sessionReady();
      return fetchPoolRuns(api, { setId, patchPrefix, random: Math.random, band: null, pool }, signal, session);
    },
    registerRuns: registerOpponentRuns,
    now: () => Date.now(),
    schedule: (fn, ms) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); },
  });
  return trialPoolSingleton;
}

let fallbackPoolSingleton: TrialPool | null = null;
const FALLBACK_LANE_OWN = 'fallback-own';
const FALLBACK_LANE_FILL = 'fallback-fill';
const FALLBACK_LANE_BORROW = 'fallback-borrow';

/**
 * SNAPSHOT FALLBACK (owner 2026-12-12, R-LOBBY-FALLBACK-01): the opponents of a table of a set that names a fallback
 * (`SetDef.snapshotFallback`; Cascades fills with The Outskirts' Bronze games). Two Ranked samples, fetched once per
 * session and refreshed like a trial's lane: the fallback set's games in the named medal's band, and, when `setId` is
 * not the live set (the pool loader already holds the live set's), every game of `setId` itself. Seat selection does
 * the favouring (`seatRunLobby`: own set first). Resolves at once for a set without a fallback or with no backend;
 * never rejects.
 *
 * A Season 1 place (`SetDef.borrowsNewest`, R-SEASON-04) borrows the newest games of the season's other places that fit its tribes
 * (`fetchBorrowed`), unless `own` says its own sample already holds plenty.
 */
export async function ensureSnapshotFallbackPool(setId: SetId | undefined | null, patchPrefix = POOL_PATCH_PREFIX, own = 0): Promise<void> {
  const fb = snapshotFallbackOf(setId);
  const borrows = !!setId && !!SETS[setId]?.borrowsNewest && own < OWN_ENOUGH;
  const ownLane = !!setId && !liveSets().some((s) => s.id === setId); // the loader holds every live set's
  if (!setId || (!fb && !borrows)) return;
  const c = client();
  if (!c) return;
  if (!fallbackPoolSingleton) {
    const api = poolApi(c);
    const session: PoolFetchSession = { rpcMissing: false };
    fallbackPoolSingleton = createTrialPool({
      fetchRuns: async (lane, set, signal) => {
        await sessionReady();
        if (lane === FALLBACK_LANE_BORROW) {
          return fetchBorrowed({
            api, boards: poolBoards(c), store: idbRunCache(), now: () => Date.now(), stats: poolRunCacheStats,
            // rows: one per run, at most p_limit (the RPC caps itself at 100): ids, strengths and the content rev, no boards.
            newestKeys: async (args, sig) => { const r = await c.rpc('pool_runs_newest_keys', args).abortSignal(sig); return { data: (r.data ?? null) as never, error: poolErr(r.error) }; },
          }, set, { patchPrefix, random: Math.random }, signal, session);
        }
        const band = lane === FALLBACK_LANE_FILL ? STRENGTH_BANDS[snapshotFallbackOf(setIdOfFill.get(set) ?? null)?.rank ?? 'Bronze'] : null;
        return fetchPoolRuns(api, { setId: set, patchPrefix, random: Math.random, band }, signal, session);
      },
      registerRuns: registerOpponentRuns,
      now: () => Date.now(),
      schedule: (fn, ms) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); },
    });
  }
  if (fb) setIdOfFill.set(fb.setId, setId);
  try {
    await Promise.all([
      fb ? fallbackPoolSingleton.ensure(FALLBACK_LANE_FILL, fb.setId) : null,
      borrows ? fallbackPoolSingleton.ensure(FALLBACK_LANE_BORROW, setId) : null,
      ownLane ? fallbackPoolSingleton.ensure(FALLBACK_LANE_OWN, setId) : null,
    ]);
  } catch { /* best effort: the table fills with generated seats */ }
}
/** Which set asked for a fill set's games last (the fill lane's band is that set's `snapshotFallback.rank`). */
const setIdOfFill = new Map<SetId, SetId>();

/** Fetch (or reuse) the opponents of an Unranked game of trial `trialId`: EVERY lane of the trial's set, Ranked and
 *  every trial (`ALL_POOLS`; owner 2026-12-03: "it'll just pull snapshots from both unranked and ranked snapshots.",
 *  R-UNRANKED-06). Resolves at once with no backend or no such trial; never rejects. Started when the trial's hero
 *  picker opens and awaited under the launch curtain (HeroLaunchCurtain). */
export async function ensureTrialPool(trialId: string | undefined | null): Promise<TrialPoolState | null> {
  const trial = trialById(trialId);
  // The standard Unranked game (R-UNRANKED-07) plays Ranked's own table: the Ranked pool already on hand, nothing to fetch.
  if (!trial || trial.rankedTable || !trial.setId) return null;
  const pool = opponentTrialPool();
  if (!pool) return null;
  const ask = unrankedPoolRequest({ setId: trial.setId });
  return pool.ensure(ask.pool, ask.setId);
}

/**
 * Fetch the shared pool for the current patch and register it into the static opponent pool. Best-effort;
 * resolves to how many boards arrived (0 with no backend). `patchPrefix` matches by build VERSION (e.g.
 * `"0.1.0+"`) so per-commit SHA churn doesn't hide your own boards. The first call is the startup load; later
 * calls (the between-runs refresh) draw a fresh sample of whole runs, and registration dedupes.
 */
export async function fetchAndRegisterPool(patchPrefix?: string): Promise<number> {
  clearRetiredBoardRecordsCache(); // P1.4: the archived board_results window left in IndexedDB, deleted once
  const loader = opponentPoolLoader(patchPrefix);
  if (!loader) return 0;
  const refresh = loader.state().status !== 'idle';
  const s = await loader.load(refresh ? { ...STARTUP_LOAD, refresh: true } : STARTUP_LOAD);
  return s.boards;
}

// ── Runs / leaderboard (victories) ─────────────────────────────────────────────────────────────
// A completed VICTORY run logs a row in the `runs` table for the leaderboard — the hero/author/wave + the
// final winning warband (shown on hover). Separate from `boards` (which feeds the opponent pool). Same
// no-op-when-unconfigured, fire-and-forget, never-throws contract.

/** One leaderboard entry (a victory run), shaped for the UI. */
export interface VictoryRow {
  /** 'lobby' for rows logged since the 2026-07-31 rework (read from board.mode); undefined = pre-rework. */
  mode?: string;
  heroId: string;
  author?: string;
  wave: number;
  date: string; // YYYY-MM-DD
  board: BoardSnapshot | null; // the final winning warband, for the end-screen-style hover reveal
  /** Per-round result spread — one char per round: 'W' | 'L' | 'D' (e.g. "LLWLWWW…"). The leaderboard renders
   *  it as the round-by-round W/L badges. Undefined for rows logged before the `history` column existed. */
  history?: string;
  /** ISO timestamp the row was created — the "most recent" sort key. */
  createdAt?: string;
  /** The final board's fight-ledger id (`board_id`) — the leaderboard looks up this slot's round-17 win record
   *  by it. Undefined for rows logged before win-tracking shipped (they just show no record). */
  boardId?: string;
}

/** Log a completed victory run for the leaderboard. Fire-and-forget; never throws / blocks. */
export async function uploadVictory(v: {
  heroId: string; author?: string; wave: number; wins: number; seed: number;
  board: BoardSnapshot | null; patch: string; capturedAt: string; history?: string;
  /** 'lobby' — the only mode that logs a victory since 2026-07-31. Carried INSIDE the board jsonb (as
   *  `board.mode`) so no schema migration is needed; the reader filters on it. */
  mode?: string;
  /** C2 offline queue — a victory logged offline is tagged unrated (forward-looking for the C3 audit). */
  unrated?: boolean;
}): Promise<void> {
  const c = client();
  if (!c) return;
  if (!currentUserId()) { enqueueUpload('victory', v); return; }
  try {
    const board = v.board ? { ...v.board, mode: v.mode } : v.board;
    const row = {
      user_id: currentUserId(), // ACCOUNTS C1 — the row's owner (RLS checks it); `author` is display-only
      patch: v.patch, hero_id: v.heroId, author: v.author ?? null, wave: v.wave,
      wins: v.wins, result: 'victory', seed: v.seed, board, captured_at: v.capturedAt,
      history: v.history ?? null,
      // The leaderboard slot's fight-ledger id lives inside board.id (the jsonb) — no separate column, so this
      // insert stays compatible with a pre-migration `runs` table (only the new board_results table is required).
    };
    // `unrated` is a C2b column — send it, and retry WITHOUT it on a DB that hasn't run the migration.
    const res = await c.from('runs').insert([{ ...row, unrated: v.unrated ?? false }]);
    if (res.error) await c.from('runs').insert([row]);
  } catch {
    /* best-effort — leaderboard logging must never disrupt the end screen */
  }
}

/** Fetch THIS player's server-side rating from `profiles` (by author name) — null when absent/offline. The
 *  server value is authoritative (owner control 2026-07-31): the store adopts it over the local profile at
 *  launch, so editing the row in Supabase overrides any client. */
// `_author` is deliberately UNUSED since C1 — the row is selected by `user_id`, not by name. Kept in the
// signature so callers read unchanged and because C2's handle model wants it back.
export async function fetchPlayerRating(_author: string): Promise<number | null | undefined> {
  const c = client();
  const userId = currentUserId();
  // ACCOUNTS C1: look the rating up by USER, not by display name. Looking it up by name meant renaming
  // yourself to another player's name ADOPTED their rating — the read side of the same hole the write side
  // had. With no identity there is no rating to adopt, so report "couldn't ask" rather than guessing.
  //
  // THREE-WAY RESULT (owner report 2026-08-19: a wiped `profiles` table left every client showing its old
  // local rating). The caller has to tell "the server has no rating for me" apart from "I couldn't reach the
  // server", because those want opposite handling — adopt-fresh vs keep-local:
  //   • `undefined` — COULDN'T ASK (no backend configured, no session, query error, timeout). Keep local.
  //   • `null`      — ASKED AND ANSWERED: no row, or a row with no usable rating. The server says unranked.
  //   • `number`    — this account's authoritative rating.
  if (!c || !userId) return undefined;
  try {
    const timeout = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), FETCH_TIMEOUT_MS));
    const result = await Promise.race([
      Promise.resolve(c.from('profiles').select('rating').eq('user_id', userId).limit(1)),
      timeout,
    ]);
    if (!result || result.error) return undefined;   // timed out / query failed — we never got an answer
    if (!result.data?.length) return null;           // answered: this account has no profile row
    const rating = (result.data[0] as { rating?: unknown }).rating;
    return typeof rating === 'number' && Number.isFinite(rating) ? rating : null;
  } catch {
    return undefined;
  }
}

/** Fetch the latest `limit` victory runs (newest first) for the leaderboard. Best-effort + time-boxed; [] on
 *  any failure / no backend. */
export async function fetchVictories(limit = 20): Promise<VictoryRow[]> {
  const c = await sessionClient();
  if (!c) return [];
  try {
    const request = Promise.resolve(
      // `*` (not an explicit column list) keeps the query resilient if `history` hasn't been added to the table
      // yet (a pre-migration project) — a missing column is then simply absent, not a whole-query error.
      c.from('runs').select('*')
        .eq('result', 'victory').order('created_at', { ascending: false }).limit(limit),
    );
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const result = await Promise.race([request, timeout]);
    if (!result || result.error || !result.data) return [];
    return (result.data as Array<{ hero_id: string; author: string | null; wave: number; board: (BoardSnapshot & { mode?: string }) | null; history?: string | null; captured_at: string | null; created_at: string | null }>)
      .map((r) => ({
        mode: r.board?.mode ?? undefined, // 'lobby' since the 2026-07-31 rework; pre-rework rows have none
        heroId: r.hero_id,
        author: r.author ?? undefined,
        wave: r.wave,
        date: (r.captured_at ?? r.created_at ?? '').slice(0, 10),
        board: r.board ?? null,
        history: r.history ?? undefined,
        createdAt: r.created_at ?? undefined,
        boardId: r.board?.id ?? undefined, // the fight-ledger id lives inside the board jsonb
      }));
  } catch {
    return [];
  }
}

// ── Run telemetry (player balance report) ───────────────────────────────────────────────────────────────────
// One row per finished Ascent run: what the player was OFFERED + PICKED (heroes, quests, runes, minions) + the
// outcome, reconstructed from the run's replay at run-end. The in-app Balance Report fetches recent rows and
// aggregates them client-side into real offer/pick/win/avg tables. Same fire-and-forget / no-op-when-unconfigured
// / never-throws contract; dormant until the `run_telemetry` table is migrated (see schema.sql).

/**
 * Upload one finished run's telemetry through the durable outbox (R-NET-OUTBOX-01); never throws / blocks.
 * `meta.uploadKey` (the run's seed + finish time) is the row's idempotency key (`run_telemetry.upload_key`, unique per
 * account): a retry never stores the run twice. The FULL row always goes up: the old 6-rung ladder re-sent poorer
 * rows on ANY error (10 rows lost their set / source / derivation stamps in 16 days); a column is dropped now only
 * when the server names it as missing.
 */
export async function uploadRunTelemetry(
  t: RunTelemetry,
  meta: { author?: string; patch: string; derived?: DerivedRun; replay?: unknown; uploadKey?: string },
  opts?: { offline?: boolean },
): Promise<void> {
  if (!client()) return;
  const base = {
    // ACCOUNTS C1: `user_id` (the row's owner, RLS checks it) is stamped at send time; `author` is display-only.
    patch: meta.patch, author: meta.author ?? null,
    // `mode` rides INSIDE hero_offer's jsonb (as a tagged first entry) — no schema migration needed. The
    // reader strips it back out. Cleaner than a new column given the pre-migration fallback dance below.
    hero_id: t.heroId, hero_offer: t.mode ? [`mode:${t.mode}`, ...t.heroOffer] : t.heroOffer, won: t.won, wins: t.wins,
    offered_quests: t.offeredQuests, picked_quests: t.pickedQuests, quest_turns: t.questTurns,
    offered_runes: t.offeredRunes, picked_runes: t.pickedRunes,
    offered_cards: t.offeredCards, bought_cards: t.boughtCards,
    tier_by_wave: t.tierByWave,
    placement: t.placement ?? null, // lobby finish 1-8; null on any non-lobby row
  };
  try {
    // The row is assembled in its historical layers (each was one migration); all of them exist in production.
    const withSplit = {
      ...base,
      discover_offered_cards: t.discoverOfferedCards, discover_bought_cards: t.discoverBoughtCards,
    };
    const withBuys = { ...withSplit, buy_events: t.buyEvents ?? [] };
    const withDerived = meta.derived
      ? { ...withBuys, derived: meta.derived, replay: meta.replay ?? null, content_revision: meta.derived.contentRevision }
      : withBuys;
    // 2026-09-22: the SET + SOURCE stamps (the Balance Report reads one set and never a sandbox row). A MISSING
    // stamp stays null: the reader treats null as legacy, and a caller that forgot the stamp must never be labelled
    // ladder.
    const withSet = { ...withDerived, set_id: t.setId ?? null, source: t.source ?? null, ...(t.queue ? { queue: t.queue } : {}) };
    // 2026-10-28 (R-NET-OUTBOX-01): the full row, always. The ladder that used to walk down from here re-sent a
    // poorer row on ANY error (a timeout included), which is how stamps went missing; the outbox drops a column only
    // when the server names it as missing, and retries everything else.
    const row: Record<string, unknown> = meta.uploadKey ? { ...withSet, upload_key: meta.uploadKey } : withSet;
    const key = `telemetry:${meta.uploadKey ?? `${t.heroId}|${meta.patch}|${Date.now()}`}`;
    await submitRunWrite('telemetry', key, 'run_telemetry', [row], meta.uploadKey ? 'user_id,upload_key' : undefined, opts?.offline);
  } catch {
    /* best-effort — telemetry must never disrupt the end screen */
  }
}

/** The Balance Report's select ladder — richest first. Each rung drops the columns of one migration, NEWEST
 *  migration first, so a backend that has not run a migration answers from the rung below it (PostgREST
 *  rejects an unknown column in `select=` with 42703; a walk that never dropped the newest columns first
 *  would error on every rung and empty the whole report). Exported for tests. */
const BALANCE_BASE = 'id, created_at, patch, author, hero_id, hero_offer, won, wins, offered_quests, picked_quests, quest_turns, offered_runes, picked_runes, offered_cards, bought_cards, tier_by_wave';
const BALANCE_SPLIT = `${BALANCE_BASE}, discover_offered_cards, discover_bought_cards`; // 2026-07-15
const BALANCE_BUYS = `${BALANCE_SPLIT}, buy_events`; // 2026-07-16
const BALANCE_PLACE = `${BALANCE_BUYS}, placement`; // 2026-08-02
/** 2026-10-03 (the export fix): small pieces of `derived` the report needs on EVERY row, read as JSON paths so a row
 *  past the derived cap (or before stage two lands) still knows its live final wave (to clamp its tier series),
 *  whether its flat fields were captured live, its regime stamp and its band, and (2026-10-06, R-TELEMETRY-RANK-01)
 *  the player's rank at game start. A path a payload lacks reads null (an old row's rank then reads as unknown). */
/** 2026-11-19 (R-TELEMETRY-ANCIENT-01): the Ancient stamps, read as JSON paths like the scalars above: on/off, the
 *  pick ({ id, heroId, wave }), the three offered ids, the wave the offer opened, and the run seed (a number) so a row
 *  that predates offer capture can have its seeded offer rebuilt. A few dozen bytes per row; no column, no SQL. A
 *  payload without them reads null, which the report shows as "no Ancient data". */
const BALANCE_ANCIENT_SCALARS = 'derived_ancients:derived->ancients, derived_ancient:derived->ancient, derived_ancient_offer:derived->ancientOffer, derived_ancient_offer_wave:derived->ancientOfferWave, derived_seed:derived->seed, derived_offer_times:derived->offerTimes, derived_hero_rerolled:derived->>heroRerolled, derived_sell_events:derived->sellEvents';
const BALANCE_DERIVED_SCALARS = 'derived_final_wave:derived->finalWave, derived_capture:derived->capture, derived_regime:derived->regime, derived_lobby_pool:derived->lobbyPool, derived_rank_at_start:derived->rankAtStart, ' + BALANCE_ANCIENT_SCALARS;
/** 2026-08-05: `content_revision` arrived in the same migration as the `derived` jsonb, so this rung ALSO reads
 *  the two stamps the client writes INSIDE derived (`derived->>setId`, `derived->>source`): two short scalars
 *  per row, never the payload. A row uploaded by a 2026-09-22 client to a table that still lacks the columns
 *  then reads as stamped rather than as legacy, until the owner's migration lands the columns proper. */
const BALANCE_REV = `${BALANCE_PLACE}, content_revision, derived_set:derived->>setId, derived_source:derived->>source, ${BALANCE_DERIVED_SCALARS}`;
const BALANCE_STAMPS = `${BALANCE_REV}, set_id, source`; // 2026-09-22 — the set + source stamps as columns
/** 2026-09-23: `player_key`, a server-side md5 of `user_id` generated by Postgres. The basis of every unique-
 *  player count; on a backend without it the rung below answers and the report counts display names, a proxy,
 *  and says so (`RunTelemetryFetch.playerKeyBasis`). */
const BALANCE_PLAYER = `${BALANCE_STAMPS}, player_key`;
export const BALANCE_SELECTS: readonly string[] = [
  BALANCE_PLAYER,
  BALANCE_STAMPS,
  BALANCE_REV,
  BALANCE_PLACE,
  BALANCE_BUYS,
  BALANCE_SPLIT,
  BALANCE_BASE,
];
/** The Balance Report is a dev panel reading a multi-megabyte table, not a boot-path fetch: it gets a longer
 *  box than `FETCH_TIMEOUT_MS`, and the derived query longer still. */
const BALANCE_FLAT_TIMEOUT_MS = 12000;
const BALANCE_DERIVED_TIMEOUT_MS = 45000;
const balanceTimeout = (ms: number): Promise<null> => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

/** The flat fetch's coverage (the honest-associations pass, 2026-09-22): PostgREST caps any single query at the
 *  server's max-rows (1000 by default) whatever `.limit()` asks, so the eligible rows are PAGED with `.range()`
 *  until a short page or the cap. `truncated` = the cap stopped the walk: the report is then a bounded
 *  preview and the export must say so, never "all". */
export interface RunTelemetryFetch {
  rows: RunTelemetryRow[];
  fetched: number;
  truncated: boolean;
  cap: number;
  pageSize: number;
  /** Which key the rows carry for unique-player counts: `playerKey` when the select that answered read the
   *  `player_key` column, else `displayName` (an un-migrated backend; the report labels the proxy). */
  playerKeyBasis: PlayerKeyBasis;
}
/** The default cap and page: 5 pages of the server's default max-rows. ~10 KB per flat row today, so the cap
 *  is ~50 MB of JSON at the very most; the live table is 114 rows. */
export const BALANCE_FLAT_CAP = 5000;
export const BALANCE_FLAT_PAGE = 1000;

/** Fetch the run-telemetry rows (newest first) for the player Balance Report: the FLAT columns only, `derived`
 *  left null, paged until a short page or `cap`. The derived payloads are the heavy half and are fetched
 *  afterwards, by id, for the rows the report actually reads (`fetchRunDerived`). Best-effort + time-boxed;
 *  no rows on any failure / no backend / un-migrated table. The set / ladder filtering happens in `@game/sim`'s
 *  `applyReportFilters`, on the caller's side, so the export and the screen share one path. */
export async function fetchRunTelemetry(opts: { cap?: number; pageSize?: number; fromIso?: string | null; toIso?: string | null } = {}): Promise<RunTelemetryFetch> {
  const cap = opts.cap ?? BALANCE_FLAT_CAP;
  const pageSize = Math.min(opts.pageSize ?? BALANCE_FLAT_PAGE, cap);
  const empty: RunTelemetryFetch = { rows: [], fetched: 0, truncated: false, cap, pageSize, playerKeyBasis: 'displayName' };
  const c = await sessionClient();
  if (!c) return empty;
  try {
    // THE DATE RANGE (2026-11-19) filters ON THE SERVER: `created_at >= fromIso` and `< toIso` (exclusive), so a narrow
    // window downloads only its own rows (Free-plan egress) and the cap counts rows in range, not rows overall.
    const query = (select: string, from: number) => {
      // rows: paged by the .range(from, from + pageSize - 1) below, pageSize <= BALANCE_FLAT_PAGE (1000), until a short page or the cap.
      let q = c.from('run_telemetry').select(select);
      if (opts.fromIso) q = q.gte('created_at', opts.fromIso);
      if (opts.toIso) q = q.lt('created_at', opts.toIso);
      return Promise.race([
      Promise.resolve(q.order('created_at', { ascending: false }).range(from, from + pageSize - 1)),
      balanceTimeout(BALANCE_FLAT_TIMEOUT_MS),
    ]);
    };
    // Walk the ladder on the FIRST page: a query ERROR (an unknown column on this backend) tries the next,
    // plainer select; a timeout or a clean answer ends the walk. Later pages reuse the select that answered.
    let result: Awaited<ReturnType<typeof query>> = null;
    let select = BALANCE_SELECTS[0]!;
    for (const s of BALANCE_SELECTS) {
      select = s;
      result = await query(s, 0);
      if (!result || !result.error) break;
    }
    if (!result || result.error || !result.data) return empty;
    const raw: Array<Record<string, unknown>> = [...(result.data as unknown as Array<Record<string, unknown>>)];
    let truncated = false;
    // Page on while the page came back full and the cap has room. A page that fails or times out ends the walk
    // with what landed so far, flagged as truncated (never silently short).
    while (result.data.length === pageSize) {
      if (raw.length >= cap) { truncated = true; break; }
      result = await query(select, raw.length);
      if (!result || result.error || !result.data) { truncated = true; break; }
      raw.push(...(result.data as unknown as Array<Record<string, unknown>>));
    }
    if (raw.length > cap) { raw.length = cap; truncated = true; }
    // The select list is built at runtime (columns are dropped on a pre-migration DB), so supabase-js can't
    // infer a row type and falls back to `GenericStringError[]` — go via `unknown` and read the columns by hand.
    const rows = raw.map((r) => {
      const id = typeof r.id === 'number' ? r.id : null;
      // The stamps: the column when the backend has it, else the copy the client wrote inside `derived`
      // (read as two scalars on the rung above); absent on a genuinely legacy row, which then reads as set 1.
      const setId = typeof r.set_id === 'string' ? (r.set_id as SetId) : typeof r.derived_set === 'string' ? (r.derived_set as SetId) : undefined;
      const source = typeof r.source === 'string' ? (r.source as TelemetrySource) : typeof r.derived_source === 'string' ? (r.derived_source as TelemetrySource) : undefined;
      // The 2026-10-03 scalars (absent on a payload that predates them, and on the rungs below BALANCE_REV).
      const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
      const finalWave = typeof r.derived_final_wave === 'number' ? r.derived_final_wave : null;
      const capture = isObj(r.derived_capture) ? (r.derived_capture as unknown as TelemetryCapture) : undefined;
      const regime = isObj(r.derived_regime) ? (r.derived_regime as unknown as RunRegime) : undefined;
      const lobbyPool = isObj(r.derived_lobby_pool) ? (r.derived_lobby_pool as unknown as LobbyPoolTelemetry) : undefined;
      const rankAtStart = parseRankAtStart(r.derived_rank_at_start) ?? undefined; // absent / malformed = unknown rank
      const ancientStamp = parseAncientScalars(r);
      return {
        id,
        createdAt: (r.created_at as string | null) ?? null,
        patch: (r.patch as string | null) ?? null,
        author: (r.author as string | null) ?? null,
        playerKey: typeof r.player_key === 'string' && r.player_key ? r.player_key : null,
        contentRevision: (r.content_revision as string | null) ?? null,
        derived: null, // joined afterwards by `fetchRunDerived`, for the rows the report reads
        mode: (((r.hero_offer as string[]) ?? []).find((h) => h.startsWith('mode:')) ?? '').slice(5) || undefined,
        ...(setId ? { setId } : {}),
        ...(source ? { source } : {}),
        heroId: (r.hero_id as string) ?? '',
        heroOffer: ((r.hero_offer as string[]) ?? []).filter((h) => !h.startsWith('mode:')),
        won: !!r.won,
        wins: (r.wins as number) ?? 0,
        offeredQuests: (r.offered_quests as string[]) ?? [],
        pickedQuests: (r.picked_quests as string[]) ?? [],
        questTurns: (r.quest_turns as Record<string, number>) ?? {},
        offeredRunes: (r.offered_runes as string[]) ?? [],
        pickedRunes: (r.picked_runes as string[]) ?? [],
        offeredCards: (r.offered_cards as string[]) ?? [],
        boughtCards: (r.bought_cards as string[]) ?? [],
        discoverOfferedCards: (r.discover_offered_cards as string[]) ?? [],
        discoverBoughtCards: (r.discover_bought_cards as string[]) ?? [],
        tierByWave: (r.tier_by_wave as number[]) ?? [],
        buyEvents: (r.buy_events as { id: string; wave: number; src: 'shop' | 'discover' }[]) ?? undefined,
        placement: (r.placement as number | null) ?? undefined,
        finalWave,
        ...(capture ? { capture } : {}),
        ...(regime ? { regime } : {}),
        ...(lobbyPool ? { lobbyPool } : {}),
        ...(rankAtStart ? { rankAtStart } : {}),
        ...ancientStamp,
      };
    });
    return { rows, fetched: rows.length, truncated, cap, pageSize, playerKeyBasis: select === BALANCE_PLAYER ? 'playerKey' : 'displayName' };
  } catch {
    return empty;
  }
}

/** The Ancient scalars of one flat row (R-TELEMETRY-ANCIENT-01), shape-checked: anything malformed is dropped, so an
 *  odd payload reads as "no Ancient data" rather than breaking the report. Exported for tests. */
export function parseAncientScalars(r: Record<string, unknown>): Pick<RunTelemetryRow, 'ancients' | 'ancient' | 'ancientOffer' | 'ancientOfferWave' | 'seed' | 'offerTimes' | 'heroRerolled' | 'sellEvents'> {
  const out: Pick<RunTelemetryRow, 'ancients' | 'ancient' | 'ancientOffer' | 'ancientOfferWave' | 'seed' | 'offerTimes' | 'heroRerolled' | 'sellEvents'> = {};
  if (r.derived_ancients === true) out.ancients = true;
  const a = r.derived_ancient as { id?: unknown; heroId?: unknown; wave?: unknown } | null | undefined;
  if (a && typeof a === 'object' && typeof a.id === 'string' && typeof a.heroId === 'string') {
    out.ancient = { id: a.id as NonNullable<RunTelemetryRow['ancient']>['id'], heroId: a.heroId, ...(typeof a.wave === 'number' ? { wave: a.wave } : {}) };
  }
  if (Array.isArray(r.derived_ancient_offer) && r.derived_ancient_offer.every((x) => typeof x === 'string')) out.ancientOffer = r.derived_ancient_offer as string[];
  if (typeof r.derived_ancient_offer_wave === 'number') out.ancientOfferWave = r.derived_ancient_offer_wave;
  if (typeof r.derived_seed === 'number') out.seed = r.derived_seed;
  // R-TELEMETRY-OFFERS-01: per-offer counts (only finite non-negative counts survive) and the re-rolled-away hero.
  const counts = (v: unknown): Record<string, number> | undefined => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
    const e = Object.entries(v as Record<string, unknown>).filter((x): x is [string, number] => typeof x[1] === 'number' && Number.isFinite(x[1]) && x[1] >= 0);
    return e.length ? Object.fromEntries(e) : undefined;
  };
  const ot = r.derived_offer_times as { rune?: unknown; quest?: unknown } | null | undefined;
  if (ot && typeof ot === 'object') {
    const rune = counts(ot.rune), quest = counts(ot.quest);
    if (rune || quest) out.offerTimes = { ...(rune ? { rune } : {}), ...(quest ? { quest } : {}) };
  }
  if (typeof r.derived_hero_rerolled === 'string' && r.derived_hero_rerolled) out.heroRerolled = r.derived_hero_rerolled;
  if (Array.isArray(r.derived_sell_events)) {
    out.sellEvents = (r.derived_sell_events as unknown[]).filter((e): e is { id: string; wave: number } =>
      !!e && typeof e === 'object' && typeof (e as { id?: unknown }).id === 'string' && typeof (e as { wave?: unknown }).wave === 'number');
  }
  return out;
}

/** The derived payloads are the heavy half (~100 KB per run today, ~16 MB for the live table), so they are NOT
 *  part of the flat fetch: the panel asks for them BY ID, after the flat rows have been filtered to the set and
 *  rendered, and only for the rows that survived (pre-migration that is no rows and no bytes; a 16 MB parse
 *  used to land on the title screen's frame even when the report rendered nothing). Fetched in chunks of
 *  `DERIVED_CHUNK` ids (the `in` filter rides in the URL), in parallel, each time-boxed. A pre-2026-08-05
 *  backend errors the query and the flat report stands, exactly as before. Malformed payloads are dropped. */
const BALANCE_DERIVED_SELECT = 'id, derived';
export const DERIVED_CHUNK = 100;
export async function fetchRunDerived(ids: readonly number[]): Promise<Map<number, DerivedRun>> {
  const out = new Map<number, DerivedRun>();
  const c = await sessionClient();
  if (!c || ids.length === 0) return out;
  try {
    const chunks: number[][] = [];
    for (let i = 0; i < ids.length; i += DERIVED_CHUNK) chunks.push(ids.slice(i, i + DERIVED_CHUNK));
    // rows: one row per id, DERIVED_CHUNK (100) ids per request: the ids ARE the limit.
    const results = await Promise.all(chunks.map((chunk) => Promise.race([
      Promise.resolve(c.from('run_telemetry').select(BALANCE_DERIVED_SELECT).in('id', chunk)),
      balanceTimeout(BALANCE_DERIVED_TIMEOUT_MS),
    ])));
    for (const res of results) {
      if (!res || res.error || !res.data) continue;
      for (const r of res.data as unknown as Array<{ id: unknown; derived: DerivedRun | null }>) {
        if (typeof r.id === 'number' && r.derived && Array.isArray(r.derived.offers)) out.set(r.id, r.derived);
      }
    }
  } catch {
    /* best-effort — the flat report stands without the payloads */
  }
  return out;
}

/** One row for the Recent Games list (title → "Recent Games"): who played, which hero, how it ended — plus,
 *  since the 2026-09-20 polish, the LIGHT facts the banner prints (final board, record, run length, runes,
 *  partial flag), read as JSON-path scalars / small subtrees off the replay so the list still never pulls a
 *  frame. */
export interface RecentGameRow {
  /** `auth.users.id` of the player — needed to open THEIR Career from the row (the mutable `author` name must
   *  never be used to look anything up). Null on pre-accounts rows, which then aren't clickable. */
  userId: string | null;
  author: string | null;
  heroId: string;
  wins: number;
  placement: number | null;
  createdAt: string | null;
  /** The `run_telemetry` PK — the handle `fetchReplayPayload` fetches the full replay by. Null only on a
   *  pre-`id`-select fallback read (then `hasReplay` is false too, so nothing offers a Watch). */
  rowId: number | null;
  /** True when the row's telemetry carries a WATCHABLE v2 state replay (`replay->v2->version === 2`), read
   *  as a light JSON-path column so the list never pulls the ~100–450 KB payloads (replay-v2-handoff §9). */
  hasReplay: boolean;
  /** The run's final warband (`replay->v2->result->finalBoard`) — null on rows without a v2 replay, on an
   *  empty final board, and on the plainer fallback selects. */
  board: BoardSnapshot | null;
  /** The recorded fight record (`replay->v2->result->record`); null when the row has no v2 replay — the
   *  scalar `wins` column is then all the banner can print. */
  record: { wins: number; losses: number; draws: number } | null;
  /** THE match length, ms (R-MATCH-LENGTH-01): the recorded active play time, else the recording's clock span
   *  (last frame − first frame) up to 35 minutes. Null = no number: "—", or "35+ min" when `lengthOverCap`. */
  durationMs: number | null;
  /** A legacy recording span past the 35-minute cap (owner 2026-10-09): the Length prints "35+ min". */
  lengthOverCap?: boolean;
  /** A recording that does NOT start at round 1 (`replay->v2->partial`), with the first round it holds. */
  partial: boolean;
  firstRecordedWave: number | null;
  /** The runes the run picked (`picked_runes`), falling back to the final board's own rune list. */
  runes: string[];
  /** The round the run ended on (`derived->>finalWave`); null on rows without a derivation. */
  wave: number | null;
  /** The LOBBY STRENGTH the run was played at (`replay->v2->result->lobbyStrength`, stamped at run end — owner
   *  2026-09-22, shown only post-game on the Career and Recent Games rows). Null on rows from before it existed
   *  and on runs whose strength fetch failed; the row then prints nothing for it. */
  lobbyStrength: LobbyStrength | null;
  /** BOARD STRENGTH (R-LOBBY-09): the run's strength percentile, frozen when it ended
   *  (`replay->v2->result->>boardStrength`). Null when it was not scored; the row then prints nothing. */
  boardStrength?: number | null;
  /** THE RANK THE GAME WAS PLAYED AT (R-GAME-RANK-01): the division the player held when the rated lobby started
   *  (`derived->rankAtStart->divisionIndex`, R-TELEMETRY-RANK-01, uploads from 2026-10-06). Null on older rows, on
   *  unrated rows and on the plainer fallback selects: the row then shows no rank. */
  rank?: number | null;
}

// ── Replay v2 (spectate — docs/replay-v2-handoff.md Phase C) ───────────────────────────────────────────────
// The v2 state replay rides INSIDE the `replay` jsonb as `replay.v2` (the upload keeps the dormant v1 fields
// alongside — see uploadRunTelemetry). Watchability is gated on `version === 2`, which also hides every
// pre-v2 row; the v1 `isFaithful` predicate is gone with the rest of action replay (§9).

/** Light structural gate over a network jsonb value: a v2 replay we can hand to `startReplay`. Version +
 *  a non-empty frame list — full validation is playback's job; this only keeps malformed rows un-offered. */
export function isReplayV2(v: unknown): v is ReplayV2 {
  if (!v || typeof v !== 'object') return false;
  const r = v as { version?: unknown; frames?: unknown };
  return r.version === 2 && Array.isArray(r.frames) && r.frames.length > 0;
}

/** The watchable v2 replay inside a `run_telemetry.replay` column value, or null (v1-only / absent / malformed). */
export function v2ReplayOf(replayColumn: unknown): ReplayV2 | null {
  if (!replayColumn || typeof replayColumn !== 'object') return null;
  const v2 = (replayColumn as { v2?: unknown }).v2;
  return isReplayV2(v2) ? v2 : null;
}

/** A JSON-path scalar as PostgREST returns it (`->` keeps the JSON type, `->>` returns TEXT) → a finite
 *  number, or null. */
const numOf = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') { const n = Number(v); return Number.isFinite(n) ? n : null; }
  return null;
};

/** A stored board snapshot as a light select returns it — null for anything that isn't one, and for an
 *  EMPTY board (nothing to tile). */
const boardOf = (v: unknown): BoardSnapshot | null =>
  v && typeof v === 'object' && Array.isArray((v as BoardSnapshot).minions) && (v as BoardSnapshot).minions.length > 0 ? (v as BoardSnapshot) : null;

/** Map one raw `run_telemetry` list row → a `RecentGameRow`. Exported pure for the Phase C listing tests.
 *  Every banner fact is optional on the wire — the fallback selects (`RECENT_GAMES_SELECTS`) drop columns a
 *  pre-migration backend can't serve, and older rows simply carry nulls — so the mapper never throws on a
 *  sparse row; it prints what it has. */
export function asRecentGameRow(r: Record<string, unknown>): RecentGameRow {
  const board = boardOf(r.final_board);
  const rec = r.record && typeof r.record === 'object' ? (r.record as Record<string, unknown>) : null;
  const record = rec && numOf(rec.wins) !== null
    ? { wins: numOf(rec.wins) ?? 0, losses: numOf(rec.losses) ?? 0, draws: numOf(rec.draws) ?? 0 }
    : null;
  const first = numOf(r.first_t);
  const last = numOf(r.last_t);
  const wave = numOf(r.final_wave);
  const picked = Array.isArray(r.picked_runes) ? (r.picked_runes as unknown[]).filter((x): x is string => typeof x === 'string') : [];
  return {
    userId: (r.user_id as string | null) ?? null,
    author: (r.author as string | null) ?? null,
    heroId: String(r.hero_id ?? ''),
    wins: Number(r.wins ?? 0),
    placement: r.placement != null ? Number(r.placement) : null,
    createdAt: (r.created_at as string | null) ?? null,
    rowId: typeof r.id === 'number' ? r.id : null,
    // The aliased JSON-path column `replay_v2_version` (`replay->v2->version`) — 2 on a v2 row, null/absent
    // on v1-only rows, rows with no replay, and the pre-migration fallback select.
    hasReplay: (r.replay_v2_version === 2 || r.replay_v2_version === '2') && typeof r.id === 'number',
    board,
    record,
    // THE match length (R-MATCH-LENGTH-01): the recorded ACTIVE play time; an older row falls back to the
    // frames' wall-clock span up to 35 minutes, and prints "35+ min" past it.
    ...lengthFieldsOf(matchLength({ activeMs: numOf(r.active_ms), spanMs: first !== null && last !== null && last >= first ? last - first : null })),
    partial: r.partial === true || r.partial === 'true',
    firstRecordedWave: numOf(r.first_wave),
    runes: picked.length > 0 ? picked : (board?.runes ?? []),
    wave,
    lobbyStrength: parseLobbyStrength(r.lobby_strength),
    boardStrength: parseBoardStrength(r.board_strength),
    rank: telemetryGameRankOf(r.rank_at_start),
  };
}

/** The Recent Games select ladder — richest first. Every JSON-path column is a server-side scalar or a small
 *  subtree (the final board, the record), never the frame list: the list still never downloads a payload.
 *  `frames->-1` (the last frame's clock) needs a PostgREST that resolves negative indices; `derived` /
 *  `picked_runes` / `replay` need their migrations. A backend that rejects a select falls to the next,
 *  plainer rung, costing only what that rung reads (run length → banner facts → Watch). Exported for tests. */
const RECENT_BASE = 'id, user_id, author, hero_id, wins, placement, created_at';
const RECENT_FACTS = 'picked_runes, replay_v2_version:replay->v2->version, final_board:replay->v2->result->finalBoard, record:replay->v2->result->record, partial:replay->v2->>partial, first_wave:replay->v2->>firstRecordedWave, final_wave:derived->>finalWave, lobby_strength:replay->v2->result->lobbyStrength, board_strength:replay->v2->result->>boardStrength, active_ms:replay->v2->>activeMs, rank_at_start:derived->rankAtStart';
/** The richest rung over the precomputed `tp_*` columns (REPLAY FACTS): the same facts, no replay opened. */
export const RECENT_GAMES_FAST_SELECT = `${RECENT_BASE}, picked_runes, replay_v2_version:tp_v2_version, final_board:tp_final_board, record:tp_record, partial:tp_partial, first_wave:tp_first_wave, final_wave:derived->>finalWave, lobby_strength:tp_lobby_strength, board_strength:tp_board_strength, active_ms:tp_active_ms, first_t:tp_first_t, last_t:tp_last_t, rank_at_start:derived->rankAtStart`;
export const RECENT_GAMES_SELECTS: readonly string[] = [
  `${RECENT_BASE}, ${RECENT_FACTS}, first_t:replay->v2->frames->0->>tMs, last_t:replay->v2->frames->-1->>tMs`,
  `${RECENT_BASE}, ${RECENT_FACTS}`,
  `${RECENT_BASE}, replay_v2_version:replay->v2->version`,
  RECENT_BASE,
];

/** The last N finished games across ALL players (public read on `run_telemetry`) — newest first. Best-effort +
 *  time-boxed; `[]` when no backend / on any failure. */
interface RecentCache { v: 1; savedAt: number; rows: Array<Record<string, unknown>> }
const RECENT_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Newest game first: created_at, then id. */
const newerGame = (a: Record<string, unknown>, b: Record<string, unknown>): number =>
  String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')) || Number(b.id) - Number(a.id);

export async function fetchRecentGames(limit = 20): Promise<RecentGameRow[]> {
  const c = await sessionClient();
  if (!c) return [];
  try {
    const timeout = () => new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const query = (select: string) => Promise.race([
      Promise.resolve(c.from('run_telemetry').select(select).order('created_at', { ascending: false }).limit(limit)),
      timeout(),
    ]);
    // Walk the ladder: a query ERROR (an unknown column / an unsupported path on this backend) tries the
    // next, plainer select; a timeout or a clean answer ends the walk.
    const ladder = async (): Promise<Awaited<ReturnType<typeof query>>> => {
      let result: Awaited<ReturnType<typeof query>> = null;
      for (const select of RECENT_GAMES_SELECTS) {
        result = await query(select);
        if (!result || !result.error) break;
      }
      return result;
    };
    // R-NET-CACHE-01 (perf 2026-10-26): the feed's last answer is kept in IndexedDB and, with the replay-facts columns,
    // only games NEWER than it are read (the feed is the newest `limit` rows; a game row is written once). The title's
    // idle prefetch used to pull all of it (~160 KB) on every boot. A cache older than a day is read whole again.
    const cacheKey = `recentGames:${limit}`;
    const cached = await kvGet<RecentCache>(cacheKey);
    const usable = !!cached && cached.v === 1 && Date.now() - cached.savedAt < RECENT_CACHE_MAX_AGE_MS && cached.rows.length > 0 && replayFacts.run_telemetry !== false;
    if (usable) {
      const inc = await Promise.race([
        Promise.resolve(c.from('run_telemetry').select(RECENT_GAMES_FAST_SELECT).gt('id', maxId(cached!.rows as Array<{ id: number }>)).order('created_at', { ascending: false }).limit(limit)),
        timeout(),
      ]);
      if (inc && !inc.error && inc.data) {
        const rows = mergeNewestFirst(inc.data as unknown as Array<Record<string, unknown> & { id: number }>, cached!.rows as Array<Record<string, unknown> & { id: number }>, limit, newerGame);
        void kvSet(cacheKey, { v: 1, savedAt: cached!.savedAt, rows } satisfies RecentCache);
        return rows.map(asRecentGameRow);
      }
    }
    // The precomputed replay-facts columns first (one cheap read); the JSON-path ladder without them.
    const result = await withReplayFacts('run_telemetry', () => query(RECENT_GAMES_FAST_SELECT), ladder);
    if (!result || result.error || !result.data) return usable ? (cached!.rows as Array<Record<string, unknown>>).map(asRecentGameRow) : [];
    // Only the fast (replay facts) shape is cached: an incremental read always asks for that shape.
    if (replayFacts.run_telemetry === true) void kvSet(cacheKey, { v: 1, savedAt: Date.now(), rows: result.data as unknown as Array<Record<string, unknown>> } satisfies RecentCache);
    // Runtime-built select list → supabase-js can't infer the row type; read the columns by hand.
    return (result.data as unknown as Array<Record<string, unknown>>).map(asRecentGameRow);
  } catch {
    return [];
  }
}

/**
 * REPLAYS IN STORAGE (2026-11-07, replayStorage.ts): a row's replay is inline (`replay`) or an object in the `replays`
 * bucket (`replay_path`). The watch reads select both and play whichever the row has. Whether the backend has the
 * `replay_path` column (supabase/migrations/2026-11-07-replays-storage.sql) is learnt once, like the replay facts: an
 * error flips it to false for the session and the reads go back to the exact pre-move selects. null = not asked yet.
 */
let storedReplays: boolean | null = null;
async function withStoredReplays<T extends { error: unknown } | null>(fast: () => Promise<T>, slow: () => Promise<T>): Promise<T> {
  if (storedReplays === false) return slow();
  const r = await fast();
  if (r && !r.error) { storedReplays = true; return r; }
  if (r && r.error) { storedReplays = false; return slow(); }
  return r; // a timeout says nothing about the column
}

/** The playable v2 of one fetched row: the inline replay's, else its Storage object's (downloaded once a session). */
async function v2OfRow(c: SupabaseClient, row: { v2?: unknown; replay_path?: unknown }): Promise<ReplayV2 | null> {
  if (isReplayV2(row.v2)) return row.v2;
  if (typeof row.replay_path !== 'string' || !row.replay_path) return null;
  return v2ReplayOf(await loadStoredReplay(c, row.replay_path));
}

/** Fetch ONE row's full v2 replay by its `run_telemetry` PK — the heavy half of the two-step spectate fetch
 *  (the list read only probed `replay->v2->version`). Selects `replay->v2` alone, so the dormant v1 fields
 *  riding alongside in the jsonb never cross the wire. Best-effort + time-boxed; null on any failure /
 *  malformed payload — the caller shows "no replay" rather than a broken viewer. */
export async function fetchReplayPayload(rowId: number): Promise<ReplayV2 | null> {
  const c = await sessionClient();
  if (!c || !Number.isFinite(rowId)) return null;
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const result = await Promise.race([
      withStoredReplays(
        () => Promise.resolve(c.from('run_telemetry').select('v2:replay->v2, replay_path').eq('id', rowId).limit(1)),
        () => Promise.resolve(c.from('run_telemetry').select('v2:replay->v2').eq('id', rowId).limit(1)),
      ),
      timeout,
    ]);
    if (!result || result.error || !result.data?.length) return null;
    return await v2OfRow(c, result.data[0] as unknown as { v2?: unknown; replay_path?: unknown });
  } catch {
    return null;
  }
}

/** A specific player's most recent v2 replay — the leaderboard row's Watch. Filters server-side to rows that
 *  actually carry a v2 payload (`replay->v2->version = 2`), so v1-only history never crosses the wire; scans
 *  the couple of newest qualifying rows in case the very latest payload is malformed. Null when the player
 *  has no watchable run yet — the caller shows "No run", never a broken viewer. */
export async function fetchLatestReplayForUser(userId: string): Promise<ReplayV2 | null> {
  const c = await sessionClient();
  if (!c || !userId) return null;
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const result = await Promise.race([
      withStoredReplays(
        // a stored row's `replay` is null, so the filter reads the `tp_v2_version` fact (set for both kinds of row)
        () => Promise.resolve(c.from('run_telemetry').select('v2:replay->v2, replay_path').eq('user_id', userId)
          .eq('tp_v2_version', '2').order('created_at', { ascending: false }).limit(2)),
        () => Promise.resolve(c.from('run_telemetry').select('v2:replay->v2').eq('user_id', userId)
          .eq('replay->v2->>version', '2') // ->> filters as text — robust across PostgREST versions
          .order('created_at', { ascending: false }).limit(2)),
      ),
      timeout,
    ]);
    if (!result || result.error || !result.data?.length) return null;
    for (const row of result.data as unknown as Array<{ v2?: unknown; replay_path?: unknown }>) {
      const v2 = await v2OfRow(c, row);
      if (v2) return v2;
    }
    return null;
  } catch {
    return null;
  }
}

// ── Recent Games lobby standings (owner 2026-10-16: "yes" to loading ranked standings) ─────────────────────────
// A ranked Recent Games row comes from `run_telemetry`, which carries no MatchDetails; the standings ride the same
// run's CAREER row (`run_history.entry.match`). The two are joined by the run's SEED (see Career Watch below):
// the telemetry row's `replay->>seed`, then the history row of that player with that `entry->>seed`. Both reads are
// ONE row (`limit(1)`, R-NET-01) and project only what is needed (the seed; the match). `run_history` reads are
// already public to every signed-in session (schema.sql 2026-08-04 "read run_history": a Career is public), so no
// new policy or RPC is involved. Cached per telemetry row for the session, misses included (a row with no record
// asks once). Best-effort + time-boxed; null = no lobby section.
const recentMatchCache = new Map<number, Promise<MatchDetails | null>>();
const recentMatchKnown = new Map<number, MatchDetails | null>();
/** The answer already in hand for a row, synchronously (undefined = not read yet), so a revisit paints its lobby at once. */
export const peekRecentMatch = (rowId: number | null | undefined): MatchDetails | null | undefined => (rowId == null ? undefined : recentMatchKnown.get(rowId));
export function fetchRecentMatch(rowId: number | null | undefined, userId: string | null | undefined): Promise<MatchDetails | null> {
  if (rowId == null || !userId) return Promise.resolve(null);
  const hit = recentMatchCache.get(rowId);
  if (hit) return hit;
  const p = (async (): Promise<MatchDetails | null> => {
    const c = await sessionClient();
    if (!c) return null;
    try {
      const timeout = <T,>(): Promise<T | null> => new Promise((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
      // `tp_seed` (doc 3.2: no detoast of a whole replay to read a seed; and a stored row's `replay` is null).
      const tel = await Promise.race([withReplayFacts('run_telemetry',
        () => Promise.resolve(c.from('run_telemetry').select('seed:tp_seed').eq('id', rowId).limit(1)),
        () => Promise.resolve(c.from('run_telemetry').select('seed:replay->>seed').eq('id', rowId).limit(1))), timeout<never>()]);
      const seed = (tel?.data?.[0] as { seed?: unknown } | undefined)?.seed;
      if (tel?.error || seed == null || seed === '') return null;
      const hist = await Promise.race([
        Promise.resolve(c.from('run_history').select('match:entry->match').eq('user_id', userId).eq('entry->>seed', String(seed)).order('id', { ascending: false }).limit(1)),
        timeout<never>(),
      ]);
      if (!hist || hist.error || !hist.data?.length) return null;
      return parseMatchDetails((hist.data[0] as { match?: unknown }).match) ?? null;
    } catch {
      return null;
    }
  })();
  recentMatchCache.set(rowId, p);
  void p.then((m) => { recentMatchKnown.set(rowId, m); });
  return p;
}

// ── Career Watch (owner ask 2026-08-19): map a match-history row to ITS uploaded replay by SEED ────────────
// run_history and run_telemetry are separate rows written from the same run-end flow with no shared id — but
// both carry the run's SEED (`RunHistoryEntry.seed`; `replay.seed` at the top of the telemetry jsonb, echoed
// as `replay.v2.seed`). The seed is the run's identity (it's already the rating dedupe key), so it is the join.

/** When replay-v2 capture shipped (Phase A, commit e15eef75 2026-08-19T16:32:35-04:00). History entries that
 *  finished before this moment cannot have a v2 payload on the server, so the Career offers them no Watch at
 *  all — a button that usually answers "No replay" is noise. */
export const V2_CAPTURE_START_MS = Date.parse('2026-08-19T16:32:35-04:00');

/**
 * Can this Career match-history row offer a Watch? Three structural gates, all knowable WITHOUT a network
 * round-trip (the fetch only runs on click):
 *  - a finite `seed` — the only key that maps the row to its telemetry replay; no seed, no honest mapping;
 *  - a LOBBY run — `uploadRunTelemetry` (which carries the replay) only fires for lobby runs, so a course/rift
 *    row has nothing uploaded to find (`mode === 'lobby'`, or a recorded placement — only lobbies have one);
 *  - finished AFTER v2 capture shipped — the full `at` timestamp must parse and post-date Phase A. Entries
 *    without `at` predate 2026-08-11 and are pre-v2 by years of margin, so they're out too.
 */
export function historyEntryWatchable(e: { seed?: unknown; at?: string; mode?: string; placement?: number }): boolean {
  if (typeof e.seed !== 'number' || !Number.isFinite(e.seed)) return false;
  if (e.mode !== 'lobby' && typeof e.placement !== 'number') return false;
  if (!e.at) return false;
  const t = Date.parse(e.at);
  return Number.isFinite(t) && t >= V2_CAPTURE_START_MS;
}

/** Pick the newest watchable v2 replay for a seed out of fetched rows (newest first). The server already
 *  filtered by seed + version, but the payloads still get the structural gate (malformed rows skip to the
 *  next) and the seed echo inside `v2` is verified, so a mismatched row can never play as someone's run.
 *  Exported pure for the Career Watch tests. */
export function pickReplayForSeed(rows: Array<{ v2: unknown }>, seed: number): ReplayV2 | null {
  for (const row of rows) {
    if (isReplayV2(row.v2) && row.v2.seed === seed) return row.v2;
  }
  return null;
}

/** Fetch the v2 replay of the run with this SEED — the Career match row's Watch. Filters server-side on the
 *  top-level `replay->>seed` (every upload writes it beside `v2`) + `replay->v2->>version = 2` so v1-only and
 *  foreign-seed rows never cross the wire, and by `user_id` when the career's owner is known (a seed collision
 *  across players is unlikely, but the column exists and the filter is free). Newest first, two rows deep in
 *  case the latest payload is malformed. Best-effort + time-boxed; null on any failure — the caller shows
 *  "No replay", never a broken viewer. */
export async function fetchReplayForSeed(seed: number, opts?: { userId?: string | null }): Promise<ReplayV2 | null> {
  const c = await sessionClient();
  if (!c || !Number.isFinite(seed)) return null;
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    // rows: `.limit(2)` is applied below, after the optional user filter.
    const run = (stored: boolean) => {
      const base = stored
        // the facts columns: a stored row's `replay` is null, its `tp_seed` / `tp_v2_version` are not
        // rows: `.limit(2)` is applied below, after the optional user filter.
        ? c.from('run_telemetry').select('v2:replay->v2, replay_path').eq('tp_seed', String(seed)).eq('tp_v2_version', '2')
        // rows: `.limit(2)` is applied below, after the optional user filter.
        : c.from('run_telemetry').select('v2:replay->v2')
          .eq('replay->>seed', String(seed)) // ->> compares as text — robust across PostgREST versions
          .eq('replay->v2->>version', '2');
      const query = opts?.userId ? base.eq('user_id', opts.userId) : base;
      return Promise.resolve(query.order('created_at', { ascending: false }).limit(2));
    };
    const result = await Promise.race([withStoredReplays(() => run(true), () => run(false)), timeout]);
    if (!result || result.error || !result.data?.length) return null;
    for (const row of result.data as unknown as Array<{ v2?: unknown; replay_path?: unknown }>) {
      const picked = pickReplayForSeed([{ v2: await v2OfRow(c, row) }], seed);
      if (picked) return picked;
    }
    return null;
  } catch {
    return null;
  }
}

/** Fetch ONE player's leaderboard row by user id — the rating / games-played / favorite-hero the Career header
 *  needs when a Career is opened from a Recent Games row (run_telemetry carries no rating), plus their MEDAL
 *  RANK (`rank`, parsed by the same `rankedProfileOfRow` the Rankings rows use) so the viewed player's
 *  Seasonal Ranked card shows the crest + bar rather than a bare number (owner 2026-09-21). A pre-migration
 *  table without the rank columns errors on that select and falls back to the display columns alone, leaving
 *  `rank` absent. Best-effort + time-boxed; null when absent / offline / no backend. */
export async function fetchPlayerById(userId: string): Promise<PlayerRow | null> {
  const c = client();
  if (!c || !userId) return null;
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const byId = (extra: string) => Promise.race([
      Promise.resolve(
        c.from('profiles').select(`user_id, author, discriminator, games_played, favorite_hero, ${RANK_COLUMNS}${extra}`)
          .eq('user_id', userId).limit(1),
      ),
      timeout,
    ]);
    // The chosen profile picture (2026-10-16) when the backend has the column; else the plain ranked read.
    const withAvatar = avatarReadable ? await byId(', avatar') : null;
    noteProfileAvatarRead(withAvatar?.error);
    const ranked = withAvatar && !withAvatar.error && withAvatar.data ? withAvatar : await byId('');
    const result = ranked && !ranked.error && ranked.data
      ? ranked
      : await Promise.race([
        Promise.resolve(
          c.from('profiles').select('user_id, author, discriminator, rating, games_played, favorite_hero')
            .eq('user_id', userId).limit(1),
        ),
        timeout,
      ]);
    if (!result || result.error || !result.data?.length) return null;
    const r = result.data[0] as Record<string, unknown> & { user_id: string; author: string | null; discriminator: string | null; rating: number; games_played: number; favorite_hero: string | null };
    return {
      userId: r.user_id, author: r.author ?? '', discriminator: r.discriminator ?? undefined, rating: r.rating,
      gamesPlayed: r.games_played, favoriteHero: r.favorite_hero ?? undefined,
      ...(typeof r.rank_revision === 'number' ? { rank: rankedProfileOfRow(r) } : {}),
      ...(typeof r.avatar === 'string' && r.avatar ? { avatar: r.avatar } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Publish YOUR chosen profile picture to your profile row (`profiles.avatar`, 2026-10-16) so the Leaderboard and your
 * Career show it to everyone. Its own best-effort UPDATE, never part of the run-end profile sync: a backend without
 * the column rejects only this write, and nothing else waits on it.
 */
/**
 * CAN THIS CLIENT READ `profiles.avatar`? The live backend grants column-level SELECT on `profiles` to every column
 * EXCEPT `avatar` and `email` (owner report 2026-10-25: "permission denied for table profiles" (42501) every few
 * seconds in the Postgres log). Every avatar-first read below used to ask for the column, get refused and fall back,
 * on EVERY call (each Versus room seat refresh, each leaderboard / Career read), so the log filled with refusals. The
 * first refusal (or a backend without the column, 42703) now settles it for the session: the reads skip the column.
 */
let avatarReadable = true;
export const canReadProfileAvatar = (): boolean => avatarReadable;
export function noteProfileAvatarRead(error: { code?: string } | null | undefined): void {
  if (error && (error.code === '42501' || error.code === '42703')) avatarReadable = false;
}

/** BACKFILL (owner 2026-10-16: other players saw a favourite hero, not the picture they chose). A pick made before
 *  the `profiles.avatar` column existed lives only in this browser's `ascent.avatar`; once per session, if the
 *  server's column is still null, write the local choice up so every viewer sees it. One one-row read (R-NET-01) and
 *  at most one update; never overwrites a server value. */
let avatarBackfilled = false;
export async function backfillProfileAvatar(local: string | null): Promise<void> {
  if (avatarBackfilled || !local || !avatarReadable) return;
  const c = client();
  const userId = currentUserId();
  if (!c || !userId) return;
  avatarBackfilled = true;
  try {
    const { data, error } = await c.from('profiles').select('avatar').eq('user_id', userId).limit(1);
    noteProfileAvatarRead(error);
    if (error || !data?.length) return; // no column yet, or no row yet (the next run's profile upsert makes one)
    if ((data[0] as { avatar?: unknown }).avatar == null) await c.from('profiles').update({ avatar: local }).eq('user_id', userId);
  } catch { /* best-effort */ }
}

export async function pushProfileAvatar(avatar: string | null): Promise<void> {
  const c = client();
  const userId = currentUserId();
  if (!c || !userId) return;
  try { await c.from('profiles').update({ avatar }).eq('user_id', userId); } catch { /* best-effort */ }
}


// ── Player leaderboard (profiles) ───────────────────────────────────────────────────────────────────────────
// One row per NAMED player, upserted on every finished Ascent run: their skill rating (the "MMR"), total games
// played, and favorite hero (most-played). Powers the player Leaderboard (top 10 by rating). Same
// no-op-when-unconfigured / fire-and-forget / never-throws contract, and dormant until the `profiles` table is
// migrated (see schema.sql) — exactly like the board_results ledger.

/** One ranked player, shaped for the leaderboard UI. */
export interface PlayerRow {
  /** `auth.users.id` — the key their run history is stored under. Needed to open ANOTHER player's Career from
   *  the leaderboard; `author` is a mutable display name and must never be used to look anything up. */
  userId: string;
  author: string;
  /** The `#4821` half of the handle (C2b). Undefined for a legacy/untagged row; the UI shows the bare name. */
  discriminator?: string;
  /** The reporting scalar (`100 × division + points` since medals; the raw season-2 number before). */
  rating: number;
  gamesPlayed: number;
  /** Hero id of the most-played hero (resolved to a name + portrait in the UI). Undefined if none recorded. */
  favoriteHero?: string;
  /** MEDAL RANK (2026-09-20): the row's ladder state, when the table carries the rank columns. Absent on a
   *  pre-migration backend — render the scalar then. */
  rank?: RankedProfile;
  /** The player's CURRENTLY equipped title (`profiles.equipped_title_id`, owner ask 2026-09-28). Absent when none
   *  or on a backend without the progression columns. The badge validates it against the catalog. */
  equippedTitleId?: string;
  /** The player's CHOSEN profile picture (`profiles.avatar`, 2026-10-16): an avatar-picker id, resolved by `avatarSrc`.
   *  Absent when they never chose one, or on a backend without the column (then the favourite hero stands in). */
  avatar?: string;
}

/** The email this device last wrote onto `profiles` for a user (per user id), so `claimHandle` can skip a no-op write. */
const HANDLE_CLAIM_KEY = 'ascent.handleclaim';
function handleClaimMemo(userId: string): string | undefined {
  try { const o = JSON.parse(localStorage.getItem(HANDLE_CLAIM_KEY) ?? 'null') as { userId?: unknown; email?: unknown } | null; return o && o.userId === userId && typeof o.email === 'string' ? o.email : undefined; }
  catch { return undefined; }
}
function rememberHandleClaim(userId: string, email: string): void {
  try { localStorage.setItem(HANDLE_CLAIM_KEY, JSON.stringify({ userId, email })); } catch { /* ignore */ }
}

/**
 * ACCOUNTS C2b — ensure this account has a stable `#tag`, and keep `author`/`email` on the profile current.
 *
 * The tag STAYS THE SAME across renames whenever it remains unique under the new name, and is only reassigned
 * on a genuine collision (another account already holds that exact `name#tag`). Returns the live handle, or
 * null when offline / no backend. `Math.random` is legitimate here — a UI concern, never the seeded sim.
 */
export async function claimHandle(name: string): Promise<{ author: string; discriminator: string } | null> {
  const c = client();
  const userId = currentUserId();
  if (!c || !userId) return null;
  const author = name.trim().slice(0, 24);
  if (!author) return null;
  try {
    const existing = await c.from('profiles').select('discriminator, author').eq('user_id', userId).limit(1);
    if (existing.error) return null;
    // A leaderboard row is EARNED by finishing a run (`uploadPlayerProfile` creates it), not by setting a
    // name. If there's no row yet, do NOT create one — otherwise every throwaway anonymous session that types
    // a name leaves a 0-game ghost on the leaderboard (owner report 2026-08-10: a stray `Orangez#4040`, 0/0,
    // from a fresh session that never played). The tag lands on the next boot after the first run instead.
    const rowExists = !!existing.data && existing.data.length > 0;
    if (!rowExists) return null;
    const row = existing.data?.[0] as { discriminator?: string | null; author?: string | null } | undefined;
    const currentTag = row?.discriminator ?? null;
    const email = currentIdentity()?.email ?? null;
    // SUPABASE CLEANUP P1.1 (2026-10-28): write only when something changed. The row already carries this name and a
    // tag, and this device last wrote this email for this user (the client cannot read `profiles.email` back), so
    // the UPDATE would be a no-op. It used to run on every auth event: 5,551 UPDATEs for 58 profiles in 16 days.
    if (currentTag && row?.author === author && handleClaimMemo(userId) === (email ?? '')) return { author, discriminator: currentTag };
    // Prefer the current tag (stable across renames); fall back to fresh random tags on collision.
    const candidates: string[] = [
      ...(currentTag ? [currentTag] : []),
      ...Array.from({ length: 8 }, () => String(1000 + Math.floor(Math.random() * 9000))),
    ];
    for (const tag of candidates) {
      const patch = { author, discriminator: tag, email, updated_at: new Date().toISOString() };
      const res = await c.from('profiles').update(patch).eq('user_id', userId).select('user_id');
      if (!res.error) { rememberHandleClaim(userId, email ?? ''); return { author, discriminator: tag }; }
      if (res.error.code !== '23505') return null; // a real error, not a `name#tag` uniqueness collision
    }
    return null; // every candidate collided — astronomically unlikely at any real player count
  } catch {
    return null;
  }
}

/** How long a single settlement round-trip may take before the client parks it as retryable. */
const RANK_SUBMIT_TIMEOUT_MS = 15_000;

/**
 * MEDAL RANK — submit a finished RATED lobby's placement for an AUTHORITATIVE settlement (2026-09-20).
 *
 * The `submit-rating` Edge Function (service role) runs the atomic `settle_rank` transaction: it locks the
 * caller's profile row, checks the `rank_results` ledger under the lock (a duplicate returns the ORIGINAL
 * result, never a second award), resolves the medal rules, and writes profile + revision + immutable result
 * in one commit. The client sends `{ runId, placement, seasonId, rulesVersion }` — never a rating, never a
 * division — and gets back the typed `RankResult` plus the current authoritative `RankedProfile`.
 *
 * The answer is EXPLICIT (blueprint §7): `confirmed` (with the result), `retryable` (offline, timeout, 5xx,
 * rate-limited, no session yet — the durable queue in `rank/rankSubmission.ts` keeps the request and retries
 * it byte-for-byte) or `rejected` (bad input, unsupported season / rules version, a server that predates
 * medals). There is NO client-computed fallback any more: the legacy `submit_own_rating` RPC is retired for
 * the medal ladder (owner ruling — the old delta table must not write the new ladder).
 */
export async function submitRating(req: RankSubmitRequest): Promise<RankSubmitOutcome> {
  const c = client();
  if (!c) return { status: 'retryable', reason: 'no_backend' };
  if (!currentUserId()) return { status: 'retryable', reason: 'no_session' };
  const body = {
    runId: req.runId, placement: req.placement, seasonId: req.seasonId, rulesVersion: req.rulesVersion,
    ...(req.seed != null ? { seed: req.seed } : {}),
    // The seven opponent keys (2026-09-22): the SERVER recomputes the lobby strength from the fight ledger at
    // settle time and applies the top-4 bonus itself; the client never sends a strength or a bonus.
    ...(req.seatKeys && req.seatKeys.length > 0 ? { seatKeys: req.seatKeys } : {}),
  };
  // THE GAME SESSION (R-SESSION-CF-01): a session game's finish is settled by its session (the same checks as
  // `submit-rating`, the table pinned at the start, the settle inside the game's one flush). An abandon (settled later,
  // from the title) and anything the session cannot answer go to the Edge Function, as before.
  if (req.kind !== 'abandon' && knownSessionGame(req.runId)) {
    const a = await sessionCall<Record<string, unknown>>(req.runId, 'rate', { req: body }, { timeoutMs: RANK_SUBMIT_TIMEOUT_MS });
    if (a && a.status === 200) return parseSubmitResponse(a.body);
    if (a && (a.status === 400 || a.status === 409) && typeof a.body?.error === 'string' && a.body.error !== 'version_mismatch') return { status: 'rejected', reason: String(a.body.error) };
    if (a && (a.status === 401 || a.status === 429)) return { status: 'retryable', reason: String(a.body?.error ?? `http_${a.status}`) };
  }
  try {
    const timeout = new Promise<{ timedOut: true }>((resolve) => setTimeout(() => resolve({ timedOut: true }), RANK_SUBMIT_TIMEOUT_MS));
    const call = c.functions.invoke('submit-rating', { body }) as Promise<{ data: unknown; error: unknown }>;
    const raced = await Promise.race([call, timeout]);
    if ('timedOut' in raced) return { status: 'retryable', reason: 'timeout' };
    if (raced.error) return classifyFunctionError(raced.error);
    return parseSubmitResponse(raced.data);
  } catch (e) {
    return { status: 'retryable', reason: `network:${(e as Error)?.message ?? 'unknown'}` };
  }
}

/** Map a `functions.invoke` error to a submission outcome. Only definite server refusals are `rejected`;
 *  anything transport-shaped (fetch failure, relay error, 5xx, 429, a not-yet-deployed function) is retryable
 *  so the durable queue keeps the result. */
async function classifyFunctionError(err: unknown): Promise<RankSubmitOutcome> {
  const e = err as { name?: string; message?: string; context?: { status?: number; json?: () => Promise<unknown> } };
  const status = e.context?.status;
  let code = '';
  try {
    const parsed = e.context?.json ? await e.context.json() : null;
    code = typeof (parsed as { error?: unknown } | null)?.error === 'string' ? (parsed as { error: string }).error : '';
  } catch { /* no readable body */ }
  if (status === 400 || status === 409 || status === 422) return { status: 'rejected', reason: code || `http_${status}` };
  if (status === 401 || status === 403) return { status: 'retryable', reason: code || 'unauthenticated' };
  return { status: 'retryable', reason: code || e.message || e.name || 'function_error' };
}

/** Parse the function's 200 body into a typed outcome. A body with no parseable `result`/`profile` means the
 *  deployed function predates medals (it would have written the OLD numeric ladder) — surfaced as `rejected`
 *  so nobody mistakes it for a settled medal result. */
function parseSubmitResponse(data: unknown): RankSubmitOutcome {
  const o = (data ?? {}) as { result?: unknown; profile?: unknown; deduped?: unknown; error?: unknown };
  if (typeof o.error === 'string') return { status: 'rejected', reason: o.error };
  const result = parseRankResult(o.result);
  const profile = parseRankedProfile(o.profile);
  if (!result || !profile) return { status: 'rejected', reason: 'server_outdated' };
  return { status: 'confirmed', result, profile, deduped: o.deduped === true };
}

/** The `profiles` rank columns, as the client reads them. Kept in one place so the boot fetch, the
 *  leaderboard and the single-player lookup (`fetchPlayerById`, above — a module const resolves at call
 *  time, so the earlier declaration order is fine) agree on names. */
const RANK_COLUMNS = 'rating, rank_season, rank_rules_version, rank_division, rank_points, rank_demotion_ready, rank_highest_division, rank_highest_points, rank_revision';

/** Shape one `profiles` row's rank columns into a `RankedProfile`. A row whose `rank_season` is not the live
 *  season (never ranked under medals, or from an earlier season) reads as a FRESH season start — the same
 *  thing `settle_rank` does on its first settlement — keeping the row's revision so the compare still orders. */
function rankedProfileOfRow(r: Record<string, unknown>): RankedProfile {
  const rev = typeof r.rank_revision === 'number' ? r.rank_revision : 0;
  if (r.rank_season !== RANK_SEASON) return { ...initialRankedProfile(), revision: rev };
  const parsed = parseRankedProfile({
    seasonId: r.rank_season, rulesVersion: r.rank_rules_version, revision: rev,
    position: { divisionIndex: r.rank_division, points: r.rank_points, demotionReady: r.rank_demotion_ready === true },
    highest: { divisionIndex: r.rank_highest_division, points: r.rank_highest_points },
  });
  return parsed ?? { ...initialRankedProfile(), revision: rev };
}

/**
 * Fetch THIS account's authoritative `RankedProfile` — the medal-era twin of `fetchPlayerRating`, with the
 * same three-way contract: `undefined` = couldn't ask (no backend / no session / error / timeout / a
 * pre-migration table without the rank columns) → keep the local mirror; `null` = asked, no row → fresh;
 * a profile = adopt (subject to the store's revision compare).
 */
export async function fetchRankedProfile(): Promise<RankedProfile | null | undefined> {
  const c = client();
  const userId = currentUserId();
  if (!c || !userId) return undefined;
  try {
    const timeout = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), FETCH_TIMEOUT_MS));
    const result = await Promise.race([
      Promise.resolve(c.from('profiles').select(RANK_COLUMNS).eq('user_id', userId).limit(1)),
      timeout,
    ]);
    if (!result || result.error) return undefined;
    if (!result.data?.length) return null;
    return rankedProfileOfRow(result.data[0] as Record<string, unknown>);
  } catch {
    return undefined;
  }
}

/** Upsert a player's leaderboard row's DISPLAY columns (keyed by user). Fire-and-forget; never throws /
 *  blocks. Since medals (2026-09-20) this writes NO ladder state at all: the rank settles through
 *  `submitRating` on its own durable path, independent of this write and of the history upload/fetch that
 *  feeds `gamesPlayed`. (`rating` stays in the signature for queued pre-medal payloads; it is never sent.) */
export async function uploadPlayerProfile(p: {
  author?: string; rating?: number; gamesPlayed: number; favoriteHero?: string; patch: string;
  /** C2 offline queue tag — informational now (the ladder no longer rides this write). */
  unrated?: boolean;
}): Promise<void> {
  const c = client();
  const userId = currentUserId();
  if (!c) return;
  if (!userId) { enqueueUpload('profile', p); return; }
  try {
    // ACCOUNTS C1: the profile is keyed on `user_id`, NOT on the display name. Before this, renaming yourself
    // to someone else's name inherited their leaderboard slot — the name WAS the primary key.
    //
    // ── DISPLAY COLUMNS vs RANK ──────────────────────────────────────────────────────────────────────────
    // The RLS policy rejects any change to `rating` / the `rank_*` columns on a row UPDATE (its `with check`
    // requires them to equal the stored values), so the display columns and the ladder travel by DIFFERENT
    // doors. Here we write ONLY the display columns; the ladder moves through `submitRating` → the
    // `settle_rank` transaction. A brand-new row gets a rating-0 / Bronze I PLACEHOLDER (the insert policy
    // requires exactly that) and the server fills in the real values. (History: a single `upsert()` sent
    // rating on every write and, once it moved, Postgres rejected the WHOLE row — freezing games_played/author
    // at run one, the "1 game for four runs" report 2026-08-04. Split writes fixed that; medals remove the
    // client's last numeric fallback.)
    const now = new Date().toISOString();
    // `email` is denormalised from `auth.users` (C2b) — kept current here so "signed in as …" and a future
    // Steam merge can read it off the profile row. Null while anonymous.
    const mutable = {
      author: p.author ?? null, games_played: p.gamesPlayed,
      favorite_hero: p.favoriteHero ?? null, patch: p.patch, updated_at: now,
      email: currentIdentity()?.email ?? null,
    };
    // UPDATE the display columns; INSERT a rating-0 placeholder row only when none exists yet (an UPDATE
    // matching nothing is a 0-row success, not an error — that is how we tell the two apart).
    let updated = await c.from('profiles').update(mutable).eq('user_id', userId).select('user_id');
    // NAME FILTER (R-NAME-FILTER-01): the server refuses a blocked name (or one a moderator reset) as `name_blocked`.
    // The rest of the row still syncs: the write goes again without the name, so games played never freezes on it.
    const blocked = (e: { message?: string } | null): boolean => e?.message === NAME_BLOCKED;
    const nameless = { ...mutable, author: undefined }; // an undefined field is left out of the request body
    if (blocked(updated.error)) updated = await c.from('profiles').update(nameless).eq('user_id', userId).select('user_id');
    if (updated.error || !updated.data || updated.data.length === 0) {
      const ins = await c.from('profiles').insert({ user_id: userId, rating: 0, ...mutable });
      if (blocked(ins.error)) await c.from('profiles').insert({ user_id: userId, rating: 0, ...nameless });
    }
  } catch {
    /* best-effort — profile sync must never disrupt the end screen */
  }
}

let topPlayersAnswered = false;
/** Did the LAST `fetchTopPlayers` read get an answer from the server? `fetchTopPlayers` returns [] both when the
 *  read failed and when nobody is on the board, and after a season reset the second is real (R-RANK-SEASON-01): the
 *  Leaderboard reads this to tell "no ranked players yet this season" from "not available right now". */
export function topPlayersReadAnswered(): boolean { return topPlayersAnswered; }

/** The live season's settled Ranked games of each listed player (`rank_season_games`), or null when the backend cannot say
 *  (no function yet, an error, a timeout): the caller then keeps what it had. Time-boxed like every board read. */
async function seasonGamesOf(c: NonNullable<ReturnType<typeof client>>, userIds: readonly string[]): Promise<Map<string, number> | null> {
  if (userIds.length === 0) return new Map();
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    // rows: one row a listed player, and at most 200 ids are sent (the function reads no more).
    const res = await Promise.race([Promise.resolve(c.rpc('rank_season_games', { p_users: userIds.slice(0, 200) })), timeout]);
    if (!res || res.error || !Array.isArray(res.data)) return null;
    const out = new Map<string, number>();
    for (const row of res.data as Array<{ user_id?: unknown; games?: unknown }>) {
      if (typeof row.user_id === 'string' && typeof row.games === 'number') out.set(row.user_id, row.games);
    }
    return out;
  } catch {
    return null;
  }
}

/** Fetch the top `limit` players by rating (the "MMR"), highest first, games-played as a tiebreak. Best-effort
 *  + time-boxed; [] on any failure / no backend / un-migrated table. */
export async function fetchTopPlayers(limit = 10): Promise<PlayerRow[]> {
  const c = client();
  topPlayersAnswered = false;
  if (!c) return [];
  try {
    // Only RANKED players — a profile with zero finished games hasn't earned a slot (and a stray 0-game
    // ghost row shouldn't clutter the board). Defensive alongside `claimHandle` no longer minting them.
    // THIS SEASON ONLY (R-RANK-SEASON-01): a row is stamped with the live season by its first settled game in it, so
    // a player who has not played since the reset is not listed at Bronze I, 0 MMR.
    // MEDALS: order by division, then points (the scalar `rating` ties Gold II 100 with Gold III 0 — the
    // promoted player must rank above the one still waiting at the gate); games-played breaks the rest.
    // A pre-migration table has no rank columns → that query errors → fall back to the legacy ordering.
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    // TITLES (owner ask 2026-09-28): the equipped title rides the SAME row read (one column, no extra query). A
    // backend without the progression column errors on it, and the select without it runs instead.
    const rankedSelect = (extra: string) => Promise.race([
      Promise.resolve(
        c.from('profiles').select(`user_id, author, discriminator, games_played, favorite_hero, ${RANK_COLUMNS}${extra}`)
          .gt('games_played', 0).eq('rank_season', RANK_SEASON)
          .order('rank_division', { ascending: false }).order('rank_points', { ascending: false })
          .order('games_played', { ascending: false }).limit(limit),
      ),
      timeout,
    ]);
    // AVATAR (2026-10-16): the chosen profile picture rides the same read; a backend without the column falls back.
    const withAvatar = avatarReadable ? await rankedSelect(', equipped_title_id, avatar') : null;
    noteProfileAvatarRead(withAvatar?.error);
    const titled = withAvatar && !withAvatar.error && withAvatar.data ? withAvatar : await rankedSelect(', equipped_title_id');
    const ranked = titled && !titled.error && titled.data ? titled : await rankedSelect('');
    const result = ranked && !ranked.error && ranked.data
      ? ranked
      : await Promise.race([
        Promise.resolve(
          c.from('profiles').select('user_id, author, discriminator, rating, games_played, favorite_hero')
            .gt('games_played', 0)
            .order('rating', { ascending: false }).order('games_played', { ascending: false }).limit(limit),
        ),
        timeout,
      ]);
    if (!result || result.error || !result.data) return [];
    topPlayersAnswered = true;
    const data = result.data as Array<Record<string, unknown> & { user_id: string; author: string; discriminator: string | null; rating: number; games_played: number; favorite_hero: string | null }>;
    // "PLAYED" IS THIS SEASON'S RANKED GAMES (owner 2026-12-15; R-RANK-SEASON-02): `games_played` is a lifetime count, so
    // after a reset a Bronze I row would show hundreds. The season's own count comes from the server; a listed player
    // it does not name has none counted yet. A backend without the function keeps the lifetime number.
    const season = await seasonGamesOf(c, data.map((r) => r.user_id));
    return data
      .map((r) => ({
        userId: r.user_id, author: r.author, discriminator: r.discriminator ?? undefined, rating: r.rating,
        gamesPlayed: season ? season.get(r.user_id) ?? 0 : r.games_played, favoriteHero: r.favorite_hero ?? undefined,
        ...(typeof r.rank_revision === 'number' ? { rank: rankedProfileOfRow(r) } : {}),
        ...(typeof r.equipped_title_id === 'string' && r.equipped_title_id ? { equippedTitleId: r.equipped_title_id } : {}),
        ...(typeof r.avatar === 'string' && r.avatar ? { avatar: r.avatar } : {}),
      }));
  } catch {
    return [];
  }
}

// ── Practice games (owner ask 2026-09-24: a Practice tab on Recent Games) ─────────────────────────────────────
// Practice runs upload NOTHING to the ladder tables (no telemetry, no history, no boards, no rating), and that
// stays true: the Balance Report, the Hall and the Career's ladder numbers never see a practice row. The Practice tabs read
// its OWN table, `practice_games` (supabase/migrations/2026-09-24-practice-games.sql), one LIGHT row per finished
// practice game: who, which hero, where they placed, the record, the final board, the runes, the length and the
// practice options. REPLAYS (owner 2026-09-27, "okay go ahead and do it"; reversing the 2026-09-24 call): the
// row also carries the SAME `replay` payload a ranked `run_telemetry` row does (the action log + the v2 state
// replay), in the `replay` column added by supabase/migrations/2026-09-27-practice-games-replay.sql. The lists
// never download it: they probe `replay->v2->version` only, and the Watch click fetches that one row's
// `replay->v2` (`fetchPracticeReplay`). Until the owner runs that migration, the upload retries WITHOUT the
// replay (so the result row still records) and the lists fall back to a select without the probe (no Watch).

/** One finished practice game, as the client uploads it. */
export interface PracticeGameUpload {
  author: string | null;
  patch: string;
  heroId: string;
  placement: number | null;
  wins: number;
  record: { wins: number; losses: number; draws: number };
  wave: number;
  finalBoard: BoardSnapshot | null;
  runes: string[];
  durationMs: number | null;
  config: PracticeGameConfig | null;
  /** The run's replay, the same shape a ranked row uploads to `run_telemetry.replay`: the action log + `v2`. */
  replay?: PracticeReplayPayload | null;
}

/** A practice row's `replay` jsonb: the v1 action log (kept for parity with the ranked payload) + the v2 state
 *  replay the viewer plays. */
export interface PracticeReplayPayload {
  seed: number;
  heroId: string;
  mode?: string;
  actions: readonly unknown[];
  v2: ReplayV2;
  /** MATCH DETAILS (2026-09-28): the table at this game's end (`buildMatchDetails`). Optional: older rows lack it. */
  match?: MatchDetails;
}

/** PostgREST / Postgres errors that mean "the `replay` column is not there yet" (the owner has not run the
 *  2026-09-27 migration): an unknown column in the insert (PGRST204, schema cache) or in SQL (42703). */
function isMissingColumnError(error: { code?: string } | null | undefined): boolean {
  return !!error && (error.code === 'PGRST204' || error.code === '42703');
}

/** The practice options the game ran under — the facts the Practice tab prints beside the outcome. */
export interface PracticeGameConfig {
  opponents: 'players' | 'bots';
  botDifficulty: number;
  health: 'unlimited' | 'normal';
  /** The shop-timer multiplier (0 = no turn clock). Recorded since achievements batch 1 (2026-09-28): a Practice
   *  counts for "any game" achievements only with Normal Health AND a turn timer, and the server reads it here.
   *  Absent on older rows (read as no timer). */
  timeMult?: number;
}

/** Upload one finished practice game. Fire-and-forget; never throws / blocks. Needs a session (the insert
 *  policy checks `auth.uid() = user_id`); with none it is simply dropped — practice is not worth queueing.
 *  Resolves to the new row's id (ACCOUNT PROGRESSION, 2026-09-27: the row IS the practice game's XP source, so
 *  its id is what `submit-progression` settles), or null when nothing was recorded. */
export async function uploadPracticeGame(g: PracticeGameUpload): Promise<number | null> {
  const c = client();
  const userId = currentUserId();
  if (!c || !userId) return null;
  try {
    const row = {
      user_id: userId, author: g.author, patch: g.patch, hero_id: g.heroId,
      placement: g.placement, wins: g.wins, record: g.record, wave: g.wave,
      final_board: g.finalBoard, picked_runes: g.runes,
      // int column: never send a fractional value (see `practiceGameOf`), whatever the caller passes.
      duration_ms: g.durationMs === null ? null : Math.round(g.durationMs), config: g.config,
    };
    let { data, error } = await c.from('practice_games').insert([g.replay ? { ...row, replay: g.replay } : row]).select('id');
    // No `replay` column yet (the 2026-09-27 migration not run): record the RESULT anyway, without the replay.
    if (error && g.replay && isMissingColumnError(error)) {
      console.warn('[practice_games] no replay column yet; recording the result without its replay:', error.code);
      ({ data, error } = await c.from('practice_games').insert([row]).select('id'));
    }
    // A rejected row used to vanish without a trace (the client RETURNS the error, it doesn't throw), which is how
    // every practice game went unrecorded for days. Surface it so the next rejection is visible in the console.
    if (error) { console.error('[practice_games] upload rejected:', error.code, error.message); return null; }
    const id = (data as Array<{ id?: unknown }> | null)?.[0]?.id;
    return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch (e) {
    /* best-effort — a practice row must never disrupt the end screen */
    console.error('[practice_games] upload failed:', e);
    return null;
  }
}

/** A Practice-tab row: the Recent Games banner's row plus the practice options it ran under. */
export interface PracticeGameRow extends RecentGameRow {
  practice: PracticeGameConfig | null;
  /** MATCH DETAILS (2026-09-28), read off `replay->match`. Null on older rows and without the `replay` column. */
  match?: MatchDetails | null;
}

const PRACTICE_BASE = 'id, user_id, author, hero_id, wins, placement, created_at, picked_runes, final_board, record, wave, duration_ms, config';
/** The practice list selects, richest first: with the light replay probe (`replay->v2->version`, never the
 *  payload), then without it for a backend that has not run the 2026-09-27 `replay` migration. */
const PRACTICE_SELECTS: readonly string[] = [`${PRACTICE_BASE}, replay_v2_version:replay->v2->version, match:replay->match, active_ms:replay->v2->>activeMs`, PRACTICE_BASE];
/** The rich practice select over the precomputed `tp_*` columns (REPLAY FACTS): the same facts, no replay opened. */
const PRACTICE_FAST_SELECT = `${PRACTICE_BASE}, replay_v2_version:tp_v2_version, match:tp_match, active_ms:tp_active_ms`;

/** Run one practice list query down the select ladder: a query ERROR (the `replay` column missing) tries the
 *  plainer select; a timeout or a clean answer ends the walk. Null on timeout. */
async function practiceQuery(
  build: (select: string) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<{ data: unknown; error: unknown } | null> {
  const timeout = () => new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
  const run = (select: string) => Promise.race([Promise.resolve(build(select)), timeout()]);
  return withReplayFacts('practice_games', () => run(PRACTICE_FAST_SELECT), async () => {
    let result: { data: unknown; error: unknown } | null = null;
    for (const select of PRACTICE_SELECTS) {
      result = await run(select);
      if (!result || !result.error) break;
    }
    return result;
  });
}

/** Map one raw `practice_games` row → a `PracticeGameRow` (the Recent Games mapper, then the practice-only
 *  columns). Exported pure for tests; never throws on a sparse row. */
export function asPracticeGameRow(r: Record<string, unknown>): PracticeGameRow {
  const base = asRecentGameRow({ ...r, final_wave: r.wave, replay_v2_version: null });
  const cfg = r.config && typeof r.config === 'object' ? (r.config as Record<string, unknown>) : null;
  const duration = numOf(r.duration_ms);
  // `duration_ms` held the frames' wall-clock span before 2026-10-09 and the ACTIVE play time since; the replay's
  // own `activeMs` (light probe) tells the two apart. Without it the column is treated as legacy: shown up to 35
  // minutes, "35+ min" past it (R-MATCH-LENGTH-01).
  const activeMs = numOf(r.active_ms);
  return {
    ...base,
    // The light probe (`replay_v2_version`): a watchable v2 replay rides on the row. Older rows (before
    // 2026-09-27) and the pre-migration fallback select have none, so they offer no Watch.
    hasReplay: (r.replay_v2_version === 2 || r.replay_v2_version === '2') && typeof r.id === 'number',
    ...lengthFieldsOf(matchLength({ activeMs, spanMs: duration })),
    practice: cfg && (cfg.opponents === 'players' || cfg.opponents === 'bots')
      ? { opponents: cfg.opponents, botDifficulty: numOf(cfg.botDifficulty) ?? 0, health: cfg.health === 'normal' ? 'normal' : 'unlimited' }
      : null,
    // MATCH DETAILS (2026-09-28): the small `replay->match` projection (never the replay itself). Absent = older row.
    match: parseMatchDetails(r.match),
  };
}

/** The last N finished practice games across ALL players — newest first. Best-effort + time-boxed; `[]` when
 *  no backend, on any failure, and until the `practice_games` migration has been run. */
export async function fetchPracticeGames(limit = 20): Promise<PracticeGameRow[]> {
  const c = await sessionClient();
  if (!c) return [];
  try {
    const result = await practiceQuery((select) => c.from('practice_games').select(select).order('created_at', { ascending: false }).limit(limit));
    if (!result || result.error || !result.data) return [];
    return (result.data as unknown as Array<Record<string, unknown>>).map(asPracticeGameRow);
  } catch {
    return [];
  }
}

/** ONE player's finished practice games (the Career's Practice tab, owner ask 2026-09-27), newest first, read
 *  by `user_id` (never by the mutable display name). Best-effort + time-boxed like the others: `[]` with no
 *  backend or no user id (nothing to ask), `null` when the read failed or timed out (the tab offers a Retry). */
export async function fetchMyPracticeGames(userId: string | null | undefined, limit = 25): Promise<PracticeGameRow[] | null> {
  const c = await sessionClient();
  if (!c || !userId) return [];
  try {
    const result = await practiceQuery((select) => c.from('practice_games').select(select).eq('user_id', userId).order('created_at', { ascending: false }).limit(limit));
    if (!result || result.error || !result.data) return null;
    return (result.data as unknown as Array<Record<string, unknown>>).map(asPracticeGameRow);
  } catch {
    return null;
  }
}

/** Fetch ONE practice row's v2 replay by its `practice_games` PK: the heavy half of the practice Watch, the
 *  twin of `fetchReplayPayload` (selects `replay->v2` alone, so the action log never crosses the wire).
 *  Best-effort + time-boxed; null on any failure / malformed payload, so the caller shows "No replay". */
export async function fetchPracticeReplay(rowId: number): Promise<ReplayV2 | null> {
  const c = await sessionClient();
  if (!c || !Number.isFinite(rowId)) return null;
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const result = await Promise.race([
      Promise.resolve(c.from('practice_games').select('v2:replay->v2').eq('id', rowId).limit(1)),
      timeout,
    ]);
    if (!result || result.error || !result.data?.length) return null;
    const v2 = (result.data[0] as unknown as { v2: unknown }).v2;
    return isReplayV2(v2) ? v2 : null;
  } catch {
    return null;
  }
}

// ── Career (run_history) ───────────────────────────────────────────────────────────────────────────────────
// The career moved off `localStorage` (owner call 2026-08-03) so it follows the PLAYER rather than the
// browser. The whole `RunHistoryEntry` rides in the `entry` jsonb, so `careerStats()` consumes what comes
// back unchanged; the scalar columns exist only to sort and index.

/** Post one finished run to the career log. Fire-and-forget, like every other write here. */
export async function uploadRunHistory(entry: {
  heroId: string; wave: number; wins: number; placement?: number; mode?: string; patch?: string;
} & Record<string, unknown>, opts?: { offline?: boolean }): Promise<void> {
  if (!client()) return;
  // Career is personal history (not the ladder), so it carries no `unrated` tag, and it must not be LOST: it rides
  // the durable outbox (R-NET-OUTBOX-01). IDEMPOTENT: the server's `run_history.upload_key` is the entry's
  // `seed|at` (the run's seed and finish time), unique per account, so a retry never writes the run twice.
  const row = {
    patch: entry.patch ?? null,
    hero_id: entry.heroId,
    wave: entry.wave,
    wins: entry.wins,
    placement: entry.placement ?? null,
    mode: entry.mode ?? null,
    // UNRANKED (R-UNRANKED-04): the lobby queue as its own column (also inside `entry`). Named only for a lobby game.
    ...(entry.queue === 'ranked' || entry.queue === 'unranked' ? { queue: entry.queue } : {}),
    entry,
  };
  const keyed = entry.seed != null && typeof entry.at === 'string';
  const key = `history:${keyed ? `${String(entry.seed)}|${String(entry.at)}` : `${entry.heroId}|${Date.now()}`}`;
  await submitRunWrite('history', key, 'run_history', [row], keyed ? 'user_id,upload_key' : undefined, opts?.offline);
}

/**
 * Fetch a career, newest first. Defaults to YOUR runs; pass `forUserId` to read another player's (opening a
 * Career from the leaderboard).
 *
 * Returns null (NOT []) when there is no identity or the request fails — the caller must be able to tell "no
 * runs yet" from "we couldn't ask", because writing a profile's games-played from a failed read would clobber
 * it with a zero.
 *
 * NOTE: reading someone ELSE's rows needs the `run_history` select policy to allow it. Until that migration is
 * run this returns [] for other players — an empty career, not an error — which is the correct degradation
 * (the feature simply shows nothing rather than breaking the page).
 */
export async function fetchRunHistory<T>(limit = 50, forUserId?: string): Promise<T[] | null> {
  const c = client();
  const userId = forUserId ?? currentUserId();
  // Your OWN fetch still requires a session; a foreign fetch only needs the id we were handed.
  if (!c || !userId || (!forUserId && !currentUserId())) return null;
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const result = await Promise.race([
      Promise.resolve(
        c.from('run_history').select('entry').eq('user_id', userId)
          .order('created_at', { ascending: false }).limit(limit),
      ),
      timeout,
    ]);
    if (!result || result.error || !result.data) return null;
    return (result.data as Array<{ entry: T }>).map((r) => r.entry).filter(Boolean);
  } catch {
    return null;
  }
}

/**
 * THE PROFILE'S TOTALS (owner report 2026-10-12: "is this page broken and only showing 50 games max?"): one light
 * column (`hero_id`) of EVERY `run_history` row of this account, newest first, paged to the end (`fetchAllRows`,
 * R-NET-01), folded into the games played + the most-played hero the leaderboard prints. It replaced counting
 * `fetchRunHistory()`'s newest 50 entries, which capped `games_played` at 50. Null on any failure, so the caller
 * skips the profile write rather than writing a short count over a real one.
 */
export async function fetchCareerTotals(): Promise<{ runs: number; favoriteHero: string | undefined } | null> {
  const c = client();
  const userId = currentUserId();
  if (!c || !userId) return null;
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const res = await Promise.race([
      fetchAllRows<{ hero_id: string | null }>((from, to) => c.from('run_history').select('hero_id').eq('user_id', userId)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to)),
      timeout,
    ]);
    if (!res || res.error || !res.data) return null;
    return careerTotalsOf(res.data.map((r) => r.hero_id));
  } catch {
    return null;
  }
}

// ── Career page (owner rebuild 2026-09-19) — the account's runs, joined to their replay rows ────────────────
// The page reads `run_history` (the per-account run log: every finished lobby run with its final board, record,
// placement, Gold, APT, rating delta, seed and end time) and a LIGHT probe of `run_telemetry` (JSON-path
// scalars only — never the 100 KB–1 MB replay payloads) for replay availability + the recording's clock span.
// The two are joined by SEED (`careerData.joinTelemetry`). `runs` (the Hall of Champions) is NOT read here: it
// only ever holds 1st-place finishes, so it cannot be a match history.

/** Newest rows fetched WITH their full `entry` (final board included) — the match-history banners (25, owner
 *  2026-09-20). Each detailed row is a few KB (the board snapshot), so this stays a small multiple of the page. */
export const CAREER_DETAIL_ROWS = 50; // owner 2026-10-16: 50 games (was 25); trends read the light rows, up to 1000

/** The light `run_history` select — every scalar the trends + left-column tiles need, projected out of the
 *  `entry` jsonb server-side so a 100-row pull stays a few KB instead of shipping 100 boards. `rating_after` is
 *  the MMR after settle that `settle_rank` stamps onto the row (the MMR trend); a row the stamp never reached
 *  simply projects NULL for it — a JSON path to a missing key is never an error. */
const CAREER_LIGHT_SELECT = 'id, created_at, hero_id, wave, wins, placement, mode, losses:entry->>losses, draws:entry->>draws, apt:entry->>apt, seed:entry->>seed, gold_spent:entry->>goldSpent, rating_delta:entry->>ratingDelta, rating_after:entry->>ratingAfter, at:entry->>at, dominant_tribe:entry->>dominantTribe, set_id:entry->board->>setId, lobby_strength:entry->lobbyStrength, board_strength:entry->>boardStrength, active_ms:entry->>activeMs, rank_before:entry->rank->before';

/** The BOARD select (Supabase cleanup P1.3): the final board out of `entry`, nothing else of it. */
export const CAREER_BOARD_SELECT = 'id, created_at, placement, board:entry->board';

/** The light `run_telemetry` probe: the row id (the Watch handle), the seed (the join), the v2 stamp (the
 *  watchability gate) and the first/last frame clocks (the run length). PostgREST resolves `frames->-1` as
 *  the last element; on a DB whose PostgREST predates negative indices the select errors and the probe
 *  retries WITHOUT the clocks (Watch still works; run length prints "—"). */
const TELEMETRY_PROBE_SELECT = 'id, created_at, placement, seed:replay->>seed, v2_version:replay->v2->>version, first_t:replay->v2->frames->0->>tMs, last_t:replay->v2->frames->-1->>tMs, active_ms:replay->v2->>activeMs';
const TELEMETRY_PROBE_SELECT_NO_CLOCK = 'id, created_at, placement, seed:replay->>seed, v2_version:replay->v2->>version, active_ms:replay->v2->>activeMs';
/** The same probe over the precomputed `tp_*` columns (REPLAY FACTS above): identical values, no replay opened. */
export const TELEMETRY_PROBE_SELECT_FAST = 'id, created_at, placement, seed:tp_seed, v2_version:tp_v2_version, first_t:tp_first_t, last_t:tp_last_t, active_ms:tp_active_ms, set_id';

/**
 * The Career page's runs — newest first, `limit` rows in all (light), the newest `CAREER_DETAIL_ROWS` of
 * them with their final board (the match details are read per opened game), every row joined to its replay facts. Defaults to YOUR runs; pass
 * `userId` to read another player's (opening a Career from the leaderboard / Recent Games).
 *
 * Returns null (NOT []) when we couldn't ask — no backend, no session for an own-career read, or the history
 * query failed / timed out — so the page can say "couldn't reach the server" rather than "no runs yet". The
 * telemetry probe is best-effort: its failure only costs Watch buttons + run lengths, never the page.
 */
export async function fetchMyRuns(
  limit = 100,
  opts?: { userId?: string; onHistory?: (runs: CareerRun[]) => void },
): Promise<CareerRun[] | null> {
  const c = await sessionClient();
  const userId = opts?.userId ?? currentUserId();
  if (!c || !userId || (!opts?.userId && !currentUserId())) return null;
  const detailLimit = Math.min(CAREER_DETAIL_ROWS, limit);
  try {
    const timeout = (ms = FETCH_TIMEOUT_MS) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));
    const light = Promise.race([
      Promise.resolve(c.from('run_history').select(CAREER_LIGHT_SELECT).eq('user_id', userId).order('created_at', { ascending: false }).limit(limit)),
      timeout(),
    ]);
    // SUPABASE CLEANUP P1.3 (2026-10-28): the newest rows carry their final BOARD only (the list's portrait skins, the
    // MMR tip's board), never the whole entry: the match details (every seat's board) were most of its ~12.7 KB and
    // are read for the one game the player opens (`fetchRunDetails`).
    const detailed = Promise.race([
      Promise.resolve(c.from('run_history').select(CAREER_BOARD_SELECT).eq('user_id', userId).order('created_at', { ascending: false }).limit(detailLimit)),
      timeout(),
    ]);
    // The probe is best-effort and (with `onHistory`) never blocks the page, so it gets the longer background budget.
    const probe = (select: string) => Promise.race([
      Promise.resolve(c.from('run_telemetry').select(select).eq('user_id', userId).order('created_at', { ascending: false }).limit(limit)),
      timeout(opts?.onHistory ? BACKGROUND_TIMEOUT_MS : FETCH_TIMEOUT_MS),
    ]);
    // All three start together. The precomputed facts columns first; without them, the JSON-path ladder (rich, then
    // without the frame clocks for a PostgREST that can't resolve `frames->-1`).
    const probeDone = withReplayFacts('run_telemetry', () => probe(TELEMETRY_PROBE_SELECT_FAST), async () => {
      const rich = await probe(TELEMETRY_PROBE_SELECT);
      return rich && rich.error ? probe(TELEMETRY_PROBE_SELECT_NO_CLOCK) : rich;
    });
    const [lightRes, detailRes] = await Promise.all([light, detailed]);
    if (!lightRes || lightRes.error || !lightRes.data) return null;
    // A failed detailed read degrades to light rows everywhere (outcome-only banners), never to a failed page.
    const detailRows = detailRes && !detailRes.error && detailRes.data ? (detailRes.data as unknown as RunHistoryRowLike[]) : [];
    const lightRows = lightRes.data as unknown as RunHistoryRowLike[];
    // PROGRESSIVE (perf 2026-10-09): the history is the page; the probe only adds Watch buttons, run lengths and the
    // APM line. Hand the rows over now so the page paints, and finish the join when the probe lands.
    opts?.onHistory?.(careerRunsOf(lightRows, detailRows, []));
    const probeRes = await probeDone;
    const probeRows = probeRes && !probeRes.error && probeRes.data ? (probeRes.data as unknown as TelemetryProbeRow[]) : [];
    return careerRunsOf(lightRows, detailRows, probeRows);
  } catch {
    return null;
  }
}

/**
 * The detailed `run_history` rows (final board, runes, match details) for specific runs of a career. Since Supabase
 * cleanup P1.3 (2026-10-28) this is ON DEMAND: Match History reads the one game the player opens (once per game per
 * page), never a page of them. Null = couldn't ask.
 */
export async function fetchRunDetails(userId: string, ids: readonly number[]): Promise<RunHistoryRowLike[] | null> {
  const c = client();
  if (!c || !userId || ids.length === 0) return null;
  try {
    const res = await Promise.race([
      // rows: one per id asked for, and the caller asks for at most MATCH_ROWS (50) ids
      Promise.resolve(c.from('run_history').select('id, created_at, hero_id, placement, mode, entry').eq('user_id', userId).in('id', [...ids])),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS)),
    ]);
    if (!res || res.error || !res.data) return null;
    return res.data as unknown as RunHistoryRowLike[];
  } catch {
    return null;
  }
}

/**
 * The final BOARDS (not the whole entry) of specific runs of a career: the Match History hero filter's games older than
 * the newest `CAREER_DETAIL_ROWS`, so their list portraits wear the recorded skins. ONE read per hero pick. The game the
 * player opens is read in full by `fetchRunDetails`. Null = couldn't ask.
 */
export async function fetchRunBoards(userId: string, ids: readonly number[]): Promise<RunHistoryRowLike[] | null> {
  const c = client();
  if (!c || !userId || ids.length === 0) return null;
  try {
    const res = await Promise.race([
      // rows: one per id asked for, and the caller asks for at most MATCH_ROWS (50) ids
      Promise.resolve(c.from('run_history').select(CAREER_BOARD_SELECT).eq('user_id', userId).in('id', [...ids])),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS)),
    ]);
    if (!res || res.error || !res.data) return null;
    return res.data as unknown as RunHistoryRowLike[];
  } catch {
    return null;
  }
}

/** Assemble the page's rows from the three raw result sets: the light rows are the list; a detailed row
 *  with the same id upgrades its entry (board + every field read straight off the jsonb); the telemetry
 *  probe joins by seed. Exported pure for the fetch tests. */
export function careerRunsOf(lightRows: RunHistoryRowLike[], detailRows: RunHistoryRowLike[], probeRows: TelemetryProbeRow[]): CareerRun[] {
  const detailById = new Map<number, RunHistoryRowLike>();
  for (const d of detailRows) if (typeof d.id === 'number') detailById.set(d.id, d);
  const runs = lightRows.map((row) => {
    const d = typeof row.id === 'number' ? detailById.get(row.id) : undefined;
    return careerRunOf(d ? { ...row, ...d } : row);
  });
  return joinTelemetry(runs, probeRows);
}

// ── The FIGHT LEDGER (owner 2026-09-22) ────────────────────────────────────────────────────────────────
// One row per fight the table resolved — both sides named by run key — written at the end of every REAL lobby
// (never practice, the tutorial or a Scene Builder run): the fights the player witnessed plus the ones a
// deterministic play-out resolved after their elimination (`fightRowsOf` in the sim). ONE batched upsert, unique
// on (lobby_seed, round, run_a, run_b) with `ignoreDuplicates`, so a run restored and finished twice can never
// count a fight twice. Same fire-and-forget / offline-queue contract as every other write here. The server
// aggregates the table into the `run_fight_records` view; the client only ever reads THAT (never a row pool).
// This replaces the knockout ledger (`seat_results`, #1630): a knockout is just the fight the reporter lost in
// their last round, so the table is left in place, no longer written, and nothing is derived from it.

export async function recordLobbyFights(rows: FightRow[], opts?: { offline?: boolean }): Promise<void> {
  if (!client() || rows.length === 0) return;
  // The durable outbox (R-NET-OUTBOX-01); already idempotent on the pairing, so a retry never counts a fight twice.
  const first = rows[0]!;
  await submitRunWrite('fights', `fights:${first.lobbySeed}|${first.runA}|${first.runB}|${rows.length}`, 'lobby_fights',
    rows.map((r) => ({ lobby_seed: r.lobbySeed, round: r.round, run_a: r.runA, run_b: r.runB, outcome: r.outcome, observed: r.observed, patch: r.patch })),
    'lobby_seed,round,run_a,run_b', opts?.offline);
}

/** One run's aggregate from the `run_fight_records` view. */
export interface RunFightRecord {
  runKey: string;
  fights: number;
  wins: number;
  losses: number;
  draws: number;
  /** Distinct lobbies the run fought in. */
  lobbies: number;
  /** wins / fights (a draw is not a win), 0–1. */
  winRate: number;
  /** The Wilson score interval's lower bound of `winRate` at 95% — the Hall's sort key (a 30–2 run ranks above
   *  a 3–0 run). */
  wilsonLb: number;
  /** ISO time of the run's most recent fight. */
  lastFightAt: string | null;
}

const FIGHT_RECORD_SELECT = 'run_key, fights, wins, losses, draws, lobbies, win_rate, wilson_lb, last_fight_at';

/** Shape one view row. Exported pure for the Hall tests; null for a row with no usable key. */
export function asRunFightRecord(r: Record<string, unknown>): RunFightRecord | null {
  if (typeof r.run_key !== 'string' || !r.run_key) return null;
  const n = (v: unknown): number => numOf(v) ?? 0;
  return {
    runKey: r.run_key, fights: n(r.fights), wins: n(r.wins), losses: n(r.losses), draws: n(r.draws), lobbies: n(r.lobbies),
    winRate: n(r.win_rate), wilsonLb: n(r.wilson_lb), lastFightAt: typeof r.last_fight_at === 'string' ? r.last_fight_at : null,
  };
}

/** PostgREST puts an `in(...)` list in the query string, and a run key is ~40 characters, so a big key list in
 *  one call would build a URL right at the size servers start refusing. Chunked and merged. */
const KEY_CHUNK = 50;

/** The view rows for a set of run keys (the seven seats of a lobby, or the Hall's candidates). Best-effort +
 *  time-boxed; an EMPTY map on any failure / no backend / a not-yet-migrated view — a key with no row reads
 *  as unserved, which is honest. */
export async function fetchRunFightRecords(runKeys: string[]): Promise<Map<string, RunFightRecord>> {
  const c = await sessionClient();
  const keys = [...new Set(runKeys.filter((k) => k && !k.startsWith('bot:')))];
  if (!c || keys.length === 0) return new Map();
  const chunks: string[][] = [];
  for (let i = 0; i < keys.length; i += KEY_CHUNK) chunks.push(keys.slice(i, i + KEY_CHUNK));
  try {
    const request = Promise.all(chunks.map((ks) => Promise.resolve(
      c.from('run_fight_records').select(FIGHT_RECORD_SELECT).in('run_key', ks).limit(KEY_CHUNK),
    )));
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const results = await Promise.race([request, timeout]);
    if (!results) return new Map();
    const map = new Map<string, RunFightRecord>();
    for (const r of results) {
      if (r.error || !r.data) continue;
      for (const row of r.data as Record<string, unknown>[]) { const rec = asRunFightRecord(row); if (rec) map.set(rec.runKey, rec); }
    }
    return map;
  } catch {
    return new Map();
  }
}

/** The LOBBY STRENGTH of a finished lobby (owner 2026-09-22): ONE fetch of the seven opponent keys' records
 *  from the view, folded through the sim's formula. A bot key never hits the network (it is a fixed 25). Null
 *  when nothing could be read (no backend, timeout, the view not migrated yet) — the run then carries no
 *  strength stamp rather than a guessed one. The SERVER recomputes its own copy at settle time; this is what the
 *  Career and Recent Games rows print. */
export async function fetchLobbyStrength(opponentKeys: string[], ownRows: readonly FightRow[] = []): Promise<LobbyStrength | null> {
  const c = await sessionClient();
  if (!c || opponentKeys.length === 0) return null;
  const real = opponentKeys.filter((k) => !k.startsWith('bot:'));
  const records = new Map<string, RunFightRecord>();
  if (real.length > 0) {
    // `fetchRunFightRecords` swallows failures into an empty map; tell "the view answered" apart from "we
    // could not ask" with one direct probe of the same shape so a dead backend never stamps a 50.
    try {
      const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
      const probe = await Promise.race([Promise.resolve(c.from('run_fight_records').select(FIGHT_RECORD_SELECT).in('run_key', real.slice(0, KEY_CHUNK)).limit(KEY_CHUNK)), timeout]);
      if (!probe || probe.error || !probe.data) return null;
      for (const row of probe.data as Record<string, unknown>[]) { const rec = asRunFightRecord(row); if (rec) records.set(rec.runKey, rec); }
    } catch {
      return null;
    }
  }
  const inputs: StrengthInput[] = opponentKeys.map((key) => {
    const rec = records.get(key);
    return { key, fights: rec?.fights ?? 0, wins: rec?.wins ?? 0 };
  });
  // The field GOING IN: this lobby's own fights (the rows the run-end tick uploads) are subtracted, exactly as
  // `settle_rank` excludes them by `lobby_seed`, so the Career and Recent Games stamps agree (owner 2026-09-22).
  return lobbyStrengthOf(excludeOwnFights(inputs, ownRows));
}

/** The Hall's page size and its qualifying bar (owner 2026-09-22: "Minimum fights to qualify for the Hall —
 *  let's start at 10"). */
export const HALL_ROWS = 10;
export const HALL_MIN_FIGHTS = 10;

/** THE HALL (owner 2026-09-22: "what board has been the best against everything else … what the top 10 are in
 *  that category"): the top `limit` runs by the Wilson lower bound of their win rate, with at least `minFights`
 *  fights, from EVERY recorded run in the view — never only lobby winners, never a bot key. Ties break on more
 *  fights, then the most recent fight. Best-effort + time-boxed; `[]` on any failure / no backend / a
 *  not-yet-migrated view (the Hall then shows its empty state). */
export async function fetchHallRecords(limit = HALL_ROWS, minFights = HALL_MIN_FIGHTS): Promise<RunFightRecord[]> {
  const c = await sessionClient();
  if (!c) return [];
  try {
    const request = Promise.resolve(
      c.from('run_fight_records').select(FIGHT_RECORD_SELECT)
        .not('run_key', 'like', 'bot:%').gte('fights', minFights)
        .order('wilson_lb', { ascending: false }).order('fights', { ascending: false }).order('last_fight_at', { ascending: false, nullsFirst: false })
        .limit(limit),
    );
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const result = await Promise.race([request, timeout]);
    if (!result || result.error || !result.data) return [];
    return (result.data as Record<string, unknown>[]).map(asRunFightRecord).filter((r): r is RunFightRecord => r !== null);
  } catch {
    return [];
  }
}

/** What a Hall row reads off the run's OWN career row (`run_history`, by seed): the rank its player held when
 *  the game was played (`entry.rank.before`, stamped by `settle_rank`), the run's own W–L–D ("12–3", what the
 *  player saw — it counts their ghost fights, which the fight ledger deliberately does not), when it ended, its
 *  placement, and its final warband (`entry.board`, the same end-state board the Career shows). */
export interface HallHistoryFacts {
  seed: number;
  /** The display name the row was stamped with at run end (`entry.author`, 2026-09-22); null on older rows. */
  author: string | null;
  heroId: string | null;
  rank: RankPosition | null;
  record: { wins: number; losses: number; draws: number } | null;
  at: string | null;
  placement: number | null;
  board: BoardSnapshot | null;
}

/** The career facts for a set of run seeds (owner 2026-09-22: "the rank that the player was from that
 *  snapshot"). Fetched by seed (the only key on the row), then filed under `hallHistoryKeyOf`: a row stamped
 *  with its author under its FULL run key (`author|heroId|seed`), an older row under `seed:<seed>` — so two
 *  players on the same shared seed with the same hero each keep their own row (review fix 2026-09-22). A run
 *  with no history row (an unrated or pre-history run) is simply absent. Reads EVERY placement — a Hall
 *  candidate need not have won its own lobby. Best-effort + time-boxed. */
export async function fetchHallHistory(seeds: number[]): Promise<Map<string, HallHistoryFacts>> {
  const c = client();
  const ids = [...new Set(seeds.filter((x) => Number.isFinite(x)))];
  if (!c || ids.length === 0) return new Map();
  const chunks: number[][] = [];
  for (let i = 0; i < ids.length; i += KEY_CHUNK) chunks.push(ids.slice(i, i + KEY_CHUNK));
  try {
    const request = Promise.all(chunks.map((xs) => fetchAllRows((from, to) =>
      c.from('run_history').select('placement, entry').eq('mode', 'lobby').in('entry->>seed', xs.map(String)).order('id', { ascending: true }).range(from, to),
    )));
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const results = await Promise.race([request, timeout]);
    if (!results) return new Map();
    const map = new Map<string, HallHistoryFacts>();
    for (const r of results) {
      if (r.error || !r.data) continue;
      for (const row of r.data as Array<{ placement?: unknown; entry: Record<string, unknown> | null }>) {
        const e = row.entry ?? {};
        const seed = Number(e.seed);
        if (!Number.isFinite(seed)) continue;
        const author = typeof e.author === 'string' ? e.author : null;
        const heroId = typeof e.heroId === 'string' ? e.heroId : null;
        const key = hallHistoryKeyOf(author, heroId, seed);
        if (map.has(key)) continue;
        const before = (e.rank as { before?: unknown } | undefined)?.before;
        const wins = numOf(e.wins); const losses = numOf(e.losses); const draws = numOf(e.draws);
        map.set(key, {
          seed,
          author,
          heroId,
          rank: isRankPosition(before) ? before : null,
          record: wins !== null ? { wins, losses: losses ?? 0, draws: draws ?? 0 } : null,
          at: typeof e.at === 'string' ? e.at : typeof e.date === 'string' ? e.date : null,
          placement: numOf(row.placement) ?? numOf(e.placement),
          board: boardOf(e.board),
        });
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

/** The OWN-GAME record of each Hall candidate, from the fight ledger (owner 2026-09-23: "ledger number probably
 *  i think" — the Hall's "Own game" line must count the same fights as its RECORD line). ONE batched read of the
 *  raw ledger rows for all the candidates' lobbies at once (`lobby_fights` where `lobby_seed in (...)`, four
 *  small columns), then `ownGameRecordsOf` files each run's rows from its side by key, client-side. Never a
 *  per-row query. The Hall is the one place the client reads ledger ROWS rather than the view: the view has no
 *  per-lobby cut and ten lobbies are at most a few hundred rows. A run whose lobby has no rows (a game from
 *  before the ledger) is absent, and the Hall falls back to the career tally and labels it. Best-effort +
 *  time-boxed; an empty map on any failure. */
export async function fetchHallOwnGames(runs: Array<{ key: string; seed: number }>): Promise<Map<string, HallOwnRecord>> {
  const c = await sessionClient();
  const seeds = [...new Set(runs.map((r) => r.seed).filter((x) => Number.isFinite(x)))];
  if (!c || seeds.length === 0) return new Map();
  try {
    // Every fight of these lobbies (R-NET-01): ten Hall lobbies of ~60 fights each already pass 1,000 rows.
    const request = fetchAllRows((from, to) => c.from('lobby_fights').select('lobby_seed, run_a, run_b, outcome').in('lobby_seed', seeds).order('id', { ascending: true }).range(from, to));
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const result = await Promise.race([request, timeout]);
    if (!result || result.error || !result.data) return new Map();
    const fights: HallLedgerFight[] = [];
    for (const row of result.data as Record<string, unknown>[]) {
      const lobbySeed = numOf(row.lobby_seed);
      const outcome = row.outcome;
      if (lobbySeed === null || typeof row.run_a !== 'string' || typeof row.run_b !== 'string') continue;
      if (outcome !== 'a' && outcome !== 'b' && outcome !== 'draw') continue;
      fights.push({ lobbySeed, runA: row.run_a, runB: row.run_b, outcome });
    }
    return ownGameRecordsOf(runs, fights);
  } catch {
    return new Map();
  }
}

/** The final warband of a run that has no career row to read it from: its HIGHEST-WAVE snapshot in the pool
 *  (`boards`, by author + hero + seed, `order wave desc limit 1` — one row, one jsonb, a few KB). Ten of these
 *  in parallel is trivial at friend scale. Keyed by run key; a run with no board in the pool is absent. */
export async function fetchRunFinalBoards(runs: Array<{ key: string; author: string; heroId: string; seed: number }>): Promise<Map<string, BoardSnapshot>> {
  const c = await sessionClient();
  if (!c || runs.length === 0) return new Map();
  try {
    const request = Promise.all(runs.map((r) => Promise.resolve(
      c.from(TABLE).select('snapshot').eq('author', r.author).eq('hero_id', r.heroId).eq('seed', r.seed).order('wave', { ascending: false }).limit(1),
    )));
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
    const results = await Promise.race([request, timeout]);
    if (!results) return new Map();
    const map = new Map<string, BoardSnapshot>();
    results.forEach((res, i) => {
      if (res.error || !res.data?.length) return;
      const board = boardOf((res.data[0] as { snapshot?: unknown }).snapshot);
      if (board) map.set(runs[i]!.key, board);
    });
    return map;
  } catch {
    return new Map();
  }
}

// ── Board win-rate records: RETIRED (owner ruling 2026-10-28, Supabase cleanup P1.4) ─────────────────────────
// `board_results` is the retired course mode's per-board fight ledger. Its writes stopped on 2026-10-14
// (R-LEDGER-01) and the owner ruled "archive and stop reading it": no launch or run-end read remains. Nothing feeds
// `registerBoardRecords` any more, so the course-mode `pickOpponent` weighting sits at its neutral prior (no live
// mode fights that pick). The table is exported by `scripts/supabase/export-board-results.mjs` and dropped in a later
// phase. The IndexedDB window this read kept is deleted once.
const RETIRED_RECORDS_CACHE_KEY = 'boardResults';
let retiredRecordsCacheCleared = false;
function clearRetiredBoardRecordsCache(): void {
  if (retiredRecordsCacheCleared) return;
  retiredRecordsCacheCleared = true;
  void kvDel(RETIRED_RECORDS_CACHE_KEY);
}

/** Between-runs refresh (owner ask 2026-07-18): re-pull the shared pool (registerOpponents dedupes, so only
 *  NEW boards append) + the strength histogram, so consecutive runs in one session see fresh opponents. (The
 *  fight-ledger records it once re-read are retired: `board_results` is archived, R-EGRESS-04.) Fire-and-forget
 *  from the run-end boundary — never called mid-run. */
export function refreshOpponentPoolAndRecords(patchPrefix?: string): void {
  void fetchAndRegisterPool(patchPrefix);
  void refreshStrengthHistogram();
}

// ── Board strength: the pool's histogram (R-LOBBY-09) ─────────────────────────────────────────────────────────
// Per reference wave, how many pool boards hold each raw score (`board_strength_histogram`). The player's own raw
// scores become percentiles against it at run end, so the number a game shows is frozen then. Fetched at startup and
// between runs, like the pool; a backend without the SQL answers "not found" and the cache stays null, so nothing
// is shown (never a guess). Read WHOLE through `fetchAllRows` (R-NET-01): the table passed PostgREST's 1,000-row cap
// on 2026-10-03 and every client lost the top of wave 14 and all of wave 15+.
// One per Location (R-STRENGTH-SET-01), by reference version: a Cascades game's own boards rank among Cascades boards,
// and a recorded Outskirts game seated beside it ranks among The Outskirts'.
const strengthHistograms = new Map<string, StrengthHistogram>();
export const strengthHistogram = (setId: SetId | null | undefined = activeSet().id): StrengthHistogram | null => strengthHistograms.get(strengthRefVersionOf(setId)) ?? null;
// …and the pool's run AVERAGES (`run_strength_histogram`), which a finished game's average is ranked against: a run's
// strength is a percentile among runs (owner-approved 2026-09-30; restored 2026-10-06 after the final-board formula,
// R-LOBBY-12). Read whole through `fetchAllRows` too (R-NET-01), although it is at most one row per average 1..100.
const runStrengthHistograms = new Map<string, RunStrengthHistogramEntry[]>();
export const runStrengthHistogram = (setId: SetId | null | undefined = activeSet().id): RunStrengthHistogramEntry[] | null => (setId ? runStrengthHistograms.get(setId) : null) ?? null;

/** Rows of `run_strength_histogram` into entries (exported for the tests); null when empty. */
export function runHistogramOf(rows: ReadonlyArray<{ avg: unknown; n: unknown }>): RunStrengthHistogramEntry[] | null {
  const out: RunStrengthHistogramEntry[] = [];
  for (const r of rows) {
    const avg = Number(r.avg); const count = Number(r.n);
    if (Number.isFinite(avg) && count > 0) out.push({ avg, count });
  }
  return out.length ? out : null;
}

/** Rows of the RPC into the histogram shape (exported for the tests). */
export function histogramOf(rows: ReadonlyArray<{ wave: unknown; raw: unknown; n: unknown }>): StrengthHistogram | null {
  const out: StrengthHistogram = {};
  let any = false;
  for (const r of rows) {
    const wave = Number(r.wave); const raw = Number(r.raw); const count = Number(r.n);
    if (!Number.isFinite(wave) || !Number.isFinite(raw) || !(count > 0)) continue;
    (out[String(wave)] ??= []).push({ raw, count });
    any = true;
  }
  return any ? out : null;
}

/** The whole histogram, every page (exported for the tests: `rpc` is the client's `rpc`). The RPC orders its rows
 *  by (wave, raw), so the pages are stable. */
export async function fetchStrengthHistogramRows(
  rpc: (fn: string, args: Record<string, unknown>) => { range(from: number, to: number): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }> },
  ref: string = STRENGTH_REF_VERSION,
): Promise<Array<{ wave: unknown; raw: unknown; n: unknown }> | null> {
  const res = await fetchAllRows<{ wave: unknown; raw: unknown; n: unknown }>((from, to) => rpc('board_strength_histogram', { p_ref: ref }).range(from, to));
  return res.error ? null : res.data;
}

/** The whole run-average histogram of a set, every page (exported for the tests: `rpc` is the client's `rpc`). The RPC
 *  orders its rows by the average, so the pages are stable. */
export async function fetchRunStrengthHistogramRows(
  rpc: (fn: string, args: Record<string, unknown>) => { range(from: number, to: number): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }> },
  setId: SetId,
): Promise<Array<{ avg: unknown; n: unknown }> | null> {
  const res = await fetchAllRows<{ avg: unknown; n: unknown }>((from, to) => rpc('run_strength_histogram', { p_set: setId }).range(from, to));
  return res.error ? null : res.data;
}

/** Fetch every scored Location's histograms, so a saved game of an older one is still ranked among its own. A set that
 *  fails or times out keeps what it had. Resolves with the live set's board histogram. */
export async function refreshStrengthHistogram(): Promise<StrengthHistogram | null> {
  const c = await sessionClient();
  if (!c) return null;
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), FETCH_TIMEOUT_MS));
  await Promise.all((Object.keys(STRENGTH_SETS) as (keyof typeof STRENGTH_SETS)[]).map(async (set) => {
    try {
      // rows: paged to the end inside fetchStrengthHistogramRows / fetchRunStrengthHistogramRows (fetchAllRows).
      const [rows, runs] = await Promise.all([
        Promise.race([fetchStrengthHistogramRows((fn, args) => c.rpc(fn, args), STRENGTH_SETS[set].version), timeout]),
        Promise.race([fetchRunStrengthHistogramRows((fn, args) => c.rpc(fn, args), set), timeout]),
      ]);
      const board = rows && histogramOf(rows);
      const run = runs && runHistogramOf(runs);
      if (board) strengthHistograms.set(STRENGTH_SETS[set].version, board);
      if (run) runStrengthHistograms.set(set, run);
    } catch { /* keep what it had */ }
  }));
  return strengthHistogram();
}
