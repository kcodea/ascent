// @vitest-environment jsdom
/**
 * MATCH DETAILS (owner ask 2026-09-28; the Discord request "i placed 6th but wanted to see what everyone else looked
 * like at the time of my loss"). Pins the words the scoreboard prints, the seat it opens on, the skin rule (your own
 * recorded skins as-is, everyone else's through "Show opponent skins"), the end screen dialog (Esc closes it), and
 * the Career match card's expand / collapse, including an older match with no details.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { cosmeticOf } from '@game/progression';
import type { MatchDetails, MatchSeat } from '@game/sim';
import { mount, type Mounted } from '../renderedText.mount';
import type { CareerRun } from '../careerData';
import { asPracticeGameRow, type PracticeGameRow } from '../remoteBoards';
import { careerRunOf } from '../careerData';

HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

const fetchMyRuns = vi.fn<() => Promise<CareerRun[] | null>>();
const fetchMyPracticeGames = vi.fn<() => Promise<PracticeGameRow[] | null>>();
const fetchHallRecords = vi.fn<() => Promise<Array<{ runKey: string }>>>(async () => []);
let backend = true;
vi.mock('../remoteBoards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../remoteBoards')>()),
  remoteEnabled: () => backend,
  fetchHallRecords: () => fetchHallRecords(),
  fetchMyRuns: () => fetchMyRuns(),
  fetchMyPracticeGames: () => fetchMyPracticeGames(),
  fetchPlayerById: async () => null,
  fetchPlayerRating: async () => undefined,
}));
vi.mock('../identity', async (orig) => ({ ...(await orig<typeof import('../identity')>()), currentUserId: () => 'me-1' }));

vi.mock('../partyHome/pages/gameWarm', async (orig) => ({ ...(await orig<typeof import('../partyHome/pages/gameWarm')>()), boardArtReady: () => true, warmBoardArt: () => Promise.resolve() }));

import { Career } from '../Career';
import { useGame } from '../store';
import { heroArt } from '../art';
import { skinArtOf } from '../skins/skins';
import { MatchDetailsDialog, MatchScoreboard, seatTitle } from './MatchScoreboard';
import { LobbyTiles } from './LobbyPicker';
import { resetHallKeysForTests } from './hallKeys';
import { MID_GAME_NONE_TIP, MID_GAME_STRENGTH_TIP, ROUND_STRENGTH_TIP, finalBoardTip, midGameTip, seatStrengthParts, headerStrengthFacts, boardCaption, defaultSeatId, placeLabel, statusText, summaryText, youWon } from './matchDetailsText';

const seat = (over: Partial<MatchSeat> & { id: string }): MatchSeat => ({
  name: over.id, heroId: 'warden', health: 0, armor: 0, board: { round: 11, tier: 4, minions: [{ cardId: 'pack', attack: 3, health: 3 }] }, ...over,
});

/** You were knocked out 6th in round 11 by s4; s1 fell in round 5, s7 went out alongside you. */
const LOSS: MatchDetails = {
  v: 1, endRound: 11, placement: 6, eliminated: true, knockedOutBy: 's4',
  seats: [
    seat({ id: 's3', name: 'Skye', heroId: 'albus', health: 22, armor: 5, runKey: 'Skye|albus|4242', cosmetics: { heroSkinByHeroId: { albus: 'skin_albus_1' } } }),
    seat({ id: 's4', name: 'Rook', health: 18, strength: 18, finalStrength: 63, finalRound: 11, board: { round: 11, tier: 5, minions: [{ cardId: 'pack', attack: 3, health: 3 }], runes: ['rune_broodpit', 'rune_epic_forge', 'rune_not_in_this_build'] } }),
    seat({ id: 's5', name: 'Pim', health: 12 }),
    seat({ id: 's6', name: 'Juno', health: 9 }),
    seat({ id: 's2', name: 'Vex', health: 3 }),
    seat({ id: 's0', name: 'Kev', self: true, placement: 6, eliminatedRound: 11, titleId: 'alpha_tester' }),
    seat({ id: 's7', name: 'Tam', placement: 6, eliminatedRound: 11 }),
    seat({ id: 's1', name: 'Olde', placement: 8, eliminatedRound: 5, board: { round: 5, tier: 2, minions: [{ cardId: 'pack', attack: 1, health: 1 }] } }),
  ],
};
/** You won in round 14; everyone else is placed. */
const WIN: MatchDetails = {
  v: 1, endRound: 14, placement: 1, eliminated: false,
  seats: [
    seat({ id: 's0', name: 'Kev', self: true, placement: 1, health: 20, armor: 0, board: { round: 14, tier: 6, minions: [] } }),
    seat({ id: 's2', name: 'Vex', placement: 2, eliminatedRound: 14 }),
    seat({ id: 's1', name: 'Olde', placement: 3, eliminatedRound: 9, board: { round: 9, tier: 3, minions: [] } }),
  ],
};
const byId = (d: MatchDetails, id: string): MatchSeat => d.seats.find((s) => s.id === id)!;

describe('the words', () => {
  it('placement badge: the ordinal, or "Top N" for a seat still standing when you fell', () => {
    expect(placeLabel(byId(LOSS, 's3'), LOSS)).toBe('Top 5');
    expect(placeLabel(byId(LOSS, 's0'), LOSS)).toBe('6th');
    expect(placeLabel(byId(LOSS, 's1'), LOSS)).toBe('8th');
    expect(placeLabel(byId(WIN, 's0'), WIN)).toBe('1st');
  });

  it('status: Winner, Out in round N, Still in', () => {
    expect(statusText(byId(LOSS, 's3'), LOSS)).toBe('Still in');
    expect(statusText(byId(LOSS, 's0'), LOSS)).toBe('Out in round 11');
    expect(statusText(byId(LOSS, 's1'), LOSS)).toBe('Out in round 5');
    expect(statusText(byId(WIN, 's0'), WIN)).toBe('Winner');
    expect(youWon(WIN)).toBe(true);
    // Practice's curtain: you are standing, and so is the table. Not a win.
    const curtain: MatchDetails = { ...WIN, seats: [byId(WIN, 's0'), seat({ id: 's3', health: 9 })] };
    expect(youWon(curtain)).toBe(false);
    expect(statusText(byId(curtain, 's0'), curtain)).toBe('Still in');
  });

  it('the caption names the moment the board is from', () => {
    expect(boardCaption(byId(LOSS, 's3'), LOSS)).toBe('Their board when you were knocked out, round 11');
    expect(boardCaption(byId(LOSS, 's1'), LOSS)).toBe('Their board when they were knocked out, round 5');
    expect(boardCaption(byId(LOSS, 's7'), LOSS)).toBe('Their board when you were both knocked out, round 11');
    expect(boardCaption(byId(LOSS, 's0'), LOSS)).toBe('Your board when you were knocked out, round 11');
    expect(boardCaption(byId(WIN, 's0'), WIN)).toBe('Your board when you won, round 14');
    expect(boardCaption(byId(WIN, 's1'), WIN)).toBe('Their board when they were knocked out, round 9');
    expect(summaryText(LOSS)).toBe('You placed 6th. Round 11.');
    expect(summaryText(WIN)).toBe('You won in round 14.');
  });

  it('opens on whoever knocked you out, else the best other seat', () => {
    expect(defaultSeatId(LOSS)).toBe('s4');
    expect(defaultSeatId(WIN)).toBe('s2');
  });

  it('no player text uses an em dash or a double hyphen', () => {
    const all = [LOSS, WIN].flatMap((d) => [summaryText(d), ...d.seats.flatMap((s) => [placeLabel(s, d), statusText(s, d), boardCaption(s, d)])]);
    for (const t of all) expect(t, t).not.toMatch(/—|--/);
  });
});

let ui: Mounted | null = null;
const flush = async (): Promise<void> => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const click = (el: Element | null | undefined): void => { act(() => { (el as HTMLElement).click(); }); };
afterEach(() => { ui?.unmount(); ui = null; useGame.setState({ showCareer: false, showOpponentSkins: true }); });

describe('the per-round strip in match details (R-LOBBY-09)', () => {
  let ui: Mounted | null = null;
  afterEach(() => { ui?.unmount(); ui = null; });
  const STRONG: MatchDetails = {
    v: 1, endRound: 6, placement: 3, eliminated: true, knockedOutBy: 's2',
    seats: [
      seat({ id: 's2', name: 'Orangez', strength: 81 }),
      seat({ id: 's0', name: 'Kev', self: true, placement: 3, eliminatedRound: 6, strength: 58, roundStrength: [{ round: 1, value: 40 }, { round: 2, value: 76 }] }),
      seat({ id: 's5', name: 'Gen', placement: 8, eliminatedRound: 2 }),
    ],
  };

  it('a record with only Run Strength shows no number on any row: Run Strength left the recap', () => {
    ui = mount(<MatchScoreboard details={STRONG} own />);
    const rows = [...ui.container.querySelectorAll('.mds-row')];
    expect(rows.map((r) => r.querySelector('.mds-strength')?.textContent ?? null)).toEqual([null, null, null]);
    expect(ui.container.innerHTML).not.toMatch(/Run Strength/);
    for (const r of rows) expect(r.getAttribute('aria-label')).not.toMatch(/Strength/);
    ui.unmount();
    ui = mount(<LobbyTiles details={STRONG} selectedId={null} onPick={() => {}} own />);
    expect(ui.container.querySelector('.lp-tile-strength')).toBeNull();
    expect(headerStrengthFacts(STRONG)).toEqual([]);
  });

  it('your rounds still show under your seat, and a seat with none shows no strip', () => {
    ui = mount(<MatchScoreboard details={STRONG} own />);
    const rows = [...ui.container.querySelectorAll('.mds-row')];
    // Opens on who knocked you out: no rounds were recorded for them.
    expect(ui.container.querySelector('.mds-strength-panel')).toBeNull();
    act(() => { (rows[1] as HTMLButtonElement).click(); });
    expect([...ui.container.querySelectorAll('.mds-strength-round')].map((e) => e.textContent)).toEqual(['R140', 'R276']);
    expect(ui.container.querySelector('.mds-strength-panel .cv2-row-label')?.textContent).toBe('Game strength by round');
    act(() => { (rows[2] as HTMLButtonElement).click(); });
    expect(ui.container.querySelector('.mds-strength-panel')).toBeNull();
    // No em dash anywhere in what it prints.
    expect(ui.container.textContent).not.toMatch(/—/);
  });

  it('survives the stored round trip, and drops garbage', async () => {
    const { parseMatchDetails } = await import('@game/sim');
    const back = parseMatchDetails(JSON.parse(JSON.stringify(STRONG)))!;
    expect(back.seats.map((s) => s.strength ?? null)).toEqual([81, 58, null]); // Run Strength is still stored
    expect(back.seats[1]!.roundStrength).toEqual([{ round: 1, value: 40 }, { round: 2, value: 76 }]);
    const bad = parseMatchDetails({ ...STRONG, seats: [{ ...STRONG.seats[0], strength: 400, roundStrength: [{ round: 'x', value: 5 }] }] })!;
    expect(bad.seats[0]!.strength).toBeUndefined();
    expect(bad.seats[0]!.roundStrength).toBeUndefined();
  });
});

describe('Mid Game Strength and Final Board Strength (R-RESULTS-STRENGTH-MID-01, R-RESULTS-STRENGTH-FINAL-01)', () => {
  let ui: Mounted | null = null;
  afterEach(() => { ui?.unmount(); ui = null; });
  // Every seat's board here is a round 11 board (the `seat` helper), so a final board is scored in round 11.
  const NEW: MatchDetails = {
    v: 1, endRound: 11, placement: 3, eliminated: true, knockedOutBy: 's2',
    seats: [
      seat({ id: 's2', name: 'Orangez', strength: 77, midStrength: 90, finalStrength: 40, finalRound: 11, roundStrength: [{ round: 4, value: 88 }, { round: 5, value: 92 }] }),
      seat({ id: 's0', name: 'Kev', self: true, placement: 3, eliminatedRound: 11, strength: 58, midStrength: 61, finalStrength: 35, finalRound: 11, roundStrength: [{ round: 1, value: 40 }] }),
      seat({ id: 's5', name: 'Gen', placement: 8, eliminatedRound: 2, strength: 12, finalStrength: 12, finalRound: 2 }),
    ],
  };
  /** A record with no Mid Game Strength on any seat. */
  const NO_MID: MatchDetails = { ...NEW, seats: NEW.seats.map((x) => ({ ...x, midStrength: undefined })) };

  it('the helper gives each number only when the seat has it, and never Run Strength', () => {
    expect(seatStrengthParts(NEW.seats[0]!)).toEqual({ mid: 90, midShort: false, final: 40 });
    expect(seatStrengthParts(NEW.seats[2]!)).toEqual({ mid: null, midShort: false, final: 12 });
    expect(seatStrengthParts({ midStrength: 70 })).toEqual({ mid: 70, midShort: false, final: null });
    expect(seatStrengthParts({})).toEqual({ mid: null, midShort: false, final: null });
    expect(seatStrengthParts({ midShort: true, finalStrength: 30 })).toEqual({ mid: null, midShort: true, final: 30 });
    expect(seatStrengthParts({ midShort: true, midStrength: 70 })).toEqual({ mid: 70, midShort: false, final: null }); // a number wins
    expect(seatStrengthParts({ finalStrength: 0, midStrength: 0 })).toEqual({ mid: 0, midShort: false, final: 0 }); // 0 is a real score
    expect(seatStrengthParts({ strength: 99 } as never)).toEqual({ mid: null, midShort: false, final: null });
  });

  /** A run that did not reach round 9 (owner 2026-12-01: "it should show as greyed out instead"). */
  const SHORT: MatchDetails = {
    v: 1, endRound: 6, placement: 8, eliminated: true, knockedOutBy: 's2',
    seats: [
      seat({ id: 's2', name: 'Orangez', strength: 40, midShort: true, finalStrength: 40, finalRound: 6 }),
      seat({ id: 's0', name: 'Kev', self: true, placement: 8, eliminatedRound: 6, strength: 58, midShort: true, finalStrength: 22, finalRound: 6, roundStrength: [{ round: 1, value: 40 }] }),
      seat({ id: 's5', name: 'Gen', placement: 7, eliminatedRound: 2 }),
    ],
  };

  it('a run that ended before round 9 shows Mid Game Strength greyed out, with no number, on the row and the tile', () => {
    ui = mount(<MatchScoreboard details={SHORT} own />);
    const row = ui.container.querySelector('.mds-row[data-seat="s2"]')!;
    const none = row.querySelector('.mds-str-part.mid.none')!;
    expect(none).not.toBeNull();
    expect(none.getAttribute('data-tip')).toBe(MID_GAME_NONE_TIP);
    expect(none.querySelector('.mds-strength-v')?.textContent).toBe('-');
    expect(row.querySelector('.mds-strength')?.textContent).toMatch(/No Mid Game Strength -\s+Final Board Strength 40/);
    expect(row.getAttribute('aria-label')).toContain('No Mid Game Strength, Final Board Strength 40');
    // A seat with nothing scored shows nothing at all, greyed or not.
    expect(ui.container.querySelector('.mds-row[data-seat="s5"] .mds-strength')).toBeNull();
    expect(ui.container.textContent).not.toMatch(/—/);
    ui.unmount();
    ui = mount(<LobbyTiles details={SHORT} selectedId={null} onPick={() => {}} own />);
    const tile = ui.container.querySelector('.lp-tile[data-seat="s2"]')!;
    const lines = [...tile.querySelectorAll('.lp-tile-strength > span')];
    expect(lines.map((l) => l.textContent)).toEqual(['Mid Game Strength -', 'Final Board Strength 40']);
    expect(lines.map((l) => l.className)).toEqual(['lp-ts-mid none', 'lp-ts-final']);
    expect(tile.getAttribute('aria-label')).toMatch(/No Mid Game Strength\. Final Board Strength 40\./);
    expect(ui.container.querySelector('.lp-tile[data-seat="s5"] .lp-tile-strength')).toBeNull();
  });

  it('the greyed-out state has its own grey paint, and it is static', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('packages/ui/src/matchDetails/matchDetails.css', 'utf8') + readFileSync('packages/ui/src/styles.css', 'utf8') + readFileSync('packages/ui/src/partyHome/pages/gamesPages.css', 'utf8');
    expect(css).toMatch(/\.mds-str-part\.none \.mds-strength-v \{[^}]*color: rgba\(255, 255, 255, 0\.38\)/);
    expect(css).toMatch(/\.lp-tile-strength \.lp-ts-mid\.none, \.lp-tile-strength \.lp-ts-mid\.none b \{ color: rgba\(244, 238, 226, 0\.42\); \}/);
    expect(css).toMatch(/\.rgp-muted > \* \{ opacity: 0\.45; \}/);
    // The second number's styles follow the class the markup uses now.
    expect(css).toMatch(/\.mds-str-part\.final \.mds-strength-v \{/);
    expect(css).toMatch(/\.lp-tile-strength \.lp-ts-final \{/);
    expect(css).not.toMatch(/lp-ts-run|mds-str-part\.run/);
  });

  it('headerStrengthFacts: your Mid Game Strength then your Final Board Strength; greyed out for a short game', () => {
    expect(headerStrengthFacts(NEW)).toEqual([
      { label: 'Mid Game Strength', value: 61, tip: MID_GAME_STRENGTH_TIP },
      { label: 'Final Board Strength', value: 35, tip: finalBoardTip({ finalRound: 11, board: { round: 11, tier: 4, minions: [] } }) },
    ]);
    expect(headerStrengthFacts(SHORT)).toEqual([
      { label: 'Mid Game Strength', value: '-', tip: MID_GAME_NONE_TIP, muted: true },
      { label: 'Final Board Strength', value: 22, tip: finalBoardTip({ finalRound: 6, board: { round: 6, tier: 4, minions: [] } }) },
    ]);
    expect(headerStrengthFacts(NO_MID).map((f) => f.label)).toEqual(['Final Board Strength']);
    expect(headerStrengthFacts(null)).toEqual([]);
    expect(headerStrengthFacts({ ...NEW, seats: NEW.seats.filter((x) => !x.self) })).toEqual([]);
  });

  it('a seat shows both numbers, Mid Game first (scoreboard row and tile hover text)', () => {
    ui = mount(<MatchScoreboard details={NEW} own />);
    const row = ui.container.querySelector('.mds-row[data-seat="s2"]')!;
    expect(row.querySelector('.mds-strength')?.textContent).toMatch(/Mid Game Strength 90\s+Final Board Strength 40/);
    expect(row.querySelector('.mds-str-part.mid')?.getAttribute('data-tip')).toBe(MID_GAME_STRENGTH_TIP);
    expect(row.querySelector('.mds-str-part.final')?.getAttribute('data-tip')).toBe('This board fought 100 random boards from round 11. This is how many of those fights it won or tied.');
    expect(row.getAttribute('aria-label')).toContain('Mid Game Strength 90, Final Board Strength 40');
    ui.unmount();
    ui = mount(<LobbyTiles details={NEW} selectedId={null} onPick={() => {}} own />);
    const tile = ui.container.querySelector('.lp-tile[data-seat="s2"]')!;
    // Two stacked line elements, Mid Game first, so neither can spill over the neighbouring tile.
    const lines = [...tile.querySelectorAll('.lp-tile-strength > span')];
    expect(lines.map((l) => l.textContent)).toEqual(['Mid Game Strength 90', 'Final Board Strength 40']);
    expect(lines.map((l) => l.className)).toEqual(['lp-ts-mid', 'lp-ts-final']);
    expect(tile.getAttribute('aria-label')).toMatch(/Mid Game Strength 90\. Final Board Strength 40\./);
  });

  it('a seat with no Mid Game Strength shows Final Board Strength only', () => {
    ui = mount(<MatchScoreboard details={NO_MID} own />);
    const row = ui.container.querySelector('.mds-row[data-seat="s2"]')!;
    expect(row.querySelector('.mds-strength')?.textContent).toBe('Final Board Strength 40');
    expect(ui.container.textContent).not.toContain('Mid Game');
    ui.unmount();
    ui = mount(<LobbyTiles details={NO_MID} selectedId={null} onPick={() => {}} own />);
    expect(ui.container.querySelector('.lp-tile[data-seat="s2"] .lp-tile-strength')?.textContent).toBe('Final Board Strength 40');
  });

  it('the Mid Game tip says what the number is and shows the three round scores behind it', () => {
    expect(MID_GAME_STRENGTH_TIP).toBe('On rounds 7, 8 and 9 this board fought 100 random boards from the same round. This is how many of those fights it won or tied, averaged over the three rounds.');
    expect(midGameTip({})).toBe(MID_GAME_STRENGTH_TIP);
    expect(midGameTip({ midRounds: [50, 90, 100] })).toBe(`${MID_GAME_STRENGTH_TIP} Round 7: 50. Round 8: 90. Round 9: 100.`);
    expect(midGameTip({ midRounds: [50, 90] })).toBe(MID_GAME_STRENGTH_TIP); // never half a breakdown
    const WITH: MatchDetails = { ...NEW, seats: NEW.seats.map((x) => (x.id === 's2' ? { ...x, midStrength: 80, midRounds: [50, 90, 100] } : x.self ? { ...x, midStrength: 0, midRounds: [0, 0, 0], finalStrength: 0 } : x)) };
    ui = mount(<MatchScoreboard details={WITH} own />);
    const part = ui.container.querySelector('.mds-row[data-seat="s2"] .mds-str-part.mid')!;
    expect(part.querySelector('.mds-strength-v')?.textContent).toBe('80');
    expect(part.getAttribute('data-tip')).toBe(midGameTip({ midRounds: [50, 90, 100] }));
    // A board that won nothing reads 0: a real score, not "no number".
    const mine = ui.container.querySelector('.mds-row[data-seat="s0"]')!;
    expect(mine.querySelector('.mds-str-part.mid .mds-strength-v')?.textContent).toBe('0');
    expect(mine.querySelector('.mds-str-part.mid')!.classList.contains('none')).toBe(false);
    expect(mine.querySelector('.mds-str-part.final .mds-strength-v')?.textContent).toBe('0');
    expect(headerStrengthFacts(WITH)[0]).toEqual({ label: 'Mid Game Strength', value: 0, tip: midGameTip({ midRounds: [0, 0, 0] }) });
  });

  it('the Final Board tip names the round, and says so when the number is for the round 15 board', () => {
    const board = (round: number) => ({ round, tier: 4, minions: [] });
    expect(finalBoardTip({ finalRound: 12, board: board(12) })).toBe('This board fought 100 random boards from round 12. This is how many of those fights it won or tied.');
    // A game that went past round 15: the tile shows the round 17 board, the number is for the round 15 board.
    expect(finalBoardTip({ finalRound: 15, board: board(17) })).toBe('This game went past round 15, so this is for its round 15 board. That board fought 100 random boards from round 15. This is how many of those fights it won or tied.');
    expect(finalBoardTip({ finalRound: 15, board: board(15) })).toBe('This board fought 100 random boards from round 15. This is how many of those fights it won or tied.');
    expect(finalBoardTip({ board: board(9) })).toBe('This board fought 100 random boards from the same round. This is how many of those fights it won or tied.');
    const LONG: MatchDetails = { ...NEW, endRound: 17, seats: NEW.seats.map((x) => (x.id === 's2' ? { ...x, board: board(17), finalStrength: 71, finalRound: 15 } : x)) };
    ui = mount(<MatchScoreboard details={LONG} own />);
    expect(ui.container.querySelector('.mds-row[data-seat="s2"] .mds-str-part.final')?.getAttribute('data-tip')).toMatch(/^This game went past round 15/);
  });

  it('Relevant Strength and Run Strength are gone from every recap surface', () => {
    ui = mount(<MatchScoreboard details={NEW} own />);
    expect(ui.container.innerHTML).not.toMatch(/Relevant|Run Strength/i);
    ui.unmount();
    ui = mount(<LobbyTiles details={NEW} selectedId={null} onPick={() => {}} own />);
    expect(ui.container.innerHTML).not.toMatch(/Relevant|Run Strength/i);
    expect(headerStrengthFacts(NEW).map((f) => f.label + f.tip).join(' ')).not.toMatch(/Relevant|Run Strength/i);
  });

  it("an opponent's strip renders, labelled Game strength by round", () => {
    ui = mount(<MatchScoreboard details={NEW} own />);
    // Opens on s2, the seat that knocked you out: an opponent.
    const label = ui.container.querySelector('.mds-strength-panel .cv2-row-label');
    expect(label?.textContent).toBe('Game strength by round');
    expect(label?.getAttribute('data-tip')).toBe(ROUND_STRENGTH_TIP);
    expect([...ui.container.querySelectorAll('.mds-strength-round')].map((e) => e.textContent)).toEqual(['R488', 'R592']);
  });

  it('no title attributes anywhere in the recap', () => {
    ui = mount(<MatchScoreboard details={NEW} own />);
    expect(ui.container.querySelectorAll('[title]')).toHaveLength(0);
    ui.unmount();
    ui = mount(<LobbyTiles details={NEW} selectedId={null} onPick={() => {}} own />);
    expect(ui.container.querySelectorAll('[title]')).toHaveLength(0);
  });
});

describe('the scoreboard', () => {
  it('lists every seat in the recorded order and shows the selected seat\'s board', () => {
    ui = mount(<MatchScoreboard details={LOSS} own />);
    const rows = [...ui.container.querySelectorAll('.mds-row')];
    expect(rows.map((r) => r.getAttribute('data-seat'))).toEqual(LOSS.seats.map((s) => s.id));
    // opens on the seat that knocked you out
    expect(ui.container.querySelector('.mds-row.on')?.getAttribute('data-seat')).toBe('s4');
    expect(ui.container.querySelector('.mds-row[data-seat="s4"] .mds-killer')).not.toBeNull();
    // your row: your title, the You tag, no health (you are out)
    const me = ui.container.querySelector('.mds-row[data-seat="s0"]')!;
    expect(me.querySelector('.mds-tag.you')).not.toBeNull();
    expect(me.querySelector('.titlebadge')?.textContent).toBe('Alpha Tester');
    expect(me.querySelector('.mds-hp')).toBeNull();
    // a click swaps the board and its caption
    click(ui.container.querySelector('.mds-row[data-seat="s1"]'));
    expect(ui.container.querySelector('.mds-row.on')?.getAttribute('data-seat')).toBe('s1');
    expect(ui.container.querySelector('.mds-board-caption')?.textContent).toBe('Their board when they were knocked out, round 5');
    expect(ui.container.querySelectorAll('.mds-team .cv2-tile:not(.empty)')).toHaveLength(1);
    // no native tooltips anywhere
    expect(ui.container.querySelector('[title]')).toBeNull();
  });

  it('STEADY (owner report 2026-09-28, the jitter): board cards stay compact tiles whatever the card-text setting, the strip keeps one height, and the panel reserves its scrollbar gutter', () => {
    useGame.setState({ compactCards: false }); // the full-text setting: its drawer hung below the tile and made the panel scroll
    ui = mount(<MatchScoreboard details={LOSS} own />);
    expect(ui.container.querySelectorAll('.mds-team .card').length).toBeGreaterThan(0);
    expect(ui.container.querySelectorAll('.mds-team .card.showtext')).toHaveLength(0);
    // Picking seats re-renders the board, never the rows' order or count (no re-sort, no loop).
    const order = (): string[] => [...ui!.container.querySelectorAll('.mds-row')].map((r) => r.getAttribute('data-seat')!);
    const first = order();
    for (const id of first) click(ui.container.querySelector(`.mds-row[data-seat="${id}"]`));
    expect(order()).toEqual(first);
    useGame.setState({ compactCards: true });
    const css = readFileSync(join(__dirname, 'matchDetails.css'), 'utf8');
    expect(css).toMatch(/\.mdd-panel[^}]*scrollbar-gutter:\s*stable/);
    expect(css).toMatch(/\.mdd-panel[^}]*overflow-anchor:\s*none/);
    expect(css).toMatch(/\.mds-team \{[^}]*min-height:\s*192px/);
    expect(css).toMatch(/body:has\(\.mdd-scrim\) \.cardref \{ z-index: 580; \}/);
  });

  it('RUNES (owner 2026-09-28): the rune choices of the selected player sit under their board; none reads "No runes"', () => {
    ui = mount(<MatchScoreboard details={LOSS} own />);
    // opens on Rook (knocked you out), who owned two known runes (+ one this build does not ship: skipped)
    expect([...ui.container.querySelectorAll('.mds-runes .cv2-rune-name')].map((n) => n.textContent)).toHaveLength(2);
    click(ui.container.querySelector('.mds-row[data-seat="s3"]'));
    expect(ui.container.querySelector('.mds-runes .cv2-rune')).toBeNull();
    expect(ui.container.querySelector('.mds-norunes')?.textContent).toBe('No runes');
  });

  it('an empty or missing board says so plainly', () => {
    ui = mount(<MatchScoreboard details={{ ...WIN, seats: [...WIN.seats, seat({ id: 's9', placement: 4, eliminatedRound: 3, board: null })] }} own />);
    click(ui.container.querySelector('.mds-row[data-seat="s1"]'));
    expect(ui.container.querySelector('.mds-empty')?.textContent).toBe('This board was empty.');
    click(ui.container.querySelector('.mds-row[data-seat="s9"]'));
    expect(ui.container.querySelector('.mds-empty')?.textContent).toBe('No board was recorded for this player.');
  });

  it('opponent skins follow the "Show opponent skins" toggle; your own recorded skins never do', () => {
    const skinned = skinArtOf(cosmeticOf('skin_albus_1'));
    expect(skinned).toBeTruthy();
    const portrait = (id: string): string | null => ui!.container.querySelector(`.mds-row[data-seat="${id}"] img.heroimg`)?.getAttribute('src') ?? null;
    const own: MatchDetails = { ...LOSS, seats: LOSS.seats.map((s) => (s.id === 's0' ? { ...s, heroId: 'albus', cosmetics: { heroSkinByHeroId: { albus: 'skin_albus_1' } } } : s)) };
    useGame.setState({ showOpponentSkins: true });
    ui = mount(<MatchScoreboard details={own} own />);
    expect(portrait('s3')).toBe(skinned);
    expect(portrait('s0')).toBe(skinned);
    act(() => { useGame.setState({ showOpponentSkins: false }); });
    expect(portrait('s3')).toBe(heroArt('albus')); // an opponent: default art with the toggle off
    expect(portrait('s0')).toBe(skinned); // yours: as recorded
    // Someone else's record (their Career): their own seat is an opponent to you too.
    ui.render(<MatchScoreboard details={own} own={false} />);
    expect(portrait('s0')).toBe(heroArt('albus'));
  });

  describe('TITLES (owner 2026-09-28: "i think it should show in like leaderboard/match details views"; R-PROG-TITLE-03)', () => {
    /** Skye and Rook wore titles; Pim is a bot whose record somehow carries one; Juno is an older record (none). */
    const TITLED: MatchDetails = {
      ...LOSS,
      seats: LOSS.seats.map((s) => {
        if (s.id === 's3') return { ...s, cosmetics: { ...s.cosmetics, title: 'title_wanderer' } };
        if (s.id === 's4') return { ...s, cosmetics: { title: 'title_rune_reader' } };
        if (s.id === 's5') return { ...s, bot: true as const, cosmetics: { title: 'title_hearthkeeper' } };
        if (s.id === 's0') return { ...s, titleId: undefined, cosmetics: { title: 'alpha_tester' } };
        return s;
      }),
    };
    const badge = (id: string): string | null => ui!.container.querySelector(`.mds-row[data-seat="${id}"] .titlebadge`)?.textContent ?? null;

    it('every other player shows the title they wore, in its rarity colour, next to their hero', () => {
      ui = mount(<MatchScoreboard details={TITLED} own />);
      expect(badge('s3')).toBe('Wanderer');
      expect(badge('s4')).toBe('Rune Reader');
      expect(badge('s0')).toBe('Alpha Tester');
      expect(ui.container.querySelector('.mds-row[data-seat="s3"] .titlebadge')?.classList.contains('r-common')).toBe(true);
      expect(ui.container.querySelector('.mds-row[data-seat="s3"] .mds-hero')?.textContent).toBe('Albus'); // the hero stays
      expect(ui.container.querySelector('[title]')).toBeNull();
    });

    it('Show opponent cosmetics off hides other players titles; your own always shows', () => {
      useGame.setState({ showOpponentSkins: false });
      ui = mount(<MatchScoreboard details={TITLED} own />);
      expect(badge('s3')).toBeNull();
      expect(badge('s4')).toBeNull();
      expect(badge('s0')).toBe('Alpha Tester');
      act(() => { useGame.setState({ showOpponentSkins: true }); });
      expect(badge('s3')).toBe('Wanderer');
      // Someone else's record: their own seat is an opponent to you, so the switch gates it too.
      act(() => { useGame.setState({ showOpponentSkins: false }); });
      ui.render(<MatchScoreboard details={TITLED} own={false} />);
      expect(badge('s0')).toBeNull();
    });

    it('none for bots, older records, or an unknown title', () => {
      ui = mount(<MatchScoreboard details={TITLED} own />);
      expect(badge('s5')).toBeNull(); // a bot
      expect(badge('s6')).toBeNull(); // an older record: no cosmetics at all
      expect(seatTitle(seat({ id: 's9', cosmetics: { title: 'title_not_in_this_build' } }), true, true)).not.toBeNull();
      ui.render(<MatchScoreboard details={{ ...LOSS, seats: [seat({ id: 's9', cosmetics: { title: 'title_not_in_this_build' } })] }} own />);
      expect(badge('s9')).toBeNull(); // TitleBadge shows nothing for an unknown id
      // An older record of your own that only carried `titleId` still shows it.
      expect(seatTitle(byId(LOSS, 's0'), true, false)).toEqual({ title: 'alpha_tester' });
    });
  });

  it('the end screen dialog closes on Esc and on its close button', () => {
    const onClose = vi.fn();
    ui = mount(<MatchDetailsDialog details={LOSS} onClose={onClose} />);
    const panel = document.querySelector('.mdd-panel');
    expect(panel?.getAttribute('role')).toBe('dialog');
    expect(document.activeElement?.classList.contains('mdd-close')).toBe(true);
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(onClose).toHaveBeenCalledTimes(1);
    click(document.querySelector('.mdd-close'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('the Hall of Champions crown (owner ask 2026-09-28)', () => {
  const crowned = (): string[] => [...ui!.container.querySelectorAll('.mds-row')].filter((r) => r.querySelector('.mds-hall')).map((r) => r.getAttribute('data-seat')!);
  beforeEach(() => { resetHallKeysForTests(); fetchHallRecords.mockReset().mockResolvedValue([]); backend = true; });

  it('crowns exactly the seats whose run is on the Hall now; ONE read however often the panel re-renders, cached for the session', async () => {
    fetchHallRecords.mockResolvedValue([{ runKey: 'Skye|albus|4242' }, { runKey: 'Someone|warden|1' }]);
    ui = mount(<MatchScoreboard details={LOSS} own />);
    await flush();
    expect(crowned()).toEqual(['s3']);
    const crown = ui.container.querySelector('.mds-row[data-seat="s3"] .mds-hall')!;
    expect(crown.getAttribute('aria-label')).toBe('On the Hall of Champions');
    expect(crown.getAttribute('data-tip')).toBe('On the Hall of Champions');
    expect(crown.hasAttribute('title')).toBe(false);
    click(ui.container.querySelector('.mds-row[data-seat="s3"]'));
    expect(ui.container.querySelector('.mds-board-name .mds-hall')).not.toBeNull(); // and on the board header
    for (const id of ['s1', 's4', 's0']) click(ui.container.querySelector(`.mds-row[data-seat="${id}"]`));
    ui.render(<MatchScoreboard details={LOSS} own />);
    await flush();
    ui.unmount(); ui = mount(<MatchScoreboard details={LOSS} own />); // a second panel open
    await flush();
    expect(crowned()).toEqual(['s3']);
    expect(fetchHallRecords).toHaveBeenCalledTimes(1);
  });

  it('a failed or empty read shows no crown and no error', async () => {
    fetchHallRecords.mockResolvedValue([]); // fetchHallRecords answers [] on any failure
    ui = mount(<MatchScoreboard details={LOSS} own />);
    await flush();
    expect(crowned()).toEqual([]);
    expect(ui.container.querySelectorAll('.mds-row')).toHaveLength(8); // the panel renders regardless
  });

  it('offline (no backend): no read at all, no crown', async () => {
    backend = false;
    ui = mount(<MatchScoreboard details={LOSS} own />);
    await flush();
    expect(fetchHallRecords).not.toHaveBeenCalled();
    expect(crowned()).toEqual([]);
  });

  it('a table with no real runs (all bots) never asks', async () => {
    ui = mount(<MatchScoreboard details={WIN} own />);
    await flush();
    expect(fetchHallRecords).not.toHaveBeenCalled();
  });
});

describe('the Career match card', () => {
  // The page is a lazy chunk: loaded once, so a settle renders it.
  beforeAll(async () => { await import('../partyHome/pages/career/PhCareer'); });
  const settle = async (): Promise<void> => { await act(async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); }); };
  const NOW = Date.now();
  const run = (over: Partial<CareerRun>): CareerRun => ({
    id: 1, heroId: 'warden', at: new Date(NOW).toISOString(), atMs: NOW, wave: 11, wins: 5, losses: 5, draws: 0, placement: 6,
    goldSpent: 80, apt: 20, ratingDelta: null, ratingAfter: null, seed: 1, dominantTribe: null, mode: 'lobby', board: null, detailed: true, runes: [],
    replayRowId: null, durationMs: null, lobbyStrength: null, ...over,
  });

  beforeEach(async () => {
    try { localStorage.removeItem('ascent.career.tab'); } catch { /* jsdom */ }
    fetchMyRuns.mockReset().mockResolvedValue([run({ id: 2, match: LOSS }), run({ id: 1, seed: 2, match: null })]);
    fetchMyPracticeGames.mockReset().mockResolvedValue([]);
    useGame.setState({ showCareer: true, careerOf: null, careerCache: null, playerName: 'Kev', account: { userId: 'me-1', email: null, anonymous: true, discriminator: null } });
    ui = mount(<Career />);
    await settle();
    // These rows carry no season, so they are Lifetime games.
    click([...ui.container.querySelectorAll('button')].find((b) => b.textContent === 'Show Lifetime'));
    await settle();
  });

  it('the lobby of the open game picks WHOSE board the big board shows (owner 2026-10-16): yours by default, a seat tile swaps it, Back returns', () => {
    const chips = [...ui!.container.querySelectorAll('.rgp-detail .lp-tile')];
    expect(chips).toHaveLength(8);
    // Real places: the record's own seat reads its finish; a seat with no final place reads "Still in".
    expect(chips.every((c) => /^(\d+(st|nd|rd|th)|Still in)/.test(c.querySelector('.lp-chip-place')?.firstChild?.textContent ?? ''))).toBe(true);
    expect(ui!.container.querySelector('.lp-tile.on')?.classList.contains('self')).toBe(true);
    expect(ui!.container.querySelector('.lp-showing-v')?.textContent).toBe('Your final board');
    // The seat that knocked you out wears the sword.
    expect(ui!.container.querySelector(`.lp-tile[data-seat="${LOSS.knockedOutBy}"] .lp-ko`)).not.toBeNull();
    // R-LOBBY-TILE-STRENGTH-01: no tip bubble (and never a native title); a scored seat carries a "Final Board
    // Strength X" overlay that hover reveals over the darkened tile, an unscored seat carries none. Run Strength
    // (`strength`) is not shown on the recap any more (R-RESULTS-STRENGTH-FINAL-01).
    expect(chips.every((c) => !c.getAttribute('data-tip') && !c.classList.contains('gtip') && !c.getAttribute('title'))).toBe(true);
    for (const seat of LOSS.seats) {
      const overlay = ui!.container.querySelector(`.rgp-detail .lp-tile[data-seat="${seat.id}"] .lp-tile-strength`);
      expect(overlay?.textContent ?? null).toBe(typeof seat.finalStrength === 'number' ? `Final Board Strength ${seat.finalStrength}` : null);
    }
    click(ui!.container.querySelector('.lp-tile[data-seat="s3"]'));
    expect(ui!.container.querySelector('.lp-tile[data-seat="s3"]')?.classList.contains('on')).toBe(true);
    expect(ui!.container.querySelector('.lp-showing-v')?.textContent).toMatch(/'s board/);
    expect(ui!.container.querySelector('.rgp-board [aria-label$="board"]')?.getAttribute('aria-label')).toMatch(/'s board$/);
    click(ui!.container.querySelector('.lp-back'));
    expect(ui!.container.querySelector('.lp-showing-v')?.textContent).toBe('Your final board');
  });

  it('an older match with no recorded details shows its own board and no lobby', async () => {
    click(ui!.container.querySelectorAll('.phk-selitem')[1]!);
    await settle();
    expect(ui!.container.querySelector('.rgp-detail .rgp-boardsec')).not.toBeNull();
    expect(ui!.container.querySelectorAll('.rgp-detail .lp-tile')).toHaveLength(0);
  });
});

describe('stored records (old records stay readable)', () => {
  const stored = JSON.parse(JSON.stringify(LOSS));
  it('a ranked career entry carries its match (`entry.match`); an entry from before it reads null', () => {
    expect(careerRunOf({ id: 3, entry: { heroId: 'warden', wave: 11, wins: 5, match: stored } }).match).toEqual(LOSS);
    expect(careerRunOf({ id: 2, entry: { heroId: 'warden', wave: 11, wins: 5 } }).match).toBeNull();
    expect(careerRunOf({ id: 1, hero_id: 'warden', wave: 11, wins: 5 }).match).toBeNull(); // a light row
  });
  it('a practice row reads `replay->match`; an older row (or the pre-replay select) reads null', () => {
    expect(asPracticeGameRow({ id: 9, hero_id: 'warden', match: stored }).match).toEqual(LOSS);
    expect(asPracticeGameRow({ id: 8, hero_id: 'warden' }).match).toBeNull();
    expect(asPracticeGameRow({ id: 7, hero_id: 'warden', match: { v: 99 } }).match).toBeNull();
  });
});
