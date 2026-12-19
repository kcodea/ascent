/**
 * The launcher picture script (`scripts/launcher-art.mjs`, R-LAUNCHER-11): the committed spec can be drawn, the wired
 * file is exactly what the script would write for it, and the pictures are the size the launcher's tiles need. Only
 * the pure surface is exercised; Chrome never runs under vitest.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SCALE, TILES, specProblems, tileHtml, wiredSource, type LauncherArtSpec } from '../../../scripts/launcher-art.mjs';

const at = (rel: string) => new URL('../../../' + rel, import.meta.url);
const SPEC = JSON.parse(readFileSync(at('scripts/launcher-art.json'), 'utf8')) as LauncherArtSpec;
const good: LauncherArtSpec = {
  label: '2026-12-09',
  patchNotes: { layout: 'image', image: 'a.png' },
  cosmetics: { layout: 'panels', panels: [{ art: 'b.webp' }], packs: ['c.webp'] },
};
const all = () => true;

describe('launcher-art spec', () => {
  it('the committed spec can be drawn', () => {
    expect(specProblems(SPEC)).toEqual([]);
  });
  it('accepts each layout, and a second set on the same day', () => {
    expect(specProblems(good, all)).toEqual([]);
    expect(specProblems({ ...good, label: '2026-12-09-2' }, all)).toEqual([]);
    expect(specProblems({ ...good, patchNotes: { layout: 'minions', minions: [{ art: 'm.webp', frame: 'silver-beast' }] } }, all)).toEqual([]);
  });
  it('names what is wrong: a bad label, a missing tile, a missing file, an unknown layout, a note that is not a file', () => {
    expect(specProblems({ ...good, label: 'v0.2.31' }, all).join(' ')).toMatch(/label/);
    expect(specProblems({ label: '2026-12-09', patchNotes: good.patchNotes }, all).join(' ')).toMatch(/"cosmetics" is missing/);
    expect(specProblems(good, () => false).join(' ')).toMatch(/image not found: a\.png/);
    expect(specProblems({ ...good, cosmetics: { layout: 'collage' } }, all).join(' ')).toMatch(/layout must be/);
    expect(specProblems({ ...good, cosmetics: { ...good.cosmetics, note: 'no-such-note' } }, (p) => !p.endsWith('no-such-note.ts')).join(' ')).toMatch(/no patch note named no-such-note/);
    expect(specProblems({ ...good, cosmetics: { layout: 'panels', panels: [] } }, all).join(' ')).toMatch(/1 to 5/);
    expect(specProblems({ ...good, patchNotes: { layout: 'minions', minions: [{ art: 'm.webp', frame: '../x' }] } }, all).join(' ')).toMatch(/no minion frame/);
  });
});

describe('launcher-art output', () => {
  it('the wired file is what the script writes for the committed spec (rerun `npm run launcher:art` after editing the spec)', () => {
    expect(readFileSync(at('packages/ui/src/launcherArt.ts'), 'utf8').split('\r\n').join('\n')).toBe(wiredSource(SPEC));
  });
  it('wires a picture per tile under the label, with the note when one is named', () => {
    const src = wiredSource({ ...good, patchNotes: { ...good.patchNotes, note: '2026-12-09-thin-minion-frames' } });
    expect(src).toContain("gameplay: { picture: 'launcher/2026-12-09-patch-notes.webp', note: '2026-12-09-thin-minion-frames' },");
    expect(src).toContain("cosmetics: { picture: 'launcher/2026-12-09-cosmetics.webp' },");
  });
  it('the tile sizes are the launcher stylesheet\'s: a 340px column, a 142px lead picture, a 90px small one', () => {
    const css = readFileSync(at('apps/desktop/launcher/launcher.css'), 'utf8');
    expect(css).toMatch(/\.col \{[^}]*width: 340px;/);
    expect(css).toMatch(/\.tile\.is-lead \.tile-pic \{ height: 142px; \}/);
    expect(css).toMatch(/\.tile-pic \{[^}]*height: 90px;/);
    expect(TILES.patchNotes).toMatchObject({ kind: 'gameplay', width: 338, height: 142 });
    expect(TILES.cosmetics).toMatchObject({ kind: 'cosmetics', width: 163, height: 90 });
  });
  it('the committed pictures are drawn at the tile size times the scale', async () => {
    const sharp = createRequire(import.meta.url)('sharp') as (f: string) => { metadata(): Promise<{ width?: number; height?: number; format?: string }> };
    for (const tile of Object.values(TILES)) {
      const file = at(`apps/web/public/launcher/${SPEC.label}-${tile.file}.webp`);
      expect(existsSync(file)).toBe(true);
      const m = await sharp(fileURLToPath(file)).metadata();
      expect([m.format, m.width, m.height]).toEqual(['webp', tile.width * SCALE, tile.height * SCALE]);
    }
  });
  it('a page draws the tile at its own size and never pulls anything from the network', () => {
    const html = tileHtml({ layout: 'panels', panels: [{ art: 'packages/ui/src/art/heroes/cindara.webp' }, { art: 'packages/ui/src/art/heroes/rossler.webp' }] }, { width: 163, height: 90 });
    expect(html).toContain('width:163px; height:90px');
    expect(html).not.toMatch(/https?:\/\//);
    expect(html.match(/file:\/\/\//g)?.length).toBe(2);
  });
});
