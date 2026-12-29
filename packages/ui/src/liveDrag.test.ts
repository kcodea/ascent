// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { LIVE_DRAG } from './liveDrag';
import { holdSold, holdSpent } from './moveFx/moveFx';

/** R-DRAG-LIVE-01: what reads the held card reads the one in the hand, never a copy an effect left on screen. */
const root = dirname(fileURLToPath(import.meta.url));
const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(join(d, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [join(d, e.name)] : []);

afterEach(() => { document.body.innerHTML = ''; });

describe('the card in the hand', () => {
  it.each([['sold', () => holdSold()], ['cast', () => holdSpent({ x: 50, y: 50 })]] as const)('is the one held now, with a card %s a moment ago still turning to light', (_, hold) => {
    document.body.innerHTML = '<div class="dragcard" id="sold"><div class="card" data-uid="a"><img class="cardplate"></div></div>';
    const box = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = () => ({ left: 10, top: 10, width: 100, height: 140, right: 110, bottom: 150, x: 10, y: 10, toJSON: () => null });
    const copy = hold()!.still!.el;
    Element.prototype.getBoundingClientRect = box;
    copy.id = 'copy';
    document.body.innerHTML = '<div class="dragcard" id="held"><div class="card" data-uid="b"></div></div>';
    document.body.prepend(copy); // the copy was put up first
    expect(document.querySelector('.dragcard')!.id).toBe('copy');
    expect(document.querySelector(LIVE_DRAG)!.id).toBe('held');
    expect(document.querySelector(`${LIVE_DRAG} .card`)!.getAttribute('data-uid')).toBe('b');
  });
  it('is never looked up by its bare class, and every copy says it is one', () => {
    for (const f of files(root)) {
      const s = readFileSync(f, 'utf8');
      expect(s, f).not.toMatch(/(querySelector(<\w+>)?|unitFrameRead)\(\s*['"`]\.dragcard(?=[ '"`])/);
      expect((s.match(/className = 'dragcard /g) ?? []).length, f).toBe((s.match(/ctx\.setAttribute\('data-copy'/g) ?? []).length);
    }
  });
});
