// @vitest-environment jsdom
/**
 * THE MENU CHROME (MenuSidebar.tsx, backend disabled). Pins: on the menus each page wears the shell's top nav with its own
 * tab current; a page opened in a game wears neither nav nor rail; the in-game rail's order, groups and Live Games glow;
 * every hop goes through the store's `goTo`, which closes EVERY page flag before opening the destination (the pages are
 * z-470 siblings that stack in DOM order, so a hop that only opened a flag would leave the current page painted on top);
 * a page reached by a hop wears `.hop`; `openTitle` lands on the main menu. Never a `title=` attribute.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';

vi.mock('./remoteBoards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./remoteBoards')>()),
  remoteEnabled: () => false,
}));
vi.mock('./replay/replayPlayer', () => ({ startReplay: vi.fn() }));
// These pins cover the full rail WITH the Hall of Champions; its hidden state (hallFlag.ts, owner 2026-10-16) is
// pinned in hallHidden.test.tsx.
vi.mock('./hallFlag', () => ({ HALL_VISIBLE: true }));
// LIVE GAMES glow (owner 2026-10-16): the shared count is mocked; a test sets it.
const live = vi.hoisted(() => ({ n: 0 }));
vi.mock('./live/liveCount', () => ({ useLiveCount: () => live.n, useWindowFocused: () => true }));

import { Career } from './Career';
import { Rankings } from './Rankings';
import { RecentGames } from './RecentGames';
import { MenuSidebar } from './MenuSidebar';
import { sfx } from './sfx';
import { useGame } from './store';

// Collection (2026-09-28) shows once crates are live, and always in DEV builds, which is what this test runs as.
const PAGES = ['Career', 'Collection', 'Leaderboard', 'Hall of Champions', 'Recent Games', 'Live Games', 'Patch Notes'];
const PAGES_CLOSED = { showRankings: false, showLeaderboard: false, showRecentGames: false, showCareer: false, careerOf: null } as const;
const flagsOf = () => {
  const s = useGame.getState();
  return { showRankings: s.showRankings, showLeaderboard: s.showLeaderboard, showRecentGames: s.showRecentGames, showCareer: s.showCareer, careerOf: s.careerOf };
};

let ui: Mounted | null = null;
const click = (el: Element | null | undefined): void => { act(() => { (el as HTMLElement).click(); }); };
/** The pages and the top nav are their own lazy chunks: let it resolve and render. */
const settle = async (sel: string): Promise<void> => {
  for (let i = 0; i < 2000 && !ui?.container.querySelector(sel); i++) await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
};

beforeEach(() => {
  useGame.setState({ ...PAGES_CLOSED, titleView: 'menu', settingsOpen: false, gameMenuOpen: false, savedRun: null, navHopAt: -1e9, account: { userId: 'me-1', email: null, anonymous: true, discriminator: '4821' } });
});
afterEach(() => { ui?.unmount(); ui = null; vi.restoreAllMocks(); useGame.setState({ ...PAGES_CLOSED, titleView: 'menu', settingsOpen: false, gameMenuOpen: false, navHopAt: -1e9 }); });

describe('the chrome on each menu page', () => {
  const cases: [string, () => JSX.Element, Partial<ReturnType<typeof flagsOf>>, string][] = [
    ['Career', () => <Career />, { showCareer: true }, 'Career'],
    ['Leaderboard (Rankings)', () => <Rankings />, { showRankings: true }, 'Leaderboard'],
    ['Recent Games', () => <RecentGames />, { showRecentGames: true }, 'Recent Games'],
  ];
  for (const [name, render, open, active] of cases) {
    it(`${name}: on the menus the top nav leads the page with its own tab current; in a game the page has no nav and no rail`, async () => {
      useGame.setState(open);
      ui = mount(render());
      await settle('.lbpage .ph-top');
      const page = ui.container.querySelector('.lbpage')!;
      const nav = page.querySelector('.ph-top')!;
      expect(nav, 'the nav lives inside the page shell').not.toBeNull();
      expect([...nav.querySelectorAll('.ph-navtab[aria-current="page"]')].map((b) => b.textContent)).toEqual([active]);
      expect(page.querySelector('.msb'), 'the rail is the in-game menu').toBeNull();
      expect(page.querySelectorAll('.lbback')).toHaveLength(0);
      expect(page.querySelector('[title]')).toBeNull();
      ui.unmount();
      act(() => { useGame.setState({ gameMenuOpen: true }); });
      ui = mount(render());
      await settle('.lbpage');
      expect(ui.container.querySelector('.lbpage .ph-top, .lbpage .msb')).toBeNull();
    });
  }
});

describe('the in-game rail', () => {
  const rail = (): HTMLElement => {
    act(() => { useGame.setState({ gameMenuOpen: true }); });
    ui = mount(<MenuSidebar current={null} />);
    return ui.container.querySelector<HTMLElement>('.msb.msb-ingame')!;
  };

  it('the mark first, Resume and Leave, the pages in their groups, Settings at the foot', () => {
    const sb = rail();
    expect(sb.firstElementChild?.classList.contains('msb-home')).toBe(true);
    expect(sb.querySelector('.msb-nav .msb-resume')).not.toBeNull();
    expect(sb.querySelector('.msb-nav .msb-leave')).not.toBeNull();
    expect([...sb.querySelectorAll('.msb-group')].map((g) => g.getAttribute('aria-label'))).toEqual(['Progress', 'Community']);
    expect([...sb.querySelectorAll('.msb-group .sbbtn')].map((b) => (b.textContent ?? '').trim())).toEqual(PAGES);
    expect(sb.querySelector(':scope > .msb-settings:last-child')).not.toBeNull();
    expect(sb.querySelector('.fdock-btn, .fdock-slot'), 'the Friends dock is never here (R-FRIENDS-DOCK-05)').toBeNull();
    expect(sb.querySelector('.playparty'), 'nothing that starts another game').toBeNull();
    expect(sb.querySelector('[title]')).toBeNull();
  });

  it('a plaque opens its page and closes the one that was open; the mark closes the page and pulses once', () => {
    useGame.setState({ showCareer: true, careerOf: { userId: 'u-x', author: 'Mika', rating: 700, gamesPlayed: 3 } });
    const sb = rail();
    click([...sb.querySelectorAll('.sbbtn')].find((b) => b.textContent?.trim() === 'Hall of Champions'));
    expect(flagsOf()).toEqual({ ...PAGES_CLOSED, showLeaderboard: true });
    const pulse = vi.spyOn(sfx, 'pulse').mockImplementation(() => {});
    click(sb.querySelector('.msb-home'));
    expect(pulse).toHaveBeenCalledTimes(1);
    expect(flagsOf()).toEqual(PAGES_CLOSED);
    expect(useGame.getState().gameMenuOpen, 'the in-game menu stays').toBe(true);
  });

  it('Live Games glows with a count chip while games are live, and is plain when none are (owner 2026-10-16)', () => {
    live.n = 3;
    const plaque = (sb: HTMLElement): HTMLElement => [...sb.querySelectorAll<HTMLElement>('.sbbtn')].find((b) => /Live Games/.test(b.textContent ?? ''))!;
    let p = plaque(rail());
    expect(p.classList.contains('sb-live')).toBe(true);
    expect(p.querySelector('.sb-livechip')?.textContent).toBe('3 live');
    ui!.unmount();
    live.n = 0;
    p = plaque(rail());
    expect(p.classList.contains('sb-live')).toBe(false);
    expect(p.querySelector('.sb-livechip')).toBeNull();
  });
});

describe('navigation', () => {
  it('goTo closes every page flag (the stack) before opening the destination', () => {
    const { goTo } = useGame.getState();
    useGame.setState({ showRankings: true, showCareer: true, careerOf: { userId: 'u-x', author: 'Mika', rating: 700, gamesPlayed: 3 } });
    goTo('recent');
    expect(flagsOf()).toEqual({ ...PAGES_CLOSED, showRecentGames: true });
    goTo('rankings');
    expect(flagsOf()).toEqual({ ...PAGES_CLOSED, showRankings: true });
    goTo('career');
    expect(flagsOf()).toEqual({ ...PAGES_CLOSED, showCareer: true }); // your OWN career: careerOf cleared
    goTo('hall');
    expect(flagsOf()).toEqual({ ...PAGES_CLOSED, showLeaderboard: true });
  });

  it('a host mounted BY a hop wears .hop (no page fade: the nav stays put); one opened from the title does not', () => {
    // From the title: no fresh hop stamp → the page-level fade.
    useGame.setState({ showCareer: true });
    ui = mount(<Career />);
    expect(ui.container.querySelector('.lbpage')?.classList.contains('hop')).toBe(false);
    // A hop from that page → the destination mounts within the hop window → `.hop`.
    act(() => { useGame.getState().goTo('recent'); });
    ui.unmount();
    ui = mount(<RecentGames />);
    expect(ui.container.querySelector('.lbpage')?.classList.contains('hop')).toBe(true);
  });

  it('Settings is a page: goTo opens it and closes the page it was pressed on', () => {
    useGame.setState({ showRankings: true });
    useGame.getState().goTo('settings');
    expect(useGame.getState().settingsOpen).toBe(true);
    expect(useGame.getState().showRankings).toBe(false);
    useGame.getState().goTo('career');
    expect(useGame.getState().settingsOpen, 'a hop away closes Settings like any page').toBe(false);
  });

  it('returning to the title (openTitle / cancelPracticeSetup) lands on the MAIN menu, never a sub-view — with every page closed', () => {
    // Settings can now be opened from a page, so Save & Quit / Leave replay ("back to the main menu") must
    // also close the page it was opened over.
    useGame.setState({ titleView: 'learn', showTitle: false, showRecentGames: true, showCareer: true, careerOf: { userId: 'u-x', author: 'Mika', rating: 700, gamesPlayed: 3 } });
    useGame.getState().openTitle();
    expect(useGame.getState().titleView).toBe('menu');
    expect(useGame.getState().showTitle).toBe(true);
    expect(flagsOf()).toEqual(PAGES_CLOSED);
    useGame.setState({ titleView: 'modes', practiceSetupOpen: true });
    useGame.getState().cancelPracticeSetup();
    expect(useGame.getState().titleView).toBe('menu');
  });

});
