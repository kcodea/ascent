/**
 * THE POOL MIRROR (R-POOL-MIRROR-01; owner 2026-10-31: the ranked game runs on Cloudflare, Supabase is storage). One
 * Durable Object (`global`) on the friends hub holding a copy of the opponent pool exactly as the database serves it:
 *
 *   - every eligible run's index row (`pool_mirror_index`: what the draw filters on, with its content `rev`), and
 *   - every run's boards as the database's own jsonb text (`pool_mirror_boards`, which IS `pool_runs_boards`), with the
 *     rev of exactly those rows.
 *
 * The hub answers `POST /pool/keys` (the `pool_runs_sample_keys` draw, `core/poolPick.ts`, a port of `pool_runs__pick`)
 * and `POST /pool/boards` (`pool_runs_boards`) from it, so a lobby is seated with no Supabase read. The answers are
 * byte-for-byte what PostgREST would send for the same draw (`poolMirror.db.test.ts`), and a run's boards are served
 * only under the rev they were fetched with, so the client's per-run cache (R-EGRESS-05: keyed by run key + rev) and
 * the serving integrity bar (exact turn, exact recorded state) hold unchanged.
 *
 * SYNC (`sync`): the hub's cron calls it (`scheduled`, every 5 minutes), and a cold mirror syncs on its first read. One
 * `pool_mirror_version` call (a hash) when nothing changed; when it moved, the index, then the boards of only the runs
 * whose rev moved (100 a call). A run that left the eligible set is dropped. A sync that fails leaves the mirror as it
 * was: still a whole, consistent copy, just older. Until the first sync completes the mirror is `cold` and the hub
 * answers 503, which the client takes as "ask Supabase" (no seat is ever filled from a half-built mirror).
 */
import { DurableObject } from 'cloudflare:workers';
import type { MirrorRun, PickArgs } from './core/poolPick';
import { MIRROR_STALE_MS, PoolMirrorCore, deleteInChunks, poolSourceFor, type Held, type PoolSource } from './core/poolMirrorCore';
import type { HubStoreEnv } from './dmStore';
import { poolDigestOf, type PoolDigest } from './health/healthProtocol';

export { PoolMirrorCore, SupabasePoolSource, type PoolSource } from './core/poolMirrorCore';

export interface PoolMirrorEnv extends HubStoreEnv {
  DEV_AUTH?: string;
}

const RUN_PREFIX = 'run:';

export class PoolMirror extends DurableObject<PoolMirrorEnv> {
  private readonly core = new PoolMirrorCore();
  private loaded = false;
  private syncing: Promise<unknown> | null = null;
  private digestSyncAt = 0;
  private readonly source: PoolSource | null;

  constructor(ctx: DurableObjectState, env: PoolMirrorEnv) {
    super(ctx, env);
    this.source = poolSourceFor(env);
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    const meta = await this.ctx.storage.get<{ version: string; runs: MirrorRun[]; syncedAt: number }>('index');
    if (meta) {
      const held = await this.ctx.storage.list<Held>({ prefix: RUN_PREFIX });
      for (const [k, h] of held) this.core.held.set(Number(k.slice(RUN_PREFIX.length)), h);
      this.core.runs = meta.runs;
      this.core.version = meta.version;
      this.core.syncedAt = meta.syncedAt;
    }
    this.loaded = true;
  }

  /** Sync now (the cron, a cold read, the tests through `source` injection). One at a time. */
  async sync(): Promise<{ ok: boolean; changed?: number; dropped?: number; unchanged?: boolean; error?: string }> {
    await this.load();
    if (!this.source) return { ok: false, error: 'no_source' };
    if (this.syncing) { await this.syncing.catch(() => undefined); return { ok: true, unchanged: true }; }
    const run = this.core.sync(this.source, async (changed, dropped, runs, version) => {
      for (const [id, h] of changed) await this.ctx.storage.put(RUN_PREFIX + id, h);
      await deleteInChunks((keys) => this.ctx.storage.delete(keys), dropped.map((id) => RUN_PREFIX + id));
      await this.ctx.storage.put('index', { version, runs, syncedAt: Date.now() });
    }, Date.now());
    this.syncing = run;
    try {
      return { ok: true, ...(await run) };
    } catch (e) {
      console.warn(JSON.stringify({ ev: 'pool_mirror_sync_failed', error: String(e) }));
      return { ok: false, error: String(e).slice(0, 200) };
    } finally {
      this.syncing = null;
    }
  }

  /** The keys answer, or null while the mirror is cold. */
  async keys(args: PickArgs): Promise<string | null> {
    await this.load();
    if (this.core.cold) { await this.sync(); if (this.core.cold) return null; }
    this.staleCheck();
    return this.core.keysJson(args ?? {}, Math.random);
  }

  /** The boards answer, or null while the mirror is cold (or a bad request: `bad`). */
  async boards(ids: unknown): Promise<string | 'bad' | null> {
    await this.load();
    if (this.core.cold) { await this.sync(); if (this.core.cold) return null; }
    return this.core.boardsJson(ids) ?? 'bad';
  }

  /**
   * The mirror's side of the daily parity check (R-OPS-HEALTH-01, `GET /ops/pool-digest`): hashes only, never a board.
   * It syncs first (one cheap version read when nothing moved), so a run uploaded since the last 5-minute cron is not
   * reported as missing. A cold mirror throws: the check fails and says why.
   */
  async digest(params: PickArgs | null): Promise<PoolDigest> {
    await this.load();
    // At most one sync a minute from here: the digest route needs no sign-in, so it must not become a way to make the
    // hub read Supabase on demand.
    const now = Date.now();
    if (now - this.digestSyncAt > 60_000) { this.digestSyncAt = now; await this.sync(); }
    if (this.core.cold) throw new Error('mirror_cold');
    if (params != null && !String(params.p_seed ?? '')) throw new Error('bad_params');
    return { ...(await poolDigestOf(this.core.digestRuns(params))), syncedAt: this.core.syncedAt };
  }

  /** DEV only (the hub route checks DEV_AUTH): load a mirror from rows a test fetched itself (a local hub has no writer
   *  key to sync with). The same adoption as a sync: index + boards together. */
  async devLoad(runs: MirrorRun[], boards: { run_id: number; rev: string; boards: string }[]): Promise<{ ok: true; runs: number }> {
    await this.load();
    const src: PoolSource = {
      version: async () => `dev:${runs.length}:${boards.length}:${Date.now()}`,
      index: async () => runs.map((r) => ({ ...r, run_id: Number(r.run_id) })),
      boards: async (ids) => { const want = new Set(ids); return boards.filter((b) => want.has(Number(b.run_id))).map((b) => ({ run_id: Number(b.run_id), run_key: '', rev: b.rev, boards: b.boards })); },
    };
    await this.core.sync(src, async (changed, dropped, rs, version) => {
      for (const [id, h] of changed) await this.ctx.storage.put(RUN_PREFIX + id, h);
      await deleteInChunks((keys) => this.ctx.storage.delete(keys), dropped.map((id) => RUN_PREFIX + id));
      await this.ctx.storage.put('index', { version, runs: rs, syncedAt: Date.now() });
    }, Date.now());
    return { ok: true, runs: this.core.runs.length };
  }

  /** The mirror at a glance (the public status route: counts and times only). */
  async status(): Promise<{ ready: boolean; runs: number; syncedAt: number | null; source: boolean }> {
    await this.load();
    return { ready: !this.core.cold, runs: this.core.runs.length, syncedAt: this.core.syncedAt || null, source: !!this.source };
  }

  async metricsSnapshot(): Promise<Record<string, unknown>> {
    await this.load();
    return { ...this.core.metrics, runs: this.core.runs.length, held: this.core.held.size, version: this.core.version, syncedAt: this.core.syncedAt };
  }

  private staleCheck(): void {
    if (Date.now() - this.core.syncedAt > MIRROR_STALE_MS && !this.syncing) void this.sync();
  }
}
