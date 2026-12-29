/**
 * What the self-play lobby tests share: the manifest, the greedy pilot and the whole-lobby check. The full lobbies take minutes
 * each, so they sit in one file each (`selfPlayLobby.<case>.test.ts`) and vitest runs them side by side (R-CI-SPEED-01).
 */
import { expect } from 'vitest';
import { pilotFor } from './pilots';
import type { ExperimentIdentity, ExperimentManifest, LobbyRecord, SeatPilot } from './types';

export const identity: ExperimentIdentity = { schemaVersion: 1, engineRevision: 'test', dirtyDigest: '', contentDigest: '', poolDigest: '', effectDigest: '', manifestDigest: '' };
export const manifest = (setId: 'set2' | 'set3', extra: Partial<ExperimentManifest> = {}): ExperimentManifest => ({
  schemaVersion: 1, name: `b1 ${setId}`, mode: 'selfPlayLobby', setId,
  policy: { id: 'greedy', budget: { depth: 1, beam: 1, maxNodes: 1, positionCandidates: 1 } },
  seeds: { start: 1, count: 1 },
  ...extra,
});
export const greedy = (): SeatPilot => pilotFor('greedy');

/** Placements form a valid ranking under the SHIPPED rule (`closeRunLobbyRound`: seats knocked out in the same
 *  round share the BEST of the ranks they vacate — `remaining + 1`, tie-up since 2026-12-02 (R-LOBBY-TIE-UP-01) — so
 *  two seats falling from seven alive are both 6th, and nobody is 7th). */
function expectCompetitionRanking(rec: LobbyRecord): void {
  const placements = rec.seats.map((s) => s.placement!).sort((a, b) => a - b);
  expect(placements.every((p) => p >= 1 && p <= 8)).toBe(true);
  expect(placements[0]).toBe(1);
  // Walk the sorted list in tie groups: a group of n seats occupying sorted indices [i, i + n) vacated ranks
  // i+1 … i+n and carries the BEST of them, i + 1 (tie-up, R-LOBBY-TIE-UP-01). (No simultaneous knockouts = 1…8.)
  for (let i = 0; i < placements.length;) {
    const p = placements[i]!;
    let n = 0;
    while (i + n < placements.length && placements[i + n] === p) n++;
    // The survivors share 1st (a `maxRounds` cap can leave several); every knocked-out group carries its best rank.
    if (p !== 1) expect(p).toBe(i + 1);
    i += n;
  }
}

export function checkLobby(rec: LobbyRecord): void {
  expect(rec.failure).toBeUndefined();
  expect(rec.seats).toHaveLength(8);
  expect(rec.roundsPlayed).toBeGreaterThan(0);
  expect(new Set(rec.seats.map((s) => s.heroId)).size).toBe(8); // unique heroes per lobby
  // Every seat is placed, or the lobby reached its documented stalemate backstop (`maxRounds`, 60) and the seats still in
  // are 'capped' at 1st. Since the +10 hero Armor (2026-12-01) a greedy-pilot table can trade draws to the backstop
  // (set2 seed 2: three seats left from round 34 to 60), which is the backstop doing its job, not a broken lobby.
  expect(rec.seats.every((s) => s.termination === 'placed' || (s.termination === 'capped' && rec.roundsPlayed >= 60 && s.placement === 1))).toBe(true);
  expectCompetitionRanking(rec);
  // Exactly one seat is never eliminated (the winner) unless the cap hit; everyone else has an elimination round.
  const alive = rec.seats.filter((s) => s.eliminatedRound === undefined);
  expect(alive.length).toBeGreaterThanOrEqual(1);
  for (const s of alive) expect(s.placement).toBe(1);

  // Every round record's opponent is the seat it was PAIRED with: the opponent's own record for that round names
  // this seat back and mirrors the damage — one fight, two views.
  const byKey = new Map(rec.rounds.map((r) => [`${r.round}|${r.seatId}`, r]));
  const fights = new Set<string>();
  for (const r of rec.rounds) {
    if (r.result === 'bye') {
      // The ghost is a seat eliminated STRICTLY before this round.
      const ghost = rec.seats.find((s) => s.seatId === r.opponentSeatId);
      expect(ghost).toBeDefined();
      expect(ghost!.eliminatedRound!).toBeLessThan(r.round);
      expect(r.damageDealt).toBe(0);
      continue;
    }
    const other = byKey.get(`${r.round}|${r.opponentSeatId}`);
    expect(other, `round ${r.round} ${r.seatId} vs ${r.opponentSeatId}`).toBeDefined();
    expect(other!.opponentSeatId).toBe(r.seatId);
    expect(other!.damageTaken).toBe(r.damageDealt);
    expect(other!.damageDealt).toBe(r.damageTaken);
    expect(other!.result).toBe(r.result === 'win' ? 'loss' : r.result === 'loss' ? 'win' : 'tie');
    fights.add(`${r.round}|${[r.seatId, r.opponentSeatId].sort().join('~')}`);
  }
  // One fight per pair per round: no seat appears twice in a round.
  const seen = new Set<string>();
  for (const r of rec.rounds) {
    const k = `${r.round}|${r.seatId}`;
    expect(seen.has(k), `duplicate round record ${k}`).toBe(false);
    seen.add(k);
  }
  // Every accepted action names a seat that existed and a round that was played.
  for (const a of rec.actions) {
    expect(a.round).toBeLessThanOrEqual(rec.roundsPlayed);
    expect(rec.seats.some((s) => s.seatId === a.seatId)).toBe(true);
  }
  // Health never rises across a seat's rounds (combat damage only — no heals in this pilot's play).
  for (const s of rec.seats) {
    const mine = rec.rounds.filter((r) => r.seatId === s.seatId).sort((a, b) => a.round - b.round);
    for (let i = 1; i < mine.length; i++) {
      expect(mine[i]!.health + mine[i]!.armor).toBeLessThanOrEqual(mine[i - 1]!.health + mine[i - 1]!.armor);
    }
    // An eliminated seat's last record says so, on its elimination round.
    if (s.eliminatedRound !== undefined) {
      const last = mine[mine.length - 1]!;
      expect(last.round).toBe(s.eliminatedRound);
      expect(last.eliminated).toBe(true);
      expect(last.health + last.armor).toBeLessThanOrEqual(0);
    }
  }
}
