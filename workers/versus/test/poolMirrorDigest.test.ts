import { describe, expect, it } from 'vitest';
import { PoolMirrorCore } from '../src/core/poolMirrorCore';
import { pickRuns, type MirrorRun } from '../src/core/poolPick';
import { HUB_CAP, poolDigestOf } from '../src/health/healthProtocol';
import { hubCapsOf } from '../src/health/hubHealth';

const run = (id: number): MirrorRun => ({
  run_id: id, run_key: `a${id}|hero|${id}`, author: `a${id}`, user_id: null, wave_count: 12, set_id: 'set2', patch_prefix: '0.2',
  pool_id: 'main', strength: '50', strength_early: '50', strength_late: '50', strength_peak: '50', strength_mid: '50', strength_final: '50', rev: `rev${id}`,
} as unknown as MirrorRun);

const coreWith = (ids: number[], held: number[] = ids): PoolMirrorCore => {
  const c = new PoolMirrorCore();
  c.runs = ids.map(run);
  for (const id of held) c.held.set(id, { rev: `rev${id}`, boards: `[{"wave": ${id}}]` });
  c.version = 'v';
  return c;
};

describe('the pool mirror digest (R-OPS-HEALTH-01)', () => {
  it('whole pool: every held run by id, with the rev and boards text the mirror serves', () => {
    const got = coreWith([3, 1, 2]).digestRuns(null);
    expect(got.map((r) => r.run_id)).toEqual([1, 2, 3]);
    expect(got[0]).toEqual({ run_id: 1, run_key: 'a1|hero|1', rev: 'rev1', boards: '[{"wave": 1}]' });
  });

  it('a run whose boards are not held is left out, so the check names it missing', () => {
    expect(coreWith([1, 2, 3], [1, 3]).digestRuns(null).map((r) => r.run_id)).toEqual([1, 3]);
  });

  it('a seeded draw is the keys draw, in draw order, and never uses the random source', () => {
    const c = coreWith([1, 2, 3, 4, 5, 6, 7, 8]);
    const params = { p_limit: 5, p_seed: 'health:2026-12-09' };
    const want = pickRuns(c.runs, { ...params, p_exclude_user: null }, () => { throw new Error('random used'); });
    expect(want.length).toBe(5);
    expect(c.digestRuns(params).map((r) => r.run_id)).toEqual(want);
    expect(c.digestRuns(params).map((r) => r.run_id)).toEqual(want); // the same draw every time
  });

  it('the limit is clamped like ops.pool_digest (default 150, at most 300)', () => {
    const c = coreWith(Array.from({ length: 320 }, (_, i) => i + 1));
    expect(c.digestRuns({ p_seed: 's' }).length).toBe(150);
    expect(c.digestRuns({ p_seed: 's', p_limit: 9999 }).length).toBe(300);
  });

  it('two mirrors holding the same runs digest the same; one changed board changes it', async () => {
    const a = await poolDigestOf(coreWith([1, 2]).digestRuns(null));
    const b = await poolDigestOf(coreWith([2, 1]).digestRuns(null));
    expect(a.digest).toBe(b.digest);
    const c = coreWith([1, 2]);
    c.held.set(2, { rev: 'rev2', boards: '[{"wave": 99}]' });
    expect((await poolDigestOf(c.digestRuns(null))).digest).not.toBe(a.digest);
  });
});

describe('what a hub advertises (hubCapsOf)', () => {
  const live = { PERSIST: '1', SUPABASE_URL: 'u', SUPABASE_ANON_KEY: 'k', HUB_WRITER_SECRET: 's', POOL: {} };
  it('a persisting hub with a pool binding advertises pool_mirror; with the session on, session too', () => {
    expect(hubCapsOf(live)).toEqual([HUB_CAP.liveDir, HUB_CAP.activity, HUB_CAP.poolMirror]);
    expect(hubCapsOf({ ...live, SESSION_MODE: 'on' })).toContain(HUB_CAP.session);
  });
  it('a hub without persistence advertises neither (both checks stay n/a)', () => {
    expect(hubCapsOf({ ...live, PERSIST: '0', SESSION_MODE: 'on' })).toEqual([HUB_CAP.liveDir, HUB_CAP.activity]);
    expect(hubCapsOf({ ...live, HUB_WRITER_SECRET: undefined, SESSION_MODE: 'on' })).toEqual([HUB_CAP.liveDir, HUB_CAP.activity]);
  });
});
