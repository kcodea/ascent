/**
 * The order of a ship (R-SHIP-PARALLEL-01, R-SHIP-KEY-01): the REAL scripts/ship.mjs, run in a throwaway repo with GitHub,
 * Cloudflare, npm and the database answered by shipFlowStub.mjs. Each line of `log` is one outside action, with the state
 * of the tests at that moment.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..', '..');
const KEY = 'a'.repeat(64); // not a real key
const temps: string[] = [];
afterEach(() => { for (const t of temps.splice(0)) rmSync(t, { recursive: true, force: true }); });

function repo() {
  const base = mkdtempSync(path.join(os.tmpdir(), 'ascent-ship-flow-'));
  temps.push(base);
  const dir = path.join(base, 'repo');
  const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const write = (f: string, text: string) => { mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); writeFileSync(path.join(dir, f), text); };
  mkdirSync(dir);
  for (const f of ['scripts/ship.mjs', 'scripts/lib/deployServers.mjs', 'scripts/lib/devEnv.mjs', 'scripts/ship-rescore.mjs', 'apps/desktop/ship/shipLib.mjs', 'apps/desktop/packs.cjs', 'apps/desktop/semver.cjs', 'apps/desktop/package.json']) cpSync(path.join(root, f), path.join(dir, f));
  write('.gitignore', 'node_modules\n.claude\n.env\n');
  write('workers/versus/package.json', '{}');
  write('packages/ui/src/patchNotes.ts', 'export const PATCH_NOTES = [];\n');
  write('packages/ui/src/updateNotes.ts', 'export const notesSince = () => [];\n');
  write('packages/ui/src/patchNoteFiles.ts', readFileSync(path.join(root, 'packages/ui/src/patchNoteFiles.ts'), 'utf8'));
  write('packages/ui/src/patch-notes/2026-01-01-a.ts', "export default { date: '2026-01-01', items: [] };\n");
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-qm', 'one'); git('tag', 'v0.2.0');
  execFileSync('git', ['clone', '-q', '--bare', dir, path.join(base, 'origin.git')], { stdio: 'ignore' });
  git('remote', 'add', 'origin', path.join(base, 'origin.git'));
  for (const nm of ['node_modules', 'apps/desktop/node_modules']) if (existsSync(path.join(root, nm))) symlinkSync(path.join(root, nm), path.join(dir, nm), 'junction');
  /** One more commit on main, as a merge would add. */
  const merge = (f: string) => { write(f, '// changed\n'); git('add', '-A'); git('commit', '-qm', `change ${f}`); git('push', '-q', 'origin', 'main'); return git('rev-parse', 'HEAD'); };
  return { dir, merge, sha: git('rev-parse', 'HEAD'), log: path.join(base, 'log.txt'), state: path.join(dir, '.claude', 'ship-state.json') };
}

const base = { tests: 'green', testsAt: 1000, build: 'success', buildTakes: 600, workerLive: false, hubCurrent: true, keyKnown: true };
function ship(r: ReturnType<typeof repo>, scenario: Partial<typeof base> & { savedBuild?: boolean; secretBlips?: number; sha?: string; commits?: Record<string, string>; rescoreFails?: boolean; script?: string }, ...flags: string[]) {
  writeFileSync(r.log, '');
  const p = spawnSync(process.execPath, ['--import', pathToFileURL(path.join(here, 'shipFlowStub.mjs')).href, path.join(r.dir, scenario.script ?? 'scripts/ship.mjs'), '--keep-launcher-art', ...flags], {
    cwd: r.dir, encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '', VERSUS_ALLOWED_ORIGINS: '', CLOUDFLARE_API_TOKEN: 'not-real', CLOUDFLARE_ACCOUNT_ID: 'not-real', SHIP_FLOW: JSON.stringify({ ...base, sha: r.sha, ...scenario }), SHIP_FLOW_LOG: r.log },
  });
  return { code: p.status, out: `${p.stdout}${p.stderr}`, log: readFileSync(r.log, 'utf8').trim().split('\n').filter(Boolean) };
}
const withKey = (r: ReturnType<typeof repo>) => { writeFileSync(path.join(r.dir, '.env'), `ASCENT_VERSUS_WRITER_KEY=${KEY}\n`); return r; };

describe('a ship builds while the tests run, and publishes only when both are green', () => {
  it('a new Versus Worker: deployed and built at once, published after the tests', () => {
    const got = ship(withKey(repo()), {});
    expect(got.out).toContain('✓ SHIPPED ASCENT v0.2.1');
    expect(got.log).toEqual(['hub [tests waiting]', 'worker [tests waiting]', 'secret standing [tests waiting]', 'build [tests waiting]', 'publish [tests green]']);
    expect(got.code).toBe(0);
    expect(got.out).not.toContain(KEY);
  });
  it('a Worker players may be on: built at once, but the servers change only after green', () => {
    expect(ship(withKey(repo()), { workerLive: true }).log).toEqual(['build [tests waiting]', 'hub [tests green]', 'worker [tests green]', 'publish [tests green]']);
  });
  it('a changed friends hub: nothing starts before green', () => {
    expect(ship(withKey(repo()), { hubCurrent: false }).log).toEqual(['hub [tests green]', 'worker [tests green]', 'secret standing [tests green]', 'build [tests green]', 'publish [tests green]']);
  });
  it('red tests: the build is cancelled, nothing is published', () => {
    const got = ship(withKey(repo()), { tests: 'red', workerLive: true });
    expect(got.log).toEqual(['build [tests waiting]', 'cancel 77 [tests red]']);
    expect(got.code).toBe(1);
  });
  it('red tests after the build already passed still publish nothing', () => {
    const got = ship(withKey(repo()), { tests: 'red', testsAt: 3000 });
    expect(got.log.at(-1)).toBe('cancel 77 [tests red]');
    expect(got.log.join()).not.toContain('publish');
    expect(got.code).toBe(1);
  });
  it('tests already red: refused before anything starts', () => {
    const got = ship(withKey(repo()), { tests: 'red', testsAt: 0 });
    expect([got.code, got.log]).toEqual([1, []]);
  });
  it('a failed build publishes nothing', () => {
    const got = ship(withKey(repo()), { build: 'failure', testsAt: 0 });
    expect(got.log.at(-1)).toBe('build [tests green]');
    expect(got.log.join()).not.toContain('publish');
    expect(got.code).toBe(1);
  });
});

describe('a failed key check never changes a key (R-SHIP-KEY-CHECK-01)', () => {
  it('one blip is tried again and the ship goes on, with the hub key untouched', () => {
    const got = ship(withKey(repo()), { secretBlips: 1 });
    expect(got.out).toContain('hub writer secret already set');
    expect(got.log.filter((l) => l.startsWith('secret new'))).toEqual([]);
    expect(got.code).toBe(0);
  });
  it('a check that keeps failing stops the ship: no key is set, nothing is published', () => {
    const got = ship(withKey(repo()), { secretBlips: 99 });
    expect(got.code).toBe(1);
    expect(got.log.join()).not.toMatch(/secret|publish/);
    expect(got.out).toContain('could not check the writer key on ascent-hub');
  });
});

describe('the database line', () => {
  it('without a standing key: pauses while the build goes on, and --resume picks that build up', () => {
    const r = repo();
    const first = ship(r, {});
    expect(first.code).toBe(3);
    expect(first.out).toContain('insert into public.versus_cf_writer_keys');
    expect(first.log.at(-1)).toBe('build [tests waiting]');
    const second = ship(r, { savedBuild: true, workerLive: true }, '--resume');
    expect(second.log).toEqual(['publish [tests green]']);
    expect(second.code).toBe(0);
    expect(existsSync(r.state)).toBe(false);
  });
  it('a standing key the database does not know yet: pauses once, with its hash and never the key', () => {
    const got = ship(withKey(repo()), { keyKnown: false });
    expect(got.code).toBe(3);
    expect(got.out).toMatch(/values \('[0-9a-f]{64}', 'ship standing key'\)/);
    expect(got.out).not.toContain(KEY);
  });
});

describe('which commit ships (R-SHIP-COMMIT-01)', () => {
  function three() {
    const r = withKey(repo());
    const [good, red] = [r.merge('packages/ui/src/a.ts'), r.merge('packages/ui/src/b.ts')];
    return { r, good, red, commits: { [r.sha]: 'success', [good]: 'success', [red]: 'failure' } };
  }
  it('a red tip is refused, and --green ships the newest commit that passed and names what is left out', () => {
    const { r, good, red, commits } = three();
    const tip = ship(r, { commits, sha: red });
    expect([tip.code, tip.log]).toEqual([1, []]);
    expect(tip.out).toContain('--green');
    const got = ship(r, { commits, sha: good, testsAt: 0 }, '--green');
    expect(got.out).toMatch(/NOT in this release:\n.*change packages\/ui\/src\/b\.ts/);
    expect(got.out).toContain(`commit        ${good}`);
    expect(got.code).toBe(0);
  });
  it('--commit takes only a commit merged since the last release', () => {
    const { r, good, commits } = three();
    expect(ship(r, { commits, sha: good, testsAt: 0 }, '--commit', good.slice(0, 9)).code).toBe(0);
    const old = ship(r, { commits }, '--commit', r.sha);
    expect([old.code, old.log]).toEqual([1, []]);
  });
});

describe('the re-score is a job of its own', () => {
  it('a combat change leaves it owed; the job runs it, and keeps it owed when it stops half way', () => {
    const r = withKey(repo());
    const sha = r.merge('packages/core/src/combat.ts');
    const note = path.join(r.dir, '.claude', 'ship-rescore.json');
    const got = ship(r, { sha });
    expect(got.code).toBe(0);
    expect(got.out).toContain('npm run ship:rescore');
    expect(got.log.join()).not.toContain('rescore');
    expect(JSON.parse(readFileSync(note, 'utf8'))).toMatchObject({ version: '0.2.1', sha });
    const job = { sha, script: 'scripts/ship-rescore.mjs' };
    expect(ship(r, { ...job, rescoreFails: true }).code).toBe(1);
    expect(existsSync(note)).toBe(true);
    expect(ship(r, job)).toMatchObject({ code: 0, log: ['rescore [tests waiting]'] });
    expect(existsSync(note)).toBe(false);
    expect(ship(r, job).log).toEqual([]);
  });
  it('a release that changes no combat owes none', () => {
    const r = withKey(repo());
    ship(r, {});
    expect(existsSync(path.join(r.dir, '.claude', 'ship-rescore.json'))).toBe(false);
  });
});
