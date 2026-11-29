import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * R-ASSET-CSSVAR-01: a url() handed to a CSS CUSTOM PROPERTY must be absolute. Chromium resolves a relative url()
 * inside a custom property against the stylesheet that reads the variable (`assets/index-*.css`), not the page, so the
 * production build's `./…` paths 404 there while dev (base `/`) looks fine. It blanked the damage-number burst
 * (2026-09-02) and the pack cards' skin art, tint and foil (owner report 2026-11-29: "i dont see the images on my
 * rewards"). Build the value with `publicAssetCssUrl` / `absoluteCssUrl` (floatConfig.ts), never a hand-written
 * `` `url("${…}")` `` template.
 */
const ROOT = join(__dirname);
const SKIP_DIRS = new Set(['node_modules', 'dist']);

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sources(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

/**
 * Hand-built url()s that are already absolute, so they are not this trap. Keyed `<file>` -> a substring of the line.
 * - A Vite-IMPORTED asset (`import x from './a.webp'`): a relative-base build emits it as `new URL(…, import.meta.url)`,
 *   absolute at runtime.
 * - backdrop.ts: `BACKDROP_TEXTURES` urls are `/`-rooted (layoutConfig.ts), resolved from the origin, not the sheet.
 */
const ALLOWED: ReadonlyArray<readonly [string, string]> = [
  ['versus/VersusRoom.tsx', "'--vs-arena': `url(${arenaBlur})`"],
  ['backdrop.ts', "'--bd-img': `url('${tex.url}')`"],
  ['backdrop.ts', "'--bd-img-sm': `url('${backdropSmallUrl(p.texture) ?? tex.url}')`"],
];

/** `'--name': \`url(` (an inline-style key) or `setProperty('--name', \`url(` with a template literal value. */
const HAND_BUILT = /(['"`]--[\w-]+['"`]\s*:\s*`url\(|setProperty\(\s*['"`]--[\w-]+['"`]\s*,\s*`url\()/;

describe('R-ASSET-CSSVAR-01: a CSS custom property never gets a hand-built url()', () => {
  it('no source sets a custom property to a template-literal url()', () => {
    const hits: string[] = [];
    for (const f of sources(ROOT)) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        const rel = relative(ROOT, f).split('\\').join('/');
        if (!HAND_BUILT.test(line) || ALLOWED.some(([af, frag]) => af === rel && line.includes(frag))) return;
        hits.push(`${rel}:${i + 1}`);
      });
    }
    expect(hits).toEqual([]);
  });

  it('the pattern catches the two shapes the pack cards and Card.tsx used', () => {
    expect(HAND_BUILT.test("style={{ '--pkf-window': `url(\"${x}\")` }}")).toBe(true);
    expect(HAND_BUILT.test("el.style.setProperty('--m', `url(${x})`)")).toBe(true);
    expect(HAND_BUILT.test("style={{ '--pkf-window': holoMask() }}")).toBe(false);
  });
});
