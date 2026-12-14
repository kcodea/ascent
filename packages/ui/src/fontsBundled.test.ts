/**
 * THE FONTS SHIP WITH THE GAME (owner 2026-12-14: "Fix them"; R-FONTS-BUNDLED-01). No shipped page may link Google
 * Fonts: that sends every player's IP address to Google just to draw text, and breaks the fonts offline. Pins: the
 * game and the site link their local stylesheet, neither names Google, the stylesheet names no remote address, and
 * every file it points at is in the repo with the family the old request asked for.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../../..');
const TARGETS = [
  { page: 'apps/web/index.html', dir: 'apps/web/public/fonts', families: ['Outfit', 'Nunito Sans', 'Sora', 'Plus Jakarta Sans', 'Cinzel Decorative', 'Cinzel', 'Fraunces'] },
  { page: 'apps/site/index.html', dir: 'apps/site/public/fonts', families: ['Outfit', 'Nunito Sans'] },
];

describe('the fonts are bundled', () => {
  for (const t of TARGETS) {
    it(`${t.page} links its own fonts and never Google`, () => {
      const page = readFileSync(join(root, t.page), 'utf8');
      expect(page).toContain('href="./fonts/fonts.css"');
      expect(page).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
      const css = readFileSync(join(root, t.dir, 'fonts.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(css).not.toMatch(/https?:\/\//);
      const files = [...css.matchAll(/url\(\.\/([^)]+\.woff2)\)/g)].map((m) => m[1]!);
      expect(files.length).toBeGreaterThan(0);
      for (const f of files) expect(existsSync(join(root, t.dir, f)), f).toBe(true);
      for (const fam of t.families) expect(css, fam).toContain(`font-family: '${fam}'`);
      expect(css).toContain('font-display: swap');
    });
  }

  it('the wordmark tuner asks Google for a font only in DEV', () => {
    const src = readFileSync(join(root, 'packages/ui/src/titleConfig.ts'), 'utf8');
    const at = src.indexOf('fonts.googleapis.com');
    expect(at).toBeGreaterThan(0);
    expect(src.slice(src.lastIndexOf('function ensureFontLoaded', at), at)).toContain('if (!import.meta.env.DEV) return;');
  });
});
