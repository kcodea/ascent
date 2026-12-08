import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

interface NewsTile {
  date: string;
  tag: string;
  text: string;
  category: 'Balance' | 'Systems';
  pictureUrl: string | null;
}
const { cleanProgress, cleanNews } = createRequire(import.meta.url)('./launcherInput.cjs') as {
  cleanProgress: (done: unknown, total: unknown) => { done: number; total: number } | null;
  cleanNews: (raw: unknown, distDir: string, fs: { existsSync(p: string): boolean }) => NewsTile[];
};

const DIST = process.platform === 'win32' ? 'C:\\game\\dist' : '/game/dist';
const fs = { existsSync: (p: string) => /ok\.(webp|png|jpg|jpeg)$/.test(p) };
const good = { date: '2026-12-07', tag: 'Patch', text: 'Something changed.', category: 'Balance', picture: null };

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
      { date: '2026-12-07', tag: 'Patch', text: 'Something changed.', category: 'Balance', pictureUrl: null },
    ]);
  });

  it('stops at 3 valid entries, in input order', () => {
    expect(cleanNews(Array(50).fill(good), DIST, fs)).toHaveLength(3);
    const texts = ['a', 'b', 'c', 'd'].map((text) => ({ ...good, text }));
    expect(cleanNews(texts, DIST, fs).map((n) => n.text)).toEqual(['a', 'b', 'c']);
  });

  it('drops invalid entries without counting them toward the cap', () => {
    const raw = [null, 7, 'x', { ...good, text: '' }, { ...good, text: 5 }, { ...good, text: 'a' }, { ...good, date: '12/7' }, { ...good, text: 'b' }];
    expect(cleanNews(raw, DIST, fs).map((n) => n.text)).toEqual(['a', 'b']);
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
  });
});
