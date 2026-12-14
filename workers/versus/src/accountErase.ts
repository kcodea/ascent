/**
 * ACCOUNT ERASURE, THE OUTSIDE PARTS (R-ACCOUNT-DELETE-02, owner 2026-12-14: "Erase them").
 *
 * Postgres erases a deleted account itself (supabase/migrations/2027-01-02-account-deletion.sql). Two things live
 * outside it, and the purge leaves the account's id on a queue until they are gone
 * (supabase/migrations/2027-01-03-account-erasure.sql):
 *   1. the player's replay FILES in Storage (`replays/<user_id>/...`);
 *   2. the player's record on this hub (`hub:<userId>`).
 *
 * The hub's cron drains that queue, once an hour: ask what is due, remove the files through the Storage API (never
 * SQL: that orphans the file), clear the hub record, report. It uses the publishable key and the hub's own writer
 * secret, like every other write the hub makes; Storage itself only lets a queued folder be deleted. A failure is
 * reported and tried again on the next run; the account leaves the queue only when Storage holds nothing more.
 *
 * Off without the writer secret or persistence (a DEV hub): it never touches Supabase.
 */
import type { HubStoreEnv } from './dmStore';

export const REPLAY_BUCKET = 'replays';
/** Accounts per run. A folder with more than 1000 files takes more than one run. */
export const ERASE_BATCH = 5;
/** Storage's own limit on one remove call. */
export const REMOVE_CHUNK = 1000;
const TIMEOUT_MS = 10_000;

export interface DueAccount { userId: string; files: string[] }

export interface EraseIo {
  /** Call a key-gated function; throws on a non-2xx answer. */
  rpc(fn: string, body: Record<string, unknown>): Promise<unknown>;
  /** Remove these objects from the replays bucket; throws on a non-2xx answer. */
  removeFiles(names: string[]): Promise<void>;
  /** Clear the account's hub record. */
  eraseHub(userId: string): Promise<void>;
  log(line: string): void;
}

export interface EraseSummary { due: number; done: number; failed: number; files: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pure: the queue's answer, with anything malformed dropped. A file outside its own account's folder is never removed. */
export function parseDue(raw: unknown): DueAccount[] {
  if (!Array.isArray(raw)) return [];
  const out: DueAccount[] = [];
  for (const r of raw) {
    const userId = (r as { userId?: unknown } | null)?.userId;
    const files = (r as { files?: unknown } | null)?.files;
    if (typeof userId !== 'string' || !UUID.test(userId)) continue;
    const own = Array.isArray(files) ? files.filter((f): f is string => typeof f === 'string' && f.startsWith(`${userId}/`)) : [];
    out.push({ userId, files: own });
  }
  return out;
}

/** One run. Never throws: each account's failure is reported to the queue and logged without the account's id. */
export async function runAccountErase(io: EraseIo): Promise<EraseSummary> {
  const sum: EraseSummary = { due: 0, done: 0, failed: 0, files: 0 };
  let due: DueAccount[];
  try {
    due = parseDue(await io.rpc('account_erase_cf_due', { p_limit: ERASE_BATCH }));
  } catch (e) {
    // The SQL not applied yet (no such function) is the normal state before the owner applies it: stay quiet.
    const msg = String((e as Error)?.message ?? e);
    if (!/PGRST202|42883/.test(msg)) io.log(JSON.stringify({ ev: 'account_erase', step: 'due', error: msg.slice(0, 200) }));
    return sum;
  }
  sum.due = due.length;
  for (const a of due) {
    let error: string | null = null;
    try {
      for (let i = 0; i < a.files.length; i += REMOVE_CHUNK) {
        const chunk = a.files.slice(i, i + REMOVE_CHUNK);
        await io.removeFiles(chunk);
        sum.files += chunk.length;
      }
      await io.eraseHub(a.userId);
    } catch (e) {
      error = String((e as Error)?.message ?? e).slice(0, 200);
    }
    try {
      const r = (await io.rpc('account_erase_cf_done', { p_user: a.userId, p_error: error })) as { done?: unknown } | null;
      if (r?.done === true) sum.done += 1; else sum.failed += 1;
    } catch (e) {
      sum.failed += 1;
      error = error ?? String((e as Error)?.message ?? e).slice(0, 200);
    }
    if (error) io.log(JSON.stringify({ ev: 'account_erase', step: 'account', error }));
  }
  if (sum.due) io.log(JSON.stringify({ ev: 'account_erase', ...sum }));
  return sum;
}

/** The live I/O, or null where this hub cannot write (no secret, persistence off). */
export function eraseIoFor(env: HubStoreEnv, eraseHub: (userId: string) => Promise<void>): EraseIo | null {
  if (env.PERSIST !== '1' || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.HUB_WRITER_SECRET) return null;
  const base = env.SUPABASE_URL.replace(/\/$/, '');
  const headers = { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' };
  const secret = env.HUB_WRITER_SECRET;
  return {
    async rpc(fn, body) {
      const res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
        method: 'POST', headers, body: JSON.stringify({ p_key: secret, ...body }), signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`${fn} ${res.status}: ${text.slice(0, 160)}`);
      return text ? JSON.parse(text) : null;
    },
    async removeFiles(names) {
      if (!names.length) return;
      const res = await fetch(`${base}/storage/v1/object/${REPLAY_BUCKET}`, {
        method: 'DELETE', headers, body: JSON.stringify({ prefixes: names }), signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`storage remove ${res.status}: ${(await res.text()).slice(0, 160)}`);
    },
    eraseHub,
    log: (l) => console.warn(l),
  };
}
