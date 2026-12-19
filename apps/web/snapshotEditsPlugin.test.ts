import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { envFileCandidates, primaryFromGitFile, primaryFromWorktreePath } from './devEnvFallback';
import { MAX_EDITS, boardFilterOf, parseCardIds, planEditsWrite, runHitsOf } from './snapshotEditsPlugin';

const run = { poolRunId: 1, author: 'Sam', heroId: 'drakko', seed: 42 };
const now = new Date('2026-12-06T10:00:00.000Z');

describe('snapshotEditsPlugin.planEditsWrite', () => {
  it('writes a valid send with its summary and a filename-safe stamp', () => {
    const plan = planEditsWrite({ v: 1, summary: ['Remove it.'], edits: [{ kind: 'removeRun', run }] }, now);
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.count).toBe(1);
    expect(plan.stamp).toBe('2026-12-06T10-00-00-000Z');
    expect(plan.file).toMatchObject({ v: 1, count: 1, summary: ['Remove it.'], createdAt: now.toISOString() });
  });

  it('refuses bad bodies', () => {
    expect(planEditsWrite(null)).toEqual({ error: 'body must be an object' });
    expect(planEditsWrite({ v: 2, edits: [] })).toEqual({ error: 'v must be 1' });
    expect(planEditsWrite({ v: 1, edits: [] })).toEqual({ error: 'no edits to send' });
    expect(planEditsWrite({ v: 1, edits: [{ kind: 'drop table', run }] })).toEqual({ error: 'edit 0: bad kind' });
    expect(planEditsWrite({ v: 1, edits: [{ kind: 'removeRun', run: { ...run, seed: '42' } }] })).toEqual({ error: 'edit 0: bad run' });
    expect(planEditsWrite({ v: 1, edits: Array.from({ length: MAX_EDITS + 1 }, () => ({ kind: 'removeRun', run })) }))
      .toEqual({ error: `at most ${MAX_EDITS} edits per send` });
  });
});

describe('snapshotEditsPlugin card search', () => {
  it('accepts only safe card ids, deduped', () => {
    expect(parseCardIds('imp, imp ,k_chipwick')).toEqual({ ids: ['imp', 'k_chipwick'] });
    expect(parseCardIds('')).toEqual({ error: 'no card ids' });
    // rune search: the same rules, worded for runes; the filters read the minions or the seat's rune list
    expect(parseCardIds('rune_refrain,rune_blart', 'rune')).toEqual({ ids: ['rune_refrain', 'rune_blart'] });
    expect(parseCardIds('rune"]', 'rune')).toEqual({ error: 'bad rune id' });
    expect(decodeURIComponent(boardFilterOf('rune', 'rune_refrain'))).toBe('snapshot->runes=cs.["rune_refrain"]');
    expect(decodeURIComponent(boardFilterOf('card', 'imp'))).toBe('snapshot->minions=cs.[{"cardId":"imp"}]');
    expect(parseCardIds('imp"}]')).toEqual({ error: 'bad card id' });
    expect(parseCardIds(Array.from({ length: 21 }, (_, i) => `c${i}`).join(','))).toEqual({ error: 'at most 20 card ids' });
  });

  it('folds board rows into run keys, a null author as anon', () => {
    expect(runHitsOf([
      { author: 'Sam', hero_id: 'fi', seed: '7' }, { author: 'Sam', hero_id: 'fi', seed: 7 }, { author: null, hero_id: 'fi', seed: 7 },
    ])).toEqual({ 'Sam|fi|7': 2, 'anon|fi|7': 1 });
  });
});

describe('dev .env fallback: the primary checkout of a served worktree', () => {
  const primary = path.resolve('/repo/the ascent');
  const tree = path.join(primary, '.claude', 'worktrees', 'fix-thing');

  it('reads the primary checkout from a linked worktree .git file', () => {
    expect(primaryFromGitFile(`gitdir: ${primary.replace(/\\/g, '/')}/.git/worktrees/fix-thing\n`, tree)).toBe(primary);
    // a relative gitdir resolves against the worktree; a worktree outside .claude/worktrees still resolves
    expect(primaryFromGitFile('gitdir: ../../../.git/worktrees/fix-thing', tree)).toBe(primary);
    expect(primaryFromGitFile(`gitdir: ${primary}\\.git\\worktrees\\x`, path.resolve('/elsewhere/x'))).toBe(primary);
    // a submodule pointer or junk is not a linked worktree
    expect(primaryFromGitFile('gitdir: ../.git/modules/sub', tree)).toBeNull();
    expect(primaryFromGitFile('not a git file', tree)).toBeNull();
  });

  it('walks up from a .claude/worktrees/<name> path, and only from its root', () => {
    expect(primaryFromWorktreePath(tree)).toBe(primary);
    expect(primaryFromWorktreePath(tree + path.sep)).toBe(primary);
    expect(primaryFromWorktreePath(primary)).toBeNull();
    expect(primaryFromWorktreePath(path.join(tree, 'apps', 'web'))).toBeNull();
  });

  it('lists the served checkout first, then the primary, never the same file twice', () => {
    expect(envFileCandidates(tree, primary, '.env')).toEqual([path.join(tree, '.env'), path.join(primary, '.env')]);
    expect(envFileCandidates(tree, primary, path.join('apps', 'web', '.env')))
      .toEqual([path.join(tree, 'apps', 'web', '.env'), path.join(primary, 'apps', 'web', '.env')]);
    expect(envFileCandidates(primary, null, '.env')).toEqual([path.join(primary, '.env')]);
    expect(envFileCandidates(primary, primary, '.env')).toEqual([path.join(primary, '.env')]);
  });
});
