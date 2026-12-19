// GENERATED from packages/progression/src/server.ts by `npm run progression:shared`. DO NOT EDIT.
// Edit the source, re-run the script, and commit both; sharedArtifact.test.ts fails CI when they drift.
// Deno module (the submit-progression Edge Function imports it); the repo's tsc/eslint skip supabase/**.
/**
 * ACCOUNT PROGRESSION: the `submit-progression` Edge Function's logic, as a pure function (2026-09-27).
 *
 * The Deno entry (`supabase/functions/submit-progression/index.ts`) only verifies the caller's JWT, builds a
 * service-role client and hands both here. Everything that decides an answer lives in this file, so it is unit
 * tested in the Node monorepo with a mocked `rpc` (no live database, no Deno). `scripts/gen-progression-shared.mjs`
 * copies it VERBATIM into `supabase/functions/_shared/progressionServer.ts` (its one import rewritten to the
 * Deno path), and `sharedArtifact.test.ts` fails CI when the copy drifts.
 *
 * WHAT A CLIENT SENDS, never an XP number and never a level:
 *   { mode: 'ranked',   runId, rulesVersion, comeback, facts? }   runId = the rank run id (`rank_results.run_id`)
 *   { mode: 'practice', runId, rulesVersion, comeback, sourceId, facts? }   runId = `practice:<sourceId>`
 *   { mode: 'tutorial', runId, rulesVersion, courseId, courseVersion }   runId = `learn-ascent:v1`
 *   { mode: 'versus',   runId, rulesVersion, facts? }   runId = `versus:<match id>` (2026-10-14: XP + achievements, never rank;
 *                                                       a 1v1 or, since 2026-10-24, a Versus Group match id)
 *   { mode: 'spectate', runId, rulesVersion }   runId = `watch:<lobby|versus|group>:<game>` (2026-10-24: watched to the end;
 *                                                the evidence is the server's own `spectate_sessions` row, never the request)
 *
 * The SQL writer (`settle_progression`) reads the placement from the SOURCE ROW (the accepted `rank_results`
 * row, the caller's own `practice_games` row, or a unique tutorial claim), computes the XP, crosses levels,
 * grants the title and writes the immutable ledger row, all under one per-user lock. A duplicate returns the
 * ORIGINAL result. `comeback` is a client-derived fact (ordinary-gameplay trust tier, handoff §7.4): the SQL
 * sanity-checks it against the run's recorded win/loss counts where one exists.
 */
import {
  PROGRESSION_MODES, PROGRESSION_RULES_VERSION, SPECTATE_RUN_ID, TUTORIAL_COURSE_ID, TUTORIAL_COURSE_VERSION, VERSUS_RUN_ID, levelOfXp,
  parseProgressionProfile, parseProgressionResult, practiceRunId, sameXpBreakdown, sanitizeProgressionFacts, titlesForLevel, titlesUnlockedBetween, tutorialRunId, xpForSettlement,
  type ProgressionMode, type ProgressionRunFacts,
} from './progressionRules.ts';
import { achievementCatalogHash, achievementCatalogPayload, achievementOf, achievementXpOf } from './progressionAchievements.ts';
import { milestoneLevelsThrough } from './progressionAether.ts';
import { levelPacksBetween, welcomePackCount } from './progressionPackEconomy.ts';

/** A validated request, ready for `settle_progression`. */
export interface SettleRequest {
  mode: ProgressionMode;
  runId: string;
  sourceId: number | null;
  comeback: boolean;
  /** Sanitized (V2 metrics: known keys, sane values only). */
  facts: ProgressionRunFacts | null;
}

export type ValidationResult = { ok: true; request: SettleRequest } | { ok: false; status: number; error: string; expected?: unknown };

/** Strict input validation: a definite refusal is a 4xx the client treats as permanent. */
export function validateSubmitBody(body: unknown): ValidationResult {
  if (!body || typeof body !== 'object') return { ok: false, status: 400, error: 'bad_json' };
  const b = body as Record<string, unknown>;
  const mode = b.mode;
  if (typeof mode !== 'string' || !(PROGRESSION_MODES as readonly string[]).includes(mode)) return { ok: false, status: 400, error: 'bad_mode' };
  if (b.rulesVersion !== PROGRESSION_RULES_VERSION) return { ok: false, status: 409, error: 'unsupported_rules', expected: PROGRESSION_RULES_VERSION };
  const runId = typeof b.runId === 'string' ? b.runId.trim() : '';
  if (!runId || runId.length > 128) return { ok: false, status: 400, error: 'bad_run_id' };
  const facts = b.facts === undefined || b.facts === null ? null : sanitizeProgressionFacts(b.facts) ?? undefined;
  if (facts === undefined) return { ok: false, status: 400, error: 'bad_facts' };
  if (facts && (facts.runId !== runId || facts.mode !== mode)) return { ok: false, status: 400, error: 'bad_facts' };

  if (mode === 'tutorial') {
    if (b.courseId !== TUTORIAL_COURSE_ID || b.courseVersion !== TUTORIAL_COURSE_VERSION) {
      return { ok: false, status: 409, error: 'unsupported_course', expected: { courseId: TUTORIAL_COURSE_ID, courseVersion: TUTORIAL_COURSE_VERSION } };
    }
    if (runId !== tutorialRunId()) return { ok: false, status: 400, error: 'bad_run_id' };
    return { ok: true, request: { mode, runId, sourceId: null, comeback: false, facts } };
  }
  if (mode === 'versus') {
    // The server reads the match row (players, winner, rounds); the client names only which match.
    if (!VERSUS_RUN_ID.test(runId)) return { ok: false, status: 400, error: 'bad_run_id' };
    return { ok: true, request: { mode, runId, sourceId: null, comeback: false, facts } };
  }
  if (mode === 'spectate') {
    // The server reads its own watch record (`spectate_sessions`) and the game's end; a spectator played nothing, so no
    // facts travel (no hero, no metrics: watching never counts toward an achievement).
    if (!SPECTATE_RUN_ID.test(runId)) return { ok: false, status: 400, error: 'bad_run_id' };
    return { ok: true, request: { mode, runId, sourceId: null, comeback: false, facts: null } };
  }
  const comeback = b.comeback === true;
  if (mode === 'practice') {
    const sourceId = b.sourceId;
    if (typeof sourceId !== 'number' || !Number.isSafeInteger(sourceId) || sourceId < 1) return { ok: false, status: 400, error: 'bad_source' };
    if (runId !== practiceRunId(sourceId)) return { ok: false, status: 400, error: 'bad_run_id' };
    return { ok: true, request: { mode, runId, sourceId, comeback, facts } };
  }
  return { ok: true, request: { mode: 'ranked', runId, sourceId: null, comeback, facts } };
}

/** `raise exception '<code>'` inside `settle_progression` → the HTTP status the client maps to retryable/rejected. */
export const SQL_ERROR_STATUS: Readonly<Record<string, number>> = Object.freeze({
  bad_mode: 400,
  bad_run_id: 400,
  bad_source: 400,
  unsupported_rules: 409,
  progression_disabled: 409,
  before_epoch: 409,
  source_not_found: 409,
  not_terminal: 409,
  // SPECTATE (2026-10-24): the watched game is over but its server record has not landed yet (the player's rank row):
  // retried. Watched too little of it, or it was the spectator's own game: permanent.
  not_yet: 503,
  not_enough: 409,
  own_game: 409,
  rate_limited: 429,
});

/** The database call, injected (the service-role client in Deno, a mock in tests). */
export type RpcCall = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string; code?: string } | null }>;

export interface HandlerResponse { status: number; body: Record<string, unknown> }

/**
 * Settle one request for an authenticated caller. `userId` null = the JWT did not verify (401). Never throws:
 * an unexpected failure is a 500 the client retries.
 */
export async function handleSubmitProgression(userId: string | null, body: unknown, rpc: RpcCall, log: (msg: string, detail?: unknown) => void = () => {}): Promise<HandlerResponse> {
  if (!userId) return { status: 401, body: { error: 'unauthenticated' } };
  const v = validateSubmitBody(body);
  if (!v.ok) return { status: v.status, body: v.expected === undefined ? { error: v.error } : { error: v.error, expected: v.expected } };
  const r = v.request;
  // ACHIEVEMENTS (2026-09-28): this function is the ONE writer of `achievement_catalog`. Once per cold start, before
  // the first settlement, it pushes this build's definitions (hash-short-circuited). Never throws, never blocks XP:
  // a failed sync settles against whatever catalog the database already holds.
  await syncAchievementCatalogOnce(rpc, log);
  let settled: Awaited<ReturnType<RpcCall>>;
  try {
    settled = await rpc('settle_progression', {
      p_user: userId, p_mode: r.mode, p_run_id: r.runId, p_source_id: r.sourceId, p_comeback: r.comeback,
      p_rules_version: PROGRESSION_RULES_VERSION, p_facts: r.facts,
    });
  } catch (e) {
    log('settle_progression threw', e);
    return { status: 500, body: { error: 'settle_failed' } };
  }
  if (settled.error) {
    const message = String(settled.error.message ?? '');
    const code = Object.keys(SQL_ERROR_STATUS).find((k) => message.includes(k));
    if (code) return { status: SQL_ERROR_STATUS[code]!, body: { error: code } };
    log('settle_progression failed', settled.error);
    return { status: 500, body: { error: 'settle_failed' } };
  }
  const out = (settled.data ?? null) as { status?: unknown; result?: unknown; profile?: unknown } | null;
  const result = parseProgressionResult(out?.result);
  const profile = parseProgressionProfile(out?.profile);
  if (!out || !result || !profile) return { status: 500, body: { error: 'settle_malformed' } };

  const parity = settlementParity(result);
  if (!parity) log('progression parity mismatch', { userId, runId: r.runId, sql: out.result });
  return {
    status: 200,
    body: { status: 'confirmed', deduped: out.status === 'deduped', result: out.result, profile: out.profile, parity },
  };
}

/**
 * RUNTIME PARITY: re-derive the committed result from this file's rules. A mismatch never overrules the SQL
 * (the ledger row is what was written); it flags `parity: false` so a rules edit that missed one copy surfaces
 * on the first real settlement.
 */
export function settlementParity(result: NonNullable<ReturnType<typeof parseProgressionResult>>): boolean {
  const expected = xpForSettlement({ mode: result.mode, placement: result.placement, comeback: result.comeback, terminal: true });
  if (!sameXpBreakdown(expected, result.xp)) return false;
  // Achievements: every id is one this build knows, each at most once, and they pay exactly the XP reported.
  if (new Set(result.achievements).size !== result.achievements.length) return false;
  if (!result.achievements.every((id) => achievementOf(id) !== null)) return false;
  if (achievementXpOf(result.achievements) !== result.achievementXp) return false;
  if (result.after.lifetimeXp !== result.before.lifetimeXp + result.xp.total + result.achievementXp) return false;
  if (levelOfXp(result.before.lifetimeXp) !== result.before.level) return false;
  if (levelOfXp(result.after.lifetimeXp) !== result.after.level) return false;
  // Every title the SQL reports as newly unlocked must be one the rules grant at the level reached, and every
  // title the rules say this settlement CROSSED must be reported (an account that already held it, say from the
  // migration's backfill, legitimately reports nothing new).
  // Hero titles (2026-09-29) are achievement rewards: a title an achievement completed by THIS settlement grants.
  const owned = new Set([...titlesForLevel(result.after.level), ...result.achievements.map((id) => achievementOf(id)?.rewards.titleId ?? null).filter((t): t is string => !!t)]);
  if (!result.unlockedTitles.every((t) => owned.has(t))) return false;
  // Crates. AETHER OFF: one per level gained, plus the Welcome Crate when this settlement enrolled the account.
  const gained = result.after.level - result.before.level;
  if (result.crateIds.length !== result.cratesAwarded) return false;
  if (result.aether === null) {
    if (result.cratesAwarded < gained || result.cratesAwarded > gained + 1) return false;
  } else {
    // AETHER ON (2026-10-18): no crate per level. A settlement grants the Welcome Crate (when it enrolled the account)
    // and the milestone crates (every 10th level), so it can never award more than the milestones through the level
    // reached plus one. A cap only: a floor would be wrong (an account that already holds its milestones gets none), and
    // the amounts are NOT compared with `DEFAULT_AETHER_ECONOMY` because the live `aether_config` may be retuned; the
    // breakdown only has to add up, and Practice / Tutorial never pay. SPECTATE (owner 2026-12-01, "Ranked only") pays
    // for a watched live ranked game alone (`watch:lobby:...`): a watched Versus match never pays, and the 1st place
    // bonus never arrives without the flat watch pay under it.
    const { base, placement, total } = result.aether;
    if (total !== base + placement) return false;
    if ((result.mode === 'practice' || result.mode === 'tutorial') && total !== 0) return false;
    if (result.mode === 'spectate' && !result.runId.startsWith('watch:lobby:') && total !== 0) return false;
    if (result.mode === 'spectate' && placement > 0 && base === 0) return false;
    if (result.cratesAwarded > milestoneLevelsThrough(result.after.level).length + 1) return false;
  }
  // PACKS (2026-12-01): with packs on a settlement makes packs and never a crate: the Welcome packs (when it enrolled
  // the account) and a Level pack per multiple of 5 above the launch level up to the level reached. The launch level is
  // not in the result, so the cap counts from 0 (the most a new account can get); the default economy's numbers stand
  // in for the live `pack_config` (a cap only: a retune that raises them shows as `parity: false`, never a refusal).
  if (result.packIds.length !== result.packsAwarded) return false;
  if (result.packsAwarded > 0 && result.cratesAwarded > 0) return false;
  if (result.packsAwarded > levelPacksBetween(0, result.after.level).length + welcomePackCount()) return false;
  return titlesUnlockedBetween(result.before.level, result.after.level).every((t) => result.unlockedTitles.includes(t));
}

// ── The achievement catalog sync (2026-09-28) ─────────────────────────────────────────────────────────────────

export type AchievementSyncOutcome = { status: 'synced' | 'unchanged' | 'failed'; hash: string; detail?: unknown };

/** After a FAILED sync (the SQL not pasted yet, a blip), the next attempt waits this long. */
export const ACHIEVEMENT_SYNC_RETRY_MS = 60_000;

let achievementSync: { promise: Promise<AchievementSyncOutcome>; at: number; ok: boolean } | null = null;

/**
 * Push this build's achievement definitions into `achievement_catalog` ONCE per cold start (an isolate keeps module
 * state between requests). `sync_achievement_catalog` compares the hash first, so an unchanged catalog is one read.
 * Only `submit-progression` calls this (one writer, one deploy: the same rule the cosmetic sync follows). NEVER throws.
 */
export function syncAchievementCatalogOnce(rpc: RpcCall, log: (msg: string, detail?: unknown) => void = () => {}, now: () => number = Date.now): Promise<AchievementSyncOutcome> {
  if (achievementSync && (achievementSync.ok || now() - achievementSync.at < ACHIEVEMENT_SYNC_RETRY_MS)) return achievementSync.promise;
  const payload = achievementCatalogPayload();
  const hash = achievementCatalogHash(payload);
  const entry: { promise: Promise<AchievementSyncOutcome>; at: number; ok: boolean } = { promise: Promise.resolve({ status: 'failed', hash }), at: now(), ok: false };
  entry.promise = (async (): Promise<AchievementSyncOutcome> => {
    try {
      const res = await rpc('sync_achievement_catalog', { p_catalog: payload, p_hash: hash });
      if (res.error) {
        log('achievement catalog sync failed', res.error);
        return { status: 'failed', hash, detail: res.error };
      }
      entry.ok = true;
      const status = (res.data as { status?: unknown } | null)?.status === 'unchanged' ? 'unchanged' : 'synced';
      return { status, hash, detail: res.data };
    } catch (e) {
      log('achievement catalog sync threw', e);
      return { status: 'failed', hash, detail: String(e) };
    }
  })();
  achievementSync = entry;
  return entry.promise;
}

/** Tests: forget the per-isolate sync. */
export function resetAchievementSyncForTests(): void { achievementSync = null; }
