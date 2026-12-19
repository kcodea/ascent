/**
 * @vitest-environment jsdom
 *
 * RECENT GAMES + LIVE GAMES under the party home's app shell (DEV switch "Party home (prototype)", owner 2026-11-02):
 * the kit pages render every piece of the classic page's data (the strip, the hero filter, the history, the open game's
 * banner, facts, board, runes and Replay / Career; the live list's rank, game, watchers and Watch), wire the same
 * handlers, and gate on the switch so production never draws them.
 */
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HEROES, buildDuosHistory } from '@game/sim';
import { asDuosGameRow, duosSummaryOf } from '../../duosHistory/duosHistoryData';
import { mount, type Mounted } from '../../renderedText.mount';
import { RecentGamesPh, Strip, placeWords, type KeyedRow, type RecentGamesPhProps } from './RecentGamesPh';
import { LiveGamesPh, liveCountText, liveRowNames, type LiveGamesPhProps } from './LiveGamesPh';
import { FIRST_ROWS, HOLD_MS } from './gameView';
import type { RecentGameRow } from '../../remoteBoards';
import type { LiveGameRow } from '../../live/liveRemote';
import { LIVE_PAGE } from '../../live/liveRemote';

const lobbyRead = vi.hoisted(() => ({ hang: false }));
vi.mock('../../remoteBoards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../remoteBoards')>()),
  fetchRecentMatch: () => (lobbyRead.hang ? new Promise(() => {}) : Promise.resolve(null)),
  peekRecentMatch: () => (lobbyRead.hang ? undefined : null),
}));

const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
const H = HEROES.slice(0, 3).map((h) => h.id);

const game = (i: number, placement: number, heroId: string): RecentGameRow => ({
  rowId: 100 + i, userId: `u${i}`, author: `Player${i}`, heroId, placement, wins: 9, record: { wins: 9, losses: 3, ties: 1 },
  createdAt: '2026-11-01T10:00:00Z', durationMs: 25 * 60_000, lengthOverCap: false, wave: 13, partial: false, firstRecordedWave: null,
  hasReplay: true, board: null, runes: [], rank: 8, lobbyStrength: null, boardStrength: 88,
} as unknown as RecentGameRow);

const rows: KeyedRow[] = [game(0, 1, H[0]!), game(1, 5, H[1]!), game(2, 3, H[0]!)].map((r, i) => ({ r, key: `k${i}`, mine: false, skins: null }));

const props = (over: Partial<RecentGamesPhProps> = {}): RecentGamesPhProps => ({
  tab: 'ranked', onTab: vi.fn(), state: 'ready', rows, duosRows: [], myId: null,
  heroCounts: [{ id: H[0]!, n: 2 }, { id: H[1]!, n: 1 }], heroFilter: null, onHero: vi.fn(), picked: null, onPick: vi.fn(),
  watching: null, noReplay: null, opening: null, onOpen: vi.fn(), onWatch: vi.fn(), onRetry: vi.fn(), ...over,
});

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });
const q = (sel: string): HTMLElement | null => ui!.container.querySelector<HTMLElement>(sel);
const qa = (sel: string): HTMLElement[] => [...ui!.container.querySelectorAll<HTMLElement>(sel)];

describe('Recent Games on the shell', () => {
  it('shows the strip, the hero filter, the whole history and the newest game open', () => {
    ui = mount(<RecentGamesPh {...props()} />);
    expect(q('.phk-pagetitle h1')?.textContent).toBe('Recent Games');
    // The hero filter sits on the header line (one row); whose games these are rides the Games figure.
    expect(q('.phk-pageactions .rgp-filters')).not.toBeNull();
    expect(q('.rgp-strip .phk-statlbl')?.textContent).toBe('Games, all players');
    expect(qa('.rgp-strip .phk-statval').map((n) => n.textContent)).toEqual(['3', '3.0', '67%', '1']);
    expect(q('.rgp-mostname')?.textContent).toBe(HEROES[0]!.name);
    expect(qa('.rgp-filters .phk-segbtn').map((b) => b.textContent)).toEqual(['All heroes', `${HEROES[0]!.name}2`, `${HEROES[1]!.name}1`]);
    expect(qa('.rgp-item').length).toBe(3);
    expect(q('.rgp-item.sel')?.parentElement?.getAttribute('aria-selected')).toBe('true');
    expect(q('.rgp-verdict')?.textContent).toBe('Victory');
    expect(q('.rgp-name')?.textContent).toBe('Player0');
    expect(q('.rgp-record')?.textContent).toMatch(/^9.3/);
    // Run Strength left the game page header (R-RESULTS-STRENGTH-FINAL-01): this game's record has no round scores, so no
    // strength fact shows. With them the header reads Mid Game Strength and Final Board Strength (matchDetails.test.tsx).
    expect(qa('.rgp-facts .phk-statlbl').map((n) => n.textContent)).toEqual(['Played', 'Length', 'Rounds']);
  });
  it('wires the tabs, the list, Replay and Career to the page handlers', () => {
    const p = props();
    ui = mount(<RecentGamesPh {...p} />);
    qa('.phk-tab')[1]!.click();
    expect(p.onTab).toHaveBeenCalledWith('practice');
    qa('.rgp-item')[1]!.click();
    expect(p.onPick).toHaveBeenCalledWith('k1');
    qa('.rgp-filters .phk-segbtn')[1]!.click();
    expect(p.onHero).toHaveBeenCalledWith(H[0]);
    const [replay, career] = qa('.rgp-bannerbtns .phk-btn');
    replay!.click();
    expect(p.onWatch).toHaveBeenCalledWith(expect.anything(), rows[0]!.r, 'k0');
    career!.click();
    expect(p.onOpen).toHaveBeenCalledWith(rows[0]!.r, 'k0');
  });
  it('moves through the history with Up / Down', () => {
    const p = props({ picked: 'k1' });
    ui = mount(<RecentGamesPh {...p} />);
    q('.phk-selist')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(p.onPick).toHaveBeenCalledWith('k2');
  });
  it('says what is happening when there is nothing to list', () => {
    ui = mount(<RecentGamesPh {...props({ state: 'loading', rows: [] })} />);
    expect(q('.phk-emptytitle')?.textContent).toBe('Gathering the latest games');
    ui.render(<RecentGamesPh {...props({ state: 'offline', rows: [] })} />);
    expect(q('.phk-emptytitle')?.textContent).toBe('Recent games are unavailable');
    ui.render(<RecentGamesPh {...props({ tab: 'duos', state: 'signedout' })} />);
    expect(q('.phk-emptytitle')?.textContent).toBe('Sign in to see your Duos games');
    expect(q('.rgp-strip')).toBeNull();
  });
  it('a failed read says so and offers Retry, never a false no games yet; Duos can truly be empty', () => {
    const p = props({ state: 'empty', rows: [] });
    ui = mount(<RecentGamesPh {...p} />);
    expect(q('.phk-emptytitle')?.textContent).toBe('Recent games are not available right now');
    q('.phk-empty .phk-btn')!.click();
    expect(p.onRetry).toHaveBeenCalled();
    ui.render(<RecentGamesPh {...props({ tab: 'duos', state: 'ready', duosRows: [] })} />);
    expect(q('.phk-emptytitle')?.textContent).toBe('No Duos games yet');
    expect(q('.rgp-strip')).toBeNull(); // no games: no summary bar
  });
  it('Duos: everyone\'s Ranked Duos games from their live team\'s side, the Everyone / Mine switch, the hero filter (R-DUOS-RECENT-FEED-01)', () => {
    const b = { round: 9, tier: 3, minions: [] };
    const record = buildDuosHistory({
      mode: 'ranked_duos', endRound: 9, teams: [
        { team: 'b', kind: 'duo', name: 'Goats', placement: 1, members: [{ seat: 'b0', name: 'Ann', heroId: H[2]!, board: b }, { seat: 'b1', name: 'Bob', heroId: H[2]!, board: b }] },
        { team: 'a', kind: 'live', placement: 2, outRound: 9, members: [{ seat: 'p1', userId: 'lime', name: 'IonLime', heroId: H[0]!, board: b }, { seat: 'p2', userId: 'sam', name: 'iamsam', heroId: H[1]!, board: b }] },
      ],
    });
    const row = asDuosGameRow({ match_id: 'm1', mode: 'ranked_duos', completed_at: '2026-12-03T20:30:00Z', end_round: 9, rank: null, record })!;
    const onDuosMine = vi.fn();
    const p = props({ tab: 'duos', duosRows: [row], duosTotal: 1, myId: 'me', duosPublic: true, duosToggle: true, duosMine: false, onDuosMine,
      heroCounts: [{ id: H[0]!, n: 1 }, { id: H[1]!, n: 1 }], duosSummary: duosSummaryOf([row], 'me') });
    ui = mount(<RecentGamesPh {...p} />);
    // THE RANKED TAB'S LOOK: the same summary strip (Duos scale: 1st to 4th, Top 2), list rows and detail.
    expect(q('.rgp-strip .phk-statlbl')?.textContent).toBe('Games, all teams');
    expect(qa('.rgp-strip .phk-statlbl').map((n) => n.textContent)).toEqual(['Games, all teams', 'Avg place', 'Top 2', 'Wins']);
    expect(qa('.rgp-strip .phk-statval').map((n) => n.textContent)).toEqual(['1', '2.0', '0%', '0']);
    expect(q('.rgp-mostname')?.textContent).toBe(HEROES[0]!.name);
    expect(qa('.rgp-sp-ax b').map((n) => n.textContent)).toEqual(['1st', '2nd', '4th']);
    expect(qa('.rgp-gem').map((n) => n.className)).toEqual(['rgp-gem lost']);
    expect(q('.rgp-item .phk-rowtitle')?.textContent).toBe('IonLime and iamsam');
    expect(q('.rgp-detail .rgp-name')?.textContent).toBe('IonLime and iamsam');
    expect(q('.rgp-detail .rgp-record')).toBeNull(); // the place is a pill, the line holds the players
    expect(qa('.rgp-detail .rgp-facts .phk-statval')[0]?.textContent).toBe('2nd of 2');
    // The Ranked page's order where the two overlap: Played, Length, Rounds (R-DUOS-GAME-TEAM-BOARDS-01).
    expect(qa('.rgp-detail .rgp-facts .phk-statlbl').map((n) => n.textContent)).toEqual(['Place', 'Played', 'Length', 'Rounds', 'Mode', 'Rating']);
    expect(qa('.rgp-detail .rgp-duosboards .dh-board-who').map((n) => n.textContent)).toEqual(['IonLime', 'iamsam']);
    expect(q('.rgp-detail .rgp-lobby .dh-teams')).not.toBeNull();
    // BOTH HEROES where the art shows (owner 2026-12-03): the row and the banner each hold the two heroes' art, first player left.
    const pairSrc = (sel: string): string[] => qa(`${sel} .rgp-pairart > img`).map((i) => i.getAttribute('src') ?? '');
    for (const sel of ['.rgp-item', '.rgp-banner']) {
      const src = pairSrc(sel);
      expect(src).toHaveLength(2);
      expect(src[0]).not.toBe(src[1]);
      expect(qa(`${sel} .rgp-pairart > img`).every((i) => i.getAttribute('decoding') === 'sync')).toBe(true);
    }
    expect(pairSrc('.rgp-item')).toEqual(pairSrc('.rgp-banner'));
    // A CLEAN SPLIT (owner 2026-12-03: "Give it a clean line"): the left and right pictures, cut by the stylesheet's clip
    // paths with a gold seam, and no fade between them.
    expect(qa('.rgp-banner .rgp-pairart > img').map((i) => i.className)).toEqual(['rgp-pairart-a', 'rgp-pairart-b']);
    const pcss = here('./gamesPages.css');
    expect(pcss).toMatch(/\.rgp-pairart-a \{[^}]*clip-path: polygon/);
    expect(pcss).toMatch(/\.rgp-pairart::after \{[^}]*var\(--ph-gold-hi\)/);
    expect(pcss).toMatch(/\.rgp-pairart > img \{[^}]*mask-image: none/);
    // THE TEAM LINE: the team's name big, each player as a medallion with their name and hero; a "Team" heading on the boards.
    expect(qa('.rgp-banner .rgp-mate .rgp-matename').map((n) => n.textContent)).toEqual(['IonLime', 'iamsam']);
    expect(qa('.rgp-banner .rgp-mate .rgp-matehero').map((n) => n.textContent)).toEqual([HEROES[0]!.name, HEROES[1]!.name]);
    expect(qa('.rgp-banner img.rgp-medal')).toHaveLength(2);
    // ONE header row over the boards ("Team" and the hint), no stacked "Showing" line; each board labelled with a medallion.
    expect(qa('.rgp-duosboards .lp-showing').map((n) => n.querySelector('.lp-showing-v')?.textContent)).toEqual(['Team']);
    expect(q('.rgp-duosboards .lp-showing-l')).toBeNull();
    expect(qa('.rgp-duosboards .dh-board-l img.rgp-medal')).toHaveLength(2);
    // The Ranked tab's single hero keeps its one picture.
    expect(qa('.rgp-mostart')).toHaveLength(1);
    // THE DUOS ROW KEEPS THE RANKED ROW'S STRUCTURE (the 2026-12-03 regression: the pair took the row's flow, pushing the
    // place and names into its right half with no art): the same children in the same order, the art first and out of the
    // flow, then the place, then the names; both pictures carry a real src.
    const shape = (row: Element): string[] => [...row.children].map((c) => [...c.classList].filter((k) => k !== 'rgp-pairart' && !k.startsWith('b-')).sort().join('.'));
    const duosRow = q('.rgp-item')!;
    const duosShape = shape(duosRow);
    expect(qa('.rgp-item > .rgp-pairart > img').map((i) => i.getAttribute('src'))).toEqual([expect.stringMatching(/\S/), expect.stringMatching(/\S/)]);
    expect(duosRow.firstElementChild!.classList.contains('rgp-pairart')).toBe(true);
    ui.unmount();
    ui = mount(<RecentGamesPh {...props()} />);
    expect(duosShape).toEqual(shape(q('.rgp-item')!));
    // ...and the stylesheet takes the pair out of the row's flow, over the row's "non-picture children sit in the flow" rule.
    const css = here('./gamesPages.css');
    const flowRule = css.indexOf('.rgp-item > :not(img) { position: relative');
    const pairRule = css.indexOf('.rgp-item > .rgp-pairart, .rgp-banner > .rgp-pairart { position: absolute;');
    expect(flowRule).toBeGreaterThan(-1);
    expect(pairRule).toBeGreaterThan(flowRule);
    ui.unmount();
    ui = mount(<RecentGamesPh {...p} />);
    const scopeBtns = qa('.rgp-duos-scope .phk-segbtn');
    expect(scopeBtns.map((n) => [n.textContent, n.getAttribute('aria-pressed')])).toEqual([['Everyone', 'true'], ['Mine', 'false']]);
    act(() => { scopeBtns[1]!.click(); });
    expect(onDuosMine).toHaveBeenCalledWith(true);
    expect(qa('.phk-pageactions .rgp-filters .phk-segbtn').map((n) => n.textContent)).toContain('All heroes');
    // A hero filter with no match says so; a public feed with no games at all says that.
    ui.render(<RecentGamesPh {...p} duosRows={[]} heroFilter={H[2]!} />);
    expect(q('.phk-emptytitle')?.textContent).toBe('No games with this hero');
    ui.render(<RecentGamesPh {...p} duosRows={[]} duosTotal={0} />);
    expect(q('.phk-emptytitle')?.textContent).toBe('No Ranked Duos games yet');
    // The public read failed: your own games, and no switch.
    ui.render(<RecentGamesPh {...p} duosPublic={false} duosToggle={false} />);
    expect(q('.rgp-duos-scope')).toBeNull();
    expect(q('.rgp-strip .phk-statlbl')?.textContent).toBe('Games, yours');
  });
  it('R-DUOS-GAME-TEAM-BOARDS-01: a press on a player shows THAT TEAM\'s two boards under the stats row; your own team is the default', () => {
    const b = { round: 9, tier: 3, minions: [] };
    const HH = HEROES.slice(0, 6).map((h) => h.id);
    const record = buildDuosHistory({
      mode: 'ranked_duos', endRound: 9, teams: [
        { team: 'b', kind: 'live', name: 'Citrus', placement: 1, members: [{ seat: 'p3', userId: 'lime', name: 'IonLime', heroId: HH[2]!, board: b }, { seat: 'p4', userId: 'oz', name: 'Orangez', heroId: HH[3]!, board: b }] },
        { team: 'a', kind: 'live', placement: 2, outRound: 9, members: [{ seat: 'p1', userId: 'me', name: 'Drakko', heroId: HH[0]!, board: b }, { seat: 'p2', userId: 'lem', name: 'LEMON', heroId: HH[1]!, board: b }] },
        { team: 'c', kind: 'pair', placement: 3, outRound: 7, members: [{ seat: 'c0', name: 'Cy', heroId: HH[4]!, board: b }, { seat: 'c1', name: 'Di', heroId: HH[5]!, board: null }] },
      ],
    });
    const row = asDuosGameRow({ match_id: 'm1', mode: 'ranked_duos', started_at: '2026-12-03T20:00:00Z', completed_at: '2026-12-03T20:30:00Z', end_round: 9,
      rank: { divisionBefore: 4, pointsBefore: 50, divisionAfter: 4, pointsAfter: 61, delta: 11, promoted: false, demoted: false }, record })!;
    ui = mount(<RecentGamesPh {...props({ tab: 'duos', duosRows: [row], duosTotal: 1, myId: 'me', duosSummary: duosSummaryOf([row], 'me') })} />);
    const who = (): string[] => qa('.rgp-duosboards .dh-board-who').map((n) => n.textContent ?? '');
    const labels = (): string[] => qa('.rgp-detail .rgp-facts .phk-statlbl').map((n) => n.textContent ?? '');
    const values = (): string[] => qa('.rgp-detail .rgp-facts .phk-statval').map((n) => n.textContent ?? '');
    const lit = (): string[] => qa('.dh-team.on .dh-team-name').map((n) => n.textContent ?? '');
    // Default: your team, both boards, your team's card lit, the stats row ABOVE the boards.
    expect(who()).toEqual(['You', 'LEMON']);
    expect(lit()).toEqual(['Your team']);
    const facts = q('.rgp-detail .rgp-facts')!;
    expect(facts.compareDocumentPosition(q('.rgp-duosboards .dh-boards')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(labels()).toEqual(['Place', 'Rank', 'Played', 'Length', 'Rounds', 'Mode', 'Points']);
    expect(values()[0]).toBe('2nd of 3');
    // A press on IonLime: Citrus's two boards, stacked the same way, their card lit; "Showing" names the team.
    const tile = (name: string): HTMLElement => qa('.dh-tile').find((n) => n.textContent?.includes(name)) as HTMLElement;
    act(() => { tile('IonLime').click(); });
    expect(who()).toEqual(['IonLime', 'Orangez']);
    expect(qa('.rgp-duosboards .dh-boards.dh-seats .dh-board')).toHaveLength(2);
    expect(lit()).toEqual(['Citrus']);
    expect(q('.rgp-duosboards .lp-showing-l')?.textContent).toBe('Showing');
    expect(q('.rgp-duosboards .lp-showing-v')?.textContent).toBe('Citrus, winner');
    expect(qa('.dh-tile[aria-pressed="true"]').map((n) => n.querySelector('.lp-chip-name')?.textContent)).toEqual(['IonLime', 'Orangez']);
    // The stats follow the team: its place; no rank or points (the record keeps only the featured team's); the game's own stay.
    expect(labels()).toEqual(['Place', 'Played', 'Length', 'Rounds', 'Mode']);
    expect(values()[0]).toBe('1st of 3');
    // Orangez (the same team) changes nothing; the team's card itself picks a team; a board that was not recorded says so.
    act(() => { tile('Orangez').click(); });
    expect(who()).toEqual(['IonLime', 'Orangez']);
    act(() => { (qa('.dh-team').find((n) => n.textContent?.includes('Cy and Di')) as HTMLElement).click(); });
    expect(who()).toEqual(['Cy', 'Di']);
    expect(lit()).toEqual(['Cy and Di']);
    expect(q('.rgp-duosboards .lp-showing-v')?.textContent).toBe('Cy and Di, out on round 7');
    // Your own player returns to the default; so does Back.
    act(() => { tile('LEMON').click(); });
    expect(who()).toEqual(['You', 'LEMON']);
    expect(q('.rgp-duosboards .lp-showing-l')).toBeNull();
    expect(labels()).toContain('Points');
    act(() => { tile('IonLime').click(); });
    act(() => { (q('.rgp-duosboards .lp-back') as HTMLElement).click(); });
    expect(who()).toEqual(['You', 'LEMON']);
    expect(lit()).toEqual(['Your team']);
  });
  it('the Duos strip shows the last 30 placements on the 1st to 4th scale, newest on the right', () => {
    const marks = Array.from({ length: 35 }, (_, i) => ({ place: (i % 4) + 1, band: (['won', 'top4', 'lost', 'lost'] as const)[i % 4] }));
    ui = mount(<Strip s={{ games: 35, avgPlace: 2.5, top: 0.5, topLabel: 'Top 2', wins: 9, hero: null, tribe: null, marks, scale: 4, cut: 2 }} gamesLabel="Games, all teams" label="x" />);
    expect(q('.rgp-spark .rgp-k')?.textContent).toBe('Last 30 placements, newest on the right');
    const gems = qa('.rgp-gem');
    expect(gems).toHaveLength(30);
    // The newest (the last mark, 35th: place 3) sits at the right, a 4th at the foot of the plot, a 1st at its head.
    expect(gems[29]!.className).toBe('rgp-gem lost');
    expect(gems[29]!.style.left).toBe('98%');
    expect(qa('.rgp-gem.won').every((g) => g.style.top === '10%')).toBe(true);
    expect(qa('.rgp-sp-ax b').map((b) => [b.textContent, b.style.top])).toEqual([['1st', '10%'], ['2nd', `${10 + 80 / 3}%`], ['4th', '90%']]);
  });
  it('the banner does not repeat the big ordinal: only a win says it in words', () => {
    ui = mount(<RecentGamesPh {...props({ picked: 'k1' })} />);
    expect(q('.rgp-ord.big')?.textContent).toBe('5th');
    expect(q('.rgp-verdict')).toBeNull();
    ui.render(<RecentGamesPh {...props({ picked: 'k0' })} />);
    expect(q('.rgp-verdict')?.textContent).toBe('Victory');
  });
  it('the ledger is chunky gems with no line, the latest 30 at most', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ r: game(i, (i % 8) + 1, H[0]!), key: `m${i}`, mine: false, skins: null }));
    ui = mount(<RecentGamesPh {...props({ rows: many })} />);
    expect(qa('.rgp-gem').length).toBe(30);
    expect(q('.rgp-spark polyline')).toBeNull();
  });
  it('the first game waits for its lobby on a plain plate, then opens with ghost tiles if the read is slow', () => {
    vi.useFakeTimers();
    lobbyRead.hang = true;
    ui = mount(<RecentGamesPh {...props()} />);
    expect(q('.rgp-hold')).not.toBeNull();
    expect(q('.rgp-banner')).toBeNull();
    act(() => { vi.advanceTimersByTime(HOLD_MS); });
    lobbyRead.hang = false;
    vi.useRealTimers();
    expect(qa('.rgp-lobby .rgp-ghost').length).toBe(8);
    expect(q('.rgp-lobby')?.getAttribute('aria-busy')).toBe('true');
    expect(q('.lp-showing-v')?.textContent).toBe("Player0's final board");
    expect(ui.container.textContent).not.toMatch(/Final board/);
  });
  it('a pick moves the list at once and keeps the old game open until the new one is ready', () => {
    ui = mount(<RecentGamesPh {...props({ picked: 'k0' })} />);
    lobbyRead.hang = true;
    ui.render(<RecentGamesPh {...props({ picked: 'k1' })} />);
    lobbyRead.hang = false;
    expect(q('.rgp-item.sel .phk-rowtitle')?.textContent).toBe('Player1');
    expect(q('.rgp-name')?.textContent).toBe('Player0');
  });
  it('a tab switch keeps the page up on the last feed until the next one lands', () => {
    ui = mount(<RecentGamesPh {...props()} />);
    ui.render(<RecentGamesPh {...props({ tab: 'practice', state: 'loading', rows: [] })} />);
    expect(q('.phk-page')?.classList.contains('stale')).toBe(true);
    expect(qa('.rgp-item').length).toBe(3);
    expect(q('.rgp-strip')).not.toBeNull();
    expect(q('.rgp-filters')).not.toBeNull();
    expect(q('.phk-tab.on')?.textContent).toBe('Practice');
    expect(q('.phk-empty')).toBeNull();
  });
  it('paints a screenful of rows first, then the rest, and always the picked row', () => {
    vi.useFakeTimers();
    const many = Array.from({ length: 40 }, (_, i) => ({ r: game(i, (i % 8) + 1, H[0]!), key: `m${i}`, mine: false, skins: null }));
    ui = mount(<RecentGamesPh {...props({ rows: many })} />);
    expect(qa('.rgp-item').length).toBe(FIRST_ROWS);
    act(() => { vi.advanceTimersByTime(400); });
    vi.useRealTimers();
    expect(qa('.rgp-item').length).toBe(40);
  });
  it('the page stays invisible until its first frame is drawn, then fades in as one', () => {
    const css = here('./gamesPages.css');
    expect(css).toMatch(/\.phk-page\.rgp:not\(\.phc-pg\):not\(\[data-in\]\) \{ opacity: 0; animation: ph-reveal [^;]+ forwards; \}/); // Recent Games' own, with a release that needs no script
    expect(here('./RecentGamesPh.tsx')).toMatch(/setAttribute\('data-in', ''\)/);
  });
  it('the detail column never scrolls sideways (a phone: the hidden hover bubble must not widen it)', () => {
    const css = here('./gamesPages.css');
    expect(css).toMatch(/\.rgp-detailcol \{[^}]*overflow-x: hidden/);
    expect(css).toMatch(/html\[data-touch-small\] \.rgp-tip\.gtip\[data-tip\]:not\(\.tt-on\)::after \{ display: none; \}/);
  });
  it('names a placement in words', () => {
    // The production list's placement style (owner ruling 2026-11-03): band-coloured ordinal text, a crown on a win, no crest.
    ui = mount(<RecentGamesPh {...props()} />);
    expect(qa('.rgp-item .rgp-ord').map((n) => `${n.className.match(/b-\w+/)?.[0]} ${n.textContent}`)).toEqual(['b-won 1st', 'b-lost 5th', 'b-top4 3rd']);
    expect(qa('.rgp-item .rgp-crown').length).toBe(1);
    expect(q('.rgp-item .phk-place')).toBeNull();
    expect(placeWords(1)).toBe('Victory');
    expect(placeWords(4)).toBe('4th place');
    expect(placeWords(null)).toBe('No placement');
  });
});

const live = (i: number, over: Partial<LiveGameRow> = {}): LiveGameRow => ({
  game_id: `g${i}`, display_name: `Live${i}`, hero_id: H[i % 3]!, cosmetics: null, division_index: 6, rank_points: 20, rating: 1500,
  round: 5, phase: 'shop', placement: null, spectators: 2, started_at: '', mode: null, live_host: 'cf:rev', ...over,
});
const lprops = (over: Partial<LiveGamesPhProps> = {}): LiveGamesPhProps => ({
  offline: false, rows: [live(0), live(1, { spectators: 20 }), live(2, { phase: 'end', placement: 1 })], total: 3, failed: false, error: null,
  featured: null, hot: [], extra: null, joining: null, showOpp: false,
  onWatch: vi.fn(), onAutoDirector: vi.fn(), onPage: vi.fn(), onRecent: vi.fn(), onPlay: vi.fn(), ...over,
});

describe('Live Games on the shell (the broadcast hub, R-LIVE-ROOM-LIST-01)', () => {
  it('lists every game in the grid; the whole row is the Watch button, no WATCH word (Full at the cap, Ended when over)', () => {
    const p = lprops();
    ui = mount(<LiveGamesPh {...p} />);
    expect(q('.phk-pagetitle h1')?.textContent).toBe('Live Games');
    expect(qa('.lvr-row').length).toBe(3);
    expect(qa('.lvr-row-name').map((n) => n.textContent)).toEqual(['Live0', 'Live1', 'Live2']);
    const rows = qa('.lvr-row') as HTMLButtonElement[];
    expect(rows.map((b) => b.tagName)).toEqual(['BUTTON', 'BUTTON', 'BUTTON']); // a real button: Enter and Space work
    expect(rows.map((b) => b.getAttribute('aria-label'))).toEqual(['Watch Live0', 'Live1, Full', 'Live2, Ended']);
    expect(rows.map((b) => b.disabled)).toEqual([false, true, true]);
    expect(qa('.lvr-go')).toHaveLength(0);
    expect(rows.some((b) => /watch/i.test(b.textContent ?? ''))).toBe(false);
    expect(qa('.lvr-why').map((s) => s.textContent)).toEqual(['Full', 'Ended']);
    expect(rows.every((b) => !b.hasAttribute('title') && !b.querySelector('button, a, [title]'))).toBe(true); // nothing inside fights the click
    rows[0]!.click();
    expect(p.onWatch).toHaveBeenCalledWith(p.rows![0]);
    rows[1]!.click();
    expect(p.onWatch).toHaveBeenCalledTimes(1);
    expect(q('.lvr-count')?.textContent).toBe('3 live now');
  });
  it('the featured banner watches, and Auto-Director hands the game to the director', () => {
    const f = live(4, { round: 13, status: { v: 1, mode: 'ranked', hero: null, round: 13, phase: 'shop', health: 9, armor: 0, tier: 6, place: { rank: 1, left: 2 }, vs: null } });
    const p = lprops({ featured: f, rows: [f, live(0)] });
    ui = mount(<LiveGamesPh {...p} />);
    expect(q('.lvr-feat-title')?.textContent).toBe('Live4');
    // Data, not narration (R-SPECTATE-COPY-01): the tag, round and phase, Health, tier, and the place as a number (a Final 2 only).
    expect(q('.lvr-feat-sub')).toBeNull();
    expect(q('.lvr-feat .lvr-tag')?.textContent).toBe('Final 2');
    expect(qa('.lvr-feat-stats > *').map((n) => n.textContent)).toEqual(['R13 · Shop', '9', 'Tier 6', '1st']);
    expect(q('.lvr-feat')?.textContent).not.toMatch(/one fight|of 2|Featured|watching now/);
    const [watchBtn, auto] = qa('.lvr-feat-acts .phk-btn');
    watchBtn!.click();
    expect(p.onWatch).toHaveBeenCalledWith(f);
    auto!.click();
    expect(p.onAutoDirector).toHaveBeenCalledWith(f);
  });
  it('shows the first eight games, then See all opens the rest', () => {
    const many = Array.from({ length: 12 }, (_, i) => live(i));
    const p = lprops({ rows: many, total: 12 });
    ui = mount(<LiveGamesPh {...p} />);
    expect(qa('.lvr-row:not(.lvr-seeall)').length).toBe(8);
    const all = q('.lvr-seeall') as HTMLButtonElement;
    expect(all.textContent).toBe('See all 12');
    act(() => all.click());
    expect(qa('.lvr-row:not(.lvr-seeall)').length).toBe(12);
  });
  it('is never a dead end: no games points at Recent Games', () => {
    const p = lprops({ rows: [], total: 0 });
    ui = mount(<LiveGamesPh {...p} />);
    const [replays, play] = qa('.phk-empty .phk-btn');
    expect(replays!.textContent).toBe('Watch replays');
    replays!.click();
    expect(p.onRecent).toHaveBeenCalled();
    play!.click();
    expect(p.onPlay).toHaveBeenCalled();
    expect(liveCountText(LIVE_PAGE, 0)).toBe(`${LIVE_PAGE}+ live now`);
  });
  it('a player with no name leads with their hero, never the bare placeholder', () => {
    expect(liveRowNames('Player', 'Soren', false, false)).toEqual({ title: 'Soren', sub: 'Anonymous player' });
    expect(liveRowNames('Player', 'Soren', false, true)).toEqual({ title: 'Anonymous player', sub: null });
    expect(liveRowNames('IonLime', 'Soren', false, false)).toEqual({ title: 'IonLime', sub: 'Soren' });
    expect(liveRowNames('Ann vs Bob', 'Soren', true, false)).toEqual({ title: 'Ann vs Bob', sub: null });
  });
});

describe('the gate and the UI rules', () => {
  it('draws the kit pages only behind the switch, lazily, and never in production', () => {
    expect(here('../../RecentGames.tsx')).toMatch(/= lazy\(\(\) => import\('\.\/partyHome\/pages\/RecentGamesPh'\)/);
    expect(here('../../RecentGames.tsx')).toMatch(/if \(shell && RecentGamesPh\)/);
    expect(here('../../live/LiveGames.tsx')).toMatch(/= lazy\(\(\) => import\('\.\.\/partyHome\/pages\/LiveGamesPh'\)/);
    expect(here('../../live/LiveGames.tsx')).toMatch(/if \(shell && LiveGamesPh\)/);
  });
  it('keeps to the UI rules: no native tooltips, no cursor, nothing looping, no em dashes, no Oath', () => {
    const tsx = [here('./RecentGamesPh.tsx'), here('./LiveGamesPh.tsx')].join('\n');
    const css = here('./gamesPages.css');
    expect(tsx).not.toMatch(/<[a-z][a-z0-9]*\s[^>]*\stitle=/);
    // Only the gauntlet form; never a plain keyword.
    for (const m of css.matchAll(/cursor:[^;]*/g)) expect(m[0]).toMatch(/var\(--cursor-(default|open|closed)\)/);
    expect(css).not.toMatch(/infinite/);
    for (const m of tsx.matchAll(/'([^'\n]*)'|>([^<>{}\n]+)</g)) {
      const s = m[1] ?? m[2] ?? '';
      expect(s).not.toMatch(/—|\s--\s/);
      expect(s).not.toMatch(/\b(Oath|climb)\b/i);
    }
  });
});
