import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAUNCHER_ART } from './launcherArt';
import { aboutArt, distPath, launcherKindOf, launcherNews, launcherNotes, pickLauncherNews, pickLauncherNotes, releaseArt } from './launcherNews';
import { mergePatchNotes, PATCH_NOTES } from './patchNotes';
import { PATCH_NOTE_FILES, PATCH_NOTE_MODULES } from './patchNoteFiles';
import { patchNote, type PatchNoteFile, type PatchNoteLauncher } from './patchNoteFile';

const n = (date: string, text: string, category: 'Balance' | 'Systems' = 'Balance', launcher?: PatchNoteLauncher): PatchNoteFile =>
  patchNote({ date, category, text, ...(launcher ? { launcher } : {}) });
const noArt = () => undefined;
const BASE = 'app://ascent/index.html';

describe('launcherKindOf', () => {
  it('a Balance note is gameplay and a Systems note is off the launcher, unless the note says otherwise', () => {
    expect(launcherKindOf(n('2026-12-01', 'a'))).toBe('gameplay');
    expect(launcherKindOf(n('2026-12-01', 'a', 'Systems'))).toBeNull();
    expect(launcherKindOf(n('2026-12-01', 'a', 'Systems', { kind: 'gameplay' }))).toBe('gameplay');
    expect(launcherKindOf(n('2026-12-01', 'a', 'Systems', { kind: 'cosmetics' }))).toBe('cosmetics');
    expect(launcherKindOf(n('2026-12-01', 'a', 'Balance', { kind: 'none' }))).toBeNull();
  });
});

describe('distPath', () => {
  it('turns a bundled url into a path inside the shipped files', () => {
    expect(distPath('./assets/cindara-ab_12.webp', BASE)).toBe('assets/cindara-ab_12.webp');
    expect(distPath('/assets/x.webp', BASE)).toBe('assets/x.webp');
    expect(distPath('app://ascent/assets/x.webp', BASE)).toBe('assets/x.webp');
  });
  it('refuses anything outside the app', () => {
    for (const url of [undefined, '', 'https://evil.example/x.webp', 'app://other/x.webp', 'data:image/png;base64,AAAA', './a b.webp'])
      expect(distPath(url, BASE)).toBeNull();
  });
});

describe('pickLauncherNews', () => {
  it('gives the latest gameplay note, then the latest cosmetics note: one of each at most', () => {
    const out = pickLauncherNews([
      n('2026-12-01', 'old play'), n('2026-12-05', 'new play'), n('2026-12-06', 'interface', 'Systems'),
      n('2026-12-02', 'old skins', 'Systems', { kind: 'cosmetics' }), n('2026-12-04', 'new skins', 'Systems', { kind: 'cosmetics' }),
    ], noArt, BASE);
    expect(out.map((e) => [e.kind, e.tag, e.text, e.date])).toEqual([
      ['gameplay', 'Patch notes', 'new play', '2026-12-05'],
      ['cosmetics', 'Cosmetics', 'new skins', '2026-12-04'],
    ]);
  });
  it('a kind with no note has no entry; shop and interface notes are never shown', () => {
    expect(pickLauncherNews([], noArt, BASE)).toEqual([]);
    expect(pickLauncherNews([n('2026-12-06', 'interface', 'Systems')], noArt, BASE)).toEqual([]);
    expect(pickLauncherNews([n('2026-12-06', 'skins', 'Systems', { kind: 'cosmetics' })], noArt, BASE).map((e) => e.kind)).toEqual(['cosmetics']);
  });
  it('the picture is the art of what the note is about', () => {
    const art = (about?: { id: string }) => (about ? './assets/' + about.id + '.webp' : undefined);
    const [e] = pickLauncherNews([n('2026-12-05', 'a', 'Balance', { about: { type: 'hero', id: 'cindara' } })], art, BASE);
    expect(e.picture).toBe('assets/cindara.webp');
  });
  it('on the newest day the last note WITH a picture wins; with none, the last note', () => {
    const art = (about?: { id: string }) => (about ? './assets/' + about.id + '.webp' : undefined);
    const day = [n('2026-12-05', 'a', 'Balance', { about: { type: 'hero', id: 'x' } }), n('2026-12-05', 'b', 'Balance', { about: { type: 'card', id: 'y' } }), n('2026-12-05', 'c')];
    expect(pickLauncherNews(day, art, BASE)[0]).toMatchObject({ text: 'b', picture: 'assets/y.webp' });
    expect(pickLauncherNews(day, noArt, BASE)[0]).toMatchObject({ text: 'c', picture: null });
  });
  it('a note with no subject art falls back to its own picture, and an unsafe one is dropped', () => {
    const pic = (picture: string) => pickLauncherNews([n('2026-12-05', 'a', 'Systems', { kind: 'cosmetics', picture })], noArt, BASE)[0].picture;
    expect(pic('packs/chibi-pack.webp')).toBe('packs/chibi-pack.webp');
    for (const bad of ['../x.png', '/abs.png', 'has space.png']) expect(pic(bad)).toBeNull();
  });
});

describe('R-LAUNCHER-11: every release brings its own two pictures', () => {
  const art = (about?: { id: string }) => (about ? './assets/' + about.id + '.webp' : undefined);
  const play = n('2026-12-05', 'play', 'Balance', { about: { type: 'hero', id: 'cindara' } });
  const skins = n('2026-12-04', 'skins', 'Systems', { kind: 'cosmetics', picture: 'packs/chibi-pack.webp' });
  const frames = n('2026-12-09', 'new frames', 'Systems'); // an interface note: never on the launcher by itself

  it('a release picture wins over the art of the latest note, tile by tile', () => {
    const out = pickLauncherNews([play, skins], art, BASE, { gameplay: { picture: 'launcher/a-patch-notes.webp' } });
    expect(out.map((e) => [e.kind, e.text, e.picture])).toEqual([
      ['gameplay', 'play', 'launcher/a-patch-notes.webp'],
      ['cosmetics', 'skins', 'packs/chibi-pack.webp'],
    ]);
  });
  it('a tile reads from the note the release names, whatever that note\'s kind, with that note\'s date', () => {
    const out = pickLauncherNews([play, skins, frames], art, BASE, {
      gameplay: { picture: 'launcher/a-patch-notes.webp', note: frames },
      cosmetics: { picture: 'launcher/a-cosmetics.webp', note: skins },
    });
    expect(out).toEqual([
      { kind: 'gameplay', date: '2026-12-09', tag: 'Patch notes', text: 'new frames', category: 'Systems', picture: 'launcher/a-patch-notes.webp' },
      { kind: 'cosmetics', date: '2026-12-04', tag: 'Cosmetics', text: 'skins', category: 'Systems', picture: 'launcher/a-cosmetics.webp' },
    ]);
  });
  it('a named note fills a tile that has no note of its own kind', () => {
    expect(pickLauncherNews([frames], noArt, BASE, { gameplay: { picture: 'launcher/a.webp', note: frames } }).map((e) => e.text)).toEqual(['new frames']);
  });
  it('an unsafe release picture is dropped and the note keeps its own art', () => {
    for (const bad of ['../x.webp', '/abs.webp', 'has space.webp']) {
      expect(pickLauncherNews([play], art, BASE, { gameplay: { picture: bad } })[0].picture).toBe('assets/cindara.webp');
    }
  });
  it('releaseArt looks a named note up by its file name; a name with no file leaves the tile on the latest note', () => {
    const modules = { './patch-notes/2026-12-09-frames.ts': { default: frames } };
    expect(releaseArt({ gameplay: { picture: 'launcher/a.webp', note: '2026-12-09-frames' }, cosmetics: { picture: 'launcher/b.webp', note: 'gone' } }, modules)).toEqual({
      gameplay: { picture: 'launcher/a.webp', note: frames },
      cosmetics: { picture: 'launcher/b.webp' },
    });
    expect(releaseArt({}, modules)).toEqual({});
  });

  const PUBLIC = new URL('../../../apps/web/public/', import.meta.url);
  it('the shipped release names a picture for BOTH tiles, each a file the game ships, and a note that exists', () => {
    expect(Object.keys(LAUNCHER_ART).sort()).toEqual(['cosmetics', 'gameplay']);
    for (const tile of Object.values(LAUNCHER_ART)) {
      expect(tile.picture).toMatch(/^launcher\/\d{4}-\d{2}-\d{2}(-\d+)?-(patch-notes|cosmetics)\.webp$/);
      expect(existsSync(new URL(tile.picture, PUBLIC))).toBe(true);
      if (tile.note) expect(Object.keys(PATCH_NOTE_MODULES)).toContain('./patch-notes/' + tile.note + '.ts');
    }
  });
  it('the launcher folder holds this release\'s two pictures and nothing older', () => {
    const want = Object.values(LAUNCHER_ART).map((tile) => tile.picture.slice('launcher/'.length)).sort();
    expect(readdirSync(new URL('launcher/', PUBLIC)).sort()).toEqual(want);
  });
  it('the real tiles show the release pictures', () => {
    const out = launcherNews();
    expect(out.map((e) => [e.kind, e.picture])).toEqual([
      ['gameplay', LAUNCHER_ART.gameplay!.picture],
      ['cosmetics', LAUNCHER_ART.cosmetics!.picture],
    ]);
  });
});

describe('pickLauncherNotes', () => {
  it('groups every note by day, newest day first, a day in file order, with each note and its details', () => {
    const files = [
      n('2026-12-05', 'a'), n('2026-12-07', 'b', 'Systems'), n('2026-12-05', 'c', 'Systems', { kind: 'none' }),
      patchNote({ date: '2026-12-07', category: 'Balance', text: 'd', details: Array.from({ length: 12 }, (_, i) => 'd' + i) }),
    ];
    expect(pickLauncherNotes(files)).toEqual([
      { date: '2026-12-07', changes: [{ category: 'Systems', text: 'b', details: [] }, { category: 'Balance', text: 'd', details: ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'] }] },
      { date: '2026-12-05', changes: [{ category: 'Balance', text: 'a', details: [] }, { category: 'Systems', text: 'c', details: [] }] },
    ]);
  });
  it('keeps the 14 newest days', () => {
    const files = Array.from({ length: 20 }, (_, i) => n('2026-11-' + String(i + 1).padStart(2, '0'), 'x' + i));
    const out = pickLauncherNotes(files);
    expect(out).toHaveLength(14);
    expect([out[0].date, out[13].date]).toEqual(['2026-11-20', '2026-11-07']);
  });
  it('the real notes hold every note file of the 14 newest days', () => {
    const newest = [...new Set(PATCH_NOTE_FILES.map((f) => f.date))].sort().reverse().slice(0, 14);
    const out = launcherNotes();
    expect(out.map((d) => d.date)).toEqual(newest);
    expect(out.reduce((sum, d) => sum + d.changes.length, 0)).toBe(PATCH_NOTE_FILES.filter((f) => newest.includes(f.date)).length);
  });
});

describe('launcher field', () => {
  it('mergePatchNotes still drops the launcher field from PATCH_NOTES', () => {
    const merged = mergePatchNotes([], { './a.ts': { default: n('2026-12-01', 'a', 'Systems', { picture: 'art/x.webp' }) } });
    expect(merged[0].changes[0]).toEqual({ category: 'Systems', text: 'a' });
    expect(JSON.stringify(PATCH_NOTES)).not.toContain('"launcher"');
  });
  it('the real notes give a gameplay tile and a cosmetics tile, each dated', () => {
    const out = launcherNews();
    expect(out.map((e) => e.kind)).toEqual(['gameplay', 'cosmetics']);
    for (const e of out) expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('every note that names a subject names one the game has art for (R-LAUNCHER-07)', () => {
    const missing = PATCH_NOTE_FILES.filter((f) => f.launcher?.about && !aboutArt(f.launcher.about)).map((f) => f.launcher!.about);
    expect(missing).toEqual([]);
  });
  it('every note picture is a file the game ships', () => {
    const missing = PATCH_NOTE_FILES.map((f) => f.launcher?.picture).filter((pic): pic is string => !!pic)
      .filter((pic) => !existsSync(new URL('../../../apps/web/public/' + pic, import.meta.url)));
    expect(missing).toEqual([]);
  });
});

describe('boot path tripwire', () => {
  const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const staticImports = (s: string) => [...s.matchAll(/^import\s[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
  it('Boot.tsx has no static import of launcherNews or patchNotes', () => {
    const imps = staticImports(src('./Boot.tsx'));
    expect(imps.filter((i) => /launcherNews|patchNotes|patchNoteFiles/.test(i))).toEqual([]);
  });
  it('launcherNews.ts does not import the archive', () => {
    expect(staticImports(src('./launcherNews.ts'))).not.toContain('./patchNotes');
  });
});
