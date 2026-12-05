import { readFile, writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

/**
 * THE FINISH STUDIO's Save (owner 2026-12-04: "build the finish studio"). DEV-ONLY middleware: POST /__finishes/save
 * writes the whole finish book (every finish, and which minion skin wears which) into the git-tracked
 * `packages/ui/src/skinFinish/finishes.json`, which `finishStore.ts` imports, so a saved finish ships once the file is
 * committed.
 *
 * `apply: 'serve'`: never part of a production build. Mirrors `plateTuningPlugin.ts`: the whole validation surface is
 * ONE pure function (`planFinishSave`), unit-tested without a server or fs. The destination file is FIXED by the
 * plugin; ids are checked against strict patterns, and a look may only hold short plain values.
 */
const FINISH_ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const SKIN_ID_RE = /^skin_[a-z0-9_]{1,60}$/;
const LOOK_KEY_RE = /^[a-zA-Z]{1,24}$/;
const LOOK_WORD_RE = /^[a-z-]{1,20}$/;
const MAX_FINISHES = 200;
const MAX_SKINS = 5000;

export interface FinishSavePlan { status: number; error?: string; data?: string }
const bad = (status: number, error: string): FinishSavePlan => ({ status, error });
const isRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const sortKeys = <T>(o: Record<string, T>): Record<string, T> => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k] as T]));

/**
 * Validate a save and return the new file contents, as a pure function. The body is the whole book:
 * `{ finishes: { <id>: { name, look } }, skins: { <skin id>: <finish id> } }`. Rejects a bad id, a look value that is
 * not a finite number or a short lowercase word, and a skin that points at a finish the body does not hold.
 */
export function planFinishSave(body: unknown): FinishSavePlan {
  if (!isRecord(body)) return bad(400, 'Expected a JSON object body.');
  const { finishes, skins } = body;
  if (!isRecord(finishes) || !isRecord(skins)) return bad(400, '`finishes` and `skins` must be objects.');
  if (Object.keys(finishes).length > MAX_FINISHES) return bad(400, 'Too many finishes.');
  if (Object.keys(skins).length > MAX_SKINS) return bad(400, 'Too many skins.');
  const outFinishes: Record<string, { name: string; look: Record<string, number | string> }> = {};
  for (const [id, f] of Object.entries(finishes)) {
    if (!FINISH_ID_RE.test(id)) return bad(400, `'${id}' is not a finish id (lowercase letters, digits and dashes).`);
    if (!isRecord(f) || typeof f.name !== 'string' || !f.name.trim() || f.name.length > 40) return bad(400, `Finish '${id}' needs a name of 1 to 40 characters.`);
    if (!isRecord(f.look)) return bad(400, `Finish '${id}' needs a look.`);
    const look: Record<string, number | string> = {};
    for (const [k, v] of Object.entries(f.look)) {
      if (!LOOK_KEY_RE.test(k)) return bad(400, `'${k}' is not a look value's name.`);
      if (typeof v === 'number' && Number.isFinite(v)) look[k] = Math.round(v * 1000) / 1000;
      else if (typeof v === 'string' && LOOK_WORD_RE.test(v)) look[k] = v;
      else return bad(400, `Finish '${id}': '${k}' must be a number or a short word.`);
    }
    outFinishes[id] = { name: f.name.trim(), look: sortKeys(look) };
  }
  const outSkins: Record<string, string> = {};
  for (const [skinId, fid] of Object.entries(skins)) {
    if (!SKIN_ID_RE.test(skinId)) return bad(400, `'${skinId}' is not a skin id.`);
    if (typeof fid !== 'string' || !outFinishes[fid]) return bad(400, `Skin '${skinId}' points at a finish that is not in this save.`);
    outSkins[skinId] = fid;
  }
  // Sorted, so the committed file diffs cleanly.
  return { status: 200, data: `${JSON.stringify({ version: 1, finishes: sortKeys(outFinishes), skins: sortKeys(outSkins) }, null, 2)}\n` };
}

const MAX_BODY_BYTES = 1024 * 1024;
const FINISH_FILE = fileURLToPath(new URL('../../packages/ui/src/skinFinish/finishes.json', import.meta.url));

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) { reject(new Error('Request body is too large.')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function send(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export function finishStudioPlugin(): Plugin {
  return {
    name: 'ascent:finish-studio',
    apply: 'serve', // the one line that makes this dev-only
    configureServer(server) {
      server.middlewares.use('/__finishes/save', (req, res) => void (async () => {
        if (req.method !== 'POST') { send(res, 405, { ok: false, error: 'POST only.' }); return; }
        let body: unknown;
        try { body = JSON.parse(await readBody(req)); } catch (e) { send(res, 400, { ok: false, error: (e as Error).message || 'Unreadable body.' }); return; }
        const plan = planFinishSave(body);
        if (plan.status !== 200 || plan.data === undefined) { send(res, plan.status, { ok: false, error: plan.error ?? 'Rejected.' }); return; }
        try {
          // Unchanged contents are not rewritten: finishes.json is a static import, and a write reloads the page.
          const current = await readFile(FINISH_FILE, 'utf8').catch(() => '');
          if (current !== plan.data) await writeFile(FINISH_FILE, plan.data);
        } catch (e) { send(res, 500, { ok: false, error: `Could not write: ${(e as Error).message}` }); return; }
        send(res, 200, { ok: true });
      })());
    },
  };
}

export default finishStudioPlugin;
