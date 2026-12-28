/**
 * DOES THIS CHANGE TOUCH ONLY THE LAUNCHER'S TWO UPDATE PICTURES? (R-CI-LAUNCHER-PICTURES-01, owner 2026-12-23: "do not
 * run tests on the launcher images".) The first job of .github/workflows/ci.yml asks this script; on "yes" the build and
 * the game tests are skipped and `verify` goes green in about a minute.
 *
 * "Yes" needs all of these. Anything unclear answers "no", and "no" means the full run, as before:
 *   1. every changed file is one of the files `npm run launcher:art` writes, or its spec (isLauncherFile)
 *   2. those files agree with each other: the spec can be drawn, the wired file is what the script writes for it, and
 *      both pictures are there (pictureProblems). This is a file comparison, not a test run.
 *   3. on `main`, the commit before it did not fail `verify`. The ship command trusts `verify`, so a picture commit only
 *      passes on the strength of a tested game: while that commit's tests still run, the answer names it (`waitFor`), and
 *      this commit's `verify` waits for them and takes their result instead of running them a second time.
 *
 * It needs git and Node, and no `npm ci`. The checkout needs a depth of 2: HEAD^1 is the pull request's base (HEAD is the
 * merge GitHub made for the run), or the previous commit on `main`.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILES, specProblems, wiredSource } from './launcher-art.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The files a launcher picture change is made of. Nothing else, however small, skips the tests. */
export const isLauncherFile = (f) => f === 'scripts/launcher-art.json' || f === 'packages/ui/src/launcherArt.ts'
  || /^apps\/web\/public\/launcher\/\d{4}-\d{2}-\d{2}(-\d+)?-(patch-notes|cosmetics)\.webp$/.test(f);

/** What does not line up between the spec, the wired file and the pictures. Empty when they agree. */
export function pictureProblems(spec, wired, has = existsSync) {
  const out = specProblems(spec);
  if (out.length > 0) return out;
  if (wired.split('\r\n').join('\n') !== wiredSource(spec)) out.push('packages/ui/src/launcherArt.ts is not what the script writes for the spec');
  for (const t of Object.values(TILES)) {
    const f = `apps/web/public/launcher/${spec.label}-${t.file}.webp`;
    if (!has(path.join(ROOT, f))) out.push(`${f} is missing`);
  }
  return out;
}

/** The decision: { skip, why, waitFor? }. `parentVerify` is the `verify` conclusion of the commit before, read only on `main`. */
export function decide({ event, heavyLabel = false, before = null, parent = null, files, problems, parentVerify = null }) {
  const no = (why) => ({ skip: false, why });
  if (event !== 'pull_request' && event !== 'push') return no(`a ${event} run always tests everything`);
  if (heavyLabel) return no('the ci:heavy label asks for every test');
  if (files.length === 0) return no('no changed files were found');
  const other = files.filter((f) => !isLauncherFile(f));
  if (other.length > 0) return no(`${other.length} changed file${other.length === 1 ? ' is' : 's are'} not a launcher picture file (${other[0]})`);
  if (problems.length > 0) return no(`the launcher picture files do not agree: ${problems.join('; ')}`);
  if (event === 'push') {
    if (!before || before !== parent) return no('the push holds more than one commit');
    if (parentVerify === null) return { skip: true, why: 'only the launcher pictures changed; the commit before is still being tested', waitFor: parent };
    if (parentVerify !== 'success') return no(`the commit before it has not passed verify (${parentVerify})`);
  }
  return { skip: true, why: 'only the launcher pictures changed' };
}

function main() {
  const env = process.env;
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
  const event = env.GITHUB_EVENT_NAME ?? '';
  let d;
  try {
    const parent = git('rev-parse', 'HEAD^1');
    // --no-renames: a file moved INTO the launcher folder still shows the path it left.
    const files = git('diff', '--name-only', '--no-renames', parent, 'HEAD').split('\n').filter(Boolean);
    const problems = files.every(isLauncherFile)
      ? pictureProblems(JSON.parse(readFileSync(path.join(ROOT, 'scripts/launcher-art.json'), 'utf8')), readFileSync(path.join(ROOT, 'packages/ui/src/launcherArt.ts'), 'utf8'))
      : [];
    const input = { event, heavyLabel: env.HEAVY_LABEL === 'true', before: env.BEFORE || null, parent, files, problems };
    const parentVerify = event === 'push' && files.every(isLauncherFile)
      ? JSON.parse(execFileSync('gh', ['api', `repos/${env.GITHUB_REPOSITORY}/commits/${parent}/check-runs?check_name=verify&filter=latest`], { encoding: 'utf8' })).check_runs?.[0]?.conclusion ?? null
      : null;
    d = decide({ ...input, parentVerify });
  } catch (e) {
    d = { skip: false, why: `could not tell (${String(e.message).split('\n')[0]})` };
  }
  console.log(`${d.skip ? 'SKIP the build and the game tests' : 'RUN everything'}: ${d.why}`);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `launcher_only=${d.skip}\nwait_for=${d.waitFor ?? ''}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
