/**
 * R-LOBBY-TIE-UP-01 (owner 2026-12-02: "they currently tie-down and we want it to tie-up ... this rule changes
 * everywhere"): seats knocked out in the same round share the BEST place their tie covers.
 */
import { describe, expect, it } from 'vitest';
import { tiedKnockoutPlacement } from './placement';
import { closeRunLobbyRound, type RunLobby } from './runLobby';

type Seat = RunLobby['seats'][number];

/** A bare lobby: only what `closeRunLobbyRound` reads (ids, alive, placement, eliminatedRound, round, maxRounds). */
function table(alive: number, out: number, round = 5): { lobby: RunLobby; outSeats: Seat[] } {
  const seats = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, alive: i < alive, ...(i >= alive ? { eliminatedRound: 1, placement: 8 - (i - alive) } : {}) })) as unknown as Seat[];
  const outSeats = seats.slice(alive - out, alive);
  for (const s of outSeats) { s.alive = false; s.eliminatedRound = round; }
  const lobby = { seats, round, rules: { maxRounds: 60 } } as unknown as RunLobby;
  return { lobby, outSeats };
}
const hp = (lobby: RunLobby): Map<string, number> => new Map(lobby.seats.map((s, i) => [s.id, 10 + i]));

describe('the tie rule: out together = the best place the tie covers (R-LOBBY-TIE-UP-01)', () => {
  it('places a tie right below the seats still in', () => {
    expect(tiedKnockoutPlacement(6)).toBe(7); // 8 in, 2 out: both 7th (was 8th)
    expect(tiedKnockoutPlacement(5)).toBe(6); // 8 in, 3 out: all 6th (was 8th)
    expect(tiedKnockoutPlacement(3)).toBe(4); // 5 in, 2 out: both 4th, the top-4 bubble (was 5th)
    expect(tiedKnockoutPlacement(1)).toBe(2); // 3 in, 2 out: both 2nd (was 3rd)
  });

  it('solo lobby: two out from eight are both 7th, and the next one out is 6th', () => {
    const { lobby, outSeats } = table(8, 2);
    closeRunLobbyRound(lobby, outSeats, hp(lobby));
    expect(outSeats.map((s) => s.placement)).toEqual([7, 7]);
    expect(lobby.seats.some((s) => s.placement === 8)).toBe(false);
    const next = lobby.seats.find((s) => s.alive)!;
    next.alive = false; next.eliminatedRound = 6;
    closeRunLobbyRound(lobby, [next], hp(lobby));
    expect(next.placement).toBe(6);
  });

  it('solo lobby: three out from five on the bubble are all 3rd; two out from three are both 2nd', () => {
    const a = table(5, 3);
    closeRunLobbyRound(a.lobby, a.outSeats, hp(a.lobby));
    expect(a.outSeats.map((s) => s.placement)).toEqual([3, 3, 3]);
    const b = table(3, 2);
    closeRunLobbyRound(b.lobby, b.outSeats, hp(b.lobby));
    expect(b.outSeats.map((s) => s.placement)).toEqual([2, 2]);
    expect(b.lobby.seats.find((s) => s.alive)!.placement).toBe(1);
  });

  it('a lone knockout is unchanged: one out from eight is 8th', () => {
    const { lobby, outSeats } = table(8, 1);
    closeRunLobbyRound(lobby, outSeats, hp(lobby));
    expect(outSeats[0]!.placement).toBe(8);
  });

  it('a wipeout still leaves exactly one winner (the guard runs first): the rest share 2nd', () => {
    const { lobby, outSeats } = table(3, 3);
    closeRunLobbyRound(lobby, outSeats, hp(lobby));
    const placed = lobby.seats.slice(0, 3).map((s) => s.placement).sort();
    expect(placed).toEqual([1, 2, 2]);
  });
});
