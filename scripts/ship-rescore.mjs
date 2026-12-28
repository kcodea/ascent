/**
 * `npm run ship:rescore`: the pool re-score a release still owes (R-STRENGTH-RESCORE-01), as a job of its own.
 *
 * Ship writes `.claude/ship-rescore.json` when a release changed combat, and is done. This fights every live recorded board
 * again with the rules that shipped and writes the scores that moved to `supabase/backfill/rescore-v<version>.sql` for an
 * owner to apply. It can take half an hour. It has its own worktree, so another ship can run beside it, and stopping it is
 * safe: the note stays until it finishes.
 *
 * Exit codes: 0 finished, or nothing to do; 1 did not finish (run it again).
 */
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installEnv, rescoreEnv, rescoreFile } from '../apps/desktop/ship/shipLib.mjs';
import { rootEnvText } from './lib/devEnv.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OWED = path.join(ROOT, '.claude', 'ship-rescore.json');
const WT = path.join(ROOT, '.claude', 'worktrees', 'ship-rescore');
const git = (a, cwd = ROOT) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const run = (cmd, env) => { console.log(`  $ ${cmd}`); execSync(cmd, { cwd: WT, env, stdio: 'inherit' }); };

if (!existsSync(OWED)) { console.log('No release is waiting for a re-score.'); process.exit(0); }
const owedText = readFileSync(OWED, 'utf8');
const { version, sha, why } = JSON.parse(owedText);
const rel = rescoreFile(version);
const out = path.join(ROOT, rel);
console.log(`Pool re-score for v${version} (${why}). It can take half an hour.`);
try {
  git(['worktree', 'prune']);
  if (existsSync(WT) && !existsSync(path.join(WT, '.git'))) rmSync(WT, { recursive: true, force: true });
  if (!existsSync(WT)) git(['worktree', 'add', '--detach', WT, sha]);
  else {
    git(['checkout', '--detach', '--force', sha], WT);
    git(['clean', '-fdx', '-e', 'node_modules'], WT);
  }
  run('npm ci --no-audit --no-fund', installEnv(process.env, process.execPath));
  const web = path.join(ROOT, 'apps', 'web', '.env');
  run(`npm run strength -- rescore --out "${out}" --label "v${version}"`, { ...process.env, ...rescoreEnv(existsSync(web) ? readFileSync(web, 'utf8') : '', rootEnvText(ROOT)) });
} catch (e) {
  console.error(`\n! The pool re-score did not finish: ${String(e?.message ?? e).split('\n')[0]}\n  The release is not affected. Run it again: npm run ship:rescore\n`);
  process.exit(1);
}
// A newer release may have left its own note meanwhile: only the one this run answered is removed.
if (existsSync(OWED) && readFileSync(OWED, 'utf8') === owedText) rmSync(OWED);
if (existsSync(out)) console.log(`\nONE STEP LEFT: recorded boards changed strength under v${version}. An owner applies the re-score:\n  npm run db:apply -- ${rel} --yes\n`);
else console.log('  ✓ the stored scores already match the shipped rules: nothing to apply');
