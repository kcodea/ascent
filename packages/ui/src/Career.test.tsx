// @vitest-environment jsdom
/**
 * THE CAREER PAGE: a jsdom render over three fixture runs from a mocked `fetchMyRuns`: a 1st-place run with a full
 * 7-minion (one gilded) team, two runes and a replay; a 3rd-place run with no board, no runes and a clock but no
 * watchable replay; and a light 7th-place run with no telemetry at all. Pins what each tab shows and reads (Match
 * History, Heroes, Trends, Practice, Achievements), the profile strip, the rank of your own and of a viewed player,
 * and the loading / signed-out / offline / empty states. A MATCH WIN IS BY PLACEMENT (owner 2026-09-20): top 4 wins.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';
import type { CareerRun } from './careerData';
import type { PlayerRow, PracticeGameRow } from './remoteBoards';

// The real `Card` mounts a <canvas> sprite fallback; jsdom has no 2D context (and logs "not implemented" per
// card without this). `drawSprite` returns early on a null context.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

const fetchMyRuns = vi.fn<(limit?: number, opts?: { userId?: string }) => Promise<CareerRun[] | null>>();
const fetchReplayPayload = vi.fn<(rowId: number) => Promise<unknown>>();
const fetchPlayerById = vi.fn<(userId: string) => Promise<PlayerRow | null>>();
const startReplay = vi.fn();
const fetchPracticeReplay = vi.fn<(rowId: number) => Promise<unknown>>();
const fetchRunDetails = vi.fn<(userId: string, ids: readonly number[]) => Promise<unknown[] | null>>();
const fetchRunBoards = vi.fn<(userId: string, ids: readonly number[]) => Promise<unknown[] | null>>();
const fetchMyPracticeGames = vi.fn<(userId: string | null | undefined, limit?: number) => Promise<PracticeGameRow[] | null>>();

vi.mock('./remoteBoards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./remoteBoards')>()),
  remoteEnabled: () => true,
  fetchMyRuns: (...a: [number?, { userId?: string }?]) => fetchMyRuns(...a),
  fetchReplayPayload: (id: number) => fetchReplayPayload(id),
  fetchPlayerById: (id: string) => fetchPlayerById(id),
  fetchMyPracticeGames: (id: string | null | undefined, limit?: number) => fetchMyPracticeGames(id, limit),
  fetchPracticeReplay: (id: number) => fetchPracticeReplay(id),
  fetchRunDetails: (userId: string, ids: readonly number[]) => fetchRunDetails(userId, ids),
  fetchRunBoards: (userId: string, ids: readonly number[]) => fetchRunBoards(userId, ids),
  fetchPlayerRating: async () => undefined, // syncProfileFromServer: "couldn't ask" → keep the local rating
}));
// The LOBBY STRENGTH readout is hidden behind one switch (owner 2026-09-30); a getter-backed mock lets a test
// flip it on and prove the readout still renders when the switch comes back.
const lobbyDisplay = vi.hoisted(() => ({ show: false }));
vi.mock('./lobbyStrengthDisplay', () => ({ get SHOW_LOBBY_STRENGTH() { return lobbyDisplay.show; } }));
vi.mock('./replay/replayPlayer', () => ({ startReplay: (...a: unknown[]) => startReplay(...a) }));

import { liveSets } from '@game/content';
import { Career } from './Career';
import { clearSocialCache } from './socialCache';
import { useGame } from './store';
import { resetProgressionForTests, useProgression } from './progression/progressionStore';
import { RuneEmblem } from './RuneEmblem';
import { stageHost } from './stage';

/** Games of the season being played: the page opens on it (R-SEASON-06). */
const SET = liveSets()[0]!.id;
const DAY = 86_400_000;
const NOW = Date.now();
const run = (over: Partial<CareerRun>): CareerRun => ({
  id: 1, heroId: 'brackus', at: new Date(NOW).toISOString(), atMs: NOW, wave: 12, wins: 6, losses: 4, draws: 0, placement: 3,
  goldSpent: 80, apt: 25, ratingDelta: 10, ratingAfter: null, seed: 1, dominantTribe: 'beast', mode: 'lobby', board: null, detailed: true, runes: [],
  replayRowId: null, durationMs: null, lobbyStrength: null, setId: SET, ...over,
});
/** A full 7-minion final team, the 4th one gilded (a triple). */
const FULL_TEAM = {
  minions: [
    { cardId: 'alley', name: 'Alleycat', attack: 12, health: 14 },
    { cardId: 'stray', name: 'Stray', attack: 2, health: 2 },
    { cardId: 'pack', name: 'Pack Leader', attack: 8, health: 9 },
    { cardId: 'kennel', name: 'Kennel Master', attack: 20, health: 24, golden: true },
    { cardId: 'gnash', name: 'Gnasher', attack: 6, health: 7 },
    { cardId: 'trailforager', name: 'Trail Forager', attack: 5, health: 5 },
    { cardId: 'grim', name: 'Grim', attack: 30, health: 31 },
  ],
  wave: 15, heroId: 'sable', runes: ['rune_broodpit', 'rune_epic_forge'], setId: SET,
} as never;
const RUNS: CareerRun[] = [
  // The settled ratings: 3993 → 4034, so the newest run's MMR IS the profile's 4034 the crest prints.
  run({ id: 12, heroId: 'sable', atMs: NOW - 1 * DAY, wins: 9, losses: 4, placement: 1, goldSpent: 120, apt: 26.1, wave: 15, ratingDelta: 41, ratingAfter: 4034, dominantTribe: 'beast', replayRowId: 97, durationMs: 883_179,
    board: FULL_TEAM, runes: ['rune_broodpit', 'rune_epic_forge'], lobbyStrength: { value: 74, tier: 'Brutal', inputs: [] }, boardStrength: 72 }),
  run({ id: 11, heroId: 'brackus', atMs: NOW - 2 * DAY, wins: 5, losses: 5, draws: 2, placement: 3, goldSpent: 90, apt: null, durationMs: 690_108, board: null, runes: [], dominantTribe: 'mech', ratingAfter: 3993 }), // no APT → no APM point, length still known
  run({ id: 10, heroId: 'brackus', atMs: NOW - 40 * DAY, wins: 2, losses: 5, placement: 7, goldSpent: null, apt: null, durationMs: null, board: null, runes: [], dominantTribe: 'beast', detailed: false }), // no settle stamp → no MMR point
];

/** Two finished practice games (the Career's Practice tab, owner ask 2026-09-27): a Bots game (level 5, the full
 *  team, a rune, a replay) and an older Players game on Normal HP with no board and no replay. */
const practiceGame = (over: Partial<PracticeGameRow>): PracticeGameRow => ({
  userId: 'me-1', author: 'Kev', heroId: 'sable', wins: 7, placement: 2, createdAt: new Date(NOW - DAY).toISOString(), rowId: 1,
  hasReplay: false, board: null, record: { wins: 7, losses: 5, draws: 1 }, durationMs: 1_260_000, partial: false, firstRecordedWave: null,
  runes: [], wave: 15, lobbyStrength: null, practice: { opponents: 'bots', botDifficulty: 5, health: 'unlimited' }, ...over,
});
const PRACTICE: PracticeGameRow[] = [
  practiceGame({ rowId: 2, board: FULL_TEAM, runes: ['rune_broodpit'], hasReplay: true }),
  practiceGame({ rowId: 1, heroId: 'brackus', placement: 6, record: { wins: 3, losses: 6, draws: 0 }, wave: 9, createdAt: new Date(NOW - 3 * DAY).toISOString(), board: { minions: [], wave: 9, heroId: 'brackus', runes: [], setId: SET } as never, practice: { opponents: 'players', botDifficulty: 3, health: 'normal' } }),
];

let ui: Mounted;
type CareerOf = NonNullable<ReturnType<typeof useGame.getState>['careerOf']>;
const flush = async (): Promise<void> => { await act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); }); };
const text = (sel: string): string[] => [...ui.container.querySelectorAll(sel)].map((n) => (n.textContent ?? '').trim());
const click = (el: Element | null): void => { act(() => { (el as HTMLElement).click(); }); };

const $ = (sel: string): HTMLElement | null => ui.container.querySelector<HTMLElement>(sel);
const $$ = (sel: string): HTMLElement[] => [...ui.container.querySelectorAll<HTMLElement>(sel)];
const tabs = (): HTMLElement[] => $$('.phk-pagetabs .phk-tab');
const tabNames = (): string[] => text('.phk-pagetabs .phk-tab');
const openTab = (): string | undefined => $('.phk-pagetabs .phk-tab.on')?.textContent ?? undefined;
const go = async (name: string): Promise<void> => { click(tabs().find((t) => t.textContent === name)!); await flush(); };
const pick = async (i: number): Promise<void> => { click($$('.rgp-item')[i]!); await flush(); };
/** A label: value map of the open game's facts, or of the strip's numbers. */
const figures = (root: string): Record<string, string> => Object.fromEntries($$(`${root} .phk-stat`).map((n) => [n.querySelector('.phk-statlbl')!.textContent!, n.querySelector('.phk-statval')!.textContent!]));
const replay = (): HTMLButtonElement | null => $('.rgp-bannerbtns .phk-btn') as HTMLButtonElement | null;
const empty = (): string => ($('.phk-emptytitle')?.textContent ?? '');
const button = (label: string): HTMLButtonElement | undefined => ($$('button') as HTMLButtonElement[]).find((b) => b.textContent === label);
/** Open the page again, as `of` or as yourself, with nothing cached. */
const reopen = async (of: CareerOf | null = null): Promise<void> => {
  ui.unmount();
  clearSocialCache();
  useGame.setState({ careerOf: of, careerCache: null });
  ui = mount(<Career />);
  await flush();
};

// The page's own file and the nav over it are lazy: load them once, so every mount paints at once.
beforeAll(async () => { await import('./partyHome/pages/career/PhCareer'); await import('./partyHome/shell/PhPageChrome'); }, 120_000);

beforeEach(async () => {
  clearSocialCache();
  try { localStorage.removeItem('ascent.career.tab'); } catch { /* jsdom */ }
  fetchMyRuns.mockReset().mockResolvedValue(RUNS);
  fetchReplayPayload.mockReset().mockResolvedValue({ version: 2, seed: 1, frames: [{}] });
  fetchPlayerById.mockReset().mockResolvedValue(null);
  startReplay.mockReset();
  fetchMyPracticeGames.mockReset().mockResolvedValue(PRACTICE);
  fetchRunDetails.mockReset().mockResolvedValue([]);
  fetchRunBoards.mockReset().mockResolvedValue([]);
  try { localStorage.removeItem('ascent.career.heroSort'); } catch { /* jsdom */ }
  fetchPracticeReplay.mockReset().mockResolvedValue({ version: 2, seed: 7, frames: [{}] });
  useGame.setState({
    showCareer: true, careerOf: null, careerCache: null, playerName: 'Kev',
    account: { userId: 'me-1', email: null, anonymous: true, discriminator: null },
    profile: { ...useGame.getState().profile, rating: 4034, rank: { ...useGame.getState().profile.rank, position: { divisionIndex: 16, points: 34 }, highest: { divisionIndex: 16, points: 34 } } },
  });
  ui = mount(<Career />);
  await flush();
});
afterEach(() => { ui.unmount(); useGame.setState({ showCareer: false, careerOf: null, careerCache: null }); });

describe('the profile strip', () => {
  it('leads with your name; the numbers come from the server runs', () => {
    expect($('.phk-pagetitle h1')?.textContent).toBe('Kev');
    expect(ui.container.textContent).toContain('Your Career');
    // placements 1, 3, 7: 1 first; top 4 = 2 of 3 = 67%; losses (5th to 8th) = 1; avg = 11/3 = 3.7; beast, mech, beast
    expect(figures('.phc-strip')).toEqual({ Games: '3', '1st Place': '1', 'Top 4': '67%', Losses: '1', 'Avg Place': '3.7', Tribe: 'Beast' });
    expect($$('.phc-strip .phk-stat img.menumedal').length).toBeGreaterThanOrEqual(4);
    expect($('.phc-strip img.tribemedal')?.getAttribute('src')).toMatch(/menu\/tribe-beast\.webp$/);
  });

  it('your rank is the medal, its points and the MMR it belongs to', () => {
    const cell = $('.phc-rankcell')!;
    expect(cell.querySelector('.rankbar-label')?.textContent).toBe('Diamond I');
    expect(cell.querySelector('.rankbar-points')?.textContent).toBe('34 / 250');
    expect(cell.querySelector('.phc-mmr')?.textContent).toContain('4034');
  });

  it('no native tooltips anywhere on the page', () => {
    expect(document.querySelector('[title]')).toBeNull();
  });
});

describe('Match History', () => {
  it('lists the server runs newest first, the hero leading each row, and opens the newest', () => {
    expect(tabNames()).toEqual(['Match History', 'Heroes', 'Trends', 'Practice']);
    expect(openTab()).toBe('Match History');
    expect(text('.rgp-item .phk-rowtitle')).toEqual(['Sable', 'Brackus', 'Brackus']);
    // A DRAW is a round too (owner report 2026-09-22: a 14-round run read as "8-3"): a third number, only when one happened.
    expect(text('.rgp-item .phk-rowsub').map((t) => t.replace(/\D+/g, ' ').trim())).toEqual(['9 4', '5 5 2', '2 5']);
    expect($$('.rgp-item').map((n) => /\bb-(\w+)/.exec(n.className)?.[1])).toEqual(['won', 'top4', 'lost']);

    expect($('.phc-scope')?.textContent).toBe('Last 3 runs');
    expect($$('.rgp-detail')).toHaveLength(1); // only the open game mounts its card
    expect($('.rgp-detail')?.getAttribute('aria-label')).toMatch(/^Kev, Sable: /);
  });

  it('the open game: its facts, its final board as real cards, and its runes', async () => {
    const facts = figures('.rgp-facts');
    expect(facts).toMatchObject({ Length: '15 min', Rounds: '15', 'Gold spent': '120', Rating: '+41' });
    expect(facts.Played).toMatch(/\d{4}$/);
    expect(facts).not.toHaveProperty('Lobby'); // SHOW_LOBBY_STRENGTH is off (owner 2026-09-30)
    expect($$('.rgp-board .card')).toHaveLength(7);
    expect($$('.rgp-board .card.golden')).toHaveLength(1);
    expect($('.rgp-board')!.textContent).toContain('31');
    expect(text('.rgp-runes .lb-rune-name')).toEqual(['Broodpit', 'Epic Forge']);
    await pick(1);
    expect(figures('.rgp-facts')).toMatchObject({ Length: '12 min', 'Gold spent': '90' });
    expect($('.rgp-detail')!.textContent).toContain('No board recorded for this game');
    expect($$('.rgp-board .card')).toHaveLength(0);
    await pick(2);
    expect(figures('.rgp-facts')).toMatchObject({ 'Gold spent': '-' }); // no telemetry: a dash, never a fake 0
  });

  it('with SHOW_LOBBY_STRENGTH on, the Lobby % is a fact, only on a run that carries a stamp', async () => {
    lobbyDisplay.show = true;
    try {
      await reopen();
      expect(figures('.rgp-facts').Lobby).toBe('74%');
      await pick(1);
      expect(figures('.rgp-facts')).not.toHaveProperty('Lobby');
    } finally { lobbyDisplay.show = false; }
  });

  it('a rune in a pinned trend point floats its text in a styled panel (portalled) and leaving hides it', () => {
    vi.useFakeTimers();
    try {
      ui.unmount();
      ui = mount(<RuneEmblem runeId="rune_broodpit" />);
      const rune = $('.cv2-rune')!;
      // React synthesises onMouseEnter/Leave from the bubbling mouseover/mouseout pair.
      act(() => { rune.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body })); });
      expect(document.querySelector('.cv2-rune-tip')).toBeNull(); // a short hover delay first
      act(() => { vi.advanceTimersByTime(200); });
      const tip = document.querySelector('.cv2-rune-tip');
      expect(tip!.parentElement).toBe(stageHost()); // portalled into the scaled stage (stage.ts)
      expect(tip!.querySelector('.cv2-rune-tip-name')?.textContent).toContain('Broodpit');
      expect(tip!.querySelector('.cv2-rune-tip-body')?.textContent).toMatch(/Avenge \(5\):.*summon.*2 Imps with Taunt/);
      act(() => { rune.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })); });
      expect(document.querySelector('.cv2-rune-tip')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Replay works only where a replay is stored, fetches THAT run\'s recording and hands it to the viewer', async () => {
    expect(replay()!.disabled).toBe(false);
    click(replay());
    await flush();
    expect(fetchReplayPayload).toHaveBeenCalledWith(97);
    expect(startReplay).toHaveBeenCalledTimes(1);
    expect((startReplay.mock.calls[0] as unknown[])[1]).toMatchObject({ authorName: 'Kev' });
    await pick(1);
    expect(replay()!.disabled).toBe(true);
    expect(replay()!.getAttribute('aria-label')).toBe('No replay stored for this run');
  });

  it('a recording that cannot play turns that one button off', async () => {
    fetchReplayPayload.mockResolvedValue(null);
    click(replay());
    await flush();
    expect(startReplay).not.toHaveBeenCalled();
    expect(replay()!.disabled).toBe(true);
    expect(replay()!.textContent).toBe('No replay');
  });

  it('DETAIL ON DEMAND (P1.3): only the opened game is read in full, once per game', async () => {

    fetchRunDetails.mockResolvedValue([{ id: 10, created_at: '2026-01-01T00:00:00Z', placement: 7, entry: { heroId: 'brackus', board: { minions: [{ cardId: 'alleycat', attack: 3, health: 3 }], wave: 9, heroId: 'brackus', runes: [] } } }]);
    await pick(2); // run 10: light
    expect(fetchRunDetails.mock.calls).toEqual([['me-1', [10]]]);
    await pick(0);
    await pick(2); // flick back: no second read
    expect(fetchRunDetails).toHaveBeenCalledTimes(1);
  });
});

describe('Trends', () => {
  it('opens on the season, and the window buttons re-scope it', async () => {
    await go('Trends');
    const seg = (): HTMLElement[] => $$('.phc-trendsview .phc-toolbar .phk-segbtn');
    expect(seg().map((b) => b.textContent)).toEqual(['7d', '30d', '90d', 'All time']);
    click(seg()[0]!);
    expect(seg().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false', 'false']);
    expect($('.phc-trends')!.textContent).toContain('4034'); // the live rating the crest prints
    expect($$('.phc-trends canvas, .phc-trends animate, .phc-trends [title]')).toHaveLength(0);
  });

  it('a stale last stamp: the MMR line ENDS on the crest number with a closing "now" point (owner 2026-10-03)', async () => {
    // The newest stamped run says 4050, but the live profile rating (the crest) is 4034.
    fetchMyRuns.mockResolvedValue([run({ id: 3, atMs: NOW - DAY, placement: 2, ratingAfter: 4050 })]);
    await reopen();
    await go('Trends');
    expect($('.ct-line')?.getAttribute('points')?.split(' ')).toHaveLength(2); // run point, now point: a line, not a dot
  });
});

describe('states', () => {
  it('caches the fetched runs on the store under whose-career + version', () => {
    const c = useGame.getState().careerCache;
    expect(c?.key).toBe(`me-1|${useGame.getState().careerVersion}`);
    expect(c?.runs).toHaveLength(3);
  });

  it('a viewed player opens on the tab the visit fits, not your remembered one; Esc opens Settings over it (R-ESC-SETTINGS-01)', async () => {
    const { handleEscape } = await import('./GameMenu');
    try {
      ui.unmount();
      localStorage.setItem('ascent.career.tab', 'heroes');
      useGame.setState({ careerCache: null, careerOf: { userId: 'them-2', author: 'Orangez', rating: 1632, gamesPlayed: 145, from: 'recent' } });
      ui = mount(<Career />);
      await act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); });
      expect(ui.container.querySelector('.phk-tab.on')?.textContent).toBe('Match History');
      expect(ui.container.querySelector('.phk-back')?.textContent).toContain('Back to Recent Games');
      document.documentElement.setAttribute('data-ph-shell', '');
      act(() => { handleEscape(); });
      expect(useGame.getState().settingsOpen).toBe(true);
      expect(useGame.getState().showCareer, 'the page stays under Settings').toBe(true);
      act(() => { useGame.getState().closeSettings(); });
    } finally {
      document.documentElement.removeAttribute('data-ph-shell');
      clearSocialCache();
    }
  });

  it('your own Career with no games shows at once, in every tab', async () => {
    try {
      ui.unmount();
      fetchMyRuns.mockResolvedValue([]);
      fetchMyPracticeGames.mockResolvedValue([]);
      useGame.setState({ careerCache: null, careerOf: null });
      ui = mount(<Career />);
      await act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); });
      expect(ui.container.textContent).toContain('No runs yet');
      expect(ui.container.querySelector('.phc-pg.hold')).toBeNull();
      for (const t of ui.container.querySelectorAll<HTMLButtonElement>('.phk-pagetabs .phk-tab')) {
        act(() => { t.click(); });
        await act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); });
        expect(ui.container.querySelector('.phc-pg.hold')).toBeNull();
      }
    } finally {
      clearSocialCache();
    }
  });

  it('a known player whose history reads empty says so with Retry, never "no runs yet"', async () => {
    try {
      ui.unmount();
      fetchMyRuns.mockResolvedValue([]);
      useGame.setState({ careerCache: null, careerOf: { userId: 'them-1', author: 'Orangez', rating: 1632, gamesPlayed: 145 } });
      ui = mount(<Career />);
      await act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); });
      expect(ui.container.textContent).toContain('games are not available right now');
      expect(ui.container.textContent).not.toMatch(/hasn.t finished a lobby run|No runs yet/);
      expect([...ui.container.querySelectorAll('button')].some((b) => b.textContent === 'Retry')).toBe(true);
    } finally {
      clearSocialCache();
    }
  });

  it('a stalled read becomes "not available" with Retry, and a late answer replaces it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      let resolve!: (v: CareerRun[]) => void;
      fetchMyRuns.mockReturnValue(new Promise<CareerRun[] | null>((r) => { resolve = r; }));
      clearSocialCache();
      ui.unmount(); // the beforeEach's page: only one Career may stay live
      useGame.setState({ careerCache: null });
      ui = mount(<Career />);
      await act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); });
      expect(ui.container.querySelector('.rgp-split[aria-busy]')?.getAttribute('aria-label')).toBe('Loading your games'); // the final layout, held by ghosts
      expect(ui.container.querySelector('.phc-strip.loading')).not.toBeNull();
      await act(async () => { vi.advanceTimersByTime(3000); for (let i = 0; i < 20; i++) await Promise.resolve(); });
      expect(ui.container.textContent).toContain('Your career is not available right now');
      expect([...ui.container.querySelectorAll('button')].some((b) => b.textContent === 'Retry')).toBe(true);
      await act(async () => { resolve(RUNS); for (let i = 0; i < 20; i++) await Promise.resolve(); });
      expect(ui.container.textContent).not.toContain('not available right now');
      expect(ui.container.querySelector('.phc-strip')).not.toBeNull();
    } finally {
      clearSocialCache(); // the shell's per-player memory must not reach the next test
      vi.useRealTimers();
    }
  });

  it('with no account session it asks the player to sign in (the account panel affordance) and fetches nothing', async () => {
    fetchMyRuns.mockClear();
    useGame.setState({ account: { userId: null, email: null, anonymous: true, discriminator: null } });
    await reopen();
    expect(empty()).toBe('Sign in to see your career');
    expect(fetchMyRuns).not.toHaveBeenCalled();
    click(button('Sign in')!);
    expect(useGame.getState().accountPanelOpen).toBe(true);
    useGame.setState({ accountPanelOpen: false });
  });

  it('a failed fetch reads as "couldn\'t reach the server" with a Retry, not as "no runs"; an empty list says No runs yet', async () => {
    fetchMyRuns.mockResolvedValue(null);
    await reopen();
    expect(empty()).toBe('Couldn’t reach the server');
    expect(ui.container.textContent).not.toContain('No runs yet');
    fetchMyRuns.mockResolvedValue([]);
    click(button('Retry')!);
    await flush();
    expect(empty()).toBe('No runs yet');
    expect($('.phc-mmr b')?.textContent).toBe('4034'); // the strip stays: the rating is real
    expect(figures('.phc-strip')).toEqual({ Games: '0', '1st Place': '0', 'Top 4': '-', Losses: '0', 'Avg Place': '-', Tribe: '-' });
  });
});

describe('the season it counts (R-SEASON-06)', () => {
  it('opens on the season being played; games from elsewhere are one press away under Lifetime', async () => {
    fetchMyRuns.mockResolvedValue(RUNS.map((r) => ({ ...r, setId: null })));
    await reopen();
    expect(empty()).toMatch(/^No games in Season \d+ yet$/);
    click(button('Show Lifetime')!);
    await flush();
    expect($$('.rgp-item')).toHaveLength(3);
  });
});

describe('another player\'s career', () => {
  const RANK = () => ({ ...useGame.getState().profile.rank, position: { divisionIndex: 0, points: 46 }, highest: { divisionIndex: 0, points: 46 } });

  it('reads by their id, is titled as theirs and prints THEIR rating', async () => {
    fetchMyRuns.mockClear();
    await reopen({ userId: 'them-9', author: 'Mika', rating: 763, gamesPlayed: 4 });
    expect(fetchMyRuns).toHaveBeenCalledWith(1000, expect.objectContaining({ userId: 'them-9' })); // ALL their runs (the Heroes tab folds every one)
    expect($('.phk-pagetitle h1')?.textContent).toBe('Mika');
    expect(ui.container.textContent).not.toContain('Your Career');
    // No rank handed over: the page asks the server ONCE by user id; no medal rank there keeps the bare number.
    expect(fetchPlayerById.mock.calls).toEqual([['them-9']]);
    expect($('.phc-mmr b')?.textContent).toBe('763');
    expect($('.phc-rankcell .rankbar')).toBeNull();
  });

  it('a rank that rode in on the Leaderboard row paints at once, with no fetch', async () => {
    // "46 MMR" on the server is Bronze I 46 (rating = 250 x division + points on the MMR ladder; owner report 2026-09-21).
    await reopen({ userId: 'them-7', author: 'LazerLemon', rating: 46, gamesPlayed: 9, rank: RANK(), avatar: 'av_knight' });
    expect($('.phc-rankcell .rankbar-label')?.textContent).toBe('Bronze I');
    expect($('.phc-rankcell .rankbar-points')?.textContent).toBe('46 / 250');
    expect(fetchPlayerById).not.toHaveBeenCalled();
  });

  it('opened WITHOUT a rank it holds the place, then paints the fetched one, asked for once', async () => {
    let answer: (row: PlayerRow | null) => void = () => {};
    fetchPlayerById.mockReturnValue(new Promise<PlayerRow | null>((resolve) => { answer = resolve; }));
    await reopen({ userId: 'them-7', author: 'LazerLemon', rating: 46, gamesPlayed: 9 });
    expect($('.phc-rankcell .phc-wait')?.getAttribute('aria-busy')).toBe('true');
    expect($('.phc-rankcell .rankbar')).toBeNull();
    expect($('.phc-rankcell .phc-mmr')).toBeNull(); // never a bare number first
    await act(async () => { answer({ userId: 'them-7', author: 'LazerLemon', rating: 46, gamesPlayed: 9, rank: RANK() }); });
    await flush();
    expect($('.phc-rankcell .phc-wait')).toBeNull();
    expect($('.phc-rankcell .rankbar-label')?.textContent).toBe('Bronze I');
    act(() => { useGame.setState({ playerName: 'Kev2' }); });
    await flush();
    expect(fetchPlayerById).toHaveBeenCalledTimes(1);
  });
});

describe('the Heroes tab', () => {
  const names = (): string[] => text('.phc-heroname');
  const nums = (i: number): string[] => [...$$('.phc-hero')[i]!.querySelectorAll('.phc-heronums > span')].map((n) => n.textContent!);

  it('shows every hero played as a portrait card, most played first, with Top 4, Avg and NET MMR', async () => {
    await go('Heroes');
    expect($('.rgp-item'), 'the match list gives way to the grid').toBeNull();
    expect($('.phc-heroesview .phc-sub')?.textContent).toBe('2 heroes played');
    expect(names()).toEqual(['Brackus', 'Sable']); // 2 games vs 1
    expect(text('.phc-herogames')).toEqual(['2 games', '1 game']);
    // The fixtures carry no settle stamp (`rank`), so no game is known rated: "-", never a fake 0.
    expect(nums(0)).toEqual(['50%Top 4', '5Avg', '-Net MMR']);
    for (const c of $$('.phc-hero')) { expect(c.tagName).toBe('BUTTON'); expect(c.getAttribute('title')).toBeNull(); }
  });

  // R-CAREER-HERO-GAMES-01 (owner 2026-10-23: "would it be possible to show the games of that hero if i clicked on the
  // hero so i could go rewatch them or something?")
  it('clicking a hero opens Match History filtered to that hero, with a removable chip; clearing it restores every run', async () => {
    await go('Heroes');
    click($$('.phc-hero')[0]!); // Brackus (2 games)
    await flush();
    expect(openTab()).toBe('Match History');
    expect(text('.rgp-item .phk-rowtitle')).toEqual(['Brackus', 'Brackus']);
    expect($('.phc-scope')?.textContent).toBe('2 Brackus games');
    // The light (older) Brackus run asks for its BOARD once (its list portrait's skins), P1.3.
    expect(fetchRunBoards.mock.calls.map((c) => c[1])).toEqual([[10]]);
    click($('[aria-label="Show every hero, not just Brackus"]'));
    await flush();
    expect($('.phc-filter')).toBeNull();
    expect($$('.rgp-item')).toHaveLength(3);
  });

  it('Back to Heroes returns to the grid and drops the filter', async () => {
    await go('Heroes');
    click($$('.phc-hero')[1]!);
    await flush();
    expect($$('.rgp-item')).toHaveLength(1);
    click(button('Back to Heroes')!);
    await flush();
    expect(openTab()).toBe('Heroes');
    await go('Match History');
    expect($('.phc-filter')).toBeNull();
    expect($$('.rgp-item')).toHaveLength(3);
  });

  it('a hero filter with no games left says so, not a blank list', async () => {
    await go('Heroes');
    click($$('.phc-hero')[1]!); // Sable
    await flush();
    // The career refreshes (a finished run bumps the version) and the Sable run is no longer in the answer.
    fetchMyRuns.mockResolvedValue(RUNS.filter((r) => r.heroId !== 'sable'));
    act(() => { useGame.setState((st) => ({ careerVersion: st.careerVersion + 1 })); });
    await flush();
    expect(empty()).toBe('No Sable games yet');
    expect($('.rgp-item')).toBeNull();
  });

  it('sorts by Games played / Avg placement / Net MMR, remembered per browser', async () => {
    const rated = (o: Partial<CareerRun>): CareerRun => run({ rank: 8, ...o });
    fetchMyRuns.mockResolvedValue([
      rated({ id: 1, heroId: 'brackus', placement: 6, ratingDelta: -20 }),
      rated({ id: 2, heroId: 'brackus', placement: 5, ratingDelta: -10 }),
      rated({ id: 3, heroId: 'sable', placement: 1, ratingDelta: 50 }),
    ]);
    await reopen();
    await go('Heroes');
    const sort = (): HTMLElement[] => $$('.phc-heroesview .phc-toolbar .phk-segbtn');
    expect(sort().map((b) => b.textContent)).toEqual(['Games played', 'Avg placement', 'Net MMR']);
    expect(names()).toEqual(['Brackus', 'Sable']);
    expect([nums(0)[2], nums(1)[2]]).toEqual(['-30Net MMR', '+50Net MMR']);
    click(sort()[2]!);
    expect(names()).toEqual(['Sable', 'Brackus']);
    expect(localStorage.getItem('ascent.career.heroSort')).toBe('mmr');
    await reopen();
    await go('Heroes'); // the Career reopens on Match History (R-PH-TAB-DEFAULT-01); the sort is still remembered
    expect(sort()[2]!.getAttribute('aria-pressed')).toBe('true');
    expect(names()).toEqual(['Sable', 'Brackus']);
  });

  it('with no runs it says No games played yet', async () => {
    fetchMyRuns.mockResolvedValue([]);
    await reopen();
    await go('Heroes');
    expect(empty()).toBe('No games played yet');
    expect($('.phc-herogrid')).toBeNull();
  });
});

describe('which tab opens (R-PH-TAB-DEFAULT-01)', () => {
  it('every open starts on Match History, whatever was picked last time', async () => {
    for (const t of ['Heroes', 'Practice']) {
      await go(t);
      expect(openTab()).toBe(t);
      await reopen();
      expect(openTab()).toBe('Match History');
      expect($$('.rgp-item')).toHaveLength(3);
    }
  });

  it('the one-shot open intent (New Rewards "See all in Career") is honoured once', async () => {
    localStorage.setItem('ascent.career.openTab', 'practice');
    await reopen();
    expect(openTab()).toBe('Practice');
    expect(localStorage.getItem('ascent.career.openTab')).toBeNull();
  });
});

/** R-CAREER-PRACTICE-01 (owner ask 2026-09-27: "add practice games as a tab in the career as well so players can see
 *  practice games they played ... the practice bot games should include the bot level"). */
describe('the Practice tab', () => {
  it('is not read until picked, then lists THIS player\'s practice games, newest first', async () => {
    expect(fetchMyPracticeGames).not.toHaveBeenCalled();
    await go('Practice');
    expect(fetchMyPracticeGames).toHaveBeenCalledTimes(1);
    expect(fetchMyPracticeGames.mock.calls[0]![0]).toBe('me-1');
    expect(text('.rgp-item .phk-rowtitle')).toEqual(['Sable', 'Brackus']);
    expect($('.phc-scope')?.textContent).toBe('Last 2 practice games');
    expect($$('.rgp-board .card')).toHaveLength(7);
    expect($$('.rgp-runes .lb-rune')).toHaveLength(1);
  });

  it('says who you played and the Health: "Bots · Level N" with the bot level, "Players" otherwise', async () => {
    await go('Practice');
    expect(figures('.rgp-facts')).toMatchObject({ Opponents: 'Bots · Level 5', Health: 'Unlimited HP', Length: '21 min', Rounds: '15' });
    await pick(1);
    expect(figures('.rgp-facts')).toMatchObject({ Opponents: 'Players', Health: 'Normal HP', Rounds: '9' });
  });

  it('Replay only on a game that carries one; it plays THAT recording, and an unplayable one turns the button off', async () => {
    await go('Practice');
    click(replay());
    await flush();
    expect(fetchPracticeReplay).toHaveBeenCalledWith(2);
    expect(fetchReplayPayload).not.toHaveBeenCalled();
    expect(startReplay.mock.calls[0]![0]).toMatchObject({ version: 2, seed: 7 });
    fetchPracticeReplay.mockResolvedValue(null);
    click(replay());
    await flush();
    expect(replay()!.textContent).toBe('No replay');
    await pick(1);
    expect(replay()).toBeNull(); // no recording: no button at all
  });

  it('with no practice games it says so; a failed read offers a Retry that reads again', async () => {
    fetchMyPracticeGames.mockResolvedValue([]);
    await go('Practice');
    expect(empty()).toBe('No practice games yet');
    fetchMyPracticeGames.mockReset().mockResolvedValue(null);
    await reopen();
    await go('Practice');
    expect(empty()).toBe('Couldn’t reach the server');
    fetchMyPracticeGames.mockResolvedValue(PRACTICE);
    click(button('Retry')!);
    await flush();
    expect(fetchMyPracticeGames).toHaveBeenCalledTimes(2);
    expect($$('.rgp-item')).toHaveLength(2);
  });

  it('a viewed player\'s Career reads THEIR practice games, by their user id', async () => {
    await reopen({ userId: 'u-other', author: 'Nadja', rating: 900, gamesPlayed: 4 });
    await go('Practice');
    expect(fetchMyPracticeGames.mock.calls.at(-1)![0]).toBe('u-other');
  });
});

describe('the account on the page (account progression, 2026-09-27)', () => {
  afterEach(() => { act(() => { resetProgressionForTests(); }); });

  it('the equipped title sits beside the name; a guest gets the way to an account', async () => {
    expect($('.phc-nametitle')).toBeNull(); // nothing until the feature answers
    act(() => { useProgression.setState({ capability: 'on', mirror: { userId: 'me-1', accountXp: 325, accountLevel: 2, revision: 3, equippedTitleId: 'alpha_tester', titles: ['alpha_tester'] } }); });
    await reopen();
    expect($('.phc-nametitle')?.textContent).toBe('Alpha Tester');
    click(button('Create account')!);
    expect(useGame.getState().accountPanelOpen).toBe(true);
    act(() => { useGame.setState({ account: { userId: 'me-1', email: 'kev@example.com', anonymous: false, discriminator: null }, accountPanelOpen: false }); });
    expect(button('Create account')).toBeUndefined();
  });
});

describe('skins on a Career page (2026-09-28)', () => {
  // A run recorded WITH skins: the board carries what its owner wore then (never the current loadout).
  const SKINNED = [run({ id: 30, heroId: 'albus', placement: 1, board: {
    minions: [{ cardId: 'blackbelt', name: 'Black Belt Brian', attack: 3, health: 4 }], wave: 10, heroId: 'albus', setId: SET,
    cosmetics: { heroSkinByHeroId: { albus: 'skin_albus_1' }, minionSkinByCardId: { blackbelt: 'skin_blackbelt_1' } },
  } as never })];
  const srcs = (sel: string): string[] => [...ui.container.querySelectorAll<HTMLImageElement>(sel)].map((i) => i.getAttribute('src') ?? '');
  async function remount(careerOf: { userId: string; author: string; rating: number; gamesPlayed: number } | null): Promise<void> {
    ui.unmount();
    fetchMyRuns.mockReset().mockResolvedValue(SKINNED);
    useGame.setState({ careerOf, careerCache: null });
    ui = mount(<Career />);
    await flush();
  }
  afterEach(() => { useGame.setState({ showOpponentSkins: true }); });

  it('YOUR match history shows the skins recorded on that run, whatever "Show opponent skins" says', async () => {
    useGame.setState({ showOpponentSkins: false });
    await remount(null);
    expect(srcs('.rgp-board img.artimg').some((s) => s.includes('skin_blackbelt_1'))).toBe(true);
    expect(srcs('.rgp-itemart').some((s) => s.includes('skin_albus_1'))).toBe(true);
  });

  it('ANOTHER player\'s page shows their recorded skins; with the toggle off, default art', async () => {
    await remount({ userId: 'them-9', author: 'Mika', rating: 763, gamesPlayed: 4 });
    expect(srcs('.rgp-board img.artimg').some((s) => s.includes('skin_blackbelt_1'))).toBe(true);
    expect(srcs('.rgp-itemart').some((s) => s.includes('skin_albus_1'))).toBe(true);
    act(() => useGame.getState().setShowOpponentSkins(false));
    expect(srcs('.rgp-board img.artimg').some((s) => s.includes('skin_'))).toBe(false);
    expect(srcs('.rgp-itemart').some((s) => s.includes('skin_'))).toBe(false);
  });
});

describe('the Achievements tab (batch 1, owner 2026-09-28: "an achievements tab in career next to practice")', () => {
  it('is absent until achievements are on, then sits right after Practice; switched off again the page falls back to Match History', async () => {
    const four = ['Match History', 'Heroes', 'Trends', 'Practice'];
    expect(tabNames()).toEqual(four);
    act(() => { useProgression.setState({ capability: 'on', achievementsCapability: 'on' }); });
    expect(tabNames()).toEqual([...four, 'Achievements']);
    await go('Achievements');
    expect($('.phc-achview')).not.toBeNull();
    act(() => { useProgression.setState({ achievementsCapability: 'off' }); });
    expect(tabNames()).toEqual(four);
    expect(openTab()).toBe('Match History');
    act(() => { resetProgressionForTests(); });
  });
});
