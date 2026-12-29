/**
 * B1 — the eight-seat self-play lobby: every seat live, real pairing, one fight per pair per round, real
 * settlement carried into the next recruit phase, placement by elimination, deterministic by seed.
 * The full lobbies are in `selfPlayLobby.<case>.test.ts`, one file each, so they run side by side.
 */
import { describe, expect, it } from 'vitest';
import { GREEDY_PILOT } from './pilots';
import { rotateHeroes, runSelfPlayLobby } from './selfPlayLobby';
import { greedy, identity, manifest } from './selfPlayLobbyTestKit';
import { NOOP_RECORDER, type SeatPilot } from './types';

describe('B1 — the eight-seat self-play lobby', () => {
  it('rotates the manifest heroes across seats per seed, unique per lobby, tribe-gated heroes only where eligible', () => {
    const a = rotateHeroes(manifest('set2'), 1, 8);
    const b = rotateHeroes(manifest('set2'), 2, 8);
    expect(a.failure).toBeUndefined();
    expect(new Set(a.heroIds).size).toBe(8);
    expect(a.heroIds).not.toEqual(b.heroIds);
    const pinned = rotateHeroes(manifest('set2', { heroes: ['warden', 'myra', 'soren', 'rohan', 'nadja', 'cassen', 'drakko', 'robin'] }), 4, 8);
    expect(pinned.failure).toBeUndefined();
    expect([...pinned.heroIds].sort()).toEqual(['cassen', 'drakko', 'myra', 'nadja', 'robin', 'rohan', 'soren', 'warden']);
    // Too few heroes to fill eight unique seats is a manifest error, reported — never padded.
    const short = rotateHeroes(manifest('set2', { heroes: ['warden', 'myra'] }), 1, 8);
    expect(short.failure).toMatch(/no eligible hero for seat 2/);
  });

  it('MATRIX: `pinnedHero` sits in seat 0, the rotated seats are a per-(seed, hero) shuffle of the roster, and a pinned lobby id names the hero', () => {
    const p1 = rotateHeroes(manifest('set2', { pinnedHero: 'warden' }), 1, 8);
    expect(p1.failure).toBeUndefined();
    expect(p1.heroIds[0]).toBe('warden');
    expect(new Set(p1.heroIds).size).toBe(8);
    expect(rotateHeroes(manifest('set2', { pinnedHero: 'warden' }), 1, 8).heroIds).toEqual(p1.heroIds); // deterministic
    expect(rotateHeroes(manifest('set2', { pinnedHero: 'drakko' }), 1, 8).heroIds.slice(1)).not.toEqual(p1.heroIds.slice(1)); // keyed by hero too
    // Five paired seeds × two pinned heroes seat far more than the dozen heroes a plain `seed + i` walk would.
    const seen = new Set<string>();
    for (const h of ['warden', 'drakko']) for (let seed = 1; seed <= 5; seed++) for (const id of rotateHeroes(manifest('set2', { pinnedHero: h }), seed, 8).heroIds.slice(1)) seen.add(id);
    expect(seen.size).toBeGreaterThan(24); // re-pinned 2026-10-02 (Rayse un-archived reshuffles the walk: 30 seen)
    expect(() => rotateHeroes(manifest('set2', { pinnedHero: 'nobody' }), 1, 8)).toThrow(/unknown hero/);
    const rec = runSelfPlayLobby(manifest('set2', { pinnedHero: 'warden', maxRounds: 1 }), 1, greedy, NOOP_RECORDER, identity);
    expect(rec.lobbyId).toBe('selfPlayLobby:set2:greedy:warden:1');
    expect(rec.seats[0].heroId).toBe('warden');
  });

  it('a seat failure censors the LOBBY: every run terminates `failed`, nothing is recorded as a loss', () => {
    // Seat 3 goes silent on round 2 with a Discover-like modal it will not answer: it proposes an illegal move forever.
    const stuck: SeatPilot = { id: 'stuck', decide: (run, ctx) => (ctx.round >= 2 ? { type: 'upgrade' } : GREEDY_PILOT.decide(run, ctx)) };
    const rec = runSelfPlayLobby(manifest('set2', { maxActionsPerTurn: 20 }), 9, (i) => (i === 3 ? stuck : greedy()), NOOP_RECORDER, identity);
    expect(rec.failure).toMatch(/seat s3 round 2/);
    expect(rec.seats).toHaveLength(8);
    expect(rec.seats.every((s) => s.termination === 'failed' && s.failure === rec.failure && s.placement === undefined)).toBe(true);
    expect(rec.roundsPlayed).toBe(1);
  });

  it('the manifest round cap terminates a lobby as `capped` for the seats still standing', () => {
    const rec = runSelfPlayLobby(manifest('set2', { maxRounds: 2 }), 1, greedy, NOOP_RECORDER, identity);
    expect(rec.failure).toBeUndefined();
    expect(rec.roundsPlayed).toBe(2);
    const standing = rec.seats.filter((s) => s.eliminatedRound === undefined);
    expect(standing.length).toBeGreaterThan(1);
    expect(standing.every((s) => s.termination === 'capped' && s.placement === 1)).toBe(true);
  });
});
