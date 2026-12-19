// @vitest-environment jsdom
/**
 * THE CAREER PAGE (owner rebuild 2026-09-19/20) — a jsdom render over three fixture runs from a mocked
 * `fetchMyRuns`: a 1st-place run with a full 7-minion (one gilded) team, two runes and a replay; a 3rd-place
 * run with no board / no runes / a clock but no watchable replay; and a light 7th-place run with no telemetry
 * at all. Pins the three-column layout's contents: the most-played hero in the in-run frame + the four tiles;
 * the Match History BANNERS (head: hero + the MATCH result ‖ outcome block · team: 7 slots · foot: runes ‖ ONE
 * Watch button, live only with a replay); the MMR as a bare number (no delta); the four trend charts (MMR first,
 * plotted raw from each run's settled rating; a run with no stamp is skipped, never a 0) + the 7 / 30 / 90 / All
 * time window toggle (owner ask 2026-09-22); the designed loading / signed-out / offline / empty states; the HEROES tab (a PORTRAIT GRID folded over
 * every run, sortable, NO hover panel; a click opens Match History filtered to that hero; the choice persisted); the three columns sharing one header
 * row; the Seasonal Ranked card as the medal rank (crest in the portrait ring + bar + the scalar caption) — for
 * your own profile and for a VIEWED player (rank handed over on `careerOf.rank`, or fetched by user id, the card
 * holding a quiet ring while that fetch is in flight; the bare number only when neither yields a rank; owner
 * 2026-09-21).
 * A MATCH WIN IS BY PLACEMENT (owner 2026-09-20): top 4 = W, 5th–8th = L — the banner result, the hero
 * panel's record and the Win Rate trend all use it. Also pins what must NOT be there: any board-power stat, a
 * Share button, a rating delta, the old Insight grid, per-hero rows, a native `title` tooltip.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

import { Career } from './Career';
import { useGame } from './store';
import { resetProgressionForTests, useProgression } from './progression/progressionStore';
import { stageHost } from './stage';

const DAY = 86_400_000;
const NOW = Date.now();
const run = (over: Partial<CareerRun>): CareerRun => ({
  id: 1, heroId: 'brackus', at: new Date(NOW).toISOString(), atMs: NOW, wave: 12, wins: 6, losses: 4, draws: 0, placement: 3,
  goldSpent: 80, apt: 25, ratingDelta: 10, ratingAfter: null, seed: 1, dominantTribe: 'beast', mode: 'lobby', board: null, detailed: true, runes: [],
  replayRowId: null, durationMs: null, lobbyStrength: null, ...over,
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
  wave: 15, heroId: 'sable', runes: ['rune_broodpit', 'rune_epic_forge'],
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
  practiceGame({ rowId: 1, heroId: 'brackus', placement: 6, record: { wins: 3, losses: 6, draws: 0 }, wave: 9, createdAt: new Date(NOW - 3 * DAY).toISOString(), practice: { opponents: 'players', botDifficulty: 3, health: 'normal' } }),
];

let ui: Mounted;
const flush = async (): Promise<void> => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const text = (sel: string): string[] => [...ui.container.querySelectorAll(sel)].map((n) => (n.textContent ?? '').trim());
const click = (el: Element | null): void => { act(() => { (el as HTMLElement).click(); }); };

beforeEach(async () => {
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

describe('the left column', () => {
  it('shows the most-played hero in the in-run frame markup (.hero > .f > img.heroimg) with its name plate', () => {
    const frame = ui.container.querySelector('.cv2-left .cv2-heroframe .hero .f');
    expect(frame).not.toBeNull();
    expect(frame!.querySelector('img.heroimg') ?? frame!.querySelector('svg')).not.toBeNull();
    // brackus: 2 of the 3 runs.
    expect(ui.container.querySelector('.cv2-left .cv2-heroname')?.textContent).toBe('Brackus');
    // labelled as the favorite hero (owner 2026-09-28); the player's name is in the page header, large
    expect(ui.container.querySelector('.cv2-left .cv2-favlabel')?.textContent).toBe('Favorite hero');
    expect(ui.container.querySelector('.lbtitle .cv2-name')?.textContent).toBe('Kev');
    expect(ui.container.querySelector('.lbtitle .cv2-kicker')?.textContent).toBe('Your Career');
    expect(ui.container.querySelector('.cv2-left .cv2-playername')).toBeNull(); // not shown twice
  });

  it('prints the five tiles from the server runs: 1st Place Wins · Top 4 Finish · Losses · Avg Placement · Favorite Tribe', () => {
    const labels = text('.cv2-left .cv2-stat-l');
    const values = text('.cv2-left .cv2-stat-v');
    expect(labels).toEqual(['1st Place Wins', 'Top 4 Finish', 'Losses', 'Avg Placement', 'Favorite Tribe']);
    // placements 1, 3, 7 → 1 first; top-4 = 2/3 = 67%; losses (5th–8th) = 1 (the 7th); avg = 11/3 = 3.7;
    // tribes beast, mech, beast → Beast
    expect(values).toEqual(['1', '67%', '1', '3.7', 'Beast']);
    // Losses sits directly under Top 4 Finish (owner ask 2026-09-21) and wears its own icon.
    const tiles = [...ui.container.querySelectorAll('.cv2-left .cv2-stat')];
    // Top 4 Finish, Losses and Avg Placement each wear their painted medallion (owner art 2026-11-03).
    const medalOf = (i: number): string | null | undefined => tiles[i]!.querySelector('.cv2-stat-ico img.menumedal')?.getAttribute('src');
    expect(medalOf(1)).toMatch(/menu\/top4\.webp$/);
    expect(medalOf(2)).toMatch(/menu\/losses\.webp$/);
    expect(medalOf(3)).toMatch(/menu\/avgplacement\.webp$/);
    for (const i of [1, 2, 3]) expect(tiles[i]!.querySelector('.cv2-stat-ico svg')).toBeNull();
    // Favorite Tribe wears that tribe's painted medallion (owner art 2026-11-03), not the flat paw glyph.
    const medal = tiles[4]!.querySelector<HTMLImageElement>('.cv2-stat-ico img.tribemedal');
    expect(medal?.getAttribute('src')).toMatch(/menu\/tribe-beast\.webp$/);
    expect(tiles[4]!.querySelector('.cv2-stat-ico svg')).toBeNull();
  });
});

describe('the column header row', () => {
  it('all three columns start with the SAME header row (Career Stats · the Match History | Heroes tabs · Seasonal Ranked), so their panels start level', () => {
    const heads = [...ui.container.querySelectorAll('.cv2-cols > .cv2-col > .cv2-colhead')];
    expect(heads).toHaveLength(3);
    expect(heads.map((h) => h.textContent)).toEqual(['Career Stats', 'Match HistoryHeroesPracticeLast 3 runs', 'Season 0 - Pre Alpha']);
    // Each column's first panel is the header's next sibling — nothing else sits above a panel in any column.
    for (const h of heads) expect(h.nextElementSibling?.classList.contains('cv2-panel') || h.nextElementSibling?.classList.contains('cv2-list')).toBe(true);
    const tabs = [...ui.container.querySelectorAll<HTMLButtonElement>('.cv2-tabs [role=tab]')];
    expect(tabs.map((t) => t.textContent)).toEqual(['Match History', 'Heroes', 'Practice']);
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
  });
});

describe('Match History', () => {
  // LAYOUT B (owner 2026-10-16): the list on the left, ONE game in full on the right. These pick each game in turn and
  // read its card (the detached card keeps its content after the next pick replaces it).
  const pickRun = (i: number): void => { act(() => { (ui.container.querySelectorAll('.gs-item')[i] as HTMLElement).click(); }); };
  const rowAt = (i: number): Element => { pickRun(i); return ui.container.querySelector('.gs-detail .cv2-row')!; };
  const across = (sel: string): string[] => {
    const out: string[] = [];
    const n = ui.container.querySelectorAll('.gs-item').length;
    for (let i = 0; i < n; i++) { pickRun(i); out.push(...text(`.gs-detail ${sel}`)); }
    pickRun(0);
    return out;
  };
  it('lists the server runs newest first as banners that read head → team → foot: hero + match result, the outcome block, 7 slots, runes, ONE button', () => {
    expect(ui.container.querySelectorAll('.gs-item')).toHaveLength(3);
    expect(ui.container.querySelectorAll('.gs-detail .cv2-row')).toHaveLength(1); // only the open game mounts its card
    expect(text('.gs-item .gs-title')).toEqual(['Sable', 'Brackus', 'Brackus']);
    expect(text('.gs-item .gs-delta')[0]).toBe('+41'); // the rating change rides the list row too
    const rows = [0, 1, 2].map(rowAt);
    expect(ui.container.querySelector('.cv2-sec-sub')?.textContent).toBe('Last 3 runs');
    expect(across('.cv2-row-heroname')).toEqual(['Sable', 'Brackus', 'Brackus']);
    // The record under the name is the MATCH result by placement: 1st + 3rd = WIN, 7th = LOSS (owner 2026-09-20).
    // The GAME CARD (2026-10-16): the match WIN / LOSS is said once, as the card's band (top 4 green, else red) and in
    // the placement's aria-label; there is no separate WIN pill.
    expect(across('.cv2-row-result')).toEqual([]);
    expect(rows.map((r) => r.classList.contains('gc-lost'))).toEqual([false, false, true]);
    expect(rows.map((r) => r.querySelector('.gc-place')?.getAttribute('aria-label'))).toEqual(['Victory, match win', '3rd, match win', '7th, match loss']);
    // The fight record survives only as a small bare "N–M" caption (no "Fights" word — owner 2026-09-21; the
    // aria-label carries the meaning) — never the headline W–L any more.
    // A DRAW is a round too (owner report 2026-09-22: a 14-round run read as "8-3"): the caption carries it as a
    // third number, and only when one happened, so the common case stays two.
    expect(across('.cv2-row-fights')).toEqual(['9–4', '5–5–2', '2–5']);
    expect(rows.map((r) => r.querySelector('.cv2-row-fights')?.getAttribute('aria-label'))).toEqual(['Fights: 9 won, 4 lost', 'Fights: 5 won, 5 lost, 2 drawn', 'Fights: 2 won, 5 lost']);
    expect(ui.container.querySelector('.cv2-row-record')).toBeNull();
    // Reading order inside a GAME CARD (GameCard.tsx, 2026-10-16): placement → hero → actions on the head row, then the
    // lobby picker, the board, the runes row (emblem + name) and the meta line.
    for (const r of rows) {
      const kids = [...r.querySelector('.gc-body')!.children].map((c) => c.className.split(' ')[0]);
      expect(kids.filter((k) => k !== 'gc-runes')).toEqual(['gc-place', 'gc-hero', 'gc-side', 'gc-lobby', 'gc-board', 'gc-meta']);
      expect(r.querySelector('.gc-hero .cv2-heroframe.small .hero .f')).not.toBeNull();
      expect(r.querySelector('.gc-place.cv2-verdict')).not.toBeNull();
      expect(r.querySelector('.cv2-row-team .cv2-row-label'), 'no "Final Team" label over the tiles (owner 2026-09-20)').toBeNull();
      // ONE action button; the lobby standings sit under the open card (no expand chevron since layout B).
      expect(r.querySelectorAll('.gc-actions button')).toHaveLength(1);
      expect(r.querySelectorAll('.cv2-lobbybtn')).toHaveLength(0);
      expect(r.querySelector('.gc-actions .cv2-watch')).not.toBeNull();
    }
    // Row 1 has a FULL board: exactly 7 slots, all real cards, the gilded one wearing the golden frame.
    const team = rows[0]!.querySelectorAll('.cv2-team .cv2-tile');
    expect(team).toHaveLength(7);
    expect(rows[0]!.querySelectorAll('.cv2-team .cv2-tile .card')).toHaveLength(7);
    expect(rows[0]!.querySelectorAll('.cv2-team .cv2-tile.empty')).toHaveLength(0);
    expect(rows[0]!.querySelectorAll('.cv2-team .card.golden')).toHaveLength(1);
    // The cards are the REAL Card (stat badges present, 2-digit stats printed).
    expect(rows[0]!.textContent).toContain('30');
    expect(rows[0]!.textContent).toContain('31');
    // Rows 2 + 3 stored no board → the team slot says so rather than showing seven blanks.
    expect(rows[1]!.querySelector('.cv2-team')).toBeNull();
    expect(rows[1]!.querySelector('.cv2-row-team .cv2-row-none')?.textContent).toMatch(/No final team recorded/);
    expect(rows[2]!.querySelector('.cv2-team')).toBeNull();
  });

  it('the run\'s rune selections: real rune art + name per pick, in pick order; "No runes recorded" otherwise', () => {
    const rows = [0, 1, 2].map(rowAt);
    const runes = [...rows[0]!.querySelectorAll('.cv2-rune')];
    expect(runes.map((r) => r.querySelector('.cv2-rune-name')?.textContent)).toEqual(['Broodpit', 'Epic Forge']);
    expect(runes[0]!.classList.contains('epic')).toBe(true);   // Broodpit is an Epic rune
    expect(runes[1]!.classList.contains('epic')).toBe(false);
    for (const r of runes) {
      expect(r.querySelector('.cv2-rune-disc img.cv2-rune-art, .cv2-rune-disc .cv2-rune-emblem')).not.toBeNull();
      expect(r.getAttribute('title')).toBeNull(); // no native tooltip — the hover panel is ours
    }
    expect(rows[1]!.querySelector('.cv2-rune')).toBeNull();
    expect(rows[1]!.querySelector('.cv2-norunes')?.textContent).toBe('No runes recorded');
    expect(rows[2]!.querySelector('.cv2-norunes')?.textContent).toBe('No runes recorded');
  });

  it('hovering a rune floats its text in a styled panel (portalled, not clipped by the list) and leaving hides it', () => {
    vi.useFakeTimers();
    try {
      const rune = ui.container.querySelector('.cv2-rune') as HTMLElement;
      // React synthesises onMouseEnter/Leave from the bubbling mouseover/mouseout pair.
      act(() => { rune.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body })); });
      expect(document.querySelector('.cv2-rune-tip')).toBeNull(); // a short hover delay first
      act(() => { vi.advanceTimersByTime(200); });
      const tip = document.querySelector('.cv2-rune-tip');
      expect(tip).not.toBeNull();
      expect(tip!.parentElement).toBe(stageHost()); // portalled into the scaled stage (stage.ts)
      expect(tip!.querySelector('.cv2-rune-tip-name')?.textContent).toContain('Broodpit');
      expect(tip!.querySelector('.cv2-rune-tip-kind')?.textContent).toBe('Epic Rune');
      expect(tip!.querySelector('.cv2-rune-tip-body')?.textContent).toMatch(/Avenge \(5\):.*summon.*2 Imps with Taunt/);
      act(() => { rune.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })); });
      expect(document.querySelector('.cv2-rune-tip')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('with SHOW_LOBBY_STRENGTH on, the Lobby % is a fourth labelled fact, only on a run that carries a stamp', async () => {
    lobbyDisplay.show = true;
    try {
      ui.unmount();
      ui = mount(<Career />);
      await flush();
      expect(across('.cv2-meta-l').filter((l) => l !== 'Rounds' && l !== 'Rating')).toEqual(['Played', 'Length', 'Gold spent', 'Lobby', 'Game strength', 'Played', 'Length', 'Gold spent', 'Played', 'Length', 'Gold spent']);
      expect(across('.cv2-row-lobby')).toEqual(['74%']);
    } finally { lobbyDisplay.show = false; }
  });

  it('the outcome block: VICTORY for 1st (green) else the placement; the date, run length and Gold, each labelled; "—" when unknown', () => {
    const rows = [0, 1, 2].map(rowAt);
    const verdicts = rows.map((r) => r.querySelector('.cv2-verdict')!);
    expect(verdicts.map((v) => v.textContent)).toEqual(['1st', '3rd', '7th']);
    expect(verdicts[0]!.classList.contains('won')).toBe(true);
    expect(verdicts[1]!.classList.contains('top4')).toBe(true);
    expect(verdicts[2]!.classList.contains('lost')).toBe(true);
    // The banner's edge carries the same result colour.
    expect(rows.map((r) => r.classList.contains('won'))).toEqual([true, false, false]);
    // The verdict IS the outcome block's headline (WS-4, 2026-10-16): no "Match Outcome" label over it.
    expect(text('.cv2-row-outcome .cv2-row-label')).toEqual([]);
    // The LOBBY STRENGTH (owner 2026-09-22) is HIDDEN for now (owner 2026-09-30): no Lobby fact even on the stamped run.
    // BOARD STRENGTH (R-LOBBY-09) shows, frozen on the run; a run without a score prints nothing (no placeholder).
    // Rounds and the Rating change joined the meta line with the game card (2026-10-16); the rest keep their order.
    expect(across('.cv2-meta-l').filter((l) => l !== 'Rounds' && l !== 'Rating')).toEqual(['Played', 'Length', 'Gold spent', 'Game strength', 'Played', 'Length', 'Gold spent', 'Played', 'Length', 'Gold spent']);
    expect(across('.cv2-row-lobby')).toEqual([]);
    expect(across('.cv2-row-bstrength')).toEqual(['72']);
    const when = across('.cv2-row-when');
    expect(when[0]).toMatch(/\d{4}$/);          // a real date
    expect(across('.cv2-row-length')).toEqual(['15 min', '12 min', '—']);   // 883 s · 690 s · no telemetry clock
    expect(across('.cv2-row-gold-v')).toEqual(['120', '90', '-']);
  });

  it('ONE button per row — Replay — enabled only where a replay row exists; no Share button, no power stat; the rating change on the meta line', () => {
    const buttons = [0, 1, 2].map((i) => rowAt(i).querySelector<HTMLButtonElement>('.cv2-watch')!);
    pickRun(0);
    expect(buttons.map((b) => b.textContent)).toEqual(['Replay', 'Replay', 'Replay']);
    expect(buttons.map((b) => b.disabled)).toEqual([false, true, true]);
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Watch this run’s replay', 'No replay stored for this run', 'No replay stored for this run']);
    const all = ui.container.textContent ?? '';
    expect(all).not.toMatch(/share/i);
    expect(all).not.toMatch(/power/i);
    // The RATING CHANGE is on the card's meta line since the game card (owner ask 2026-10-16), green when it rose.
    expect(text('.cv2-row-delta')[0]).toBe('+41');
    expect(ui.container.querySelector('.cv2-row-delta')?.classList.contains('up')).toBe(true);
    expect(ui.container.querySelector('.carinsights')).toBeNull();
    expect(ui.container.querySelector('[title]'), 'no native tooltips anywhere on the page').toBeNull();
  });

  it('Watch Replay fetches THAT run\'s telemetry payload and hands it to the replay viewer', async () => {
    click(ui.container.querySelector('.cv2-watch'));
    await flush();
    expect(fetchReplayPayload).toHaveBeenCalledWith(97);
    expect(startReplay).toHaveBeenCalledTimes(1);
    expect((startReplay.mock.calls[0] as unknown[])[1]).toMatchObject({ authorName: 'Kev' });
  });

  it('an unplayable payload degrades that one button to "No replay"', async () => {
    fetchReplayPayload.mockResolvedValue(null);
    click(ui.container.querySelector('.cv2-watch'));
    await flush();
    expect(startReplay).not.toHaveBeenCalled();
    expect(ui.container.querySelector<HTMLButtonElement>('.cv2-watch')?.textContent).toBe('No replay');
    expect(ui.container.querySelector<HTMLButtonElement>('.cv2-watch')?.disabled).toBe(true);
  });
});

describe('the right column', () => {
  it('Seasonal Ranked prints the MEDAL RANK — crest in the portrait ring, label, bar, points, the scalar as a caption — no delta', () => {
    const card = ui.container.querySelector('.cv2-ranked')!;
    expect(card.querySelector('.rankcrest.portring .hero .f img.heroimg')).not.toBeNull();
    expect(card.querySelector('.rankcrest-plate')).toBeNull(); // no division pill on the crest (owner 2026-11-20)
    expect(card.querySelector('.rankbar-label')?.textContent).toBe('Diamond I');
    expect(card.querySelector('.rankbar-points')?.textContent).toBe('34 / 250');
    expect(card.querySelector('.rankbar-caption')?.textContent).toBe('4034 MMR');
    // The card stacks: crest → bar → points → name → caption (owner 2026-09-20).
    expect(card.querySelector('.rankbar')!.className).toContain('rankbar-stack');
    expect(card.querySelector('.rankbar-track')!.compareDocumentPosition(card.querySelector('.rankbar-label')!) & 4).toBe(4);
    expect(card.querySelector('.cv2-mmr-d')).toBeNull();
    expect(card.querySelector('.rankend-delta')).toBeNull();
    expect(ui.container.querySelector('.cv2-right .cv2-colhead')?.textContent).toBe('Season 0 - Pre Alpha');
    expect(ui.container.textContent).not.toMatch(/division|tier|bronze|silver|gold rank/i);
  });

  // PERFORMANCE TRENDS WITH DEPTH (careerTrends.tsx, owner 2026-10-16): one big MMR chart, then four small multiples
  // (placement per game + rolling average, top 4 rate, APM, games), each with its window figure.
  const smallV = (): string[] => text('.ct-small-v');
  it('any chart can be focused (owner 2026-10-16): clicking a small one swaps it into the big slot and MMR drops into the grid; the choice is remembered', () => {
    try { localStorage.removeItem('ascent.career.trendFocus'); } catch { /* jsdom */ }
    ui.unmount(); ui = mount(<Career />);
    const small = (name: string) => [...ui.container.querySelectorAll<HTMLButtonElement>('.ct-small')].find((b) => b.querySelector('.ct-small-t')?.textContent === name)!;
    expect(small('Placement').getAttribute('data-tip')).toBe('Click to focus');
    expect(small('Placement').getAttribute('title')).toBeNull();
    act(() => { small('Placement').click(); });
    expect(text('.ct-mmr-head .cv2-trend-title')).toEqual(['Placement']);
    expect(text('.ct-small-t')).toEqual(['MMR', 'Top 4 rate', 'APM', 'Games']);
    expect(ui.container.querySelector('.ct-mmr svg')?.getAttribute('aria-label')).toMatch(/Placement of each game/);
    expect(localStorage.getItem('ascent.career.trendFocus')).toBe('place');
    act(() => { small('MMR').click(); });
    expect(text('.ct-small-t')).toEqual(['Placement', 'Top 4 rate', 'APM', 'Games']);
  });
  it('Performance Trends: the MMR chart first, then Placement / Top 4 rate / APM / Games, 30 days by default, the 7 / 30 / 90 / All time toggle re-scopes them', () => {
    expect(text('.ct-small-t')).toEqual(['Placement', 'Top 4 rate', 'APM', 'Games']);
    expect(ui.container.querySelectorAll('.ct-mmr svg')).toHaveLength(1);
    expect(ui.container.querySelectorAll('.cv2-trends canvas')).toHaveLength(0);
    // MMR sits directly under the Seasonal Ranked card (crest → number → line).
    expect(ui.container.querySelector('.cv2-ranked')!.compareDocumentPosition(ui.container.querySelector('.ct-mmr')!) & 4).toBe(4);
    const seg = [...ui.container.querySelectorAll<HTMLButtonElement>('.cv2-seg-btn')];
    expect(seg.map((b) => b.textContent)).toEqual(['7d', '30d', '90d', 'All time']);
    expect(seg.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false', 'false']);
    // 30 days: the two recent runs, placements 3 and 1 (avg 2.0), both top 4, APM from run 12 only.
    expect(text('.ct-mmr-head .cv2-trend-avg')).toEqual(['4034']);
    expect(smallV()).toEqual(['2.0', '100%', '26.6', '2']);
    expect(ui.container.querySelector('.cv2-ranked .rankbar-caption')?.textContent).toBe('4034 MMR');
    // Every placed game is its own mark, the 1st a diamond (shape as well as colour).
    expect(ui.container.querySelectorAll('.ct-small .ct-pt.won')).toHaveLength(1);
    expect(ui.container.querySelectorAll('.ct-small .ct-pt.top4')).toHaveLength(1);
    click(seg[2]!);
    // 90 days adds the 7th-place run: 2 of 3 top 4 = 67%; it carries no settle stamp, so MMR keeps its two points.
    expect(smallV()).toEqual(['3.7', '67%', '26.6', '3']);
    expect(ui.container.querySelectorAll('.ct-small .ct-pt.lost')).toHaveLength(1);
    click(seg[0]!);
    expect(seg.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false', 'false']);
    // Static paint only: no SMIL, no native tooltip on any chart.
    expect(ui.container.querySelector('.cv2-trends animate, .cv2-trends animateTransform, .cv2-trends [title]')).toBeNull();
  });

  it('All time has no lower bound (a run from 400 days back joins); a window with no rated run shows the MMR chart empty, never a line of zeros, its headline the live crest number', async () => {
    ui.unmount();
    fetchMyRuns.mockResolvedValue([
      ...RUNS,
      run({ id: 9, heroId: 'brackus', atMs: NOW - 400 * DAY, placement: 5, apt: null, durationMs: null, detailed: false, dominantTribe: 'beast' }), // last year, never rated
    ]);
    useGame.setState({ careerCache: null });
    ui = mount(<Career />);
    await flush();
    const seg = [...ui.container.querySelectorAll<HTMLButtonElement>('.cv2-seg-btn')];
    click(seg[2]!); // 90d: the 400-day-old run is out
    expect(smallV()[3]).toBe('3');
    click(seg[3]!); // All time: in
    expect(seg[3]!.textContent).toBe('All time');
    expect(smallV()[3]).toBe('4');
    expect(smallV()[1]).toBe('50%'); // 1st, 3rd (W) · 7th, 5th (L)
    expect(text('.ct-mmr-head .cv2-trend-avg')).toEqual(['4034']);

    ui.unmount();
    fetchMyRuns.mockResolvedValue([run({ id: 3, atMs: NOW - DAY, placement: 2, ratingAfter: null })]);
    useGame.setState({ careerCache: null });
    ui = mount(<Career />);
    await flush();
    // The headline is the LIVE rating the crest prints (owner 2026-10-03), even with no stamped point to draw.
    expect(text('.ct-mmr-head .cv2-trend-avg')).toEqual(['4034']);
    expect(ui.container.querySelector('.ct-empty')?.textContent).toBe('No rated runs in this window');
    expect(ui.container.querySelector('.ct-line')).toBeNull();
    expect(ui.container.querySelector('.cv2-ranked .rankbar-caption')?.textContent).toBe('4034 MMR');
  });

  it('a stale last stamp: the MMR chart ENDS on the crest number with a closing "now" point (owner 2026-10-03)', async () => {
    ui.unmount();
    // The newest stamped run says 4050, but the live profile rating (the crest) is 4034.
    fetchMyRuns.mockResolvedValue([run({ id: 3, atMs: NOW - DAY, placement: 2, ratingAfter: 4050 })]);
    useGame.setState({ careerCache: null });
    ui = mount(<Career />);
    await flush();
    expect(text('.ct-mmr-head .cv2-trend-avg')).toEqual(['4034']);
    expect(ui.container.querySelector('.cv2-ranked .rankbar-caption')?.textContent).toBe('4034 MMR');
    // run point → now point: a line of two points, not a lone dot.
    expect(ui.container.querySelector('.ct-line')?.getAttribute('points')?.split(' ')).toHaveLength(2);
  });
});

describe('states', () => {
  it('caches the fetched runs on the store under whose-career + version', () => {
    const c = useGame.getState().careerCache;
    expect(c?.key).toBe(`me-1|${useGame.getState().careerVersion}`);
    expect(c?.runs).toHaveLength(3);
  });

  it('while the first fetch is in flight it shows a designed loading panel (icon + headline), not bare text', async () => {
    ui.unmount();
    let resolve!: (v: CareerRun[]) => void;
    fetchMyRuns.mockReturnValue(new Promise<CareerRun[] | null>((r) => { resolve = r; }));
    useGame.setState({ careerCache: null });
    ui = mount(<Career />);
    const state = ui.container.querySelector('.cv2-state');
    expect(state).not.toBeNull();
    expect(state!.getAttribute('aria-busy')).toBe('true');
    expect(state!.querySelector('.cv2-state-ico svg')).not.toBeNull();
    expect(state!.querySelector('.cv2-state-title')?.textContent).toBe('Loading your career');
    expect(ui.container.querySelector('.cv2-cols')).toBeNull();
    await act(async () => { resolve(RUNS); await Promise.resolve(); await Promise.resolve(); });
    expect(ui.container.querySelector('.cv2-state')).toBeNull();
    expect(ui.container.querySelector('.cv2-cols')).not.toBeNull();
  });

  it('on the party home shell a viewed player opens on the tab the visit fits, not your remembered one; Esc opens Settings over it (R-ESC-SETTINGS-01)', async () => {
    const { setPartyHome } = await import('./partyHome/partyHomeFlag');
    const { handleEscape } = await import('./GameMenu');
    await import('./partyHome/pages/career/PhCareer');
    try {
      ui.unmount();
      localStorage.setItem('ascent.career.tab', 'heroes');
      useGame.setState({ careerCache: null, careerOf: { userId: 'them-2', author: 'Orangez', rating: 1632, gamesPlayed: 145, from: 'recent' } });
      act(() => { setPartyHome(true); });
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
      act(() => { setPartyHome(false); });
      (await import('./socialCache')).clearSocialCache();
    }
  });

  it('on the party home shell your own Career with no games shows at once, in every tab', async () => {
    const { setPartyHome } = await import('./partyHome/partyHomeFlag');
    await import('./partyHome/pages/career/PhCareer');
    try {
      ui.unmount();
      fetchMyRuns.mockResolvedValue([]);
      fetchMyPracticeGames.mockResolvedValue([]);
      useGame.setState({ careerCache: null, careerOf: null });
      act(() => { setPartyHome(true); });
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
      act(() => { setPartyHome(false); });
      (await import('./socialCache')).clearSocialCache();
    }
  });

  it('on the party home shell a known player whose history reads empty says so with Retry, never "no runs yet"', async () => {
    const { setPartyHome } = await import('./partyHome/partyHomeFlag');
    await import('./partyHome/pages/career/PhCareer');
    try {
      ui.unmount();
      fetchMyRuns.mockResolvedValue([]);
      useGame.setState({ careerCache: null, careerOf: { userId: 'them-1', author: 'Orangez', rating: 1632, gamesPlayed: 145 } });
      act(() => { setPartyHome(true); });
      ui = mount(<Career />);
      await act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); });
      expect(ui.container.textContent).toContain('games are not available right now');
      expect(ui.container.textContent).not.toMatch(/hasn.t finished a lobby run|No runs yet/);
      expect([...ui.container.querySelectorAll('button')].some((b) => b.textContent === 'Retry')).toBe(true);
    } finally {
      act(() => { setPartyHome(false); });
    }
  });

  it('on the party home shell a stalled read becomes "not available" with Retry, and a late answer replaces it', async () => {
    const { setPartyHome } = await import('./partyHome/partyHomeFlag');
    await import('./partyHome/pages/career/PhCareer');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      let resolve!: (v: CareerRun[]) => void;
      fetchMyRuns.mockReturnValue(new Promise<CareerRun[] | null>((r) => { resolve = r; }));
      ui.unmount(); // the beforeEach's page: only one Career may stay live
      useGame.setState({ careerCache: null });
      act(() => { setPartyHome(true); });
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
      act(() => { setPartyHome(false); });
      (await import('./socialCache')).clearSocialCache(); // the shell's per-player memory must not reach the next test
      vi.useRealTimers();
    }
  });

  it('with no account session it asks the player to sign in (the account panel affordance) and fetches nothing', async () => {
    ui.unmount();
    fetchMyRuns.mockClear();
    useGame.setState({ account: { userId: null, email: null, anonymous: true, discriminator: null }, careerCache: null });
    ui = mount(<Career />);
    await flush();
    const state = ui.container.querySelector('.cv2-state.cv2-signin');
    expect(state).not.toBeNull();
    expect(state!.querySelector('.cv2-state-title')?.textContent).toBe('Sign in to see your career');
    expect(state!.querySelector('.cv2-state-ico svg')).not.toBeNull();
    expect(fetchMyRuns).not.toHaveBeenCalled();
    click(state!.querySelector('button'));
    expect(useGame.getState().accountPanelOpen).toBe(true);
    useGame.setState({ accountPanelOpen: false });
  });

  it('a failed fetch reads as "couldn\'t reach the server" with a Retry, not as "no runs"; an empty list is the designed "No runs yet" panel', async () => {
    ui.unmount();
    fetchMyRuns.mockResolvedValue(null);
    useGame.setState({ careerCache: null });
    ui = mount(<Career />);
    await flush();
    const state = ui.container.querySelector('.cv2-state');
    expect(state!.querySelector('.cv2-state-title')?.textContent).toBe('Couldn’t reach the server');
    expect(ui.container.textContent).not.toContain('No runs yet');
    fetchMyRuns.mockResolvedValue([]);
    click(state!.querySelector('button'));
    await flush();
    // The empty state keeps the three columns (the MMR is real) and designs the centre.
    expect(ui.container.querySelector('.cv2-cols')).not.toBeNull();
    const none = ui.container.querySelector('.cv2-none');
    expect(none!.querySelector('.cv2-state-title')?.textContent).toBe('No runs yet');
    expect(none!.querySelector('.cv2-state-ico svg')).not.toBeNull();
    expect(ui.container.querySelector('.cv2-row')).toBeNull();
    expect(ui.container.querySelector('.cv2-ranked .rankbar-caption')?.textContent).toBe('4034 MMR');
    expect(text('.cv2-left .cv2-stat-v')).toEqual(['0', '—', '0', '—', '—']);
  });

  it('another player\'s career reads by their id, titles as theirs and prints THEIR rating', async () => {
    ui.unmount();
    fetchMyRuns.mockClear();
    useGame.setState({ careerOf: { userId: 'them-9', author: 'Mika', rating: 763, gamesPlayed: 4 }, careerCache: null });
    ui = mount(<Career />);
    await flush();
    expect(fetchMyRuns).toHaveBeenCalledWith(1000, expect.objectContaining({ userId: 'them-9' })); // ALL their runs (the Heroes tab folds every one)
    expect(ui.container.querySelector('.lbtitle .cv2-name')?.textContent).toBe('Mika');
    expect(ui.container.querySelector('.lbtitle .cv2-kicker')?.textContent).toBe('Career');
    // No rank handed over → the page asks the server ONCE by user id; a viewed profile without a medal rank
    // (pre-migration backend / no row) keeps the bare number.
    expect(fetchPlayerById).toHaveBeenCalledTimes(1);
    expect(fetchPlayerById).toHaveBeenCalledWith('them-9');
    expect(ui.container.querySelector('.cv2-mmr-v')?.textContent).toBe('763');
    expect(ui.container.querySelector('.cv2-ranked .rankbar')).toBeNull();
  });

  it('a viewed player whose rank rode in on careerOf (a Rankings row) gets the SAME crest + bar card as the own page: no bare MMR, no fetch', async () => {
    ui.unmount();
    // "46 MMR" on the server is Bronze I 46 (rating = 250 × division + points on the MMR ladder; owner report 2026-09-21).
    const rank = { ...useGame.getState().profile.rank, position: { divisionIndex: 0, points: 46 }, highest: { divisionIndex: 0, points: 46 } };
    useGame.setState({ careerOf: { userId: 'them-7', author: 'LazerLemon', rating: 46, gamesPlayed: 9, rank, avatar: 'av_knight' }, careerCache: null }); // rank AND avatar rode in: nothing left to read
    ui = mount(<Career />);
    await flush();
    const card = ui.container.querySelector('.cv2-ranked')!;
    expect(card.querySelector('.cv2-mmr')).toBeNull();
    expect(card.querySelector('.rankcrest.portring .hero .f img.heroimg')).not.toBeNull();
    expect(card.querySelector('.rankcrest-plate')).toBeNull(); // no division pill on the crest (owner 2026-11-20)
    expect(card.querySelector('.rankbar-label')?.textContent).toBe('Bronze I');
    expect(card.querySelector('.rankbar-points')?.textContent).toBe('46 / 250');
    expect(card.querySelector('.rankbar-caption')?.textContent).toBe('46 MMR');
    expect(card.querySelector('.rankbar')!.className).toContain('rankbar-stack');
    expect(card.querySelector('.rankbar-track')!.compareDocumentPosition(card.querySelector('.rankbar-label')!) & 4).toBe(4);
    expect(fetchPlayerById).not.toHaveBeenCalled();
  });

  it('a viewed player opened WITHOUT a rank (the Hall, a stale link) has it fetched by user id and painted the same way; a rankless answer keeps the bare MMR', async () => {
    ui.unmount();
    const rank = { ...useGame.getState().profile.rank, position: { divisionIndex: 0, points: 46 }, highest: { divisionIndex: 0, points: 46 } };
    fetchPlayerById.mockResolvedValue({ userId: 'them-7', author: 'LazerLemon', rating: 46, gamesPlayed: 9, rank });
    useGame.setState({ careerOf: { userId: 'them-7', author: 'LazerLemon', rating: 46, gamesPlayed: 9 }, careerCache: null });
    ui = mount(<Career />);
    await flush();
    expect(fetchPlayerById).toHaveBeenCalledTimes(1);
    expect(fetchPlayerById).toHaveBeenCalledWith('them-7');
    const card = ui.container.querySelector('.cv2-ranked')!;
    expect(card.querySelector('.cv2-mmr')).toBeNull();
    expect(card.querySelector('.rankbar-label')?.textContent).toBe('Bronze I');
    expect(card.querySelector('.rankbar-points')?.textContent).toBe('46 / 250');
    expect(card.querySelector('.rankbar-caption')?.textContent).toBe('46 MMR');
    // Re-rendering the open page never re-asks: the answer is remembered per user id while the page is open.
    act(() => { useGame.setState({ playerName: 'Kev2' }); });
    await flush();
    expect(fetchPlayerById).toHaveBeenCalledTimes(1);

    // The same player, but the server has no rank for them (pre-migration / no row) → the bare number, once.
    ui.unmount();
    fetchPlayerById.mockClear().mockResolvedValue({ userId: 'them-7', author: 'LazerLemon', rating: 46, gamesPlayed: 9 });
    useGame.setState({ careerOf: { userId: 'them-7', author: 'LazerLemon', rating: 46, gamesPlayed: 9 }, careerCache: null });
    ui = mount(<Career />);
    await flush();
    expect(fetchPlayerById).toHaveBeenCalledTimes(1);
    expect(ui.container.querySelector('.cv2-ranked .rankbar')).toBeNull();
    expect(ui.container.querySelector('.cv2-mmr-v')?.textContent).toBe('46');
    expect(ui.container.querySelector('.cv2-mmr-l')?.textContent).toBe('MMR');
  });

  it("while a viewed player's rank is still being fetched the card HOLDS (a quiet ring, no bare number, no crest); the crest + bar land with the answer", async () => {
    ui.unmount();
    const rank = { ...useGame.getState().profile.rank, position: { divisionIndex: 0, points: 46 }, highest: { divisionIndex: 0, points: 46 } };
    let answer: (row: PlayerRow | null) => void = () => {};
    fetchPlayerById.mockReturnValue(new Promise<PlayerRow | null>((resolve) => { answer = resolve; }));
    useGame.setState({ careerOf: { userId: 'them-7', author: 'LazerLemon', rating: 46, gamesPlayed: 9 }, careerCache: null });
    ui = mount(<Career />);
    await flush();
    expect(fetchPlayerById).toHaveBeenCalledTimes(1);
    const held = ui.container.querySelector('.cv2-ranked')!;
    expect(held.querySelector('.cv2-mmr')).toBeNull();
    expect(held.querySelector('.rankbar')).toBeNull();
    expect(held.querySelector('.cv2-rank-wait')?.getAttribute('aria-busy')).toBe('true');
    await act(async () => { answer({ userId: 'them-7', author: 'LazerLemon', rating: 46, gamesPlayed: 9, rank }); });
    await flush();
    const card = ui.container.querySelector('.cv2-ranked')!;
    expect(card.querySelector('.cv2-rank-wait')).toBeNull();
    expect(card.querySelector('.cv2-mmr')).toBeNull();
    expect(card.querySelector('.rankbar-label')?.textContent).toBe('Bronze I');
    expect(card.querySelector('.rankbar-caption')?.textContent).toBe('46 MMR');
  });
});

describe('the Heroes tab', () => {
  const heroesTab = (): HTMLButtonElement => ui.container.querySelectorAll<HTMLButtonElement>('.cv2-tabs [role=tab]')[1]!;
  const over = (el: Element, kind: 'mouseover' | 'mouseout'): void => {
    // React synthesises onMouseEnter/Leave from the bubbling mouseover/mouseout pair.
    act(() => { el.dispatchEvent(new MouseEvent(kind, { bubbles: true, relatedTarget: document.body })); });
  };

  it('shows every hero played as a PORTRAIT in the game\'s circular frame — name + "N games played" under it, most-played first — and no per-hero rows', () => {
    click(heroesTab());
    expect(heroesTab().getAttribute('aria-selected')).toBe('true');
    expect(ui.container.querySelector('.cv2-row'), 'the banners give way to the grid').toBeNull();
    expect(ui.container.querySelector('.cv2-sec-sub')?.textContent).toBe('2 heroes played');
    const grid = ui.container.querySelector('.cv2-herogrid');
    expect(grid).not.toBeNull();
    const tiles = [...grid!.querySelectorAll('.cv2-hcard')];
    expect(tiles).toHaveLength(2);
    expect(tiles.map((t) => t.querySelector('.cv2-hcard-name')?.textContent)).toEqual(['Brackus', 'Sable']); // 2 games vs 1
    expect(tiles.map((t) => t.querySelector('.cv2-hcard-games')?.textContent)).toEqual(['2 games played', '1 game played']);
    // The same circular frame markup the left column + recruit screen wear (.hero > .f > img.heroimg).
    for (const t of tiles) {
      const f = t.querySelector('.cv2-heroframe .hero .f');
      expect(f).not.toBeNull();
      expect(f!.querySelector('img.heroimg') ?? f!.querySelector('svg')).not.toBeNull();
      expect(t.getAttribute('tabindex')).toBe('0'); // keyboard-reachable, so the panel shows on focus too
      expect(t.getAttribute('title')).toBeNull();
    }
    // Nothing per-hero prints inline any more: no rows, no stat cells, no "runs".
    expect(ui.container.querySelector('.cv2-hrow, .cv2-hcell, .cv2-hrow-stats')).toBeNull();
    expect(grid!.textContent).not.toMatch(/runs?\b/);
    expect(grid!.textContent).not.toMatch(/fight/i);
    expect(ui.container.querySelector('[title]')).toBeNull();
  });

  /**
   * R-CAREER-HERO-GAMES-01 (owner 2026-10-23: "the mouseover tooltip here is pretty ugly and redundant info. would it be
   * possible to show the games of that hero if i clicked on the hero so i could go rewatch them or something?").
   */
  it('hovering or focusing a hero card shows NO tooltip panel; the card is a button', () => {
    click(heroesTab());
    vi.useFakeTimers();
    try {
      const tile = ui.container.querySelector('.cv2-hcard') as HTMLElement;
      over(tile, 'mouseover');
      act(() => { vi.advanceTimersByTime(400); });
      act(() => { tile.focus(); });
      expect(document.querySelector('.cv2-herotip, [role=tooltip]')).toBeNull();
      expect(tile.getAttribute('aria-describedby')).toBeNull();
      expect(tile.getAttribute('role')).toBe('button');
      expect(tile.getAttribute('title')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('the card prints Top 4, Avg and NET MMR (no 1st count)', () => {
    click(heroesTab());
    const labels = [...ui.container.querySelectorAll('.cv2-hcard')[0]!.querySelectorAll('.cv2-hcard-stat')].map((n) => n.lastChild?.textContent);
    expect(labels).toEqual(['Top 4', 'Avg', 'Net MMR']);
    // The fixtures carry no settle stamp (`rank`), so no game is known rated: "-", never a fake 0.
    expect(ui.container.querySelector('.cv2-hcard-net b')?.textContent).toBe('-');
  });

  it('clicking a hero opens Match History filtered to that hero, with a removable chip; clearing it restores every run', async () => {
    click(heroesTab());
    click(ui.container.querySelectorAll('.cv2-hcard')[0]!); // Brackus (2 games)
    await flush();
    const tabs = ui.container.querySelectorAll('.cv2-tabs [role=tab]');
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    const chip = ui.container.querySelector('.cv2-herofilter-chip');
    expect(chip?.textContent).toBe('Brackus\u2715');
    expect(chip?.getAttribute('title')).toBeNull();
    expect(ui.container.querySelector('.cv2-sec-sub')?.textContent).toBe('2 Brackus games');
    const items = [...ui.container.querySelectorAll('.gs-item .gs-title')].map((n) => n.textContent);
    expect(items).toEqual(['Brackus', 'Brackus']);
    // The light (older) Brackus run asks for its BOARD once (its list portrait's skins); the opened game is already
    // read in full, so nothing is read in full (P1.3: the full row is read only for an opened game that lacks it).
    expect(fetchRunBoards).toHaveBeenCalledTimes(1);
    expect(fetchRunBoards.mock.calls[0]![1]).toEqual([10]);
    expect(fetchRunDetails).not.toHaveBeenCalled();
    // Each row keeps its own Replay state: the selected (newest) Brackus run has no recording here.
    const replay = ui.container.querySelector<HTMLButtonElement>('.gs-detail .cv2-watch');
    expect(replay?.disabled).toBe(true);
    click(chip);
    expect(ui.container.querySelector('.cv2-herofilter-chip')).toBeNull();
    expect(ui.container.querySelectorAll('.gs-item')).toHaveLength(3);
    expect(ui.container.querySelector('.cv2-sec-sub')?.textContent).toBe('Last 3 runs');
  });

  it('DETAIL ON DEMAND (P1.3): only the opened game is read in full, once per game, and its lobby details appear', async () => {
    const pick = (i: number): void => { act(() => { (ui.container.querySelectorAll('.gs-item')[i] as HTMLElement).click(); }); };
    await flush();
    expect(fetchRunDetails).not.toHaveBeenCalled(); // the newest game is already detailed here
    fetchRunDetails.mockResolvedValue([{ id: 10, created_at: '2026-01-01T00:00:00Z', placement: 7, entry: { heroId: 'brackus', board: { minions: [{ cardId: 'alleycat', attack: 3, health: 3 }], wave: 9, heroId: 'brackus', runes: [] } } }]);
    pick(2); // run 10: light
    await flush();
    expect(fetchRunDetails).toHaveBeenCalledTimes(1);
    expect(fetchRunDetails.mock.calls[0]).toEqual(['me-1', [10]]);
    pick(0);
    pick(2); // flick back: no second read
    await flush();
    expect(fetchRunDetails).toHaveBeenCalledTimes(1);
    expect(ui.container.querySelector('.gs-detail .cv2-row-none')?.textContent ?? '').not.toContain('No final team');
  });

  it('Back to Heroes returns to the grid and drops the filter; Enter on a focused card opens it too', () => {
    click(heroesTab());
    const sable = ui.container.querySelectorAll<HTMLElement>('.cv2-hcard')[1]!;
    act(() => { sable.focus(); sable.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect(ui.container.querySelector('.cv2-herofilter-chip')?.textContent).toBe('Sable\u2715');
    expect(ui.container.querySelectorAll('.gs-item')).toHaveLength(1);
    click(ui.container.querySelector('.cv2-herofilter-back'));
    expect(heroesTab().getAttribute('aria-selected')).toBe('true');
    click(ui.container.querySelector('.cv2-tabs [role=tab]'));
    expect(ui.container.querySelector('.cv2-herofilter-chip')).toBeNull();
    expect(ui.container.querySelectorAll('.gs-item')).toHaveLength(3);
  });

  it('a hero filter with no games left shows the designed empty state, not a blank list', async () => {
    click(heroesTab());
    click(ui.container.querySelectorAll('.cv2-hcard')[1]!); // Sable
    await flush();
    // The career refreshes (a finished run bumps the version) and the Sable run is no longer in the answer.
    fetchMyRuns.mockResolvedValue(RUNS.filter((r) => r.heroId !== 'sable'));
    act(() => { useGame.setState((st) => ({ careerVersion: st.careerVersion + 1 })); });
    await flush();
    await flush();
    expect(ui.container.querySelector('.cv2-herofilter-chip')?.textContent).toBe('Sable\u2715');
    expect(ui.container.querySelector('.cv2-none .cv2-state-title')?.textContent).toBe('No Sable games yet');
    expect(ui.container.querySelector('.gs-item')).toBeNull();
  });

  it('sorts by Games played / Avg placement / Net MMR, remembered per browser', async () => {
    ui.unmount();
    const rated = (o: Partial<CareerRun>): CareerRun => run({ rank: 8, ...o });
    fetchMyRuns.mockResolvedValue([
      rated({ id: 1, heroId: 'brackus', placement: 6, ratingDelta: -20 }),
      rated({ id: 2, heroId: 'brackus', placement: 5, ratingDelta: -10 }),
      rated({ id: 3, heroId: 'sable', placement: 1, ratingDelta: 50 }),
    ]);
    useGame.setState({ careerCache: null });
    ui = mount(<Career />);
    await flush();
    click(heroesTab());
    const names = (): (string | null | undefined)[] => [...ui.container.querySelectorAll('.cv2-hcard-name')].map((n) => n.textContent);
    const sortBtns = (): HTMLButtonElement[] => [...ui.container.querySelectorAll<HTMLButtonElement>('.cv2-herosort .cv2-seg-btn')];
    expect(sortBtns().map((b) => b.textContent)).toEqual(['Games played', 'Avg placement', 'Net MMR']);
    expect(sortBtns()[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(names()).toEqual(['Brackus', 'Sable']);
    const nets = (): (string | null | undefined)[] => [...ui.container.querySelectorAll('.cv2-hcard-net b')].map((n) => n.textContent);
    expect(nets()).toEqual(['-30', '+50']);
    expect(ui.container.querySelector('.cv2-hcard-net b')?.className).toContain('down');
    click(sortBtns()[2]!);
    expect(names()).toEqual(['Sable', 'Brackus']);
    expect(localStorage.getItem('ascent.career.heroSort')).toBe('mmr');
    click(sortBtns()[1]!);
    expect(names()).toEqual(['Sable', 'Brackus']); // avg 1 before 5.5
    click(sortBtns()[2]!);
    ui.unmount();
    ui = mount(<Career />);
    await flush();
    click(heroesTab()); // the Career reopens on Match History (R-PH-TAB-DEFAULT-01); the sort is still remembered
    expect(sortBtns()[2]!.getAttribute('aria-pressed')).toBe('true');
    expect(names()).toEqual(['Sable', 'Brackus']);
  });

  it('R-PH-TAB-DEFAULT-01: every open starts on Match History (the leftmost tab), and the tabs toggle back', async () => {
    click(heroesTab());
    expect(ui.container.querySelectorAll('.cv2-hcard')).toHaveLength(2);
    ui.unmount();
    ui = mount(<Career />);
    await flush();
    expect(heroesTab().getAttribute('aria-selected')).toBe('false');
    expect(ui.container.querySelectorAll('.gs-item')).toHaveLength(3);
    click(heroesTab());
    click(ui.container.querySelector('.cv2-tabs [role=tab]'));
    expect(ui.container.querySelectorAll('.gs-item')).toHaveLength(3);
    expect(ui.container.querySelector('.cv2-hcard')).toBeNull();
  });

  it('with no runs it shows the designed "No games played yet" panel', async () => {
    ui.unmount();
    fetchMyRuns.mockResolvedValue([]);
    useGame.setState({ careerCache: null });
    ui = mount(<Career />);
    await flush();
    click(heroesTab());
    const none = ui.container.querySelector('.cv2-none');
    expect(none?.querySelector('.cv2-state-title')?.textContent).toBe('No games played yet');
    expect(none?.querySelector('.cv2-state-ico svg')).not.toBeNull();
    expect(ui.container.querySelector('.cv2-herogrid')).toBeNull();
  });
});

/**
 * R-CAREER-PRACTICE-01 (owner ask 2026-09-27: "add practice games as a tab in the career as well so players can
 * see practice games they played ... the practice bot games should include the bot level"; "we dont need to store
 * replays for practice i guess, will we be able to at least show the results?", then "okay go ahead and do it" for
 * replays): a third centre tab lists the career owner's finished practice games as Match History banners with the
 * options as pills, and Watch Replay only on a row that carries a replay.
 */
describe('the Practice tab', () => {
  const practiceTab = (): HTMLButtonElement => ui.container.querySelectorAll<HTMLButtonElement>('.cv2-tabs [role=tab]')[2]!;
  const openPractice = async (): Promise<void> => { click(practiceTab()); await flush(); };
  // LAYOUT B: pick each practice game in turn and read its card (see Match History's helpers).
  const rowAt = (i: number): Element => { click(ui.container.querySelectorAll('.cv2-practicelist .gs-item')[i]!); return ui.container.querySelector('.cv2-practicelist .gs-detail .cv2-row')!; };
  const across = (sel: string): string[] => {
    const out: string[] = [];
    const n = ui.container.querySelectorAll('.cv2-practicelist .gs-item').length;
    for (let i = 0; i < n; i++) { rowAt(i); out.push(...text(`.cv2-practicelist .gs-detail ${sel}`)); }
    rowAt(0);
    return out;
  };

  it('is not read until picked, then lists THIS player\'s practice games, newest first, as Match History banners', async () => {
    expect(fetchMyPracticeGames).not.toHaveBeenCalled();
    await openPractice();
    expect(fetchMyPracticeGames).toHaveBeenCalledTimes(1);
    expect(fetchMyPracticeGames.mock.calls[0]![0]).toBe('me-1');
    expect(practiceTab().getAttribute('aria-selected')).toBe('true');
    expect(ui.container.querySelectorAll('.cv2-practicelist .gs-item')).toHaveLength(2);
    expect(text('.cv2-practicelist .gs-title')).toEqual(['Sable', 'Brackus']);
    const rows = [0, 1].map(rowAt);
    expect(ui.container.querySelector('.cv2-sec-sub')?.textContent).toBe('Last 2 practice games');
    expect(across('.cv2-row-heroname')).toEqual(['Sable', 'Brackus']);
    // The result by placement (2nd = WIN, 6th = LOSS), the fight record caption, the outcome block.
    expect(across('.cv2-row-result')).toEqual([]);
    expect(across('.cv2-row-fights')).toEqual(['7–5–1', '3–6']);
    expect(across('.cv2-verdict')).toEqual(['2nd', '6th']);
    expect(across('.cv2-row-rounds')).toEqual(['15', '9']);
    expect(across('.cv2-row-length')).toEqual(['21 min', '21 min']);
    expect(across('.cv2-row-when').every((w) => w.length > 0 && w !== '—')).toBe(true);
    // The final team strip (7 slots) where one was recorded; runes as emblems.
    expect(rows[0]!.querySelectorAll('.cv2-team .cv2-tile')).toHaveLength(7);
    expect(rows[1]!.querySelector('.cv2-row-none')?.textContent).toBe('No final team recorded for this game.');
    expect(rows[0]!.querySelectorAll('.cv2-rune')).toHaveLength(1);
    // The Match History list is not shown underneath: one card, the open practice game.
    expect(ui.container.querySelectorAll('.cv2-row')).toHaveLength(1);
  });

  it('prints the practice options as pills: "Bots · Level N" with the bot level, "Players" otherwise, and the Health', async () => {
    await openPractice();
    const pills = [0, 1].map(rowAt).map((r) => [...r.querySelectorAll('.cv2-ppill')].map((p) => p.textContent));
    expect(pills).toEqual([['Bots · Level 5', 'Unlimited HP'], ['Players', 'Normal HP']]);
  });

  it('Watch Replay only on a row that carries a replay; a row without one has no button at all (not a disabled one)', async () => {
    await openPractice();
    const rows = [0, 1].map(rowAt);
    expect(rows[0]!.querySelectorAll('.gc-actions button')).toHaveLength(1);
    expect(rows[0]!.querySelector('.cv2-watch')?.textContent).toBe('Replay');
    expect(rows[1]!.querySelectorAll('.gc-actions button')).toHaveLength(0);
    expect(rows[1]!.textContent).not.toMatch(/replay/i);
  });

  it('Watch fetches THAT practice row\'s replay by id and hands it to the replay viewer; an unplayable one degrades to "No replay"', async () => {
    await openPractice();
    click(ui.container.querySelector('.cv2-practicelist .cv2-watch'));
    await flush();
    expect(fetchPracticeReplay).toHaveBeenCalledWith(2);
    expect(fetchReplayPayload).not.toHaveBeenCalled();
    expect(startReplay).toHaveBeenCalledTimes(1);
    expect(startReplay.mock.calls[0]![0]).toMatchObject({ version: 2, seed: 7 });
    fetchPracticeReplay.mockResolvedValue(null);
    click(ui.container.querySelector('.cv2-practicelist .cv2-watch'));
    await flush();
    expect(ui.container.querySelector('.cv2-practicelist .cv2-watch')?.textContent).toBe('No replay');
  });

  it('with no practice games it shows the empty state; a failed read offers a Retry that reads again', async () => {
    fetchMyPracticeGames.mockResolvedValue([]);
    await openPractice();
    const none = ui.container.querySelector('.cv2-practicelist .cv2-none');
    expect(`${none?.querySelector('.cv2-state-title')?.textContent}. ${none?.querySelector('.cv2-state-body')?.textContent}`)
      .toBe('No practice games yet. Finish a practice game to see it here.');
    ui.unmount();
    fetchMyPracticeGames.mockReset().mockResolvedValue(null);
    ui = mount(<Career />);
    await flush();
    await openPractice(); // every open starts on Match History (R-PH-TAB-DEFAULT-01)
    expect(practiceTab().getAttribute('aria-selected')).toBe('true');
    expect(ui.container.querySelector('.cv2-practicelist .cv2-state-title')?.textContent).toBe('Couldn’t reach the server');
    fetchMyPracticeGames.mockResolvedValue(PRACTICE);
    click(ui.container.querySelector('.cv2-practicelist .cv2-btn'));
    await flush();
    expect(fetchMyPracticeGames).toHaveBeenCalledTimes(2);
    expect(ui.container.querySelectorAll('.cv2-practicelist .gs-item')).toHaveLength(2);
  });

  it('R-PH-TAB-DEFAULT-01: a Practice pick lasts for the visit only; the next open is Match History', async () => {
    await openPractice();
    expect(practiceTab().getAttribute('aria-selected')).toBe('true');
    ui.unmount();
    ui = mount(<Career />);
    await flush();
    expect(practiceTab().getAttribute('aria-selected')).toBe('false');
  });

  it('R-PH-TAB-DEFAULT-01: the one-shot open intent (New Rewards "See all in Career") is honoured once', async () => {
    ui.unmount();
    localStorage.setItem('ascent.career.openTab', 'practice');
    ui = mount(<Career />);
    await flush();
    expect(practiceTab().getAttribute('aria-selected')).toBe('true');
    expect(localStorage.getItem('ascent.career.openTab')).toBeNull();
  });

  it('a viewed player\'s Career reads THEIR practice games, by their user id', async () => {
    ui.unmount();
    useGame.setState({ careerOf: { userId: 'u-other', author: 'Nadja', rating: 900, gamesPlayed: 4 }, careerCache: null });
    ui = mount(<Career />);
    await flush();
    await openPractice();
    expect(fetchMyPracticeGames.mock.calls.at(-1)![0]).toBe('u-other');
  });
});

describe('Account Level (account progression, 2026-09-27)', () => {
  const remount = async (): Promise<void> => { ui.unmount(); ui = mount(<Career />); await flush(); };
  afterEach(() => { act(() => { resetProgressionForTests(); }); });

  it('hidden entirely until the feature is on (the capability probe): the page is unchanged before the SQL runs', () => {
    expect(ui.container.querySelector('.cv2-acctlevel')).toBeNull();
    expect(ui.container.querySelector('.cv2-titlechip')).toBeNull();
    expect(text('.cv2-right .cv2-sec')[0]).toBe('Season 0 - Pre Alpha');
  });

  it('your own page: Level + XP bar under the portrait (owner 2026-09-28), the equipped title beside the name in the header, and the guest reminder', async () => {
    act(() => { useProgression.setState({ capability: 'on', mirror: { userId: 'me-1', accountXp: 325, accountLevel: 2, revision: 3, equippedTitleId: 'alpha_tester', titles: ['alpha_tester'] } }); });
    await remount();
    // The card sits in the left Career Stats panel, after the portrait block and before the stat tiles; Seasonal
    // Ranked now leads the right column.
    expect(text('.cv2-right .cv2-sec')[0]).toBe('Season 0 - Pre Alpha');
    expect(ui.container.querySelector('.cv2-right .cv2-acctlevel')).toBeNull();
    const left = ui.container.querySelector('.cv2-left')!;
    const order = [...left.children].map((c) => c.className.split(' ')[0]);
    expect(order.indexOf('cv2-heroname')).toBeLessThan(order.indexOf('cv2-acctlevel'));
    expect(order.indexOf('cv2-acctlevel')).toBeLessThan(order.indexOf('cv2-tiles'));
    expect(text('.cv2-acctlevel-label')).toEqual(['Account Level 2']);
    expect(text('.cv2-acctlevel-num')).toEqual(['75 / 250 XP']);
    // the title beside the name in the header, in its rarity colour; not repeated in the left panel
    expect(text('.lbtitle .cv2-titlechip')).toEqual(['Alpha Tester']);
    expect(ui.container.querySelector('.lbtitle .cv2-titlechip')!.className).toContain('r-rare');
    expect(ui.container.querySelector('.cv2-left .cv2-titlechip')).toBeNull();
    // anonymous owner: the small save-your-progress reminder, which opens the account panel
    expect(text('.cv2-acctlevel-save span')).toEqual(['Playing as a guest. Create an account to save your progress.']);
    click(ui.container.querySelector('.cv2-acctlevel-save button'));
    expect(useGame.getState().accountPanelOpen).toBe(true);
  });

  it('crates live (2026-09-28): your own card gets a Collection button with the sealed count; it opens the Collection screen', async () => {
    act(() => {
      useProgression.setState({
        capability: 'on', cratesCapability: 'off',
        mirror: { userId: 'me-1', accountXp: 325, accountLevel: 2, revision: 3, equippedTitleId: 'title_ironbeard', titles: ['alpha_tester', 'title_ironbeard'] },
        crateList: [
          { crateId: 'c-1', earnedLevel: 1, state: 'opened', rewardId: 'title_ironbeard', earnedAt: null, openedAt: null },
          { crateId: 'c-2', earnedLevel: 2, state: 'sealed', rewardId: null, earnedAt: null, openedAt: null },
        ],
      });
    });
    await remount();
    expect(ui.container.querySelector('.cv2-acctlevel-coll')).toBeNull(); // crates switch off: no Collection
    expect(text('.lbtitle .cv2-titlechip')).toEqual(['Ironbeard']); // a crate title shows beside the name
    act(() => { useProgression.setState({ cratesCapability: 'on' }); });
    await remount();
    expect(text('.cv2-acctlevel-coll')).toEqual(['Collection1']);
    click(ui.container.querySelector('.cv2-acctlevel-coll'));
    await flush();
    // The Collection is its own screen now (2026-09-28): the card opens it over the Career (Back returns here).
    expect(useGame.getState().showCollection).toBe(true);
    expect(useGame.getState().showCareer).toBe(true);
    act(() => { useGame.setState({ showCollection: false }); });
  });

  it('a fresh account reads Level 1, 0 / 250 with no title; a signed-in owner gets no reminder', async () => {
    act(() => {
      useGame.setState({ account: { userId: 'me-1', email: 'kev@example.com', anonymous: false, discriminator: null }, accountPanelOpen: false });
      useProgression.setState({ capability: 'on', mirror: null });
    });
    await remount();
    expect(text('.cv2-acctlevel-label')).toEqual(['Account Level 1']);
    expect(text('.cv2-acctlevel-num')).toEqual(['0 / 250 XP']);
    expect(ui.container.querySelector('.cv2-acctlevel-save')).toBeNull();
  });
});

describe('skins on a Career page (2026-09-28)', () => {
  // A run recorded WITH skins: the board carries what its owner wore then (never the current loadout).
  const SKINNED = [run({ id: 30, heroId: 'albus', placement: 1, board: {
    minions: [{ cardId: 'blackbelt', name: 'Black Belt Brian', attack: 3, health: 4 }], wave: 10, heroId: 'albus',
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
    expect(srcs('.cv2-team img.artimg').some((s) => s.includes('skin_blackbelt_1'))).toBe(true);
    expect(srcs('img.heroimg').some((s) => s.includes('skin_albus_1'))).toBe(true);
  });

  it('ANOTHER player\'s page shows their recorded skins; with the toggle off, default art', async () => {
    await remount({ userId: 'them-9', author: 'Mika', rating: 763, gamesPlayed: 4 });
    expect(srcs('.cv2-team img.artimg').some((s) => s.includes('skin_blackbelt_1'))).toBe(true);
    expect(srcs('img.heroimg').some((s) => s.includes('skin_albus_1'))).toBe(true);
    act(() => useGame.getState().setShowOpponentSkins(false));
    expect(srcs('.cv2-team img.artimg').some((s) => s.includes('skin_'))).toBe(false);
    expect(srcs('img.heroimg').some((s) => s.includes('skin_'))).toBe(false);
  });
});

describe('the Achievements tab (batch 1, owner 2026-09-28: "an achievements tab in career next to practice")', () => {
  const tabs = (): string[] => text('.cv2-tabs [role="tab"]');
  it('is absent until the owner switches achievements on, then sits right after Practice', async () => {
    expect(tabs()).toEqual(['Match History', 'Heroes', 'Practice']);
    act(() => { useProgression.setState({ capability: 'on', achievementsCapability: 'on' }); });
    expect(tabs()).toEqual(['Match History', 'Heroes', 'Practice', 'Achievements']);
    click([...ui.container.querySelectorAll('.cv2-tabs [role="tab"]')].find((b) => b.textContent === 'Achievements')!);
    await flush();
    expect(ui.container.querySelector('.cv2-center')!.getAttribute('aria-label')).toBe('Achievements');
    expect(ui.container.querySelector('.cv2-achlist')).not.toBeNull();
    // a remembered Achievements tab reads as Match History while the switch is off
    act(() => { useProgression.setState({ achievementsCapability: 'off' }); });
    expect(tabs()).toEqual(['Match History', 'Heroes', 'Practice']);
    expect(ui.container.querySelector('.cv2-center')!.getAttribute('aria-label')).toBe('Match History');
    act(() => { resetProgressionForTests(); });
  });
});
