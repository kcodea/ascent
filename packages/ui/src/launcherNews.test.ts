import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { launcherNews, pickLauncherNews } from './launcherNews';
import { mergePatchNotes, PATCH_NOTES } from './patchNotes';
import { patchNote, type PatchNoteFile } from './patchNoteFile';

const n = (date: string, text: string, picture?: string | 'none'): PatchNoteFile =>
  patchNote({ date, category: 'Systems', text, ...(picture === undefined ? {} : { launcher: picture === 'none' ? {} : { picture } }) });
const texts = (xs: { text: string }[]) => xs.map((x) => x.text);

describe('pickLauncherNews', () => {
  it('marked notes come first, newest first', () => {
    const out = pickLauncherNews([n('2026-12-01', 'old', 'none'), n('2026-12-05', 'new', 'none'), n('2026-12-06', 'plain')]);
    expect(texts(out).slice(0, 2)).toEqual(['new', 'old']);
  });
  it('fills the rest with the first note (file order) of each most recent date not already shown', () => {
    const out = pickLauncherNews([n('2026-12-07', 'a'), n('2026-12-07', 'b', 'none'), n('2026-12-06', 'c'), n('2026-12-06', 'd'), n('2026-12-05', 'e')]);
    expect(texts(out)).toEqual(['b', 'c', 'e']);
  });
  it('a date already represented by a marked note is skipped when filling', () => {
    const out = pickLauncherNews([n('2026-12-07', 'a'), n('2026-12-06', 'b', 'none'), n('2026-12-06', 'c'), n('2026-12-05', 'd')]);
    expect(texts(out)).toEqual(['b', 'a', 'd']);
  });
  it('returns at most 3, and fewer when there are fewer dates', () => {
    const many = ['01', '02', '03', '04', '05'].map((d) => n(`2026-12-${d}`, d));
    expect(pickLauncherNews(many)).toHaveLength(3);
    expect(pickLauncherNews([n('2026-12-01', 'a'), n('2026-12-01', 'b')])).toHaveLength(1);
    expect(pickLauncherNews([])).toEqual([]);
  });
  it('tag is "Patch notes"; picture is the mark\'s picture or null', () => {
    const out = pickLauncherNews([n('2026-12-02', 'a', 'art/board/x.webp'), n('2026-12-01', 'b')]);
    expect(out.map((e) => e.tag)).toEqual(['Patch notes', 'Patch notes']);
    expect(out.map((e) => e.picture)).toEqual(['art/board/x.webp', null]);
    expect(out[0]).toMatchObject({ date: '2026-12-02', category: 'Systems', text: 'a' });
  });
  it('more than three marked notes: the three newest', () => {
    const out = pickLauncherNews(['01', '02', '03', '04'].map((d) => n(`2026-12-${d}`, d, 'none')));
    expect(texts(out)).toEqual(['04', '03', '02']);
  });
  it('drops a picture the app would refuse', () => {
    const out = pickLauncherNews([n('2026-12-02', 'a', '../x.png'), n('2026-12-01', 'b', '/abs.png'), n('2026-11-30', 'c', 'has space.png')]);
    expect(out.map((e) => e.picture)).toEqual([null, null, null]);
  });
});

describe('launcher field', () => {
  it('mergePatchNotes still drops the launcher field from PATCH_NOTES', () => {
    const merged = mergePatchNotes([], { './a.ts': { default: n('2026-12-01', 'a', 'art/x.webp') } });
    expect(merged[0].changes[0]).toEqual({ category: 'Systems', text: 'a' });
    expect(JSON.stringify(PATCH_NOTES)).not.toContain('"launcher"');
  });
  it('the real notes produce 1 to 3 entries, each with a YYYY-MM-DD date', () => {
    const out = launcherNews();
    expect(out.length).toBeGreaterThanOrEqual(1);
    expect(out.length).toBeLessThanOrEqual(3);
    for (const e of out) expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(texts(out)).toContain('The desktop app now opens in a launcher. It shows loading and updates, and you press Enter Ascent when you are ready.');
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
