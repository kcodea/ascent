/**
 * The developer's private root `.env`. It is untracked, so a second checkout (`git worktree add`) has none: this names the
 * primary checkout's, wherever the script runs from. One file, so one standing Versus key per computer (R-SHIP-KEY-01).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** The primary checkout's folder; `root` itself when git cannot say. */
export function primaryCheckout(root) {
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return path.basename(common) === '.git' ? path.dirname(common) : root;
  } catch { return root; }
}

/** The text of the root `.env`: this checkout's own when it has one, else the primary checkout's, else ''. */
export function rootEnvText(root) {
  const file = [root, primaryCheckout(root)].map((d) => path.join(d, '.env')).find((f) => existsSync(f));
  return file ? readFileSync(file, 'utf8') : '';
}
