/**
 * Test only (shipFlow.test.ts): loaded before the REAL scripts/ship.mjs with `node --import`. git runs for real against a
 * throwaway repo; gh, npm, npx, the writer-secret step and fetch are answered here, so nothing leaves the machine. Every
 * wait is instant and moves a pretend clock. SHIP_FLOW is the scenario; each outside action is written to SHIP_FLOW_LOG
 * with the state of the tests at that moment.
 */
import childProcess from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const S = JSON.parse(process.env.SHIP_FLOW);
const HUB = 'https://ascent-hub.team-ascent.workers.dev';
const WORKER = 'https://ascent-versus-v5-abcd1234.team-ascent.workers.dev';
const real = { ...childProcess };
let clock = 0; // seconds
let buildStart = S.savedBuild ? 0 : null;
let published = false;
const verify = () => (clock < S.testsAt ? 'waiting' : S.tests);
const log = (what) => appendFileSync(process.env.SHIP_FLOW_LOG, `${what} [tests ${verify()}]\n`);

const realNow = Date.now;
Date.now = () => realNow() + clock * 1000;
globalThis.setTimeout = (fn, ms) => { clock += (ms ?? 0) / 1000; queueMicrotask(fn); return 0; };

const assets = ['ASCENT-Setup.exe', 'ASCENT-Setup.exe.blockmap', 'latest.yml', 'release.json', 'ASCENT-pack.zip', 'pack.json', 'ASCENT-phone.zip', 'phone.json'].map((name) => ({ name, size: 10 }));
function gh(a) {
  const cmd = a.join(' ');
  if (cmd === 'auth status') return '';
  if (cmd.startsWith('api') && cmd.includes('/check-runs') && S.commits) {
    const c = S.commits[/commits\/([0-9a-f]+)/.exec(cmd)[1]];
    return JSON.stringify({ check_runs: c ? [{ id: 1, name: 'verify', status: 'completed', conclusion: c }] : [] });
  }
  if (cmd.startsWith('api') && cmd.includes('/check-runs')) return JSON.stringify({ check_runs: verify() === 'waiting' ? [] : [{ id: 1, name: 'verify', status: 'completed', conclusion: verify() === 'green' ? 'success' : 'failure' }] });
  if (cmd.startsWith('api') && cmd.includes('/actions/runs/')) return JSON.stringify(clock - buildStart < S.buildTakes ? { status: 'in_progress', conclusion: null } : { status: 'completed', conclusion: S.build });
  if (cmd.startsWith('release list')) return JSON.stringify([{ tagName: 'v0.2.0', isDraft: false, publishedAt: '2026-01-01T00:00:00Z' }]);
  if (cmd.startsWith('release view')) return JSON.stringify({ isDraft: !published, targetCommitish: S.sha, assets });
  if (cmd.startsWith('release edit')) { published = true; log('publish'); return ''; }
  if (cmd.startsWith('run list')) return JSON.stringify(buildStart === null || S.savedBuild ? [] : [{ databaseId: 77, displayTitle: `desktop-release v0.2.1 ${S.sha}` }]);
  if (cmd.startsWith('workflow run')) { buildStart = clock; log('build'); return ''; }
  if (cmd.startsWith('run cancel')) { log(`cancel ${a[2]}`); return ''; }
  throw new Error(`unexpected gh ${cmd}`);
}
function shell(cmd) {
  if (cmd.startsWith('git ')) return null;
  if (cmd.startsWith('npm ci')) return '';
  if (cmd.startsWith('npm run strength -- rescore')) { log('rescore'); if (S.rescoreFails) throw new Error('stopped'); return ''; }
  if (cmd.includes('server-plan.ts')) return `server-plan: ${JSON.stringify({ workerUrl: WORKER, contentRevision: 'abcd1234', workerLive: S.workerLive, hubUrl: HUB, hubCurrent: S.hubCurrent })}\n`;
  if (cmd.startsWith('npm run hub:deploy')) { log('hub'); return `hub: unchanged ${HUB} 0f0f\n`; }
  if (cmd.startsWith('npm run versus:cf:deploy')) { log('worker'); return `${WORKER}\n`; }
  if (cmd.includes('secret list') && (S.secretBlips ?? 0) > 0) { S.secretBlips--; throw new Error('fetch failed'); }
  if (cmd.includes('secret list --name ascent-hub')) return 'HUB_WRITER_SECRET';
  if (cmd.includes('secret list')) return S.workerLive ? 'VERSUS_WRITER_SECRET' : '';
  throw new Error(`unexpected command ${cmd}`);
}
childProcess.execFileSync = (file, a, o) => (file === 'gh' ? gh(a) : real.execFileSync(file, a, o));
childProcess.execSync = (cmd, o) => shell(cmd) ?? real.execSync(cmd, o);
childProcess.spawnSync = (cmd, a, o) => {
  if (typeof cmd !== 'string' || !cmd.startsWith('node scripts/writer-secret.mjs')) return real.spawnSync(cmd, a, o);
  const standing = !!a.env.ASCENT_VERSUS_WRITER_KEY;
  log(`secret ${standing ? 'standing' : 'new'}`);
  return { status: 0, stdout: standing ? 'set\n' : "insert into public.versus_cf_writer_keys (key_hash, note) values ('new', 'w');\n" };
};
syncBuiltinESMExports();

const answer = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.startsWith(HUB)) return answer({ code: '0f0f', hub: 1, min: 1 });
  if (u.startsWith(WORKER)) return answer({ cfProtocol: 5, contentRevision: 'abcd1234', protocol: 1 });
  if (u.includes('/rest/v1/versus_cf_writer_keys')) return answer(S.keyKnown ? [{ key_hash: 'x' }] : []);
  if (u.endsWith('latest.yml')) return answer('version: 0.2.1\n');
  const base = { version: '0.2.1', size: 10, sha256: 'a'.repeat(64) };
  if (u.endsWith('pack.json')) return answer({ version: '0.2.1', size: 10, runtime: 1, file: 'ASCENT-pack.zip', sha512: 'x', files: [] });
  if (u.endsWith('phone.json')) return answer({ ...base, runtime: 1, file: 'ASCENT-phone.zip' });
  throw new Error(`unexpected fetch ${u}`);
};
