/**
 * Launcher pictures skip the game tests, and nothing else does (R-CI-LAUNCHER-PICTURES-01): the decision in
 * `scripts/ci-launcher-only.mjs`, and the wiring in ci.yml that must never let a skipped test read as green by accident.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decide, isLauncherFile, pictureProblems } from '../../../scripts/ci-launcher-only.mjs';
import type { LauncherArtSpec } from '../../../scripts/launcher-art.mjs';

const at = (rel: string) => new URL('../../../' + rel, import.meta.url);
const text = (rel: string) => readFileSync(at(rel), 'utf8').split('\r\n').join('\n');
const PICTURES = [
  'apps/web/public/launcher/2026-12-18-cosmetics.webp',
  'apps/web/public/launcher/2026-12-23-patch-notes.webp',
  'packages/ui/src/launcherArt.ts',
  'scripts/launcher-art.json',
];
const pr = { event: 'pull_request', files: PICTURES, problems: [] };
const push = { event: 'push', files: PICTURES, problems: [], before: 'a1', parent: 'a1', parentVerify: 'success' };

describe('which changes skip the game tests', () => {
  it('a pull request of only the launcher pictures skips them', () => {
    expect(decide(pr).skip).toBe(true);
  });
  it('one other file, however small, runs everything', () => {
    for (const f of ['README.md', 'packages/core/src/simulate.ts', 'scripts/launcher-art.mjs', 'scripts/ci-launcher-only.mjs', '.github/workflows/ci.yml',
      'packages/ui/src/launcherNews.ts', 'apps/web/public/launcher/x.js', 'apps/web/public/launcher/sub/2026-12-23-cosmetics.webp']) {
      expect(isLauncherFile(f), f).toBe(false);
      expect(decide({ ...pr, files: [...PICTURES, f] }).skip, f).toBe(false);
    }
  });
  it('no files, files that do not agree, the ci:heavy label, nightly and manual runs all run everything', () => {
    expect(decide({ ...pr, files: [] }).skip).toBe(false);
    expect(decide({ ...pr, problems: ['a picture is missing'] }).skip).toBe(false);
    expect(decide({ ...pr, heavyLabel: true }).skip).toBe(false);
    for (const event of ['schedule', 'workflow_dispatch', '']) expect(decide({ ...push, event }).skip).toBe(false);
  });
  it('on main it also needs a green verify on the one commit before', () => {
    expect(decide(push).skip).toBe(true);
    for (const parentVerify of [null, 'failure', 'cancelled', 'skipped']) expect(decide({ ...push, parentVerify }).skip).toBe(false);
    expect(decide({ ...push, before: 'a0' }).skip).toBe(false);
    expect(decide({ ...push, before: null }).skip).toBe(false);
  });
  it('the committed pictures, spec and wired file agree, and a mismatch is named', () => {
    const spec = JSON.parse(text('scripts/launcher-art.json')) as LauncherArtSpec;
    const wired = text('packages/ui/src/launcherArt.ts');
    expect(pictureProblems(spec, wired)).toEqual([]);
    expect(pictureProblems(spec, `${wired}export const x = 1;\n`).join(' ')).toMatch(/not what the script writes/);
    expect(pictureProblems(spec, wired, (p) => !/public[\\/]launcher/.test(p)).join(' ')).toMatch(/is missing/);
  });
});

describe('ci.yml', () => {
  const ci = text('.github/workflows/ci.yml');
  const job = (name: string) => ci.split(new RegExp(`\\n  ${name}:\\n`))[1]!.split(/\n {2}[a-z-]+:\n/)[0]!;
  it('only the launcher answer skips the build and the tests', () => {
    for (const name of ['checks', 'test', 'test-heavy']) {
      expect(job(name), name).toContain('needs: changes');
      expect(job(name), name).toContain("needs.changes.outputs.launcher_only != 'true'");
    }
  });
  it('verify accepts skipped jobs only when the answer job succeeded and said yes', () => {
    const verify = job('verify');
    expect(verify).toContain('needs: [changes, checks, test, test-heavy]');
    expect(verify).toContain('[ "$CHANGES" = "success" ] && [ "$LAUNCHER_ONLY" = "true" ] && [ "$REQUIRED $HEAVY" = "skipped skipped skipped" ]');
  });
});
