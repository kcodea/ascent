import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { CONSEQUENCE_PRESENTERS } from '../choreographer/consequencePresenters';
import { FireBuf } from '../felFire/fireMesh';
import { bookEnd, bookPic, clapScale, drawBook } from './bookDraw';
import { BOOK_CLIPS, bookMix } from './bookMix';
import { BOOK, CLAP_AGAIN, clapAt, gainsOf, isFrontToBack, type Strength, strengthOf, strengthOfAll } from './bookTiming';
import { PageBuf } from './pageMesh';

/** R-FX-FRONT-TO-BACK-01: the book claps shut on the minion, in three strengths, whoever cast it. */
describe('which spell, and how strong', () => {
  it('is the real spell and the season\'s own copy', () => {
    for (const id of ['fronttoback', 's6_fronttoback']) { expect(CARD_INDEX[id]?.spell).toBe(true); expect(isFrontToBack(id)).toBe(true); }
    expect(isFrontToBack('growth')).toBe(false);
  });
  it('grows only OVER 100 and OVER 500 stats, Attack and Health together', () => {
    expect([0, 4, 100, 101, 500, 501, 9000].map(strengthOf)).toEqual([0, 0, 0, 1, 1, 2, 2]);
    expect(strengthOfAll([98, 102])).toBe(1);
  });
  it('gives each cast its own gain, or an even share when only the total is known', () => {
    expect(gainsOf([4, 8], 2)).toEqual([4, 8]);
    expect(gainsOf([12], 3)).toEqual([4, 4, 4]);
    expect(gainsOf([4], 1)).toEqual([4]);
  });
  it('claps again after the first, never before the great book has run', () => {
    expect(clapAt(0, 0)).toBe(350);
    expect(clapAt(2, 1)).toBe(BOOK[2].hit + CLAP_AGAIN);
  });
});

const pic = (s: Strength, n = 1): ReturnType<typeof bookPic> => { const b = bookPic(s); for (let k = 0; k < n; k++) { b.claps.push(clapAt(s, k)); b.power.push(s); } return b; };
const shot = (b: ReturnType<typeof bookPic>, t: number): { pages: PageBuf; over: FireBuf; under: FireBuf } => { const pages = new PageBuf(), over = new FireBuf(), under = new FireBuf(); drawBook(pages, over, under, t, b); return { pages, over, under }; };
describe('the picture', () => {
  it('draws the same frame from the same time, and nothing that is not a number', () => {
    for (const s of [0, 1, 2] as const) for (let t = 0; t <= 2600; t += 40) {
      const a = shot(pic(s, 3), t), b = shot(pic(s, 3), t);
      expect(a.pages.v.subarray(0, a.pages.n * 16).every(Number.isFinite) && a.over.v.subarray(0, a.over.n * 20).every(Number.isFinite)).toBe(true);
      expect(a.pages.n).toBe(b.pages.n);
      expect(a.pages.v).toEqual(b.pages.v);
    }
  });
  it('has no light behind the card before the clap, and a thicker book each time', () => {
    expect(shot(pic(0), 340).under.n).toBe(0);
    expect(shot(pic(0), 360).under.n).toBeGreaterThan(0);
    const at = (s: Strength): number => shot(pic(s), 110).pages.n;
    expect(at(0)).toBeLessThan(at(1)); expect(at(1)).toBeLessThan(at(2));
  });
  it('throws loose pages only from the thick book up, and never past the top corner of a neighbour', () => {
    expect(shot(pic(0), 700).pages.n).toBe(0);
    for (const s of [1, 2] as const) {
      const { pages } = shot(pic(s), BOOK[s].hit + 260);
      expect(pages.n).toBeGreaterThan(0);
      for (let i = 0; i < pages.n; i++) expect(pages.v[i * 16 + 1]!).toBeLessThan(0); // all above the card's middle
    }
  });
  it('stays open between two casts, and is gone at the end', () => {
    expect(shot(pic(0, 2), BOOK[0].hit + 150).pages.n).toBeGreaterThan(0);
    const end = shot(pic(2), bookEnd(pic(2)));
    expect(end.pages.n).toBe(0);
    expect(end.under.n).toBe(0);
  });
  it('leaves the card exactly as it was', () => {
    expect(Math.abs(clapScale(460, 2) - 1)).toBeLessThan(0.003);
  });
});

it('never shakes the table: the only card it moves is the one it lands on, and your own copies', () => {
  const src = readFileSync(new URL('./bookFx.ts', import.meta.url), 'utf8');
  expect(src).not.toMatch(/shake|\.zone|\.row\b/i);
});

describe('the sound', () => {
  it('lands on each clap, and only your own copies puff', () => {
    const one = bookMix(0, [350], null);
    expect(one.filter((c) => c[1] === 'cardlanding').map((c) => c[0])).toEqual([350]);
    expect(one.some((c) => c[1] === 'fx/heal-puff-e')).toBe(false);
    expect(bookMix(0, [350, 650], 1090).filter((c) => c[1] === 'cardlanding').map((c) => c[0])).toEqual([350, 650]);
    for (const s of [0, 1, 2] as const) for (const c of bookMix(s, [400], 840)) { expect(BOOK_CLIPS).toContain(c[1]); expect(c[0]).toBeGreaterThanOrEqual(0); }
  });
});

describe('End of Turn', () => {
  const event = (extra: object): Parameters<(typeof CONSEQUENCE_PRESENTERS)['statsChanged']>[0] => {
    return { consequence: { type: 'statsChanged', target: { zone: 'board', uid: 'a', side: 'player' }, attack: 4, health: 4, permanent: true, channel: 'ordinary', spellId: 's6_fronttoback', ...extra }, beat: { id: 'b', source: { kind: 'spell', id: 's6_fronttoback' } }, index: 0 } as never;
  };
  it('goes to the book whether a minion or a rune cast it', () => {
    for (const by of [{ castByUid: 'm' }, { castByRune: 'rune_recurrence' }]) {
      const spellOnTarget = vi.fn(() => true), statGain = vi.fn(), runeCastGain = vi.fn(), castFanOutGain = vi.fn();
      CONSEQUENCE_PRESENTERS.statsChanged({ ...event(by), ctx: { spellOnTarget, statGain, runeCastGain, castFanOutGain } } as never);
      expect(spellOnTarget).toHaveBeenCalledWith('s6_fronttoback', 'a', { attack: 4, health: 4 }, expect.anything());
      expect(statGain).not.toHaveBeenCalled(); expect(runeCastGain).not.toHaveBeenCalled(); expect(castFanOutGain).not.toHaveBeenCalled();
    }
  });
});
