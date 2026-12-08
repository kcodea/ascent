import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

interface NewsTile {
  kind: 'gameplay' | 'cosmetics';
  date: string;
  tag: string;
  text: string;
  category: 'Balance' | 'Systems';
  pictureUrl: string | null;
}
interface NoteDay { date: string; changes: { category: string; text: string; details: string[] }[] }
const { cleanProgress, cleanNews, cleanNotes, cleanFriends } = createRequire(import.meta.url)('./launcherInput.cjs') as {
  cleanProgress: (done: unknown, total: unknown) => { done: number; total: number } | null;
  cleanNews: (raw: unknown, distDir: string, fs: { existsSync(p: string): boolean }) => NewsTile[];
  cleanNotes: (raw: unknown) => NoteDay[];
  cleanFriends: (raw: unknown, distDir: string, fs: { existsSync(p: string): boolean }) => unknown;
};

const DIST = process.platform === 'win32' ? 'C:\\game\\dist' : '/game/dist';
const fs = { existsSync: (p: string) => /ok\.(webp|png|jpg|jpeg)$/.test(p) };
const good = { kind: 'gameplay', date: '2026-12-07', tag: 'Patch', text: 'Something changed.', category: 'Balance', picture: null };

describe('cleanProgress', () => {
  it('passes sane numbers, clamping done to total and flooring', () => {
    expect(cleanProgress(30, 120)).toEqual({ done: 30, total: 120 });
    expect(cleanProgress(500, 120)).toEqual({ done: 120, total: 120 });
    expect(cleanProgress(3.7, 10)).toEqual({ done: 3, total: 10 });
  });

  it('rejects garbage', () => {
    const bads: [unknown, unknown][] = [[NaN, 1], [-1, 5], ['3', 5], [1, Infinity], [1, 1e9], [1, 100001], [1, -2], [undefined, 3]];
    for (const [d, t] of bads) expect(cleanProgress(d, t)).toBeNull();
  });

  it('accepts the cap exactly', () => {
    expect(cleanProgress(1, 100000)).toEqual({ done: 1, total: 100000 });
  });
});

describe('cleanNews', () => {
  it('returns an empty list for non-arrays', () => {
    for (const raw of ['nope', null, undefined, 5, {}]) expect(cleanNews(raw, DIST, fs)).toEqual([]);
  });

  it('keeps a good entry with no picture', () => {
    expect(cleanNews([good], DIST, fs)).toEqual([
      { kind: 'gameplay', date: '2026-12-07', tag: 'Patch', text: 'Something changed.', category: 'Balance', pictureUrl: null },
    ]);
  });

  it('keeps one entry per kind (the first valid one), gameplay before cosmetics', () => {
    expect(cleanNews(Array(50).fill(good), DIST, fs)).toHaveLength(1);
    const raw = [{ ...good, kind: 'cosmetics', text: 'skins' }, { ...good, text: 'a' }, { ...good, text: 'b' }, { ...good, kind: 'cosmetics', text: 'more' }];
    expect(cleanNews(raw, DIST, fs).map((n) => [n.kind, n.text])).toEqual([['gameplay', 'a'], ['cosmetics', 'skins']]);
  });

  it('drops invalid entries, and an entry of no known kind', () => {
    const raw = [null, 7, 'x', { ...good, text: '' }, { ...good, text: 5 }, { ...good, kind: 'shop', text: 'z' }, { ...good, kind: undefined, text: 'y' }, { ...good, date: '12/7' }, { ...good, text: 'a' }];
    expect(cleanNews(raw, DIST, fs).map((n) => n.text)).toEqual(['a']);
  });

  it('cuts text to 240 and tag to 40 characters', () => {
    const [n] = cleanNews([{ ...good, text: 'x'.repeat(10000), tag: 'y'.repeat(500) }], DIST, fs);
    expect(n.text).toHaveLength(240);
    expect(n.tag).toHaveLength(40);
  });

  it('drops entries with a bad date, category or tag type', () => {
    expect(cleanNews([{ ...good, date: '12/7' }], DIST, fs)).toEqual([]);
    expect(cleanNews([{ ...good, date: '2026-12-07x' }], DIST, fs)).toEqual([]);
    expect(cleanNews([{ ...good, category: 'Hax' }], DIST, fs)).toEqual([]);
    expect(cleanNews([{ ...good, tag: 4 }], DIST, fs)).toEqual([]);
  });

  it('nulls every unsafe picture but keeps the entry', () => {
    const pictures: unknown[] = [
      '../../secret.png', '/abs/x.png', 'C:\\x.png', 'https://x/y.png', 'app://ascent/x.png',
      'art/x.exe', 'art/missing.webp', 'art\\..\\x.png', 42,
    ];
    for (const p of pictures) {
      const out = cleanNews([{ ...good, picture: p }], DIST, fs);
      expect(out).toHaveLength(1);
      expect(out[0].pictureUrl).toBeNull();
    }
  });

  it('rejects characters that could change the app:// url, even when the file exists', () => {
    const always = { existsSync: () => true };
    const pictures = [
      'art/a#b.png', 'art/a b.png', 'art/a%2e.png', 'art/a?x.png', 'art/a\0b.png',
      '//server/share/x.png', 'art/x.png.',
    ];
    for (const p of pictures) {
      const out = cleanNews([{ ...good, picture: p }], DIST, always);
      expect(out).toHaveLength(1);
      expect(out[0].pictureUrl).toBeNull();
    }
  });

  it('accepts a root-level file whose name starts with two dots', () => {
    const always = { existsSync: () => true };
    expect(cleanNews([{ ...good, picture: '..odd.png' }], DIST, always)[0].pictureUrl).toBe('app://ascent/..odd.png');
  });

  it('turns a safe, existing picture into an app:// url', () => {
    expect(cleanNews([{ ...good, picture: 'art/ok.webp' }], DIST, fs)[0].pictureUrl).toBe('app://ascent/art/ok.webp');
    expect(cleanNews([{ ...good, picture: 'art/ok.PNG' }], DIST, { existsSync: () => true })[0].pictureUrl).toBe('app://ascent/art/ok.PNG');
    // Bundled art carries a hash in its name, which can hold an underscore.
    expect(cleanNews([{ ...good, picture: 'assets/cindara-B_x1-ok.webp' }], DIST, fs)[0].pictureUrl).toBe('app://ascent/assets/cindara-B_x1-ok.webp');
  });
});

describe('cleanNotes', () => {
  const change = { category: 'Balance', text: 'Something changed.', details: ['One.'] };
  const day = { date: '2026-12-07', changes: [change] };

  it('passes good days in the order sent', () => {
    expect(cleanNotes([day, { ...day, date: '2026-12-05' }])).toEqual([day, { ...day, date: '2026-12-05' }]);
    for (const raw of ['nope', null, undefined, 5, {}]) expect(cleanNotes(raw)).toEqual([]);
  });

  it('drops a bad day, a bad change, and a day left with no changes', () => {
    const raw = [null, 4, { ...day, date: '12/7' }, { date: '2026-12-06', changes: 'x' },
      { date: '2026-12-05', changes: [null, { ...change, text: '' }, { ...change, text: 5 }, { ...change, category: 'Hax' }, { ...change, text: 'kept' }] }];
    expect(cleanNotes(raw)).toEqual([{ date: '2026-12-05', changes: [{ ...change, text: 'kept' }] }]);
  });

  it('caps days at 14, changes at 40 a day, details at 8, and cuts long text to 400', () => {
    const many = Array.from({ length: 30 }, () => ({ date: '2026-12-07', changes: Array(90).fill(change) }));
    const out = cleanNotes(many);
    expect([out.length, out[0].changes.length]).toEqual([14, 40]);
    const [one] = cleanNotes([{ ...day, changes: [{ ...change, text: 'x'.repeat(900), details: [3, '', null, ...Array(12).fill('y'.repeat(900))] }] }]);
    expect([one.changes[0].text.length, one.changes[0].details.length, one.changes[0].details[0].length]).toEqual([400, 8, 400]);
    expect(cleanNotes([{ ...day, changes: [{ ...change, details: 'nope' }] }])[0].changes[0].details).toEqual([]);
  });
});

describe('cleanFriends', () => {
  const clean = (raw: unknown) => cleanFriends(raw, DIST, fs);
  const row = { name: 'Ann', doing: 'In a game: Ranked', status: 'in_game', picture: 'assets/ann-ok.webp' };

  it('passes the two shapes it knows', () => {
    expect(clean({ state: 'signedOut', extra: 1 })).toEqual({ state: 'signedOut' });
    expect(clean({ state: 'ok', friends: 12, online: 5, playing: 2 })).toEqual({ state: 'ok', friends: 12, online: 5, playing: 2, top: [] });
  });

  it('never shows more online than friends, or more playing than online', () => {
    expect(clean({ state: 'ok', friends: 3, online: 9, playing: 9 })).toMatchObject({ friends: 3, online: 3, playing: 3 });
    expect(clean({ state: 'ok', friends: 3.9, online: 1, playing: 4 })).toMatchObject({ friends: 3, online: 1, playing: 1 });
    expect(clean({ state: 'ok', friends: 1e9, online: -4, playing: 0 })).toMatchObject({ friends: 9999, online: 0, playing: 0 });
  });

  it('keeps two named friends at most (never more than there are friends), with a safe picture or none', () => {
    const top = [row, { ...row, name: 'Bo', status: 'offline', picture: '../../secret.png' }, { ...row, name: 'Cy' }];
    expect(clean({ state: 'ok', friends: 9, online: 5, playing: 2, top })).toMatchObject({
      top: [
        { name: 'Ann', doing: 'In a game: Ranked', status: 'in_game', pictureUrl: 'app://ascent/assets/ann-ok.webp' },
        { name: 'Bo', doing: 'In a game: Ranked', status: 'offline', pictureUrl: null },
      ],
    });
    expect(clean({ state: 'ok', friends: 1, online: 1, playing: 1, top })).toMatchObject({ top: [{ name: 'Ann' }] });
  });

  it('drops a named friend that is not well formed, and cuts long text', () => {
    const top = [null, 4, { ...row, name: '' }, { ...row, name: 7 }, { ...row, doing: 3 }, { ...row, status: 'hax' }, { ...row, name: 'n'.repeat(500), doing: 'd'.repeat(500) }];
    const out = clean({ state: 'ok', friends: 9, online: 5, playing: 2, top }) as { top: { name: string; doing: string }[] };
    expect(out.top).toHaveLength(1);
    expect([out.top[0].name.length, out.top[0].doing.length]).toEqual([32, 60]);
    expect(clean({ state: 'ok', friends: 9, online: 5, playing: 2, top: 'nope' })).toMatchObject({ top: [] });
  });

  it('rejects garbage', () => {
    for (const raw of [null, undefined, 5, 'ok', [], { state: 'hax' }, { state: 'ok' }, { state: 'ok', friends: '3', online: 1, playing: 0 }, { state: 'ok', friends: NaN, online: 1, playing: 0 }])
      expect(clean(raw)).toBeNull();
  });
});
