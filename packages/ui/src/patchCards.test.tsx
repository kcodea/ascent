// @vitest-environment jsdom
/** R-PATCHNOTES-CARDS-01: the rows, the green and red, the bold words, the old and new card, the filters, and the data files. */
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { mount, type Mounted } from './renderedText.mount';
import { PATCH_NOTES } from './patchNotes';
import { PATCH_CARDS, before, detailsLeft, inFilter, textChange, valueChanges, type PatchCardChange } from './patchCards';
import { markChanged } from './patchTextDiff';
import { PatchCardRows } from './PatchCardRows';
import { patchEntries } from './partyHome/pages/PhPatchNotes';

const rodrick: PatchCardChange = { now: { k: 'minion', id: 's6_u3_rodrick', n: 'Keeper Rodrick', t: 'undead', tier: 4, a: 7, h: 3, kw: ['R'], x: '**Echo:** summon a different friend.' }, was: { tier: 5, a: 4, h: 7, x: '**Echo:** summon a friend.' } };
let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });

describe('patch note cards', () => {
  it('a lower Tier or cost and a higher stat are buffs', () => {
    expect(valueChanges(rodrick).map((v) => `${v.label} ${v.from}>${v.to} ${v.turn}`)).toEqual(['Tier 5>4 up', 'Attack 4>7 up', 'Health 7>3 down']);
    expect(before(rodrick)).toMatchObject({ a: 4, h: 7, tier: 5 });
    expect(valueChanges({ now: { k: 'rune', id: 'r', n: 'R', cost: 8, x: '' }, was: { cost: 3 } })[0]?.turn).toBe('down');
  });
  it('bolds only the words that differ, and leaves tags alone', () => {
    expect(markChanged('Give a <b>different</b> minion +2/+2.', 'Give a minion +1/+1.')).toBe('Give a <b><strong class="pnnew">different</strong></b> minion <strong class="pnnew">+2/+2.</strong>');
    expect(markChanged('Quest, gain', 'Quest gain')).toBe('Quest, gain');
    expect(markChanged('All new words', 'Something else')).toBe('<strong class="pnnew">All new words</strong>');
  });
  it('shows the Gilded text when only that changed', () => {
    expect(textChange({ now: { k: 'minion', id: 'x', n: 'X', x: 'a', g: 'c' }, was: { g: 'b' } })).toEqual({ from: 'b', to: 'c', gilded: true });
  });
  it('a row opens the old and new card, and closes them', () => {
    ui = mount(<PatchCardRows cards={[rodrick]} detailed />);
    const row = ui.container.querySelector('.pncard')!;
    expect([...row.querySelectorAll('[data-turn]')].map((b) => `${b.textContent} ${(b as HTMLElement).dataset.turn}`)).toEqual(['4 up', '7 up', '3 down']);
    expect(row.querySelector('.new .pnnew')?.textContent).toBe('different');
    expect(document.querySelector('.pnpair')).toBeNull();
    act(() => { row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect([...document.querySelectorAll('.pnpair-tag')].map((t) => t.textContent)).toEqual(['Old', 'New']);
    const [old, now] = document.querySelectorAll('.pnpair-card');
    expect(old!.querySelector('.pnnew')).toBeNull();
    expect(now!.querySelector('.pnnew')?.textContent).toBe('different');
    act(() => { row.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
    expect(document.querySelector('.pnpair')).toBeNull();
  });
  it('drops a detail that opens with a card in the rows', () => {
    expect(detailsLeft({ details: ['Keeper Rodrick is 7/3.', 'Runs keep it.'], cards: [rodrick] })).toEqual(['Runs keep it.']);
  });
  it('filters by what changed, and by the headline when there is no data', () => {
    expect(inFilter('units', { text: '', cards: [rodrick] })).toBe(true);
    expect(inFilter('runes', { text: 'A rune', cards: [rodrick] })).toBe(false);
    expect(inFilter('runes', { text: 'Rune of Might now works.' })).toBe(true);
    const all = patchEntries('Balance', ''), units = patchEntries('Balance', '', undefined, 'units');
    expect(units.length).toBeGreaterThan(0);
    expect(units.length).toBeLessThan(all.length);
  });
  it('search finds a card the note only lists', () => {
    expect(patchEntries('Balance', 'gulaag').length).toBeGreaterThan(0);
  });
  it('every data file belongs to a note, reached the notes, and says something changed', () => {
    const shown = new Set(PATCH_NOTES.flatMap((n) => n.changes.flatMap((c) => c.cards ?? [])));
    expect(Object.keys(PATCH_CARDS).length).toBeGreaterThan(10);
    for (const [slug, cards] of Object.entries(PATCH_CARDS)) {
      for (const c of cards) {
        expect(shown.has(c), `${slug} ${c.now.n}`).toBe(true);
        expect(!c.was || valueChanges(c).length > 0 || !!textChange(c) || 'kw' in c.was || 'power' in c.was || 'g' in c.was, `${slug} ${c.now.n}`).toBe(true);
      }
    }
  });
});

/** R-PATCHNOTES-CARDS-02: the preview is in front of the "Updated to vX" window, and starts beside it. */
describe('the preview over the update window', () => {
  const css = (f: string): string => readFileSync(resolve(process.cwd(), 'packages/ui/src', f), 'utf8');
  const layer = (f: string, sel: string): number => Number(new RegExp(`^\\${sel} \\{[^}]*z-index: (\\d+)`, 'm').exec(css(f))?.[1]);
  it('sits on a higher layer than the window and its dimmer, in the same host', () => {
    expect(layer('updatedPanel.css', '.updpanel-scrim')).toBeGreaterThan(0);
    expect(layer('patchCards.css', '.pnpair')).toBeGreaterThan(layer('updatedPanel.css', '.updpanel-scrim'));
  });
  it('starts right of the window when there is room, and stays put on the Patch Notes page', () => {
    const rect = Element.prototype.getBoundingClientRect;
    const vw = window.innerWidth;
    // The window ends at 85% of the screen, past where the preview would start on its own.
    Element.prototype.getBoundingClientRect = function (this: Element) {
      return this.classList.contains('updpanel') ? new DOMRect(0, 0, Math.round(vw * 0.85), 500) : new DOMRect(0, 0, 10, 10);
    };
    const leftIn = (cls: string): number => {
      ui = mount(<div className={cls}><PatchCardRows cards={[rodrick]} detailed={false} /></div>);
      const row = document.querySelector('.pncard.can')!;
      act(() => { row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
      const left = parseFloat(document.querySelector<HTMLElement>('.pnpair')!.style.left);
      ui.unmount(); ui = null;
      return left;
    };
    try {
      expect(leftIn('updpanel')).toBe(Math.round(vw * 0.85) + 16);
      expect(leftIn('page')).toBeLessThan(Math.round(vw * 0.85));
    } finally { Element.prototype.getBoundingClientRect = rect; }
  });
});
