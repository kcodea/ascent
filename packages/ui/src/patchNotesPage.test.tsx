// @vitest-environment jsdom
/**
 * R-PATCHNOTES-PAGE-01: PATCH NOTES IS A PAGE (owner 2026-10-29: "patch notes should also be a page i think").
 *
 * Pins: Patch Notes is an ordinary menu page (the top nav, the title, the changelog); one component serves the menus and
 * a game; a hop to it closes the page it came from; in a game it has no nav, and Escape or a press on the dimmed game close
 * it with the menu; on the menus Escape closes it; the old centred overlay (`.pnov`, its close) is gone; no `title=`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mount, type Mounted } from './renderedText.mount';

vi.mock('./remoteBoards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./remoteBoards')>()),
  remoteEnabled: () => false,
}));

import { GameMenu, handleEscape } from './GameMenu';
import { PatchNotesPage } from './PatchNotesPage';
import { anyPageOpen, useGame } from './store';

const here = dirname(fileURLToPath(import.meta.url));
const CLOSED = {
  showCareer: false, careerOf: null, showRankings: false, showLeaderboard: false, showRecentGames: false, showLiveGames: false,
  showCollection: false, settingsOpen: false, gameMenuOpen: false, showBook: false, showPatchNotes: false, inspect: null,
} as const;
const baseRun = useGame.getState().run;
const onMenus = (): void => { act(() => { useGame.setState({ ...CLOSED, showTitle: true } as never); }); };
const inGame = (): void => {
  act(() => {
    useGame.setState({
      ...CLOSED, showTitle: false, practiceSetupOpen: false, heroChoices: null, replaying: false, rankedEntry: null,
      run: { ...baseRun, phase: 'recruit', mode: 'lobby', sandbox: undefined, godMode: undefined },
    } as never);
  });
};

let ui: Mounted | null = null;
const click = (el: Element | null | undefined): void => { act(() => { (el as HTMLElement).click(); }); };
const press = (el: Element | null | undefined): void => { act(() => { el!.dispatchEvent(new Event('pointerdown', { bubbles: true })); }); };
const plaque = (root: ParentNode, label: string): HTMLElement | undefined =>
  [...root.querySelectorAll<HTMLElement>('.sbbtn')].find((b) => b.textContent?.trim() === label);
/** The changelog is its own lazy chunk: let it resolve and render. Up to 3 s (the test allows 15): a loaded CI shard can take far longer than
 *  the 200 ms this used to allow (main went red on 632f6ab61 with the chunk still loading). */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 3000 && !ui?.container.querySelector('.phpn-patch'); i++) await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
};

afterEach(() => {
  ui?.unmount(); ui = null;
  act(() => { useGame.setState({ ...CLOSED, showTitle: true, run: baseRun, replaying: false, heroChoices: null } as never); });
});

describe('R-PATCHNOTES-PAGE-01: Patch Notes is a menu page', () => {
  it('a hop to it closes the page it came from', () => {
    onMenus();
    act(() => { useGame.getState().goTo('settings'); });
    act(() => { useGame.getState().goTo('patchnotes'); });
    const st = useGame.getState();
    expect(st.showPatchNotes).toBe(true);
    expect(st.settingsOpen, 'the source page closes').toBe(false);
    expect(anyPageOpen(st)).toBe(true);
  });

  it('is the ordinary page shell: the top nav, the title, the changelog; no overlay', async () => {
    onMenus();
    act(() => { useGame.getState().openPatchNotes(); });
    ui = mount(<PatchNotesPage />);
    const page = ui.container.querySelector('.lbpage.pn-page')!;
    expect(page).not.toBeNull();
    await settle();
    expect(page.querySelector('.ph-top')).not.toBeNull();
    expect(page.querySelector('.phpn')?.textContent).toContain('Patch Notes');
    expect(page.querySelector('.phpn .phpn-patch')).not.toBeNull();
    expect(page.querySelector('.phpn [role="tablist"]')).not.toBeNull();
    expect(ui.container.querySelector('.pnov, .pnpanel, .pnclose'), 'the old overlay and its close are gone').toBeNull();
    expect(ui.container.querySelector('[title]')).toBeNull();
  });

  it('on the menus Escape closes it', () => {
    onMenus();
    act(() => { useGame.getState().openPatchNotes(); });
    handleEscape();
    expect(useGame.getState().showPatchNotes).toBe(false);
    expect(useGame.getState().settingsOpen, 'Escape closed the page, it did not open Settings').toBe(false);
  });

  it('in a game: opened from the in-game rail, it covers that menu; Escape closes it with the menu', () => {
    inGame();
    act(() => { useGame.getState().openGameMenu(); });
    ui = mount(<><GameMenu /><PatchNotesPage /></>);
    click(plaque(ui.container.querySelector('.gmenu')!, 'Patch Notes'));
    expect(useGame.getState().showPatchNotes).toBe(true);
    expect(ui.container.querySelector('.gmenu')?.classList.contains('paged')).toBe(true);
    const page = ui.container.querySelector('.lbpage.pn-page')!;
    expect(page.querySelector('.ph-top, .msb'), 'no nav in a game').toBeNull();
    handleEscape();
    expect(useGame.getState().gameMenuOpen).toBe(false);
    expect(useGame.getState().showPatchNotes, 'the page closes with the menu').toBe(false);
  });

  it('in a game: a press on the dimmed game closes it with the menu', () => {
    inGame();
    act(() => { useGame.getState().openGameMenu(); useGame.getState().goTo('patchnotes'); });
    ui = mount(<><GameMenu /><PatchNotesPage /></>);
    press(ui.container.querySelector('.gmenu-veil'));
    expect(useGame.getState().gameMenuOpen).toBe(false);
    expect(useGame.getState().showPatchNotes).toBe(false);
  });

  it('wiring: Game mounts the one page; the overlay module is gone', () => {
    const game = readFileSync(join(here, 'Game.tsx'), 'utf8');
    expect(game).toContain('<PatchNotesPage />');
    expect(game).not.toContain('PatchNotesOverlay');
    const css = readFileSync(join(here, 'styles.css'), 'utf8');
    expect(css).not.toMatch(/\.pnov\b|\.pnpanel\b|\.pnclose\b/);
  });
});
