// @vitest-environment jsdom
/**
 * THE TUNED LOOK SHIPS (R-PRESENT-TUNED-01). A config module that pushes its tuned defaults to CSS when it loads (a
 * top-level `apply…()` call) must be imported by something a PRODUCTION build loads, not only by its DEV tuner panel
 * or `tunerAll.ts` (both are DEV-only since #2151). When one was not, its look silently reverted to the stylesheet's
 * fallbacks for players: on 2026-10-19 the mechanic medallion's CSS backing circle came back on every card, and on
 * 2026-12-18 the Attack / Health numbers grew by a quarter.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const SRC = __dirname;
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === 'node_modules' ? [] : walk(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}
const FILES = walk(SRC);
const text = new Map(FILES.map((f) => [f, readFileSync(f, 'utf8')]));
/** A DEV-only module: a tuner panel, the panel registry, or the DEV menu that opens them. */
const devOnly = (f: string): boolean => /Tuner\.tsx$/.test(f) || /[\\/](tunerAll\.ts|DevMenu\.tsx)$/.test(f);
/** The module a relative import names, or undefined (a package, a style, an asset). */
const resolve = (from: string, spec: string): string | undefined => {
  const base = join(dirname(from), spec);
  return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find((p) => text.has(p));
};
/**
 * Every module the game loads, followed import by import from its root. Being imported by SOMETHING is not enough: on
 * 2026-12-18 milestoneFrameConfig's one importer outside the tuners was itself no longer imported by the game (#3241),
 * so its look fell out of the player build and this file's older one-step check still passed.
 */
function reachable(): Set<string> {
  const seen = new Set<string>();
  const queue = [join(SRC, 'index.ts')];
  while (queue.length > 0) {
    const f = queue.pop()!;
    if (seen.has(f) || devOnly(f)) continue;
    seen.add(f);
    for (const m of text.get(f)!.matchAll(/^(?:import|export)\s(?!type\b)(?:[^;'"]*?\sfrom\s)?\s*['"](\.[^'"]+)['"]|\bimport\(\s*['"](\.[^'"]+)['"]/gm)) {
      const next = resolve(f, (m[1] ?? m[2])!);
      if (next !== undefined) queue.push(next);
    }
  }
  return seen;
}
/** Modules that apply their look the moment they load. */
const SELF_APPLYING = FILES.filter((f) => /^(void )?apply[A-Za-z]*\(\);?\s*$/m.test(text.get(f)!));

describe('the tuned look ships (R-PRESENT-TUNED-01)', () => {
  it('finds the self-applying config modules (the scan is alive)', () => {
    expect(SELF_APPLYING.map((f) => relative(SRC, f).replace(/\\/g, '/'))).toContain('medallionConfig.ts');
    expect(SELF_APPLYING.length).toBeGreaterThan(20);
  });

  it('every one is reached from the game itself, without going through a DEV tool', () => {
    const shipped = reachable();
    expect(shipped.size, 'the walk is alive').toBeGreaterThan(300);
    const orphans = SELF_APPLYING.filter((f) => !shipped.has(f)).map((f) => relative(SRC, f).replace(/\\/g, '/'));
    expect(orphans, 'add these to tunedDefaults.ts').toEqual([]);
  });

  it('Game.tsx loads tunedDefaults, and the DEV menu stays DEV-only', () => {
    const game = text.get(join(SRC, 'Game.tsx'))!;
    expect(game).toMatch(/^import '\.\/tunedDefaults';$/m);
    expect(game).not.toMatch(/^import .*'\.\/DevMenu'/m);
  });

  it('with the defaults loaded, the medallion has no CSS backing circle', async () => {
    document.documentElement.classList.remove('cgem-nobg');
    await import('./tunedDefaults');
    expect(document.documentElement.classList.contains('cgem-nobg')).toBe(true);
    const { MEDALLION_DEFAULTS } = await import('./medallionConfig');
    expect(MEDALLION_DEFAULTS.circleOn).toBe(0);
  });

  it('with the defaults loaded, the stat medallions wear the tuned size and colours, not the stylesheet fallbacks', async () => {
    const root = document.documentElement.style;
    await import('./tunedDefaults');
    // Read BEFORE importing the config below: that import would itself apply the look and hide a missing one.
    const size = root.getPropertyValue('--msnum-size');
    const tint = root.getPropertyValue('--ms-tint-atk-4');
    const { MILESTONE_FRAME_DEFAULTS: d } = await import('./milestoneFrameConfig');
    expect(size).toBe(`${d.numSize}px`);
    expect(tint).toBe(d.tintAtk4);
  });
});
