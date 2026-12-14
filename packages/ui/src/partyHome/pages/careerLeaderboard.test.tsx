// @vitest-environment jsdom
/**
 * THE CAREER + LEADERBOARD ON THE APP SHELL (R-PH-PRODUCTION-01). Renders PhCareer and PhLeaderboard from
 * fixture props and pins: the shared PhPage head (same heading for every page), the five Career views as tabs (Trends
 * now a tab), every profile number still on the page, the Heroes grid opening a hero's games, the Leaderboard podium in
 * 2nd / 1st / 3rd order with every row opening that player's Career, your row marked, your standing pinned when you are
 * off the board; and that both views load lazily. Plus the UI rules:
 * no native tooltips, no bare cursor, no looping animation, no em dash / Oath / climb in player text.
 */
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mount } from '../../renderedText.mount';
import { PhCareer, type PhCareerProps } from './career/PhCareer';
import { GameSplitPh } from './gameView';
import { PhLeaderboard, teamLabel, type PhLeaderboardProps } from './leaderboard/PhLeaderboard';
import { AVATAR_ART, avatarSrc, heroThumb } from '../../art';
import { putSocial } from '../../socialCache';
import { heroPortrait } from '../../skins/skins';
import { DUOS_RANKINGS_KEY } from '../../versus/DuosBoards';
import type { DuosLeaderboardRow } from '../../versus/versusRemote';
import type { RankedRow } from '../../Rankings';
import type { HeroCareer } from '../../careerData';

HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');

const hero = (heroId: string, runs: number): HeroCareer => ({ heroId, runs, winRate: 50, avgPlacement: 4.2, netMmr: 12, ratedGames: 2 } as unknown as HeroCareer);

const VIEW: PhCareerProps['history']['view'] = {
  label: 'Match history', selected: 'r1', onPick: vi.fn(),
  items: [{ key: 'r1', place: 3, band: 'top4', title: 'Orangez', sub: 'Robin', delta: 6, label: '3rd, Robin' }],
  detailOf: () => ({ place: 3, who: 'Orangez', heroName: 'Robin', record: '7-7', recordTone: 'up', rank: null, facts: [], match: null, own: false, skins: null, runes: [], replay: null }),
  ready: () => true, load: () => Promise.resolve(),
};

function careerProps(over: Partial<PhCareerProps> = {}): PhCareerProps {
  return {
    own: false, name: 'Orangez', loading: false, ready: true, back: null, title: null, addFriend: null, pageState: null, profileArt: undefined, favoriteHero: 'Robin',
    level: { level: 157, into: 365, next: 500, fraction: 0.73 }, onCreateAccount: null,
    stats: { games: 141, firsts: 66, top4Pct: 74, losses: 37, avgPlacement: 3, tribe: 'Demon' },
    rank: { divisionIndex: 15, points: 94 }, mmr: 3844, rankPending: false, userId: null,
    tab: 'history', onTab: vi.fn(), achievementsOn: true, tabSub: 'Last 50 runs',
    history: { filter: null, state: null, view: VIEW },
    heroes: { list: [hero('robin', 13), hero('albus', 3)], sort: 'games', onSort: vi.fn(), onPick: vi.fn(), art: () => undefined, state: null },
    trends: { window: 30, onWindow: vi.fn(), body: <div className="charts">charts</div> },
    practice: { state: null, view: null },
    achievements: null,
    ...over,
  };
}

const row = (i: number, over: Partial<RankedRow> = {}): RankedRow => ({
  userId: `u${i}`, author: `Player${i}`, discriminator: String(1000 + i), rating: 2000 - i * 100, gamesPlayed: 50 - i,
  favoriteHero: 'robin', rank: undefined, ...over,
} as RankedRow);

function boardProps(over: Partial<PhLeaderboardProps> = {}): PhLeaderboardProps {
  return {
    rows: [1, 2, 3, 4, 5].map((i) => row(i)), rowsShown: 10, remote: true, versusOn: true, board: 'solo', onBoard: vi.fn(),
    myId: null, myName: 'Me', myDisc: '0001', myRank: null, myAvatar: null, myLoadout: null, showOpp: false, onOpen: vi.fn(), onRetry: vi.fn(), ...over,
  };
}

describe('Career on the app shell', () => {
  it('uses the shared page head and offers every view as a tab, Trends included', () => {
    const m = mount(<PhCareer {...careerProps()} />);
    expect(m.container.querySelector('.phk-pagehead h1')?.textContent).toBe('Orangez');
    expect(m.container.querySelector('.phk-eyebrow')?.textContent).toBe('Career');
    const tabs = [...m.container.querySelectorAll('.phk-pagetabs [role=tab]')].map((t) => t.textContent);
    expect(tabs).toEqual(['Match History', 'Heroes', 'Trends', 'Practice', 'Achievements']);
    m.unmount();
  });
  it('shows the name in its own case (no forced capitals in the markup)', () => {
    const m = mount(<PhCareer {...careerProps({ name: 'VerdantBear35' })} />);
    expect(m.container.querySelector('.phk-pagehead h1')?.textContent).toBe('VerdantBear35');
    m.unmount();
  });
  it('keeps every profile number on the strip: level, the rank + MMR, the six career stats', () => {
    const m = mount(<PhCareer {...careerProps()} />);
    const text = m.container.textContent ?? '';
    for (const s of ['141', '66', '74%', '37', 'Demon', 'MMR']) expect(text).toContain(s);
    expect(m.container.querySelector('.phc-strip .rankbar')).not.toBeNull();
    expect(m.container.querySelector('.phc-rankcell .phc-mmr .phc-season')?.textContent, 'the season the MMR belongs to (R-RANK-SEASON-01)').toBe('Season 0 - Pre Alpha');
    expect(m.container.querySelector('.rgp-item')?.textContent).not.toContain('+6'); // Recent Games' row: no rating change on it any more (owner 2026-11-06)
    expect(m.container.querySelector('.rgp-banner')).not.toBeNull();
    m.unmount();
  });
  it('a hero card opens that hero’s games; the sort and the trend window reach their handlers', () => {
    const p = careerProps({ tab: 'heroes' });
    const m = mount(<PhCareer {...p} />);
    const cards = m.container.querySelectorAll<HTMLButtonElement>('.phc-hero');
    expect(cards).toHaveLength(2);
    act(() => { cards[0]!.click(); });
    expect(p.heroes.onPick).toHaveBeenCalledWith('robin');
    act(() => { [...m.container.querySelectorAll<HTMLButtonElement>('.phk-segbtn')].find((b) => b.textContent === 'Net MMR')!.click(); });
    expect(p.heroes.onSort).toHaveBeenCalledWith('mmr');
    m.render(<PhCareer {...p} tab="trends" />);
    expect(m.container.querySelector('.charts')).not.toBeNull();
    act(() => { [...m.container.querySelectorAll<HTMLButtonElement>('.phk-segbtn')].find((b) => b.textContent === '7d')!.click(); });
    expect(p.trends.onWindow).toHaveBeenCalledWith(7);
    m.unmount();
  });
  it('a whole-page state replaces the grid and keeps its one action', () => {
    const onClick = vi.fn();
    const m = mount(<PhCareer {...careerProps({ pageState: { title: 'Sign in to see your career', body: 'x', action: { label: 'Sign in', onClick } } })} />);
    expect(m.container.querySelector('.phc-strip')).toBeNull();
    act(() => { [...m.container.querySelectorAll('button')].find((b) => b.textContent === 'Sign in')!.click(); });
    expect(onClick).toHaveBeenCalled();
    m.unmount();
  });
});

describe('Career match history', () => {
  it('the list moves at once; the old game stays up until the new one is in hand, and neighbours are read ahead', async () => {
    let finish!: () => void;
    const load = vi.fn((key: string) => (key === 'b' ? new Promise<void>((r) => { finish = r; }) : Promise.resolve()));
    let inHand = false;
    const item = (key: string, title: string) => ({ key, place: 3, band: 'top4' as const, title, label: title });
    const detailOf = (key: string) => ({ ...VIEW!.detailOf('r1')!, who: key === 'a' ? 'First game' : 'Second game' });
    const view = (selected: string) => ({ label: 'Match history', selected, onPick: vi.fn(), items: [item('a', 'A'), item('b', 'B'), item('c', 'C')], detailOf, ready: (k: string) => k === 'a' || inHand, load });
    const m = mount(<GameSplitPh view={view('a')} />);
    expect(load).toHaveBeenCalledWith('b'); // read ahead
    m.render(<GameSplitPh view={view('b')} />);
    expect(m.container.querySelector('.rgp-name')?.textContent).toBe('First game');
    inHand = true;
    await act(async () => { finish(); await Promise.resolve(); await Promise.resolve(); });
    expect(m.container.querySelector('.rgp-name')?.textContent).toBe('Second game');
    m.unmount();
  });
});

describe('Career arrival and way back', () => {
  it('holds the whole page until the view is ready, then one fade', () => {
    const m = mount(<PhCareer {...careerProps({ ready: false })} />);
    expect(m.container.querySelector('.phc-pg.hold')).not.toBeNull();
    m.render(<PhCareer {...careerProps({ ready: true })} />);
    expect(m.container.querySelector('.phc-pg.hold')).toBeNull();
    expect(m.container.querySelector('.phc-pg.arrive')).not.toBeNull();
    m.unmount();
  });
  it('another player reached from Recent Games has a way back', () => {
    const onClick = vi.fn();
    const m = mount(<PhCareer {...careerProps({ back: { label: 'Back to Recent Games', onClick } })} />);
    act(() => { m.container.querySelector<HTMLButtonElement>('.phk-back')!.click(); });
    expect(onClick).toHaveBeenCalled();
    m.unmount();
  });
});

describe('a hidden page always has a release (round 16: Career stayed at opacity 0 for good)', () => {
  it('no gate that hides a page can catch the Career, and each hide reveals itself with no script', () => {
    const all = `${here('./gamesPages.css')}\n${here('./career/phCareer.css')}`;
    // Every rule that sets a whole page to opacity 0.
    const hides = [...all.matchAll(/([^{}\n]*\.(?:phk-page|phc-pg)[^{}\n]*)\{([^{}]*opacity: 0;[^{}]*)\}/g)];
    expect(hides.length).toBeGreaterThanOrEqual(2);
    for (const [, sel, body] of hides) {
      expect(body).toMatch(/animation: ph-reveal [^;]+ forwards/);
      if (/\.phk-page\.rgp/.test(sel!)) expect(sel).toContain(':not(.phc-pg)');
    }
    expect(all).toMatch(/@keyframes ph-reveal \{ to \{ opacity: 1; \} \}/);
  });
  it('the hold lifts at its cap even if the data never comes', () => {
    vi.useFakeTimers();
    try {
      const m = mount(<PhCareer {...careerProps({ ready: false })} />);
      expect(m.container.querySelector('.phc-pg.hold')).not.toBeNull();
      act(() => { vi.advanceTimersByTime(400); });
      expect(m.container.querySelector('.phc-pg.hold')).toBeNull();
      m.unmount();
    } finally { vi.useRealTimers(); }
  });
});

describe('Career loading', () => {
  it('a cold read holds the final layout with ghosts, naming the player, with no spinner or loading words', () => {
    const m = mount(<PhCareer {...careerProps({ loading: true, history: { filter: null, state: null, view: null } })} />);
    expect(m.container.querySelector('.rgp-split[aria-busy]')?.getAttribute('aria-label')).toBe("Loading Orangez's games");
    expect(m.container.querySelectorAll('.rgp-rowghost').length).toBeGreaterThan(0);
    expect(m.container.textContent).not.toMatch(/Loading|Fetching/);
    m.render(<PhCareer {...careerProps()} />);
    expect(m.container.querySelector('.phc-main.fadein')).not.toBeNull(); // one soft fade after a wait
    m.unmount();
  });
});

describe('Leaderboard on the app shell', () => {
  it('stands the top three as a podium (2nd, 1st, 3rd) and lists the rest; every row opens that career', () => {
    const p = boardProps();
    const m = mount(<PhLeaderboard {...p} />);
    expect(m.container.querySelector('.phk-pagehead h1')?.textContent).toBe('Leaderboard');
    const pods = [...m.container.querySelectorAll('.phl-pod')].map((e) => e.querySelector('.phl-podname')?.textContent);
    expect(pods).toEqual(['Player2', 'Player1', 'Player3']); // one name format: no #tag on screen
    expect(m.container.querySelector('.phl-podbtn')?.getAttribute('aria-label')).toContain('#100');
    const rows = m.container.querySelectorAll<HTMLButtonElement>('.phl-row .phl-rowbtn');
    expect(rows).toHaveLength(2);
    act(() => { rows[0]!.click(); });
    expect(p.onOpen).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u4' }));
    m.unmount();
  });
  it('marks your row, or pins your standing when you are off the board', () => {
    const m = mount(<PhLeaderboard {...boardProps({ myId: 'u5' })} />);
    // Marked by the highlight plate alone: no "You" chip (owner rule).
    expect(m.container.querySelector('.phl-row.me')).not.toBeNull();
    expect(m.container.querySelector('.phk-chip')).toBeNull();
    expect(m.container.querySelector('.phl-mepin')).toBeNull();
    m.render(<PhLeaderboard {...boardProps({ myId: 'zz', myRank: { divisionIndex: 3, points: 40 } })} />);
    expect(m.container.querySelector('.phl-mepin')?.textContent).toContain('Outside the top 5'); // what is listed, not the board's size
    m.unmount();
  });
  it('names a Duos team without "Player & Player": its name, its players, or an unnamed team', () => {
    const team = (name: string | null, a: string | null, b: string | null): DuosLeaderboardRow => ({
      teamId: 't', name, division: 0, points: 0, demotionReady: false, games: 3,
      players: [a ? { userId: 'a', name: a } : null, b ? { userId: 'b', name: b } : null],
    } as unknown as DuosLeaderboardRow);
    expect(teamLabel(team(null, null, null))).toEqual({ name: 'Unnamed team', sub: '' });
    expect(teamLabel(team('hilton hotels', null, null)).name).toBe('hilton hotels');
    expect(teamLabel(team(null, 'Ann', null)).name).toBe('Ann and a partner');
    expect(teamLabel(team(null, 'Ann', 'Bo'))).toEqual({ name: 'Ann & Bo', sub: '' }); // named once, not twice
    expect(teamLabel(team('hilton hotels', 'Ann', 'Bo')).sub).toBe('Ann and Bo');
  });
  it('the Duos board shows each player’s chosen portrait like Solo, then the hero, then the crest (R-DUOS-LEADERBOARD-REAL-01)', () => {
    const pic = AVATAR_ART.find((a) => a.kind === 'minion')!.id;
    const mine = AVATAR_ART.find((a) => a.kind === 'power')!.id;
    const card = (id: string, avatar: string | null, hero: string | null = 'robin') => ({ userId: id, name: id, discriminator: '1', hero, ...(avatar ? { avatar } : {}) });
    const team = (i: number, a: ReturnType<typeof card>, b: ReturnType<typeof card>): DuosLeaderboardRow =>
      ({ teamId: `t${i}`, name: null, division: 3, points: 50 - i, demotionReady: false, games: 2, players: [a, b] });
    putSocial<DuosLeaderboardRow[]>(DUOS_RANKINGS_KEY, [
      team(1, card('p1', pic), card('p2', pic)), team(2, card('p3', pic), card('p4', pic)), team(3, card('p5', pic), card('p6', pic)),
      team(4, card('a', pic), card('me', null)),            // a portrait; yours from your own profile
      team(5, card('b', null), card('c', null, null)),      // an older function (no avatar): the hero; neither: the crest
    ]);
    const srcs = (m: ReturnType<typeof mount>) => [...m.container.querySelectorAll('.phl-row')].map((r) =>
      [...r.querySelectorAll('.phl-pair .phl-thumb')].map((t) => (t.classList.contains('crest') ? 'crest' : t.querySelector('img')?.getAttribute('src'))));
    const hero = heroThumb(heroPortrait('robin', null))!;
    let m = mount(<PhLeaderboard {...boardProps({ board: 'duos', showOpp: true, myId: 'me', myAvatar: mine })} />);
    expect(srcs(m)).toEqual([[heroThumb(avatarSrc(pic)), heroThumb(avatarSrc(mine))], [hero, 'crest']]);
    // The podium halves use the portraits too.
    expect([...m.container.querySelectorAll('.phl-podhalf')].map((i) => i.getAttribute('src'))).toContain(heroThumb(avatarSrc(pic)));
    expect(hero).not.toBe(heroThumb(avatarSrc(pic)));
    m.unmount();
    // "Show opponent cosmetics" off: their faces are heroes, as on Solo; yours is still your portrait.
    m = mount(<PhLeaderboard {...boardProps({ board: 'duos', showOpp: false, myId: 'me', myAvatar: mine })} />);
    expect(srcs(m)[0]).toEqual([hero, heroThumb(avatarSrc(mine))]);
    m.unmount();
  });
  it('says "Top players" when the board holds fewer than its size', () => {
    const m = mount(<PhLeaderboard {...boardProps()} />);
    expect(m.container.querySelector('.phl-count')?.textContent).toBe('Top players by MMR');
    m.unmount();
  });
  it('an empty or failed read shows the framed "not available right now" panel with Retry, never "no players yet"', () => {
    const p = boardProps({ rows: [] });
    const m = mount(<PhLeaderboard {...p} />);
    expect(m.container.textContent).toContain('not available right now');
    expect(m.container.textContent).not.toMatch(/no ranked players/i);
    act(() => { [...m.container.querySelectorAll('button')].find((b) => b.textContent === 'Retry')!.click(); });
    expect(p.onRetry).toHaveBeenCalled();
    m.unmount();
  });
  it('a new season nobody has played yet says so, with no Retry: the read answered and the board is empty (R-RANK-SEASON-01)', () => {
    const m = mount(<PhLeaderboard {...boardProps({ rows: [], readAnswered: true })} />);
    expect(m.container.textContent).toContain('No ranked players yet this season');
    expect(m.container.textContent).toContain('Finish a Ranked game to take the first spot.');
    expect(m.container.textContent).not.toContain('not available right now');
    expect([...m.container.querySelectorAll('button')].some((b) => b.textContent === 'Retry')).toBe(false);
    m.unmount();
  });
  it('the header names the season: "Season 0 - Pre Alpha" above LEADERBOARD (owner 2026-12-14)', () => {
    const m = mount(<PhLeaderboard {...boardProps()} />);
    expect(m.container.textContent).toContain('Season 0 - Pre Alpha');
    expect(m.container.textContent).not.toContain('Season ranked');
    m.unmount();
  });
  it('sections are Ranked and Aether Cup; Ranked picks Solo / Duos beside the count (R-CUP-05)', () => {
    const p = boardProps();
    const m = mount(<PhLeaderboard {...p} />);
    const tabs = [...m.container.querySelectorAll<HTMLButtonElement>('.phk-pagetabs [role=tab]')];
    expect(tabs.map((t) => t.textContent)).toEqual(['Ranked', 'Aether Cup']);
    act(() => { [...m.container.querySelectorAll<HTMLButtonElement>('.phl-actions button')].find((b) => b.textContent === 'Duos')!.click(); });
    expect(p.onBoard).toHaveBeenCalledWith('duos');
    act(() => { tabs.find((b) => b.textContent === 'Aether Cup')!.click(); });
    expect(p.onBoard).toHaveBeenCalledWith('cup');
    m.unmount();
  });
});

describe('shell pages: production and UI rules', () => {
  it('both views are lazy, and no build leaves them out (R-PH-PRODUCTION-01)', () => {
    expect(here('../../Career.tsx')).toMatch(/const PhCareer = lazy\(\(\) => import\('\.\/partyHome\/pages\/career\/PhCareer'\)/);
    expect(here('../../Rankings.tsx')).toMatch(/const PhLeaderboard = lazy\(\(\) => import\('\.\/partyHome\/pages\/leaderboard\/PhLeaderboard'\)/);
  });
  it('no native tooltips, no own cursor, nothing loops, no em dash / Oath / climb in player text', () => {
    const tsx = [here('./career/PhCareer.tsx'), here('./leaderboard/PhLeaderboard.tsx')].join('\n');
    const css = [here('./career/phCareer.css'), here('./leaderboard/phLeaderboard.css')].join('\n');
    expect(tsx).not.toMatch(/<[a-z][a-z0-9]*\s[^>]*\stitle=/);
    expect(css).not.toMatch(/cursor:(?!\s*var\(--cursor-open\))/); // only the open gauntlet variable, never a keyword
    expect(css).not.toMatch(/infinite/);
    const strings = [...tsx.matchAll(/'([^'\n]*)'/g), ...tsx.matchAll(/>([^<>{}\n]+)</g)].map((x) => x[1] ?? '');
    for (const s of strings) { expect(s).not.toMatch(/—|\s--\s/); expect(s).not.toMatch(/\b(Oath|climb)\b/i); }
  });
});
