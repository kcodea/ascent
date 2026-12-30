// The rules that decide whether a finished task's worktree may be deleted. Pure (no git, no disk), so they are tested
// in packages/tools/src/worktreePrune.test.ts. scripts/worktree.mjs collects the facts and does the deleting.

/** Git-ignored paths any tree regenerates by itself. Anything else git ignores (.env, .local/, captures) may be the only copy. */
const REBUILDABLE = [
  /(^|\/)node_modules\/?$/,
  /(^|\/)(dist|dist-[\w-]+|\.vite|\.netlify|\.astro|\.wrangler)(\/|$)/,
  /^packages\/tools\/\.cache(\/|$)/,
  /^apps\/dash\/public\/(art|cursors|game-data\.json|game-names\.json|game\.css)(\/|$)/,
  /^\.claude\/skills(\/|$)/,
  /^\.claude\/settings\.local\.json$/,
];

/** The ignored paths (from `git status --porcelain --ignored`, `!! ` lines) that deleting the tree would lose. */
export function privateFiles(statusLines) {
  return statusLines
    .filter((l) => l.startsWith('!! '))
    .map((l) => l.slice(3).replace(/^"|"$/g, ''))
    .filter((p) => !REBUILDABLE.some((re) => re.test(p)));
}

const slashes = (p) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

/** Is another worktree stored inside this one? Deleting the outer tree would delete it too. */
export const holdsAnother = (path, all) => all.some((p) => slashes(p).startsWith(`${slashes(path)}/`));

/** Does any running program's command line name this tree (a dev server, a test run)? */
export function inUse(path, commandLines) {
  const p = slashes(path);
  return commandLines.some((c) => {
    const s = c.replace(/\\/g, '/').toLowerCase();
    for (let i = s.indexOf(p); i >= 0; i = s.indexOf(p, i + 1)) if (!/[\w.-]/.test(s[i + p.length] ?? '')) return true;
    return false;
  });
}

/**
 * Why a worktree must be kept, or '' when it is finished.
 * `prs` = the pull requests of its branch, plus any whose head commit is this tree's HEAD: `{ state, headRefOid }`.
 */
export function keepReason(t) {
  if (t.servesDevPort) return 'serves 5173';
  if (t.locked) return 'locked';
  if (t.idleMs < t.minAgeMs) return 'active recently';
  if (t.holdsAnother) return 'another worktree is stored inside it';
  if (t.inUse) return 'a program is running from it';
  if (t.statusLines.some((l) => l && !l.startsWith('!! '))) return 'uncommitted or untracked changes';
  const own = privateFiles(t.statusLines);
  if (own.length) return `files git ignores: ${own.slice(0, 3).join(', ')}`;
  if (t.prs.some((p) => p.state === 'OPEN')) return 'open PR';
  if (t.inMain) return '';
  // GitHub keeps a PR's head commit for good, so this holds after a squash-merge deleted the branch.
  if (t.prs.some((p) => p.headRefOid === t.head)) return '';
  if (!t.onOrigin) return 'commits not on origin';
  return t.prs.length ? '' : 'no PR yet';
}
