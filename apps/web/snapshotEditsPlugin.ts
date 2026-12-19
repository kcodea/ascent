import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { readEnvVar } from './devEnvFallback';

/**
 * SNAPSHOT VIEWER: DEV-ONLY middleware behind the viewer's "Send to Claude" (DEV MENU → Snapshot Viewer).
 *
 * The viewer READS the snapshot pool straight from Supabase (`pool_runs` + `boards` are public reads). Two jobs live
 * here. (1) CARD SEARCH, `GET /__snapedits/card-search?ids=a,b`: which runs have a board holding one of those cards
 * (and RUNE SEARCH, `GET /__snapedits/rune-search?ids=a,b`: which runs owned one of those runes in some round).
 * It scans every board's minions (~5 s, a sequential scan), longer than the anon role may run a query, so it runs
 * with the service-role key, read from the untracked repo-root `.env` exactly as `bugBoardPlugin` does (a worktree
 * with no `.env` of its own falls back to the primary checkout's, see `devEnvFallback.ts`); it only
 * READS. (2) "Send to Claude" writes the owner's marked edits to a FIXED file a Claude session reads: `.local/snapshot-edits/edits.json` (the latest send), plus a timestamped copy under
 * `.local/snapshot-edits/history/` so an older send is never lost. Nothing is applied here: the apply step is a
 * Claude session that previews every change to the owner first.
 *
 * `apply: 'serve'`: never part of a production build. The write destination is fixed by the plugin, never derived
 * from the request. `planEditsWrite` is the whole testable surface.
 */

export const MAX_BODY_BYTES = 2 * 1024 * 1024;
export const MAX_EDITS = 5000;
const KINDS = new Set(['removeRun', 'removeMinion', 'setStats', 'note']);

export interface EditsFilePlan { file: Record<string, unknown>; stamp: string; count: number }

/** Validate a send and produce the file contents. Pure. */
export function planEditsWrite(body: unknown, now: Date = new Date()): { error: string } | EditsFilePlan {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'body must be an object' };
  const b = body as { v?: unknown; edits?: unknown; summary?: unknown };
  if (b.v !== 1) return { error: 'v must be 1' };
  if (!Array.isArray(b.edits)) return { error: 'edits must be an array' };
  if (b.edits.length === 0) return { error: 'no edits to send' };
  if (b.edits.length > MAX_EDITS) return { error: `at most ${MAX_EDITS} edits per send` };
  for (const [i, e] of b.edits.entries()) {
    const x = e as { kind?: unknown; run?: { author?: unknown; heroId?: unknown; seed?: unknown } } | null;
    if (!x || typeof x !== 'object' || typeof x.kind !== 'string' || !KINDS.has(x.kind)) return { error: `edit ${i}: bad kind` };
    if (!x.run || typeof x.run.author !== 'string' || typeof x.run.heroId !== 'string' || typeof x.run.seed !== 'number') {
      return { error: `edit ${i}: bad run` };
    }
  }
  const summary = Array.isArray(b.summary) ? b.summary.filter((s): s is string => typeof s === 'string') : [];
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  return {
    file: { v: 1, createdAt: now.toISOString(), count: b.edits.length, summary, edits: b.edits },
    stamp,
    count: b.edits.length,
  };
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');

/** A card id as the search accepts it: the content's id alphabet only (it is interpolated into a JSON filter). */
const CARD_ID_RE = /^[a-z0-9_]{1,64}$/;

export type SearchKind = 'card' | 'rune';

/** Parse `ids=a,b,c` into at most 20 safe card (or rune) ids. Pure. */
export function parseCardIds(raw: string | null, kind: SearchKind = 'card'): { error: string } | { ids: string[] } {
  const ids = [...new Set((raw ?? '').split(',').map((s) => s.trim()).filter(Boolean))];
  if (ids.length === 0) return { error: `no ${kind} ids` };
  if (ids.length > 20) return { error: `at most 20 ${kind} ids` };
  if (!ids.every((id) => CARD_ID_RE.test(id))) return { error: `bad ${kind} id` };
  return { ids };
}

/** The PostgREST filter for "this board holds it": a minion with that card id, or that rune id among the seat's
 *  runes (`snapshot.runes` is a plain list of rune ids). `id` must already have passed `parseCardIds`. Pure. */
export function boardFilterOf(kind: SearchKind, id: string): string {
  return kind === 'rune'
    ? `snapshot->runes=cs.${encodeURIComponent(JSON.stringify([id]))}`
    : `snapshot->minions=cs.${encodeURIComponent(JSON.stringify([{ cardId: id }]))}`;
}

/** Fold board rows into run keys (`author|hero|seed`, author `anon` when null, as `pool_runs` stores it), with how
 *  many of that run's boards matched. Pure. */
export function runHitsOf(rows: { author: string | null; hero_id: string; seed: number | string }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const k = `${r.author ?? 'anon'}|${r.hero_id}|${Number(r.seed)}`;
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const eq = line.indexOf('=');
    if (!line || line.startsWith('#') || eq <= 0) continue;
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[line.slice(0, eq).trim().replace(/^export\s+/, '')] = v;
  }
  return out;
}

async function loadConfig(): Promise<{ error: string; hint: string } | { url: string; key: string }> {
  // Served checkout's file, then the process env, then the primary checkout's file (a fresh worktree has no .env).
  const key = await readEnvVar(REPO_ROOT, '.env', 'SUPABASE_SERVICE_ROLE_KEY', parseEnv, false)
    ?? process.env.SUPABASE_SERVICE_ROLE_KEY
    ?? await readEnvVar(REPO_ROOT, '.env', 'SUPABASE_SERVICE_ROLE_KEY', parseEnv);
  const url = await readEnvVar(REPO_ROOT, path.join('apps', 'web', '.env'), 'VITE_SUPABASE_URL', parseEnv, false)
    ?? process.env.VITE_SUPABASE_URL
    ?? await readEnvVar(REPO_ROOT, path.join('apps', 'web', '.env'), 'VITE_SUPABASE_URL', parseEnv);
  if (!key) return { error: 'not_configured', hint: 'Card and rune search need SUPABASE_SERVICE_ROLE_KEY in .env at the repo root (untracked).' };
  if (!url) return { error: 'not_configured', hint: 'Card and rune search need VITE_SUPABASE_URL in apps/web/.env.' };
  return { url: url.replace(/\/$/, ''), key };
}
const EDITS_DIR = path.join(REPO_ROOT, '.local', 'snapshot-edits');
const EDITS_PATH = path.join(EDITS_DIR, 'edits.json');
const HISTORY_DIR = path.join(EDITS_DIR, 'history');

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

export function snapshotEditsPlugin(): Plugin {
  return {
    name: 'snapshot-edits',
    apply: 'serve',
    configureServer(server) {
      // One read-only search per kind: a card held by a minion on the board, or a rune the seat owned that round.
      const search = (kind: SearchKind) => (req: IncomingMessage, res: ServerResponse) => {
        void (async () => {
          if (req.method !== 'GET') { send(res, 405, { error: 'method_not_allowed' }); return; }
          const parsed = parseCardIds(new URL(req.url ?? '', 'http://x').searchParams.get('ids'), kind);
          if ('error' in parsed) { send(res, 400, parsed); return; }
          const cfg = await loadConfig();
          if ('error' in cfg) { send(res, 503, cfg); return; }
          try {
            const rows: { author: string | null; hero_id: string; seed: number }[] = [];
            for (const id of parsed.ids) {
              const r = await fetch(`${cfg.url}/rest/v1/boards?select=author,hero_id,seed&${boardFilterOf(kind, id)}`, {
                headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
              });
              if (!r.ok) throw new Error(`supabase ${r.status}: ${(await r.text()).slice(0, 200)}`);
              rows.push(...await r.json() as typeof rows);
            }
            send(res, 200, { hits: runHitsOf(rows) });
          } catch (e) {
            send(res, 502, { error: 'supabase_error', detail: (e as Error).message });
          }
        })();
      };
      server.middlewares.use('/__snapedits/card-search', search('card'));
      server.middlewares.use('/__snapedits/rune-search', search('rune'));
      server.middlewares.use('/__snapedits/save', (req: IncomingMessage, res: ServerResponse) => {
        void (async () => {
          if (req.method !== 'POST') { send(res, 405, { error: 'method_not_allowed' }); return; }
          try {
            const plan = planEditsWrite(await readBody(req));
            if ('error' in plan) { send(res, 400, plan); return; }
            const text = `${JSON.stringify(plan.file, null, 2)}\n`;
            await mkdir(HISTORY_DIR, { recursive: true });
            await writeFile(EDITS_PATH, text);
            await writeFile(path.join(HISTORY_DIR, `edits-${plan.stamp}.json`), text);
            send(res, 200, { ok: true, path: path.relative(REPO_ROOT, EDITS_PATH).replace(/\\/g, '/'), absPath: EDITS_PATH, count: plan.count });
          } catch (e) {
            send(res, 500, { error: 'write_failed', detail: (e as Error).message });
          }
        })();
      });
    },
  };
}
