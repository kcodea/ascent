// @vitest-environment jsdom
/**
 * The Compendium's RULES panel (spec docs/superpowers/specs/2026-09-28-rules-wiki-design.md): the Rules toggle
 * swaps the book body for the wiki, search narrows it, a question expands to its answer, and See-also opens its
 * target. Mounts the real `MinionBook` from the title.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { MinionBook } from './MinionBook';
import { WIKI_ENTRIES, wikiEntriesFor } from './rulesWiki';
import { useGame } from './store';
import { mount, type Mounted } from './renderedText.mount';

const q = <T extends Element>(el: HTMLElement, sel: string): T => el.querySelector(sel) as T;
const items = (el: HTMLElement): HTMLElement[] => [...el.querySelectorAll<HTMLElement>('.wiki-item')];

/** React listens for the native `input` event; set the value through the prototype setter so it notices. */
function typeInto(input: HTMLInputElement, value: string): void {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('Compendium Rules panel', () => {
  let m: Mounted;
  let prevShowTitle: boolean;
  beforeEach(() => {
    prevShowTitle = useGame.getState().showTitle;
    useGame.setState({ showTitle: true });
    m = mount(<MinionBook />);
    act(() => q<HTMLButtonElement>(m.container, '.book-rules').click());
  });
  afterEach(() => {
    m.unmount();
    useGame.setState({ showTitle: prevShowTitle });
  });

  it('shows every entry and hides the card-gallery controls', () => {
    expect(q(m.container, '.wiki-body')).not.toBeNull();
    expect(items(m.container)).toHaveLength(WIKI_ENTRIES.length);
    expect(q(m.container, '.book-search')).toBeNull();
    expect(q(m.container, '.book-grid')).toBeNull();
  });

  it('Glossary and Rules are exclusive', () => {
    const gloss = [...m.container.querySelectorAll<HTMLButtonElement>('.book-gloss')].find((b) => !b.classList.contains('book-rules'))!;
    act(() => gloss.click());
    expect(q(m.container, '.wiki-body')).toBeNull();
    expect(q(m.container, '.book-gloss-body')).not.toBeNull();
    act(() => q<HTMLButtonElement>(m.container, '.book-rules').click());
    expect(q(m.container, '.wiki-body')).not.toBeNull();
    expect(q(m.container, '.book-gloss-body')).toBeNull();
  });

  it('search narrows the list and says so when nothing matches', () => {
    const first = WIKI_ENTRIES[0]!;
    typeInto(q<HTMLInputElement>(m.container, '.wiki-search'), first.q);
    expect(items(m.container).length).toBeGreaterThan(0);
    expect(items(m.container)[0]!.textContent).toContain(first.q);
    typeInto(q<HTMLInputElement>(m.container, '.wiki-search'), 'zzqqxx');
    expect(items(m.container)).toHaveLength(0);
    expect(q(m.container, '.wiki-empty')).not.toBeNull();
  });

  it('a question expands to its answer, and See-also opens its target', () => {
    const withSee = WIKI_ENTRIES.find((e) => e.seeAlso?.length)!;
    typeInto(q<HTMLInputElement>(m.container, '.wiki-search'), withSee.q);
    const btn = q<HTMLButtonElement>(items(m.container)[0]!, '.wiki-q');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    act(() => btn.click());
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(q(items(m.container)[0]!, '.wiki-a')).not.toBeNull();
    act(() => q<HTMLButtonElement>(m.container, '.wiki-see-link').click());
    // Search cleared, target open.
    expect(q<HTMLInputElement>(m.container, '.wiki-search').value).toBe('');
    const targetQ = WIKI_ENTRIES.find((e) => e.id === withSee.seeAlso![0])!.q;
    const target = items(m.container).find((el) => el.querySelector('.wiki-q')!.textContent!.includes(targetQ))!;
    expect(target.querySelector('.wiki-q')!.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('Title Rules button → Compendium on the Rules page', () => {
  afterEach(() => useGame.getState().closeBook());

  it('openRules opens the book on Rules; Tab (toggleBook) opens it on the cards', () => {
    act(() => useGame.getState().openRules());
    expect(useGame.getState().showBook).toBe(true);
    const m = mount(<MinionBook />);
    expect(q(m.container, '.wiki-body')).not.toBeNull();
    m.unmount();
    act(() => { useGame.getState().closeBook(); useGame.getState().toggleBook(); });
    const m2 = mount(<MinionBook />);
    expect(q(m2.container, '.wiki-body')).toBeNull();
    m2.unmount();
  });
});

describe('Rules wiki with packs on', () => {
  it('swaps the chest answers for the pack ones and keeps the chest ones while packs are off', () => {
    const chest = WIKI_ENTRIES.find((e) => e.id === 'crates')!;
    expect(chest.q).toContain('chests');
    expect(chest.a).not.toMatch(/packs?/i);
    const packs = wikiEntriesFor(true).find((e) => e.id === 'crates')!;
    expect(packs.q).toContain('packs');
    expect(packs.a).toContain('5 cards');
    expect(packs.a).toContain("levels you reached before packs arrived don't count");
    expect(wikiEntriesFor(false)).toBe(WIKI_ENTRIES);
    // Packs only open in the Shop; the Collection has no pack opener (final review 2026-11-28).
    const coll = wikiEntriesFor(true).find((e) => e.id === 'collection')!.a;
    expect(coll).not.toMatch(/open your packs there/i);
    expect(coll).toContain('you open packs in the **Shop**');
  });

  it("never says any card is new: every card, a themed pack's last one included, can be a duplicate (owner 2026-11-28)", () => {
    const packs = wikiEntriesFor(true).find((e) => e.id === 'crates')!.a;
    expect(packs).not.toContain("(cosmetics you **don't already own**)");
    expect(packs).not.toContain("don't own yet");
    expect(packs).toContain('Any card can be one you **already own**');
    expect(packs).toContain('**Common 10, Rare 20, Epic 60, Legendary 100, Ancient 170**'); // Common / Rare cut 2026-12-04 (R-PROG-PACK-30)
  });
});
