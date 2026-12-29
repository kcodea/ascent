/** R-CI-WORKTREE-01: the automatic cleanup removes finished worktrees and nothing else. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error plain .mjs script module, no types
import * as rules from '../../../scripts/worktree-prune-rules.mjs';

const { holdsAnother, inUse, keepReason, privateFiles } = rules as {
  holdsAnother: (path: string, all: string[]) => boolean;
  inUse: (path: string, commandLines: string[]) => boolean;
  keepReason: (t: Record<string, unknown>) => string;
  privateFiles: (lines: string[]) => string[];
};

const finished = {
  servesDevPort: false, locked: false, idleMs: 48, minAgeMs: 24, holdsAnother: false, inUse: false,
  statusLines: ['!! node_modules/', '!! apps/web/dist/', ''], head: 'abc', inMain: false, onOrigin: false,
  prs: [{ state: 'MERGED', headRefOid: 'abc' }],
};
const why = (over: Record<string, unknown>) => keepReason({ ...finished, ...over });

describe('worktree cleanup (R-CI-WORKTREE-01)', () => {
  it('removes a squash-merged tree even when its remote branch is gone', () => expect(why({})).toBe(''));
  it('removes a tree whose commit is already in main', () => expect(why({ prs: [], inMain: true })).toBe(''));

  it.each([
    ['serves 5173', { servesDevPort: true }],
    ['locked', { locked: true }],
    ['active recently', { idleMs: 23 }],
    ['another worktree is stored inside it', { holdsAnother: true }],
    ['a program is running from it', { inUse: true }],
    ['uncommitted or untracked changes', { statusLines: ['M package.json'] }],
    ['uncommitted or untracked changes', { statusLines: ['?? notes.md'] }],
    ['files git ignores: .env', { statusLines: ['!! .env'] }],
    ['open PR', { prs: [{ state: 'OPEN', headRefOid: 'abc' }], inMain: true }],
    ['commits not on origin', { head: 'new-work' }],
    ['no PR yet', { prs: [], onOrigin: true }],
  ])('keeps a tree: %s', (reason, over) => expect(why(over)).toBe(reason));

  it('tells rebuildable output from files that may be the only copy', () => {
    expect(privateFiles(['!! packages/ui/node_modules/', '!! packages/tools/.cache/', '!! .local/', '!! shots/', ' M a.ts'])).toEqual(['.local/', 'shots/']);
  });

  it('sees a nested worktree and a running program, but not a neighbour with a longer name', () => {
    expect(holdsAnother('C:\\w\\quick', ['C:/w/quick', 'C:/w/quick/.claude/worktrees/ship'])).toBe(true);
    expect(holdsAnother('C:/w/quick', ['C:/w/quick', 'C:/w/quick-study'])).toBe(false);
    expect(inUse('C:/w/two-heroes', ['node "C:\\w\\two-heroes\\node_modules\\vite.js"'])).toBe(true);
    expect(inUse('C:/w/two-heroes', ['node C:/w/two-heroes-build/vite.js'])).toBe(false);
  });

  it('starting a task runs the cleanup, and the cleanup never deletes a branch', () => {
    const src = readFileSync(new URL('../../../scripts/worktree.mjs', import.meta.url), 'utf8');
    const newTask = src.slice(src.indexOf("if (sub === 'new') {"), src.indexOf("if (sub === 'serve') {"));
    expect(newTask).toContain('pruneInBackground()');
    const prune = src.slice(src.indexOf("if (sub === 'prune') {"));
    expect(prune).toContain('keepReason({');
    expect(prune).not.toMatch(/'branch', '-[dD]'/);
  });
});
