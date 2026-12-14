/**
 * ACCOUNT ERASURE, THE HUB'S RUN (R-ACCOUNT-DELETE-02, owner 2026-12-14: "Erase them"). The SQL half is proven in
 * packages/ui/src/accountErasure.db.test.ts. Here: the run removes only files inside the account's own folder, in
 * chunks of Storage's limit, clears the hub record, and reports; a failure is reported, not thrown, and the next
 * account still runs; a hub that cannot write does nothing; before the SQL is applied it stays quiet.
 */
import { describe, expect, it } from 'vitest';
import { ERASE_BATCH, REMOVE_CHUNK, eraseIoFor, parseDue, runAccountErase, type EraseIo } from '../src/accountErase';

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';

function io(due: unknown, over: Partial<EraseIo> = {}) {
  const calls: string[] = [];
  const reports: Array<{ user: string; error: string | null }> = [];
  const logs: string[] = [];
  const x: EraseIo = {
    rpc: async (fn, body) => {
      if (fn === 'account_erase_cf_due') { calls.push(`due:${String(body.p_limit)}`); return due; }
      reports.push({ user: String(body.p_user), error: (body.p_error as string | null) ?? null });
      return { done: body.p_error == null, left: 0 };
    },
    removeFiles: async (names) => { calls.push(`rm:${names.length}:${names[0]}`); },
    eraseHub: async (id) => { calls.push(`hub:${id}`); },
    log: (l) => logs.push(l),
    ...over,
  };
  return { x, calls, reports, logs };
}

describe('parseDue', () => {
  it('drops junk, and any file outside the account\'s own folder', () => {
    expect(parseDue(null)).toEqual([]);
    expect(parseDue([{ userId: 'nope', files: ['x'] }, null, 3])).toEqual([]);
    expect(parseDue([{ userId: A, files: [`${A}/1.json.gz`, `${B}/2.json.gz`, '../x', 7] }])).toEqual([{ userId: A, files: [`${A}/1.json.gz`] }]);
    expect(parseDue([{ userId: A }])).toEqual([{ userId: A, files: [] }]);
  });
});

describe('runAccountErase', () => {
  it('removes the files, clears the hub, reports done, in that order', async () => {
    const t = io([{ userId: A, files: [`${A}/1.json.gz`, `${A}/2.json.gz`] }, { userId: B, files: [] }]);
    expect(await runAccountErase(t.x)).toEqual({ due: 2, done: 2, failed: 0, files: 2 });
    expect(t.calls).toEqual([`due:${ERASE_BATCH}`, `rm:2:${A}/1.json.gz`, `hub:${A}`, `hub:${B}`]);
    expect(t.reports).toEqual([{ user: A, error: null }, { user: B, error: null }]);
  });

  it('chunks a large folder at Storage\'s limit', async () => {
    const files = Array.from({ length: REMOVE_CHUNK + 5 }, (_, i) => `${A}/${i}.json.gz`);
    const t = io([{ userId: A, files }]);
    await runAccountErase(t.x);
    expect(t.calls.filter((c) => c.startsWith('rm:')).map((c) => c.split(':')[1])).toEqual([String(REMOVE_CHUNK), '5']);
  });

  it('a failure is reported for that account, the hub record is left, and the next account still runs', async () => {
    const t = io([{ userId: A, files: [`${A}/1.json.gz`] }, { userId: B, files: [] }], {
      removeFiles: async () => { throw new Error('storage remove 500: boom'); },
    });
    expect(await runAccountErase(t.x)).toEqual({ due: 2, done: 1, failed: 1, files: 0 });
    expect(t.reports).toEqual([{ user: A, error: 'storage remove 500: boom' }, { user: B, error: null }]);
    expect(t.calls).not.toContain(`hub:${A}`);
    expect(t.logs.join('\n')).not.toContain(A);
  });

  it('stays quiet before the SQL is applied, and logs any other failure to ask', async () => {
    const missing = io(null, { rpc: async () => { throw new Error('account_erase_cf_due 404: {"code":"PGRST202"}'); } });
    expect(await runAccountErase(missing.x)).toEqual({ due: 0, done: 0, failed: 0, files: 0 });
    expect(missing.logs).toEqual([]);
    const down = io(null, { rpc: async () => { throw new Error('account_erase_cf_due 503: down'); } });
    await runAccountErase(down.x);
    expect(down.logs).toHaveLength(1);
  });
});

describe('eraseIoFor', () => {
  it('is off without persistence, the keys or the writer secret', () => {
    const full = { PERSIST: '1', SUPABASE_URL: 'https://x.test', SUPABASE_ANON_KEY: 'anon', HUB_WRITER_SECRET: 's' };
    expect(eraseIoFor(full, async () => undefined)).not.toBeNull();
    expect(eraseIoFor({ ...full, PERSIST: undefined }, async () => undefined)).toBeNull();
    expect(eraseIoFor({ ...full, HUB_WRITER_SECRET: undefined }, async () => undefined)).toBeNull();
    expect(eraseIoFor({ ...full, SUPABASE_ANON_KEY: undefined }, async () => undefined)).toBeNull();
  });
});
