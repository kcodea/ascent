// @vitest-environment jsdom
/**
 * The SHARED rank presentation the other surfaces mount — the Title's Play card plate, the Career card, the
 * Rankings rows — pinned once here: the crest is the in-run hero frame with a division plate, the bar prints
 * the one helper's label / points (no gate line: the MMR ladder has none), and the Rankings ordering is division-then-points with legacy
 * (rank-less) rows kept behind, untouched. The crest's ring is the hero-select ceremony's heroportrait.png,
 * painted by CSS — so the DOM carries the disc and the plate only.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { mount, type Mounted } from '../renderedText.mount';

// `Rankings` pulls the store (→ pixi), which probes a 2D canvas at import; jsdom has none (see Career.test).
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

import { RankBar, RankCrest } from './RankBar';
import { sortRankAware } from '../Rankings';
import type { PlayerRow } from '../remoteBoards';

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });

describe('RankCrest', () => {
  it('is the medal disc seated in the game\'s portrait ring (.portring > .hero > .f > img.heroimg), with no division pill (owner 2026-11-20)', () => {
    ui = mount(<RankCrest divisionIndex={9} size="big" />);
    const crest = ui.container.querySelector('.rankcrest')!;
    expect(crest.className).toContain('portring');
    expect(crest.className).toContain('rankcrest-big');
    expect(crest.className).toContain('rankcrest-gold');
    expect(crest.querySelector('.hero > .f > img.heroimg')).not.toBeNull();
    expect(crest.querySelector('.rankcrest-plate')).toBeNull();
    expect(crest.getAttribute('aria-hidden')).toBe('true');
  });
  it('one art file per medal, and no division digits on the crest (owner 2026-11-20 retired the 2026-09-22 plates)', () => {
    ui = mount(<><RankCrest divisionIndex={0} /><RankCrest divisionIndex={1} /><RankCrest divisionIndex={2} /><RankCrest divisionIndex={23} /></>);
    expect(ui.container.querySelectorAll('.rankcrest-plate')).toHaveLength(0);
    const srcs = [...ui.container.querySelectorAll<HTMLImageElement>('img.heroimg')].map((i) => i.getAttribute('src') ?? '');
    expect(srcs[0]).toMatch(/bronze/);
    expect(srcs[3]).toMatch(/ascendant/);
  });
});

describe('RankBar', () => {
  it('prints the label, the points and a scaleX fill; no gate line on any standing (the MMR ladder has no gates)', () => {
    ui = mount(<RankBar position={{ divisionIndex: 9, points: 150 }} size="mini" />);
    const bar = ui.container.querySelector('.rankbar')!;
    expect(bar.className).toContain('rankbar-mini');
    expect(bar.className).toContain('rankbar-gold');
    expect(bar.querySelector('.rankbar-label')?.textContent).toBe('Gold II');
    expect(bar.querySelector('.rankbar-points')?.textContent).toBe('150 / 250');
    expect((bar.querySelector('.rankbar-fill') as HTMLElement).style.transform).toBe('scaleX(0.6)');
    expect(bar.querySelector('.rankbar-gate')).toBeNull();
    expect(bar.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')).toBe('60');

    // The last MMR below the line: one more point is the next division, so nothing glows or prints.
    ui.render(<RankBar position={{ divisionIndex: 11, points: 249 }} size="big" caption="2999 MMR" />);
    const top = ui.container.querySelector('.rankbar')!;
    expect(top.className).not.toContain('on-gate');
    expect(top.querySelector('.rankbar-gate')).toBeNull();
    expect(top.querySelector('.rankbar-label')?.textContent).toBe('Gold IV');
    expect(top.querySelector('.rankbar-caption')?.textContent).toBe('2999 MMR');

    // Even a stale stored demotion flag prints nothing.
    ui.render(<RankBar position={{ divisionIndex: 8, points: 0 }} size="mini" demotionReady />);
    expect(ui.container.querySelector('.rankbar-gate')).toBeNull();
  });
  it('the stack layout (Career card) reads crest → bar → points → NAME → caption', () => {
    ui = mount(<RankBar position={{ divisionIndex: 9, points: 150 }} size="big" layout="stack" caption="2400 MMR" />);
    const bar = ui.container.querySelector('.rankbar')!;
    expect(bar.className).toContain('rankbar-stack');
    const order = ['.rankcrest', '.rankbar-track', '.rankbar-points', '.rankbar-label', '.rankbar-caption'].map((sel) => bar.querySelector(sel)!);
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & 4, `${i}`).toBe(4);
    expect(bar.querySelector('.rankbar-label')?.textContent).toBe('Gold II');
  });
  it('Ascendant IV reads an uncapped MMR counter over a full bar', () => {
    ui = mount(<RankBar position={{ divisionIndex: 23, points: 430 }} />);
    expect(ui.container.querySelector('.rankbar-label')?.textContent).toBe('Ascendant IV');
    expect(ui.container.querySelector('.rankbar-points')?.textContent).toBe('430 MMR');
    expect((ui.container.querySelector('.rankbar-fill') as HTMLElement).style.transform).toBe('scaleX(1)');
    expect(ui.container.querySelector('.rankbar-gate')).toBeNull();
  });
});

describe('Rankings ordering', () => {
  const row = (author: string, rating: number, rank?: { divisionIndex: number; points: number }): PlayerRow =>
    ({ userId: author, author, rating, gamesPlayed: 5, ...(rank ? { rank } : {}) } as PlayerRow);
  it('leaves a rank-less (legacy) list untouched', () => {
    const rows = [row('a', 900), row('b', 800)];
    expect(sortRankAware(rows)).toBe(rows);
  });
  it('sorts by division, then points, ranked rows ahead of legacy rows in their server order', () => {
    const rows = [
      row('legacy-hi', 5000),
      row('gold2-249', 2499, { divisionIndex: 9, points: 249 }),
      row('gold3-0', 2500, { divisionIndex: 10, points: 0 }),
      row('legacy-lo', 100),
      row('gold3-40', 2540, { divisionIndex: 10, points: 40 }),
    ];
    expect(sortRankAware(rows).map((r) => r.author)).toEqual(['gold3-40', 'gold3-0', 'gold2-249', 'legacy-hi', 'legacy-lo']);
  });
});
