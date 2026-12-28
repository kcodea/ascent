/**
 * SHIP ASCENT: publish the desktop app so friends' installed copies update themselves.
 *
 *   npm run ship                 # patch bump (v0.2.0 -> v0.2.1; the very first ship is v0.2.0)
 *   npm run ship -- --minor     # or --major (anything else is rejected)
 *   npm run ship -- --green      # ship the newest commit on main that passed verify, not the tip
 *   npm run ship -- --commit <id> # ship this commit of main (newer than the last release)
 *   npm run ship -- --resume     # continue after exit code 3 (the SQL pause), using the saved plan
 *   npm run ship -- --dry-run    # print the plan (sha, version, steps) and exit; no side effects, no credentials needed
 *   npm run ship -- --no-rescore # skip step 9 (the pool re-score) for this ship
 *   npm run ship -- --keep-launcher-art # ship with the previous release's launcher pictures, on purpose
 *
 * Only Mike or Kevin saying "Ship Ascent" runs this (CLAUDE.md, "Releasing: Ship Ascent"). The flow:
 *
 *   1. Preflight: CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID, `gh auth status`.
 *   2. Resolve `origin/main`, or an earlier commit of it with --green / --commit (R-SHIP-COMMIT-01). Its `verify`
 *      red: REFUSE. Still running: go on, and wait for it before anything players use changes (R-SHIP-PARALLEL-01, owner 2026-12-28). The commit is fixed here: a later merge goes in the next release.
 *   3. Version = nextVersion(newest non-draft release tag, bump). REFUSE unless the launcher's two update pictures are
 *      new since that release (owner 2026-12-09; R-LAUNCHER-11): `npm run launcher:art` makes them.
 *   4. Clean detached worktree at that SHA, `npm ci`, then deployServers (hub + Versus Worker, as release:web does). Before
 *      green only a NEW Versus Worker is deployed, which no player can be on yet (`earlyStart`); a server in use waits.
 *   5. Dispatch desktop-release.yml with publish=true (a DRAFT release) and watch it beside the tests (`shipGate`). Tests
 *      red: the build is cancelled and nothing is published. A new Worker whose key the database does not know yet prints
 *      its SQL line; ship saves .claude/ship-state.json and exits 3 (PAUSED) while the build goes on, and --resume picks
 *      that build up. With a standing key (`npm run versus:key`, once per computer; R-SHIP-KEY-01) it does not pause.
 *   6. Green: fill the release notes from the patch note files ADDED since the previous release's tag (R-SHIP-NOTES-02:
 *      none repeated, none left out; by date only when that tag is unknown) and publish the draft.
 *      Red: leave the draft unpublished and print the run URL.
 *   7. Check releases/latest/download/latest.yml now reports the new version, and releases/latest/download/pack.json
 *      is a valid game pack manifest for it (installed copies update the game through that pack), and the release's
 *      ASCENT-pack.zip is exactly the size that manifest names.
 *   8. Print version, SHA, Worker URL + content revision, release URL, the permanent installer link.
 *   9. THE POOL RE-SCORE (owner 2026-12-01: "build the re-score into ship ascent"; R-STRENGTH-RESCORE-01). A recorded
 *      board's strength score is saved at upload and never recomputed, so a release that changes combat leaves the
 *      opponent pool with scores the shipped rules no longer produce. When a combat file differs from the previous
 *      release (`rescorePlan`), ship writes .claude/ship-rescore.json and names the job that does it, `npm run
 *      ship:rescore` (scripts/ship-rescore.mjs). Its own job since 2026-12-28: it can take half an hour, and a release
 *      must not wait on, or be undone by, a re-score. One left undone is carried on to the next release.
 *
 * Exit codes: 0 shipped (or dry run), 1 failed, 3 paused for the Supabase SQL step. A re-score that is still
 * owed exits 0: the release is out, and the last lines of the output say what is left.
 */
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deployServers } from './lib/deployServers.mjs';
import { rootEnvText } from './lib/devEnv.mjs';
import { USAGE, expectedRunName, installEnv, latestPublished, nextVersion, parseArgs, pickNewRun, previousReleaseDate, releaseNotesMarkdown, addedPatchNoteFiles, notesFromFiles, PATCH_NOTES_DIR, resumeState, verifyDraft, allowedOriginsProblem, rescoreEnv, owedRescore, rescorePlan, packFeedProblem, packZipProblem, phoneFeedProblem, phoneZipProblem, patchNoteGlobPlugin, launcherArtProblem, verifyState, earlyStart, runState, shipGate, parseEnvText, writerKeyHash, writerKeySql, WRITER_KEY_ENV } from '../apps/desktop/ship/shipLib.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const WT = path.join(ROOT, '.claude', 'worktrees', 'ship');
const STATE = path.join(ROOT, '.claude', 'ship-state.json');
const OWED = path.join(ROOT, '.claude', 'ship-rescore.json'); // read by scripts/ship-rescore.mjs
const REPO = 'kcodea/ascent';
const WORKFLOW = 'desktop-release.yml';
const INSTALLER_LINK = `https://github.com/${REPO}/releases/latest/download/ASCENT-Setup.exe`;
const FEED = `https://github.com/${REPO}/releases/latest/download/latest.yml`;
const PACK_FEED = `https://github.com/${REPO}/releases/latest/download/pack.json`;
const PHONE_FEED = `https://github.com/${REPO}/releases/latest/download/phone.json`;

const args = parseArgs(process.argv.slice(2));
if (args.error) { console.error(`
✗ ${args.error}
  ${USAGE}
`); process.exit(2); }
const DRY = args.dry;
const RESUME = args.resume;
const BUMP = args.bump;
const RESCORE = args.rescore;
const KEEP_ART = args.keepArt;

const die = (msg) => { console.error(`\n✗ ${msg}\n`); process.exit(1); };
const step = (msg) => console.log(`\n• ${msg}`);
const git = (gitArgs, cwd = ROOT) => execFileSync('git', gitArgs, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const gh = (ghArgs) => execFileSync('gh', ghArgs, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const run = (cmd, cwd, env = process.env) => { console.log(`  $ ${cmd}`); execSync(cmd, { cwd, env, stdio: 'inherit' }); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** The files that differ between the previous release and the commit being shipped, or null when git cannot say
 *  (the tag is not in this clone): `rescorePlan` then re-scores, because unknown must never mean "skip". */
const changedSince = (tag, sha) => {
  try { return execFileSync('git', ['diff', '--name-only', tag, sha], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean); } catch { return null; }
};
/** The patch note files added between a release tag and a commit (R-SHIP-NOTES-02); null when git cannot tell. */
const notesAddedSince = (tag, sha) => {
  try { return addedPatchNoteFiles(execFileSync('git', ['diff', '--name-status', '--diff-filter=A', tag, sha, '--', PATCH_NOTES_DIR], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return null; }
};
const rescoreDecision = (p) => rescorePlan({ enabled: RESCORE, prevTag: p.prevTag ?? null, changed: p.prevTag ? changedSince(p.prevTag, p.sha) : null });

const readIf = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const saveState = () => { mkdirSync(path.dirname(STATE), { recursive: true }); writeFileSync(STATE, `${JSON.stringify(plan, null, 2)}\n`); };
const verifyOf = (sha) => verifyState(JSON.parse(gh(['api', `repos/${REPO}/commits/${sha}/check-runs?check_name=verify&per_page=100`])).check_runs);
const buildOf = (id) => runState(JSON.parse(gh(['api', `repos/${REPO}/actions/runs/${id}`])));

/** This computer's standing key, and whether the database already accepts it (false also when that cannot be checked). */
async function standingKey() {
  const key = parseEnvText(rootEnvText(ROOT))[WRITER_KEY_ENV] ?? '';
  if (!key) return { key: '', known: false };
  const env = { ...process.env, ...rescoreEnv(readIf(path.join(ROOT, 'apps', 'web', '.env')), rootEnvText(ROOT)) };
  try {
    const auth = env.SUPABASE_SERVICE_ROLE_KEY;
    const res = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/versus_cf_writer_keys?select=key_hash&key_hash=eq.${writerKeyHash(key)}`, { headers: { apikey: auth, Authorization: `Bearer ${auth}` } });
    return { key, known: res.ok && (await res.json()).length === 1 };
  } catch { return { key, known: false }; }
}

/**
 * The commit this ship is for (R-SHIP-COMMIT-01): the tip of main, or with --commit / --green an earlier one. It is always on
 * main and newer than the last release, so a ship can leave the newest changes out but never take a shipped one back.
 */
function pickCommit(prevTag) {
  const tip = git(['rev-parse', 'origin/main']);
  console.log(`  origin/main = ${tip}`);
  if (!args.commit && !args.green) return tip;
  const waiting = git(['rev-list', '--first-parent', ...(prevTag ? [`${prevTag}..origin/main`] : ['origin/main'])]).split('\n').filter(Boolean);
  const sha = args.commit ? waiting.find((c) => c.startsWith(args.commit)) : waiting.find((c) => verifyOf(c) === 'green');
  if (!sha) die(args.commit ? `${args.commit} is not a commit on main since ${prevTag ?? 'the start'}` : `no commit since ${prevTag ?? 'the start'} has passed verify`);
  console.log(`  shipping ${sha} (${args.commit ? '--commit' : '--green: the newest one that passed verify'})`);
  return sha;
}

/** Deploy both servers for the planned commit. `plan.sql` keeps the lines a person must run before this ship may publish. */
async function deployBoth() {
  const { key, known } = await standingKey();
  const before = plan.workerUrl;
  const d = await deployServers({ wt: WT, persist: true, writerKey: key });
  if (before && before !== d.workerUrl) die(`the build was started for ${before}, but the Worker is ${d.workerUrl}. Nothing was published; start the ship again.`);
  plan = { ...plan, workerUrl: d.workerUrl, hubUrl: d.hubUrl, contentRevision: d.workerRev, serversPending: false, sql: [...d.newSecrets, ...(key && !known ? [writerKeySql(key)] : [])] };
  saveState();
}
/** Stop for the SQL lines, if there are any. The next --resume says they were run, so they are forgotten here. */
const pauseForSql = () => {
  const lines = plan.sql ?? [];
  delete plan.sql;
  if (!lines.length) return;
  saveState();
  console.log(`\nPAUSED: the database does not know this Versus server's key yet. Run ${lines.length === 1 ? 'this SQL line' : 'these SQL lines'} in Supabase:\n`);
  for (const l of lines) console.log(`  ${l}`);
  console.log('\nPAUSED — run this SQL in Supabase, then `npm run ship -- --resume`. The installer build goes on meanwhile.');
  process.exit(3);
};

// ── 1. preflight ───────────────────────────────────────────────────────────────────────────────────────────
step('preflight');
if (RESUME && !existsSync(STATE)) die(`no saved ship state at ${path.relative(ROOT, STATE)}: nothing to resume`);
const needsCloudflare = !RESUME || resumeState(JSON.parse(readFileSync(STATE, 'utf8')), new Date()).serversPending === true;
if (needsCloudflare && !DRY && (!process.env.CLOUDFLARE_API_TOKEN || !process.env.CLOUDFLARE_ACCOUNT_ID)) {
  die('ship deploys the Versus Worker: it needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment');
}
try { execFileSync('gh', ['auth', 'status'], { stdio: 'ignore' }); } catch { die('gh is not signed in (run `gh auth login`)'); }
console.log(`  ✓ gh signed in${DRY ? ' (dry run: Cloudflare credentials not required)' : ''}`);

const originsProblem = allowedOriginsProblem(process.env.VERSUS_ALLOWED_ORIGINS);
if (originsProblem && needsCloudflare) die(originsProblem);

let plan;
if (RESUME) {
  plan = resumeState(JSON.parse(readFileSync(STATE, 'utf8')), new Date());
  console.log(`  resuming v${plan.version} at ${plan.sha.slice(0, 9)} (origin/main is NOT re-read)`);
} else {
  // ── 2. the commit, and its green verify ──────────────────────────────────────────────────────────────────
  step('fetching origin');
  git(['fetch', 'origin', '--prune', '--tags']); // the tags too: step 9 compares this commit with the previous release
  const releases = JSON.parse(gh(['release', 'list', '--repo', REPO, '--limit', '100', '--json', 'tagName,isDraft,publishedAt']));
  const latest = latestPublished(releases);
  const sha = pickCommit(latest?.tagName ?? null);
  console.log(`  ${git(['log', '-1', '--format=%ci  %s', sha])}`);
  const left = git(['log', '--first-parent', '--format=%h %s', `${sha}..origin/main`]);
  if (left) console.log(`  ! merged after it, so NOT in this release:\n${left.replace(/^/gm, '      ')}`);
  const verify = verifyOf(sha);
  if (verify === 'red' && DRY) console.log(`  ! verify FAILED on ${sha.slice(0, 9)} (a real ship would refuse)`);
  else if (verify === 'red') die(`refusing to ship ${sha.slice(0, 9)}: its verify check failed. Fix main (or re-run the check), then ship again. \`npm run ship -- --green\` ships the newest commit that passed, without what merged after it.`);
  else console.log(verify === 'green' ? `  ✓ verify is green on ${sha.slice(0, 9)}` : `  … verify is still running on ${sha.slice(0, 9)}: the build starts now, publishing waits for it`);

  // ── 3. version ───────────────────────────────────────────────────────────────────────────────────────────
  const version = nextVersion(latest?.tagName ?? null, BUMP);
  console.log(`  latest release ${latest?.tagName ?? '(none)'} -> shipping v${version} (${BUMP})`);
  if (releases.some((r) => r.tagName === `v${version}` && !r.isDraft)) die(`v${version} is already published`);
  // The launcher's two update pictures must be this release's own (R-LAUNCHER-11).
  const artProblem = launcherArtProblem({ keep: KEEP_ART, prevTag: latest?.tagName ?? null, changed: latest?.tagName ? changedSince(latest.tagName, sha) : null });
  if (artProblem && DRY) console.log(`  ! ${artProblem} (a real ship would refuse)`);
  else if (artProblem) die(`refusing to ship ${sha.slice(0, 9)}: ${artProblem}`);
  else console.log(`  ✓ launcher pictures: ${KEEP_ART ? 'kept from the previous release (--keep-launcher-art)' : latest?.tagName ? `new since ${latest.tagName}` : 'first release'}`);
  const newNotes = latest?.tagName ? notesAddedSince(latest.tagName, sha) : null;
  console.log(newNotes ? `  ✓ release notes: ${newNotes.length} patch note${newNotes.length === 1 ? '' : 's'} added since ${latest.tagName}` : '  ! release notes: the previous release is unknown, so they will be picked by date');
  plan = { sha, version, workerUrl: '', hubUrl: '', contentRevision: '', ...(latest?.tagName ? { prevTag: latest.tagName } : {}) };
}

if (DRY) {
  const d = rescoreDecision(plan);
  console.log(`
DRY RUN: nothing was deployed, dispatched, published or written.
  sha       ${plan.sha}
  version   v${plan.version}
  tag       v${plan.version} (created when the draft is published)
  steps     1. clean detached worktree at ${path.relative(ROOT, WT)}, npm ci
            2. deploy the friends hub + the Versus Worker (one players are on waits for green tests; pauses with exit 3 if a
               new Worker's key needs its SQL line)
            3. dispatch ${WORKFLOW} (publish=true) beside the tests: build, installer, smoke test, DRAFT release
            4. on green tests AND a green build: release notes from the patch notes since the previous release, publish the draft
               on red: publish nothing and print why
            5. check ${FEED} reports ${plan.version}
            6. check ${PACK_FEED} is a valid game pack manifest for ${plan.version} and the release zip matches its size
            7. pool re-score, its own job once the release is out (npm run ship:rescore): ${d.run ? 'WOULD BE OWED' : 'not needed'} (${d.why})
  installer ${INSTALLER_LINK}`);
  process.exit(0);
}

// ── 4. worktree + servers ──────────────────────────────────────────────────────────────────────────────────
step(`preparing clean worktree at ${path.relative(ROOT, WT)}`);
git(['worktree', 'prune']);
if (existsSync(WT) && !existsSync(path.join(WT, '.git'))) rmSync(WT, { recursive: true, force: true });
if (!existsSync(WT)) git(['worktree', 'add', '--detach', WT, plan.sha]);
else {
  git(['checkout', '--detach', '--force', plan.sha], WT);
  git(['clean', '-fdx', '-e', 'node_modules'], WT);
}
if (git(['rev-parse', 'HEAD'], WT) !== plan.sha) die(`worktree HEAD is not ${plan.sha}`);
const dirty = git(['status', '--porcelain', '--untracked-files=all'], WT);
if (dirty) die(`ship worktree is not clean:\n${dirty}`);
console.log(`  ✓ HEAD ${plan.sha.slice(0, 9)}, tree clean`);

if (!RESUME) {
  step('npm ci (lockfile-exact dependencies)');
  run('npm ci --no-audit --no-fund', WT, installEnv(process.env, process.execPath));
  let early = 'deploy'; // tests already green: everything at once
  if (verifyOf(plan.sha) !== 'green') {
    step('the tests are still running: what can start now');
    let serverPlan = null;
    try {
      const out = execSync('npx tsx workers/versus/scripts/server-plan.ts', { cwd: WT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
      serverPlan = JSON.parse(/^server-plan: (.+)$/m.exec(out)?.[1] ?? 'null');
    } catch { /* unknown: nothing starts early */ }
    early = earlyStart(serverPlan);
    if (early === 'build') plan = { ...plan, workerUrl: serverPlan.workerUrl, hubUrl: serverPlan.hubUrl, contentRevision: serverPlan.contentRevision, serversPending: true };
    console.log({
      deploy: '  the Versus Worker is new and nobody is on it: deploying it and building now',
      build: '  the Versus Worker is already live: building now, updating it once the tests are green',
      wait: '  the friends hub changes too (or could not be checked): waiting for the tests first',
    }[early]);
    if (early === 'wait') await watch(() => { const v = verifyOf(plan.sha); return v === 'red' ? 'tests-failed' : v === 'green' ? 'go' : 'wait'; });
  }
  if (early !== 'build') await deployBoth();
}

/** Ask `next` every 20 seconds until it answers something other than 'wait'. A few failed looks in a row are ridden out. */
async function watch(next) {
  const started = Date.now();
  let misses = 0;
  let said = started;
  for (;;) {
    let move = 'wait';
    try { move = next(); misses = 0; } catch (e) { if (++misses >= 6) die(`GitHub could not be read: ${String(e?.message ?? e).split('\n')[0]}. Nothing was published.`); }
    if (move === 'tests-failed') {
      if (plan.runId) { try { gh(['run', 'cancel', String(plan.runId), '--repo', REPO]); } catch { /* already over */ } }
      die(`the tests FAILED on ${plan.sha.slice(0, 9)}. Nothing was published and nothing reached friends. Fix main, then ship again.`);
    }
    if (move !== 'wait') return move;
    if (Date.now() - started > 90 * 60_000) die('waited 90 minutes for the tests and the build. Nothing was published; see the Actions tab, then `npm run ship -- --resume`.');
    if (Date.now() - said > 120_000) { said = Date.now(); console.log(`  … ${Math.round((said - started) / 60_000)} min`); }
    await sleep(20_000);
  }
}

// ── 5. dispatch + watch ────────────────────────────────────────────────────────────────────────────────────
// Saved BEFORE dispatching, so "--resume" is always a valid way back. A resume picks up the build it already started unless
// that one failed; a new dispatch cancels an earlier run that is still going (the workflow's cancel-in-progress).
saveState();
let reuse = false;
if (plan.runId) { try { reuse = buildOf(plan.runId) !== 'failed'; } catch { /* gone: build again */ } }
if (reuse) step(`the build is already started: run ${plan.runId}`);
else {
  const wantName = expectedRunName(plan.version, plan.sha);
  const listRuns = () => JSON.parse(gh(['run', 'list', '--repo', REPO, '--workflow', WORKFLOW, '--event', 'workflow_dispatch', '--limit', '30', '--json', 'databaseId,displayTitle']));
  // A resume re-dispatches the same version + sha, so the earlier run has the same name: remember it and never pick it.
  const oldRunIds = listRuns().filter((r) => r.displayTitle === wantName).map((r) => r.databaseId);
  step(`dispatching ${WORKFLOW} (publish=true, draft release)`);
  gh([
    'workflow', 'run', WORKFLOW, '--repo', REPO, '--ref', 'main',
    '-f', `sha=${plan.sha}`, '-f', `version=${plan.version}`, '-f', `versusUrl=${plan.workerUrl}`,
    '-f', `hubUrl=${plan.hubUrl}`, '-f', `contentRevision=${plan.contentRevision}`, '-f', 'publish=true',
  ]);
  let runId = null;
  for (let i = 0; i < 45 && !runId; i++) {
    await sleep(4000);
    runId = pickNewRun(listRuns(), wantName, oldRunIds);
  }
  if (!runId) die(`no workflow run named "${wantName}" appeared within 3 minutes (check the Actions tab). The plan is saved: fix and run \`npm run ship -- --resume\` (it re-dispatches; cancel-in-progress cancels the earlier run).`);
  plan = { ...plan, runId };
  saveState();
}
const runUrl = `https://github.com/${REPO}/actions/runs/${plan.runId}`;
console.log(`  run ${runUrl}`);
pauseForSql();

step('waiting for the tests and the build');
for (;;) {
  const move = await watch(() => shipGate({ verify: verifyOf(plan.sha), build: buildOf(plan.runId), serversPending: plan.serversPending === true }));
  if (move === 'build-failed') die(`the desktop build FAILED. The draft release (if any) was left unpublished; nothing reached friends.\n  ${runUrl}\n  Fix forward, then run \`npm run ship -- --resume\` (re-dispatches; a stale draft v${plan.version} is replaced).`);
  if (move === 'publish') break;
  // 'update-servers': the tests are green, so the servers players are on may change now.
  await deployBoth();
  pauseForSql();
}
console.log('  ✓ the tests and the build are green');

// ── 6. release notes, verify the draft, then publish it ────────────────────────────────────────────────────
// A refused draft is built again on --resume, so the finished run is forgotten.
const unpublished = (why) => { delete plan.runId; saveState(); die(`draft v${plan.version} left UNPUBLISHED: ${why}; fix and run \`npm run ship -- --resume\``); };
step('writing release notes and publishing the draft');
let notesFrom = null; // what the published line says the notes were picked by
const tmp = mkdtempSync(path.join(os.tmpdir(), 'ascent-ship-'));
let refusal = null; // set instead of exiting inside the try, so the temp dir is always cleaned up
try {
  const releases = JSON.parse(gh(['release', 'list', '--repo', REPO, '--limit', '100', '--json', 'tagName,isDraft,publishedAt']));
  const sinceDate = previousReleaseDate(releases);
  // The note files this release adds (R-SHIP-NOTES-02). Unknown (an old saved plan, or git cannot read the tag): by date.
  const added = plan.prevTag ? notesAddedSince(plan.prevTag, plan.sha) : null;
  // PATCH_NOTES + notesSince are TypeScript in packages/ui: bundle a tiny entry with esbuild (a pinned devDep of @game/desktop).
  const esbuild = createRequire(path.join(ROOT, 'apps', 'desktop', 'package.json'))('esbuild');
  const ui = path.join(WT, 'packages', 'ui', 'src').replaceAll('\\', '/');
  const entry = path.join(tmp, 'entry.ts');
  writeFileSync(entry, `export { PATCH_NOTES } from '${ui}/patchNotes';\nexport { notesSince } from '${ui}/updateNotes';\nexport { PATCH_NOTE_MODULES } from '${ui}/patchNoteFiles';\n`);
  const out = path.join(tmp, 'notes.mjs');
  // The note files are collected with Vite's import.meta.glob, which esbuild does not know: see patchNoteGlobPlugin.
  const patchNoteGlob = patchNoteGlobPlugin({ readdirSync, readFileSync, path });
  await esbuild.build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', plugins: [patchNoteGlob] });
  const mod = await import(pathToFileURL(out).href);
  const notesFile = path.join(tmp, 'notes.md');
  const notes = added ? notesFromFiles(mod.PATCH_NOTE_MODULES, added) : mod.notesSince(mod.PATCH_NOTES, sinceDate);
  notesFrom = added ? `${added.length} added since ${plan.prevTag}` : `by date, since ${sinceDate ?? 'the latest entry'}`;
  writeFileSync(notesFile, releaseNotesMarkdown(notes));
  // Never publish a draft that is not exactly the one this ship built.
  const draft = JSON.parse(gh(['release', 'view', `v${plan.version}`, '--repo', REPO, '--json', 'isDraft,targetCommitish,assets']));
  const v = verifyDraft(draft, { sha: plan.sha });
  if (!v.ok) refusal = v.reason;
  else gh(['release', 'edit', `v${plan.version}`, '--repo', REPO, '--notes-file', notesFile, '--draft=false', '--latest']);
} catch (e) {
  refusal = String(e?.message ?? e);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
if (refusal) unpublished(refusal);
console.log(`  ✓ v${plan.version} published (notes: ${notesFrom})`);

// ── 7. the feed must now name the new version ──────────────────────────────────────────────────────────────
step('checking the update feed');
let feedVersion = null;
for (let i = 0; i < 12 && feedVersion !== plan.version; i++) {
  try {
    const res = await fetch(FEED, { redirect: 'follow' });
    if (res.ok) feedVersion = /^version:\s*['"]?([^\s'"]+)/m.exec(await res.text())?.[1] ?? null;
  } catch { /* not routable yet */ }
  if (feedVersion !== plan.version) await sleep(5000);
}
if (feedVersion !== plan.version) die(`published, but the feed check failed: ${FEED} reports ${feedVersion ?? 'nothing'}, not ${plan.version}. The release IS published; check it by hand (the state file is kept).`);
console.log(`  ✓ latest.yml reports ${feedVersion}`);

// Installed copies find a game pack through pack.json: it must be a valid manifest naming the new version.
let packProblem = 'nothing fetched yet';
let packText = null;
for (let i = 0; i < 12 && packProblem !== null; i++) {
  try {
    const res = await fetch(PACK_FEED, { redirect: 'follow' });
    packText = res.ok ? await res.text() : null;
    packProblem = res.ok ? packFeedProblem(packText, plan.version) : `HTTP ${res.status}`;
  } catch (e) {
    packProblem = `not reachable (${e?.message ?? e})`;
  }
  if (packProblem !== null) await sleep(5000);
}
if (packProblem !== null) die(`published, but the pack feed check failed: ${PACK_FEED}: ${packProblem}. The release IS published; check it by hand (the state file is kept).`);
console.log(`  ✓ pack.json reports ${plan.version}`);

// ...and the zip the release serves must be exactly the size that manifest names, or every pack download fails its check.
let zipProblem;
try {
  const released = JSON.parse(gh(['release', 'view', `v${plan.version}`, '--repo', REPO, '--json', 'assets']));
  zipProblem = packZipProblem(released?.assets, packText);
} catch (e) {
  zipProblem = `could not read the release assets (${e?.message ?? e})`;
}
if (zipProblem !== null) die(`published, but the pack zip check failed: ${zipProblem}. The release IS published; check it by hand (the state file is kept).`);
console.log('  ✓ ASCENT-pack.zip matches pack.json');

// The phone apps find the game through phone.json (R-MOBILE-PACK-01): it must name the new version, and the zip the
// release serves must be exactly the size it names, or every phone's download fails its check.
let phoneProblem = 'nothing fetched yet';
let phoneText = null;
for (let i = 0; i < 12 && phoneProblem !== null; i++) {
  try {
    const res = await fetch(PHONE_FEED, { redirect: 'follow' });
    phoneText = res.ok ? await res.text() : null;
    phoneProblem = res.ok ? phoneFeedProblem(phoneText, plan.version) : `HTTP ${res.status}`;
  } catch (e) {
    phoneProblem = `not reachable (${e?.message ?? e})`;
  }
  if (phoneProblem !== null) await sleep(5000);
}
if (phoneProblem !== null) die(`published, but the phone feed check failed: ${PHONE_FEED}: ${phoneProblem}. The release IS published; check it by hand (the state file is kept).`);
console.log(`  ✓ phone.json reports ${plan.version}`);
let phoneZip;
try {
  const released = JSON.parse(gh(['release', 'view', `v${plan.version}`, '--repo', REPO, '--json', 'assets']));
  phoneZip = phoneZipProblem(released?.assets, phoneText);
} catch (e) {
  phoneZip = `could not read the release assets (${e?.message ?? e})`;
}
if (phoneZip !== null) die(`published, but the phone zip check failed: ${phoneZip}. The release IS published; check it by hand (the state file is kept).`);
console.log('  ✓ ASCENT-phone.zip matches phone.json');

rmSync(STATE, { force: true });
console.log(`
✓ SHIPPED ASCENT v${plan.version}
  commit        ${plan.sha}
  Versus Worker ${plan.workerUrl} (content ${plan.contentRevision})
  friends hub   ${plan.hubUrl}
  release       https://github.com/${REPO}/releases/tag/v${plan.version}
  installer     ${INSTALLER_LINK}  (permanent link; installed copies update themselves)
`);

// ── 9. the pool re-score is owed (R-STRENGTH-RESCORE-01) ───────────────────────────────────────────────────
// The release is OUT at this point and the saved state is gone: nothing below may fail the ship or ask for a resume.
const decision = rescoreDecision(plan);
let before = null;
try { before = JSON.parse(readFileSync(OWED, 'utf8')); } catch { /* none */ }
const owed = owedRescore(before, decision, plan);
if (owed) {
  writeFileSync(OWED, `${JSON.stringify(owed, null, 2)}\n`);
  console.log(`NEXT: the pool re-score (${owed.why}). Nothing waits for it, and it can take half an hour:\n  npm run ship:rescore\n`);
} else console.log(`pool re-score: not needed (${decision.why})`);
