import { describe, expect, it, vi } from 'vitest';
import { handleSubmitProgression, resetAchievementSyncForTests, settlementParity, validateSubmitBody, type RpcCall } from './server';
import { levelOfXp, parseProgressionResult, xpForSettlement } from './rules';
import { levelPacksBetween } from './packEconomy';

/**
 * The `submit-progression` Edge Function's logic with a MOCKED database (no live Supabase, no Deno): input
 * validation, the SQL error mapping (permanent vs retryable), the dedupe pass-through, and the runtime parity
 * flag that catches a rules edit that missed the SQL copy.
 */

const USER = '00000000-0000-0000-0000-000000000001';
const ranked = { mode: 'ranked', runId: 'run-1', rulesVersion: 1, comeback: false };

const okResult = (over: Record<string, unknown> = {}) => ({
  runId: 'run-1', mode: 'ranked', rulesVersion: 1, placement: 3, comeback: false,
  xp: { base: 100, topFour: 60, firstPlace: 0, comeback: 0, total: 160 },
  before: { lifetimeXp: 200, level: 1 }, after: { lifetimeXp: 360, level: 2 },
  unlockedTitles: ['alpha_tester'], cratesAwarded: 1, crateIds: ['c-2'], revisionAfter: 2, settledAt: '2026-09-27T12:00:00Z',
  ...over,
});
const okProfile = { accountXp: 360, accountLevel: 2, revision: 2, equippedTitleId: 'alpha_tester', titles: ['alpha_tester'] };
const rpcReturning = (data: unknown, error: { message?: string } | null = null): RpcCall => vi.fn(async () => ({ data, error }));

describe('validateSubmitBody', () => {
  it('accepts the three modes', () => {
    expect(validateSubmitBody(ranked)).toMatchObject({ ok: true, request: { mode: 'ranked', runId: 'run-1', sourceId: null } });
    expect(validateSubmitBody({ mode: 'practice', runId: 'practice:7', sourceId: 7, rulesVersion: 1, comeback: true }))
      .toMatchObject({ ok: true, request: { mode: 'practice', sourceId: 7, comeback: true } });
    expect(validateSubmitBody({ mode: 'tutorial', runId: 'learn-ascent:v1', rulesVersion: 1, courseId: 'learn-ascent', courseVersion: 1 }))
      .toMatchObject({ ok: true, request: { mode: 'tutorial', comeback: false } });
  });
  it('refuses bad input with a definite 4xx', () => {
    expect(validateSubmitBody(null)).toMatchObject({ ok: false, status: 400, error: 'bad_json' });
    expect(validateSubmitBody({ ...ranked, mode: 'sandbox' })).toMatchObject({ ok: false, error: 'bad_mode' });
    expect(validateSubmitBody({ ...ranked, rulesVersion: 2 })).toMatchObject({ ok: false, status: 409, error: 'unsupported_rules' });
    expect(validateSubmitBody({ ...ranked, runId: '' })).toMatchObject({ ok: false, error: 'bad_run_id' });
    expect(validateSubmitBody({ ...ranked, runId: 'x'.repeat(129) })).toMatchObject({ ok: false, error: 'bad_run_id' });
    // practice: the run id must be the source row's
    expect(validateSubmitBody({ mode: 'practice', runId: 'practice:8', sourceId: 7, rulesVersion: 1 })).toMatchObject({ ok: false, error: 'bad_run_id' });
    expect(validateSubmitBody({ mode: 'practice', runId: 'practice:0', sourceId: 0, rulesVersion: 1 })).toMatchObject({ ok: false, error: 'bad_source' });
    // tutorial: only the current course version, only its own run id
    expect(validateSubmitBody({ mode: 'tutorial', runId: 'learn-ascent:v1', rulesVersion: 1, courseId: 'learn-ascent', courseVersion: 2 }))
      .toMatchObject({ ok: false, status: 409, error: 'unsupported_course' });
    expect(validateSubmitBody({ mode: 'tutorial', runId: 'learn-ascent:v9', rulesVersion: 1, courseId: 'learn-ascent', courseVersion: 1 }))
      .toMatchObject({ ok: false, error: 'bad_run_id' });
  });
  it('refuses malformed or mismatched facts, accepts none', () => {
    expect(validateSubmitBody({ ...ranked, facts: { version: 1 } })).toMatchObject({ ok: false, error: 'bad_facts' });
    const facts = { version: 1, runId: 'other', mode: 'ranked', setId: 'set2', patch: 'p', heroId: 'h', placement: 3, waveReached: 9, terminal: true, comebackAfterFourLosses: false, combats: { wins: 1, losses: 1, draws: 0 } };
    expect(validateSubmitBody({ ...ranked, facts })).toMatchObject({ ok: false, error: 'bad_facts' });
    expect(validateSubmitBody({ ...ranked, facts: { ...facts, runId: 'run-1' } })).toMatchObject({ ok: true });
  });
});

describe('handleSubmitProgression', () => {
  it('401 without a verified caller, and never calls the database', async () => {
    const rpc = rpcReturning(null);
    expect(await handleSubmitProgression(null, ranked, rpc)).toEqual({ status: 401, body: { error: 'unauthenticated' } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('calls settle_progression with the SERVER-side args only (never an XP number)', async () => {
    const rpc = rpcReturning({ status: 'ok', result: okResult(), profile: okProfile });
    const res = await handleSubmitProgression(USER, { ...ranked, xp: 9999, placement: 1 }, rpc);
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('settle_progression', {
      p_user: USER, p_mode: 'ranked', p_run_id: 'run-1', p_source_id: null, p_comeback: false, p_rules_version: 1, p_facts: null,
    });
    expect(res.body).toMatchObject({ status: 'confirmed', deduped: false, parity: true });
  });

  it('a duplicate is a success that carries the ORIGINAL result', async () => {
    const rpc = rpcReturning({ status: 'deduped', result: okResult(), profile: okProfile });
    const res = await handleSubmitProgression(USER, ranked, rpc);
    expect(res).toMatchObject({ status: 200, body: { deduped: true, result: okResult() } });
  });

  it('maps SQL refusals to permanent 4xx and a rate limit to 429', async () => {
    for (const [code, status] of [['source_not_found', 409], ['before_epoch', 409], ['progression_disabled', 409], ['rate_limited', 429], ['bad_source', 400]] as const) {
      const rpc = rpcReturning(null, { message: `P0001: ${code}` });
      expect(await handleSubmitProgression(USER, ranked, rpc), code).toEqual({ status, body: { error: code } });
    }
  });

  it('an unknown database failure is a retryable 500', async () => {
    expect(await handleSubmitProgression(USER, ranked, rpcReturning(null, { message: 'connection reset' }))).toEqual({ status: 500, body: { error: 'settle_failed' } });
    expect(await handleSubmitProgression(USER, ranked, vi.fn(async () => { throw new Error('boom'); }))).toEqual({ status: 500, body: { error: 'settle_failed' } });
    expect(await handleSubmitProgression(USER, ranked, rpcReturning({ status: 'ok', result: { nope: 1 }, profile: okProfile }))).toEqual({ status: 500, body: { error: 'settle_malformed' } });
  });

  it('flags parity:false when the SQL wrote numbers the TS rules disagree with', async () => {
    const log = vi.fn();
    const skewed = okResult({ xp: { base: 100, topFour: 50, firstPlace: 0, comeback: 0, total: 150 }, after: { lifetimeXp: 350, level: 2 } });
    const res = await handleSubmitProgression(USER, ranked, rpcReturning({ status: 'ok', result: skewed, profile: okProfile }), log);
    expect(res.body).toMatchObject({ status: 'confirmed', parity: false });
    expect(log).toHaveBeenCalled();
    // a level that does not match the XP, or a missing title reveal on the crossing, is also a mismatch
    const badLevel = okResult({ after: { lifetimeXp: 360, level: 3 } });
    expect((await handleSubmitProgression(USER, ranked, rpcReturning({ status: 'ok', result: badLevel, profile: okProfile }))).body.parity).toBe(false);
    const noTitle = okResult({ unlockedTitles: [] });
    expect((await handleSubmitProgression(USER, ranked, rpcReturning({ status: 'ok', result: noTitle, profile: okProfile }))).body.parity).toBe(false);
  });

  it('crate parity (2026-09-28): one crate per level gained, plus at most the Welcome Crate; ids match the count', async () => {
    const parityOf = async (over: Record<string, unknown>): Promise<unknown> =>
      (await handleSubmitProgression(USER, ranked, rpcReturning({ status: 'ok', result: okResult(over), profile: okProfile }))).body.parity;
    expect(await parityOf({})).toBe(true); // L1 → L2, one crate
    expect(await parityOf({ cratesAwarded: 2, crateIds: ['c-1', 'c-2'] })).toBe(true); // + the Welcome Crate (enrolling)
    expect(await parityOf({ cratesAwarded: 0, crateIds: [] })).toBe(false); // a level with no crate
    expect(await parityOf({ cratesAwarded: 3, crateIds: ['a', 'b', 'c'] })).toBe(false); // too many
    expect(await parityOf({ cratesAwarded: 1, crateIds: [] })).toBe(false); // count without ids
  });

  it('practice parity: the scaled numbers', async () => {
    const practice = { mode: 'practice', runId: 'practice:5', sourceId: 5, rulesVersion: 1, comeback: true };
    const result = okResult({
      runId: 'practice:5', mode: 'practice', placement: 1, comeback: true,
      xp: { base: 60, topFour: 36, firstPlace: 54, comeback: 15, total: 165 },
      before: { lifetimeXp: 0, level: 1 }, after: { lifetimeXp: 165, level: 1 }, unlockedTitles: [],
    });
    const res = await handleSubmitProgression(USER, practice, rpcReturning({ status: 'ok', result, profile: { ...okProfile, accountXp: 165, accountLevel: 1, titles: [], equippedTitleId: null } }));
    expect(res.body).toMatchObject({ parity: true });
  });
});

describe('achievements (batch 1, 2026-09-28)', () => {
  const v2facts = { version: 2, runId: 'run-1', mode: 'ranked', setId: 'set2', patch: 'p', heroId: 'warden', placement: 3, waveReached: 9, terminal: true, comebackAfterFourLosses: false, combats: { wins: 1, losses: 1, draws: 0 }, metrics: { rubyPlays: 12, futureThing: 3, goldSpent: -4 } };

  it('accepts V2 facts and passes them SANITIZED (unknown or bad metrics dropped, never a refusal)', async () => {
    const v = validateSubmitBody({ ...ranked, facts: v2facts });
    expect(v).toMatchObject({ ok: true });
    expect(v.ok && v.request.facts).toEqual({ ...v2facts, metrics: { rubyPlays: 12 } });
  });

  it('syncs the achievement catalog ONCE per isolate, before the first settlement, and a failed sync never blocks XP', async () => {
    resetAchievementSyncForTests();
    const calls: string[] = [];
    const rpc: RpcCall = vi.fn(async (fn: string) => {
      calls.push(fn);
      if (fn === 'sync_achievement_catalog') return { data: null, error: { message: 'function public.sync_achievement_catalog does not exist' } };
      return { data: { status: 'ok', result: okResult(), profile: okProfile }, error: null };
    });
    expect((await handleSubmitProgression(USER, ranked, rpc)).status).toBe(200);
    expect((await handleSubmitProgression(USER, ranked, rpc)).status).toBe(200); // retried only after the back-off
    expect(calls).toEqual(['sync_achievement_catalog', 'settle_progression', 'settle_progression']);
    resetAchievementSyncForTests();
    const ok: RpcCall = vi.fn(async (fn: string, args: Record<string, unknown>) => {
      calls.push(fn);
      if (fn === 'sync_achievement_catalog') {
        expect(args.p_hash).toMatch(/^a1-/);
        expect((args.p_catalog as { items: unknown[] }).items.length).toBe(248);
        return { data: { status: 'synced' }, error: null };
      }
      return { data: { status: 'ok', result: okResult(), profile: okProfile }, error: null };
    });
    calls.length = 0;
    await handleSubmitProgression(USER, ranked, ok);
    await handleSubmitProgression(USER, ranked, ok);
    expect(calls).toEqual(['sync_achievement_catalog', 'settle_progression', 'settle_progression']);
  });

  it('parity covers achievement XP: known ids, each once, paying exactly what the SQL added', () => {
    const base = okResult({ after: { lifetimeXp: 360 + 125, level: 2 }, achievements: ['career.games.1', 'ranked.first_win'], achievementXp: 125 });
    const parse = (o: Record<string, unknown>) => parseProgressionResult(o)!;
    expect(settlementParity(parse(base))).toBe(true);
    expect(settlementParity(parse({ ...base, achievementXp: 100 }))).toBe(false);
    expect(settlementParity(parse({ ...base, achievements: ['career.games.1', 'career.games.1'], achievementXp: 50 }))).toBe(false);
    expect(settlementParity(parse({ ...base, achievements: ['made.up'], achievementXp: 0, after: { lifetimeXp: 360, level: 2 } }))).toBe(false);
    // a pre-achievements server's result reads as none and still passes
    expect(settlementParity(parse(okResult()))).toBe(true);
  });
});

describe('settlementParity with Aether on (2026-10-18)', () => {
  // With Aether on there is no crate per level: a settlement grants only the Welcome Crate (when it enrolled the account)
  // and the milestone crates (Level 10, 20, ...), so the crate count is capped by the level reached, never floored.
  const xpReaching = (level: number): number => { let xp = 0; while (levelOfXp(xp) < level) xp += 5; return xp; };
  const aetherResult = (over: Record<string, unknown> = {}) => {
    const total = 160; // ranked, 3rd place: 100 + 60
    const afterXp = xpReaching(21);
    const beforeXp = afterXp - total;
    return parseProgressionResult(okResult({
      placement: 3,
      before: { lifetimeXp: beforeXp, level: levelOfXp(beforeXp) }, after: { lifetimeXp: afterXp, level: levelOfXp(afterXp) },
      unlockedTitles: [], cratesAwarded: 3, crateIds: ['c-1', 'c-2', 'c-3'],
      aether: { base: 50, placement: 45, total: 95 }, aetherBalance: 95, ...over,
    }))!;
  };

  it('holds for a coherent Aether result: 3 crates at Level 21 (milestones 10 and 20, plus the Welcome Crate)', () => {
    const r = aetherResult();
    expect(r.after.level).toBe(21);
    expect(settlementParity(r)).toBe(true);
  });
  it('has no per-level crate floor any more', () => {
    expect(settlementParity(aetherResult({ cratesAwarded: 0, crateIds: [] }))).toBe(true);
  });
  it('fails when more crates were awarded than the milestones through the new level plus the Welcome Crate', () => {
    expect(settlementParity(aetherResult({ cratesAwarded: 5, crateIds: ['a', 'b', 'c', 'd', 'e'] }))).toBe(false);
  });
  it('fails when the breakdown does not add up', () => {
    expect(settlementParity(aetherResult({ aether: { base: 50, placement: 45, total: 100 } }))).toBe(false);
  });
  it('Practice and Tutorial pay nothing', () => {
    const xp = xpForSettlement({ mode: 'practice', placement: 3, comeback: false });
    const afterXp = xpReaching(21);
    const practice = {
      mode: 'practice', runId: 'practice:7', xp, cratesAwarded: 0, crateIds: [],
      before: { lifetimeXp: afterXp - xp.total, level: levelOfXp(afterXp - xp.total) }, after: { lifetimeXp: afterXp, level: levelOfXp(afterXp) },
    };
    expect(settlementParity(aetherResult({ ...practice, aether: { base: 0, placement: 0, total: 0 }, aetherBalance: 0 }))).toBe(true);
    expect(settlementParity(aetherResult({ ...practice, aether: { base: 50, placement: 0, total: 50 }, aetherBalance: 50 }))).toBe(false);
  });
  it('Spectate pays for a watched ranked game only, and never a 1st place bonus on its own (owner 2026-12-01)', () => {
    const xp = xpForSettlement({ mode: 'spectate', placement: null, comeback: false });
    const afterXp = xpReaching(21);
    const watch = (runId: string, aether: { base: number; placement: number; total: number }) => aetherResult({
      mode: 'spectate', runId, placement: null, xp, cratesAwarded: 0, crateIds: [], aether, aetherBalance: aether.total,
      before: { lifetimeXp: afterXp - xp.total, level: levelOfXp(afterXp - xp.total) }, after: { lifetimeXp: afterXp, level: levelOfXp(afterXp) },
    });
    const duel = 'watch:versus:22222222-0000-4000-8000-000000000001';
    expect(settlementParity(watch('watch:lobby:run-1', { base: 100, placement: 0, total: 100 }))).toBe(true);
    expect(settlementParity(watch('watch:lobby:run-1', { base: 100, placement: 100, total: 200 }))).toBe(true);
    expect(settlementParity(watch('watch:lobby:run-1', { base: 0, placement: 0, total: 0 }))).toBe(true); // a retune to 0, or an old server
    expect(settlementParity(watch('watch:lobby:run-1', { base: 0, placement: 100, total: 100 }))).toBe(false);
    expect(settlementParity(watch(duel, { base: 0, placement: 0, total: 0 }))).toBe(true);
    expect(settlementParity(watch(duel, { base: 100, placement: 0, total: 100 }))).toBe(false);
  });
  it('the level-crate rule still binds a result with no Aether (the switch was off)', () => {
    const afterXp = xpReaching(21);
    const off = okResult({ before: { lifetimeXp: afterXp - 160, level: levelOfXp(afterXp - 160) }, after: { lifetimeXp: afterXp, level: 21 }, unlockedTitles: [], cratesAwarded: 0, crateIds: [] });
    expect(settlementParity(parseProgressionResult(off)!)).toBe(false);
  });
});

describe('settlementParity with packs on (2026-12-01)', () => {
  // With packs on a settlement makes the nine Welcome packs (when it enrolled the account) and a Level pack per
  // multiple of 5 up to the level reached, and never a crate. The cap counts from launch level 0 (the result carries no
  // launch level): at most levelPacksBetween(0, level) + 9.
  const xpReaching = (level: number): number => { let xp = 0; while (levelOfXp(xp) < level) xp += 5; return xp; };
  const ids = (n: number): string[] => Array.from({ length: n }, (_, i) => `p-${i}`);
  const packResult = (level: number, packs: number, over: Record<string, unknown> = {}) => {
    const afterXp = xpReaching(level);
    return parseProgressionResult(okResult({
      before: { lifetimeXp: afterXp - 160, level: levelOfXp(afterXp - 160) }, after: { lifetimeXp: afterXp, level: levelOfXp(afterXp) },
      unlockedTitles: [], cratesAwarded: 0, crateIds: [], packsAwarded: packs, packIds: ids(packs),
      aether: { base: 50, placement: 45, total: 95 }, aetherBalance: 95, ...over,
    }))!;
  };

  it('holds at the cap: Level 21 = four Level packs (5, 10, 15, 20) plus the nine Welcome packs', () => {
    expect(levelPacksBetween(0, 21)).toEqual([5, 10, 15, 20]);
    expect(settlementParity(packResult(21, 13))).toBe(true);
    expect(settlementParity(packResult(21, 1))).toBe(true);
    expect(settlementParity(packResult(21, 0))).toBe(true);
  });
  it('fails with more packs than levelPacksBetween(0, level) + 9', () => {
    expect(settlementParity(packResult(21, 14))).toBe(false);
    expect(settlementParity(packResult(4, 10))).toBe(false);
    expect(settlementParity(packResult(4, 9))).toBe(true);
  });
  it('fails when the ids do not match the count, or when a settlement made packs AND crates', () => {
    expect(settlementParity(packResult(21, 2, { packIds: ids(3) }))).toBe(false);
    expect(settlementParity(packResult(21, 2, { cratesAwarded: 1, crateIds: ['c-1'] }))).toBe(false);
  });
});
