// @vitest-environment jsdom
/**
 * The Compendium's SET PICKER (owner ask 2026-09-24): "add a set drop down ... so you can view any card sets.
 * default to the active set, though."
 *
 * Mounts the real Compendium page from the title (the pre-run book) and checks the three promises:
 *   1. it opens on the ACTIVE set,
 *   2. picking another set swaps the listed cards (and the tribe rail) to that set's,
 *   3. it is VIEW-ONLY: the active set and the store's run are untouched afterwards.
 *
 * And it is a DEV-ONLY tool (owner ask 2026-10-11: "the compendium only shows the active set. the set selector
 * should be a dev-only tool"): a player build renders no picker and pins every tab to the active set.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { act } from 'react';
import { EPIC_RUNES, RUNES, SETS, setListName, setPlaceName, activeSet, liveSets, poolFor, runeOfferedIn, type SetId } from '@game/content';
import { PhCompendium } from './partyHome/pages/PhCompendium';
import { useGame } from './store';
import { mount, type Mounted } from './renderedText.mount';

/** The rail's rows, without the "All minions" row at its top. */
const railLabels = (el: HTMLElement): string[] =>
  [...el.querySelectorAll('.book-rail .book-cat:not(.phb-all)')].map((b) => b.getAttribute('aria-label') ?? '');
const subtitle = (el: HTMLElement): string => el.querySelector('.phb-sub')?.textContent ?? '';
const pickerBtn = (el: HTMLElement): HTMLButtonElement => el.querySelector('.book-setpick-btn') as HTMLButtonElement;
const options = (el: HTMLElement): HTMLElement[] => [...el.querySelectorAll<HTMLElement>('.book-setpick-opt')];
const minionCount = (setId: SetId): number => poolFor(setId).buyable.length;

describe('Compendium set picker', () => {
  let m: Mounted;
  let prevShowTitle: boolean;
  beforeEach(() => {
    localStorage.clear(); // the Compendium reopens on the last rail row
    prevShowTitle = useGame.getState().showTitle;
    useGame.setState({ showTitle: true });
    m = mount(<PhCompendium />);
  });
  afterEach(() => {
    m.unmount();
    useGame.setState({ showTitle: prevShowTitle });
  });

  it('lists every set in the registry and defaults to the ACTIVE set', () => {
    const live = activeSet();
    expect(options(m.container).map((o) => o.textContent?.replace(/Live$/, ''))).toEqual(['Scrapyard', 'The Outskirts', 'The Underbelly', 'Rune Barriers', 'Cascades', 'Season 1', 'Cascades (Season 1)', 'The Sunken Archive', 'The Emberforge']); // R-LOCATION-10: by location
    expect(pickerBtn(m.container).getAttribute('aria-label')).toContain(setListName(live));
    const selected = options(m.container).filter((o) => o.getAttribute('aria-selected') === 'true');
    expect(selected).toHaveLength(1);
    expect(selected[0]!.textContent).toContain(setListName(live));
    // Only the live sets wear the Live tag.
    expect(options(m.container).filter((o) => o.querySelector('.book-setpick-live')).map((o) => o.textContent)).toEqual(liveSets().map((s) => `${setListName(s)}Live`));
  });

  it("switching sets shows that set's cards and tribes, and leaves the active set and the run alone", () => {
    const live = activeSet().id;
    const runBefore = useGame.getState().run;
    const other = (Object.keys(SETS) as SetId[]).find((id) => id !== live && minionCount(id) > 0 && minionCount(id) !== minionCount(live))!;
    expect(other, 'needs a second non-empty set with a different minion count').toBeTruthy();

    const beforeSub = subtitle(m.container);
    const beforeRail = railLabels(m.container);
    const beforeCells = m.container.querySelectorAll('.book-grid .book-cell').length;

    // Open, then pick the other set.
    act(() => { pickerBtn(m.container).click(); });
    expect(pickerBtn(m.container).getAttribute('aria-expanded')).toBe('true');
    const opt = options(m.container).find((o) => o.textContent?.startsWith(setListName(SETS[other])))!;
    act(() => { opt.click(); });
    expect(pickerBtn(m.container).getAttribute('aria-expanded')).toBe('false');
    expect(pickerBtn(m.container).getAttribute('aria-label')).toContain(setListName(SETS[other]));

    // The gallery and the tribe rail now describe the other set.
    expect(subtitle(m.container)).not.toBe(beforeSub);
    expect(m.container.querySelectorAll('.book-grid .book-cell').length).not.toBe(beforeCells);
    const rail = railLabels(m.container);
    expect(rail).not.toEqual(beforeRail);
    // Rail = the set's tribes, then the six fixed tabs (Neutral, Spells, Gifts, Runes, Rune Rewards, Heroes).
    expect(rail).toHaveLength(SETS[other].tribes.length + 6);

    // View-only: nothing global moved.
    expect(activeSet().id).toBe(live);
    expect(useGame.getState().run).toBe(runBefore);

    // And switching back restores the original listing.
    act(() => { pickerBtn(m.container).click(); });
    act(() => { options(m.container).find((o) => o.textContent?.startsWith(setListName(SETS[live])))!.click(); });
    expect(subtitle(m.container)).toBe(beforeSub);
    expect(railLabels(m.container)).toEqual(beforeRail);
  });

  it('Esc closes the open dropdown without closing the Compendium', () => {
    useGame.setState({ showBook: true });
    let bookClosed = false;
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') bookClosed = true; };
    window.addEventListener('keydown', onKey);
    try {
      act(() => { pickerBtn(m.container).click(); });
      act(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
      expect(pickerBtn(m.container).getAttribute('aria-expanded')).toBe('false');
      expect(bookClosed).toBe(false);
    } finally {
      window.removeEventListener('keydown', onKey);
      useGame.setState({ showBook: false });
    }
  });

  it('the Runes tab has a NEUTRAL pill: exactly the untribed runes, ORed with the tribe pills, scoped to the picked set', () => {
    const click = (el: Element | null | undefined): void => { act(() => { (el as HTMLElement).click(); }); };
    const runeCount = (): number => m.container.querySelectorAll('.book-grid .book-cell').length;
    const setRunes = (id: SetId) => [...RUNES, ...EPIC_RUNES].filter((r) => !r.duos && runeOfferedIn(r, id)); // the forge's own set rule; Duos-only runes ride the Duos toggle (off)
    click(m.container.querySelector('.book-rail .book-cat[aria-label="Runes"]'));
    const pills = (): HTMLElement[] => [...m.container.querySelectorAll<HTMLElement>('.book-runetribe:not(.book-runeforge)')];
    const neutralPill = (): HTMLElement => pills().find((b) => b.getAttribute('aria-label') === 'Runes with no tribe')!;

    for (const id of [activeSet().id, ...(Object.keys(SETS) as SetId[]).filter((x) => x !== activeSet().id && poolFor(x).buyable.length > 0)]) {
      if (id !== activeSet().id) {
        click(pickerBtn(m.container));
        click(options(m.container).find((o) => o.textContent?.startsWith(setListName(SETS[id]))));
      }
      // The Neutral pill sits LAST, after the set's tribe pills, in the same style.
      expect(pills()).toHaveLength(SETS[id].tribes.length + 1);
      expect(pills().at(-1)).toBe(neutralPill());
      expect(neutralPill().className).toContain('book-runetribe');

      const untribed = setRunes(id).filter((r) => !r.tribes?.length);
      expect(untribed.length, `${id} has untribed runes`).toBeGreaterThan(0);
      click(neutralPill());
      expect(neutralPill().getAttribute('aria-pressed')).toBe('true');
      expect(runeCount(), `${id}: Neutral shows exactly the untribed runes`).toBe(untribed.length);

      // ORs with a tribe pill: Neutral + the first tribe = untribed + that tribe's runes, no tribe-gated extras.
      // The pills are alphabetical by name (owner 2026-10-23); every tribe id sorts the same way as its name.
      const t = [...SETS[id].tribes].sort()[0]!;
      click(pills()[0]);
      const both = setRunes(id).filter((r) => !r.tribes?.length || r.tribes.includes(t));
      expect(runeCount(), `${id}: Neutral + ${t}`).toBe(both.length);
      click(pills()[0]);
      click(neutralPill());
      expect(runeCount()).toBe(setRunes(id).length);
    }
  });

  it('the Runes tab has Basic / Epic forge pills (owner 2026-10-23): each shows only its forge, both or none = all', () => {
    const click = (el: Element | null | undefined): void => { act(() => { (el as HTMLElement).click(); }); };
    const runeCount = (): number => m.container.querySelectorAll('.book-grid .book-cell').length;
    const id = activeSet().id;
    const inSet = (r: { id?: string; sets?: readonly string[]; duos?: boolean }): boolean => !r.duos && runeOfferedIn(r, id); // the forge's own set rule; Duos toggle off
    click(m.container.querySelector('.book-rail .book-cat[aria-label="Runes"]'));
    const forge = (label: string): HTMLElement => m.container.querySelector<HTMLElement>(`.book-runeforge[aria-label="${label}"]`)!;
    const basicN = RUNES.filter(inSet).length;
    const epicN = EPIC_RUNES.filter(inSet).length;
    expect(runeCount()).toBe(basicN + epicN);
    click(forge('Epic runes'));
    expect(forge('Epic runes').getAttribute('aria-pressed')).toBe('true');
    expect(runeCount()).toBe(epicN);
    click(forge('Basic runes'));
    expect(runeCount()).toBe(basicN + epicN);
    click(forge('Epic runes'));
    expect(runeCount()).toBe(basicN);
    click(forge('Basic runes'));
    expect(runeCount()).toBe(basicN + epicN);
  });
});

describe('Compendium set picker is dev-only', () => {
  let prevShowTitle: boolean;
  beforeEach(() => {
    localStorage.clear(); // the Compendium reopens on the last rail row
    prevShowTitle = useGame.getState().showTitle;
    useGame.setState({ showTitle: true });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    useGame.setState({ showTitle: prevShowTitle });
  });

  const snapshot = (el: HTMLElement) => ({
    sub: subtitle(el),
    rail: railLabels(el),
    cells: el.querySelectorAll('.book-grid .book-cell').length,
  });

  it('a DEV render shows the picker', () => {
    vi.stubEnv('DEV', true);
    const m = mount(<PhCompendium />);
    try {
      expect(pickerBtn(m.container)).toBeTruthy();
      expect(pickerBtn(m.container).getAttribute('aria-label')).toContain(setListName(activeSet()));
    } finally { m.unmount(); }
  });

  it('a PROD render with several places live lists those and no other set (R-SEASON-01)', () => {
    vi.stubEnv('DEV', false);
    const m = mount(<PhCompendium />);
    try {
      expect(options(m.container).map((o) => o.textContent?.replace(/Live$/, ''))).toEqual(liveSets().map(setPlaceName));
    } finally { m.unmount(); }
  });

  it('a PROD render with ONE live set has no picker and shows the ACTIVE set on every tab', () => {
    const live = activeSet();
    const rest = liveSets().slice(1);
    for (const s of rest) s.enabled = false;
    onTestFinished(() => { for (const s of rest) s.enabled = true; });
    vi.stubEnv('DEV', true);
    const dev = mount(<PhCompendium />);
    const devView = snapshot(dev.container);
    dev.unmount();

    vi.stubEnv('DEV', false);
    const m = mount(<PhCompendium />);
    try {
      expect(m.container.querySelector('.book-setpick')).toBeNull();
      expect(m.container.querySelector('.book-setpick-btn')).toBeNull();
      // Nothing left in the far-right cluster, so it isn't rendered (the tribe pills re-centre into its space).
      expect(m.container.querySelector('.book-tiers-end')).toBeNull();
      // The same listing the dev picker opens on: the active set's cards and its tribe roster.
      expect(snapshot(m.container)).toEqual(devView);
      expect(railLabels(m.container)).toHaveLength(live.tribes.length + 6);
      expect(m.container.querySelectorAll('.book-grid .book-cell').length).toBeGreaterThan(0);
      // The Runes tab's tribe pills are the active set's tribes, then Neutral.
      act(() => { (m.container.querySelector('.book-rail .book-cat[aria-label="Runes"]') as HTMLElement).click(); });
      expect(m.container.querySelectorAll('.book-runetribe:not(.book-runeforge)')).toHaveLength(live.tribes.length + 1);
      const setRunes = [...RUNES, ...EPIC_RUNES].filter((r) => !r.duos && runeOfferedIn(r, live.id)); // the forge's own set rule; Duos toggle off
      expect(m.container.querySelectorAll('.book-grid .book-cell').length).toBe(setRunes.length);
    } finally { m.unmount(); }
  });
});
