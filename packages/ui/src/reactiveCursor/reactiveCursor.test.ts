import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { CardDef, Tribe } from '@game/core';
import { TRIBES } from '@game/core';
import { CURSOR_STATES, TRIBES_WITH_CURSOR_ART, TRIBE_CURSOR_HOTSPOTS, absoluteCursorBase, applyTribeCursor, dominantTribe, tribeCursorPath } from './reactiveCursor';

// R-CURSOR-REACTIVE-01: the Reactive Cursor's tribe pick.
const def = (id: string, tribe: Tribe, extra: Partial<CardDef> = {}): CardDef => ({ id, name: id, tribe, ...extra }) as CardDef;
const CARDS: Record<string, CardDef> = {
  drake: def('drake', 'dragon'),
  wyrm: def('wyrm', 'dragon'),
  wolf: def('wolf', 'beast'),
  boar: def('boar', 'beast'),
  brewer: def('brewer', 'dwarf'),
  hybrid: def('hybrid', 'demon', { tribe2: 'mech' }),
  imp: def('imp', 'demon'),
  bolt: def('bolt', 'mech'),
  paragon: def('paragon', 'neutral', { universalTribe: true }),
  peasant: def('peasant', 'neutral'),
};
const b = (...ids: string[]) => ids.map((cardId) => ({ cardId }));
const pick = (board: Parameters<typeof dominantTribe>[0]) => dominantTribe(board, CARDS, TRIBES);

describe('dominantTribe (R-CURSOR-REACTIVE-01)', () => {
  it('picks the tribe with the most minions', () => {
    expect(pick(b('wolf', 'drake', 'wyrm', 'brewer'))).toBe('dragon');
  });
  it('a tie goes to the tied tribe whose minion is furthest left', () => {
    expect(pick(b('brewer', 'wolf', 'drake', 'boar', 'wyrm'))).toBe('beast');
    expect(pick(b('drake', 'wolf', 'boar', 'wyrm'))).toBe('dragon');
  });
  it('an empty or all-Neutral board picks nothing (the gauntlet)', () => {
    expect(pick([])).toBeNull();
    expect(pick(b('peasant', 'peasant'))).toBeNull();
  });
  it('a dual-tribe minion counts for both; its printed first tribe settles a tie it holds', () => {
    expect(pick(b('hybrid', 'bolt'))).toBe('mech');
    expect(pick(b('hybrid'))).toBe('demon');
    expect(pick(b('hybrid', 'imp', 'bolt'))).toBe('demon');
  });
  it('a spell-added tribe counts', () => {
    expect(pick([{ cardId: 'wolf', addedTribes: ['mech'] }, { cardId: 'bolt' }])).toBe('mech');
  });
  it('an All-types minion counts for every tribe but settles no tie itself', () => {
    expect(pick(b('paragon', 'wolf'))).toBe('beast');
    expect(pick(b('paragon', 'brewer', 'drake'))).toBe('dwarf');
    expect(pick(b('paragon'))).toBeNull();
    expect(pick([{ cardId: 'peasant', universalTribe: true }, { cardId: 'drake' }])).toBe('dragon');
  });
});

describe('one cursor source', () => {
  it('no CSS rule names a cursor url except the three :root custom properties in styles.css', () => {
    const src = fileURLToPath(new URL('../', import.meta.url));
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.css') ? [join(d, e.name)] : []);
    const raw: string[] = [];
    for (const f of walk(src)) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/cursor:\s*url\(/.test(line)) raw.push(`${f}:${i + 1}`);
      });
    }
    expect(raw, 'use var(--cursor-default | open | closed) so the Reactive Cursor reaches it').toEqual([]);
    const styles = readFileSync(join(src, 'styles.css'), 'utf8');
    for (const s of CURSOR_STATES) expect(styles).toMatch(new RegExp(`--cursor-${s}: url\\(`));
  });
});

describe('tribe cursor art', () => {
  const pub = fileURLToPath(new URL('../../../../apps/web/public/', import.meta.url));
  it('every non-Neutral tribe has art, and every listed tribe has its 1x and 2x files', () => {
    expect([...TRIBES_WITH_CURSOR_ART].sort()).toEqual(TRIBES.filter((t) => t !== 'neutral').sort());
    for (const t of TRIBES_WITH_CURSOR_ART) for (const scale of [1, 2] as const) {
      expect(existsSync(pub + tribeCursorPath(t, scale, '')), `${t} ${scale}x`).toBe(true);
    }
  });
  it('a hotspot sits inside its 1x image, and the 2x image is exactly twice its size', () => {
    // PNG width/height are the big-endian u32s at bytes 16 and 20 of the file.
    const size = (p: string) => { const b = readFileSync(p); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
    for (const t of TRIBES_WITH_CURSOR_ART) {
      const [w, h] = size(pub + tribeCursorPath(t, 1, ''));
      const [w2, h2] = size(pub + tribeCursorPath(t, 2, ''));
      expect([w2, h2], t).toEqual([w * 2, h * 2]);
      expect(w <= 64 && h <= 64, `${t} ${w}x${h} too big for a cursor`).toBe(true);
      const [x, y] = TRIBE_CURSOR_HOTSPOTS[t]!;
      expect(x >= 0 && y >= 0 && x < w && y < h, t).toBe(true);
    }
  });
  const fakeRoot = (set: Map<string, string>) =>
    ({ style: { setProperty: (k: string, v: string) => set.set(k, v), removeProperty: (k: string) => set.delete(k) } }) as unknown as HTMLElement;
  it('a tribe with art writes all three states with its image-set and hotspot', () => {
    const set = new Map<string, string>();
    applyTribeCursor('dragon', fakeRoot(set), './', 'app://ascent/index.html');
    const [x, y] = TRIBE_CURSOR_HOTSPOTS.dragon!;
    const want = `image-set(url('app://ascent/cursors/tribes/dragon.png') 1x, url('app://ascent/cursors/tribes/dragon@2x.png') 2x) ${x} ${y}`;
    expect(Object.fromEntries(set)).toEqual(Object.fromEntries(CURSOR_STATES.map((s) => [`--cursor-${s}`, want])));
  });
  // R-CURSOR-URL-01: a relative url() read through var() resolves against the stylesheet (assets/), so the shipped
  // build (base './') must write an absolute URL, resolved against the PAGE.
  it('the image URL is absolute, resolved against the page, for every base the builds use', () => {
    expect(absoluteCursorBase('./', 'app://ascent/index.html')).toBe('app://ascent/');
    expect(absoluteCursorBase('./', 'https://html.itch.zone/html/123/index.html')).toBe('https://html.itch.zone/html/123/');
    expect(absoluteCursorBase('/', 'http://localhost:5173/')).toBe('http://localhost:5173/');
    const set = new Map<string, string>();
    applyTribeCursor('beast', fakeRoot(set), './', 'https://html.itch.zone/html/123/index.html');
    for (const v of set.values()) {
      for (const [, url] of v.matchAll(/url\('([^']+)'\)/g)) expect(url, v).toMatch(/^https:\/\/html\.itch\.zone\/html\/123\/cursors\/tribes\//);
    }
  });
  it('no tribe (or Neutral) puts the gauntlet back (the custom properties are removed)', () => {
    const set = new Map<string, string>([['--cursor-open', 'stale']]);
    applyTribeCursor(null, fakeRoot(set), '/');
    expect(set.size).toBe(0);
    set.set('--cursor-open', 'stale');
    applyTribeCursor('neutral', fakeRoot(set), '/');
    expect(set.size).toBe(0);
  });
});
