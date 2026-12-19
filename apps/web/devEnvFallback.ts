import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * DEV-ONLY `.env` lookup shared by the dev-server plugins that hold the service-role key (`snapshotEditsPlugin`,
 * `bugBoardPlugin`). Port 5173 is served from whichever worktree is active (`scripts/dev-active.mjs`), and a fresh
 * worktree has no untracked `.env`, so a plugin that reads only the SERVED checkout's file answers "not
 * configured" there. These helpers add one fallback: the same file in the PRIMARY checkout.
 *
 * Read-only: nothing here writes, and a value is only ever returned to the caller, never logged.
 */

const norm = (p: string): string => p.replace(/\\/g, '/').replace(/\/+$/, '');

/**
 * The primary checkout a linked worktree belongs to, from the contents of the worktree's `.git` FILE
 * (`gitdir: <primary>/.git/worktrees/<name>`). Null when the text is not a linked-worktree pointer. Pure.
 */
export function primaryFromGitFile(gitFileText: string, worktreeRoot: string): string | null {
  const m = /^gitdir:\s*(.+?)\s*$/m.exec(gitFileText);
  if (!m) return null;
  const gitDir = norm(path.resolve(worktreeRoot, m[1]!));
  const hit = /^(.+)\/\.git\/worktrees\/[^/]+$/.exec(gitDir);
  return hit ? path.resolve(hit[1]!) : null;
}

/** The primary checkout of a `<primary>/.claude/worktrees/<name>` tree, by its path alone. Null otherwise. Pure. */
export function primaryFromWorktreePath(root: string): string | null {
  const hit = /^(.+)\/\.claude\/worktrees\/[^/]+$/.exec(norm(path.resolve(root)));
  return hit ? path.resolve(hit[1]!) : null;
}

/**
 * Where to look for an env file, in order: the served checkout, then the primary checkout when the served one is
 * a worktree of it. `rel` is the file's path inside a checkout (`.env`, `apps/web/.env`). Pure.
 */
export function envFileCandidates(servedRoot: string, primaryRoot: string | null, rel: string): string[] {
  const own = path.join(servedRoot, rel);
  if (!primaryRoot || norm(path.resolve(primaryRoot)) === norm(path.resolve(servedRoot))) return [own];
  return [own, path.join(primaryRoot, rel)];
}

/** Resolve the primary checkout of `root`: its `.git` file first, its path second. Null for a primary checkout. */
export async function primaryCheckoutOf(root: string): Promise<string | null> {
  try {
    const fromGit = primaryFromGitFile(await readFile(path.join(root, '.git'), 'utf8'), root);
    if (fromGit) return fromGit;
  } catch { /* `.git` is a directory (a primary checkout) or missing: try the path */ }
  return primaryFromWorktreePath(root);
}

/**
 * The first non-empty `name` among the env files for `rel`: the served checkout's, else the primary checkout's.
 * A missing or unreadable file is skipped. Undefined when no file has it. `fallback: false` reads the served
 * checkout only (for a caller that ranks something else, like the process env, above the primary checkout).
 */
export async function readEnvVar(
  servedRoot: string, rel: string, name: string, parse: (text: string) => Record<string, string>, fallback = true,
): Promise<string | undefined> {
  for (const file of envFileCandidates(servedRoot, fallback ? await primaryCheckoutOf(servedRoot) : null, rel)) {
    try {
      const v = parse(await readFile(file, 'utf8'))[name];
      if (v) return v;
    } catch { /* missing file: try the next candidate */ }
  }
  return undefined;
}
