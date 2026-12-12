import { describe, expect, it } from 'vitest';
import { SETS, snapshotFallbackOf, type SetId } from '@game/content';
import type { BoardSnapshot } from '../snapshot';
import { registerOpponents } from '../opponents';
import { playableHeroes } from '../heroes';
import { createRunLobby, driverFor, lobbyStandIns, resetLobbyDrivers } from './runLobby';
import { heldPlayerRuns, playerRunByKey, playerRunsFrom, runKeyOf } from './snapshotSeats';
import { lobbySeatRuns } from './savedSeats';
import { STRENGTH_BANDS } from './strengthBands';

/**
 * SNAPSHOT FALLBACK (owner 2026-12-12, R-LOBBY-FALLBACK-01): "use the outskirts snapshots from bronze and favor all
 * cascades snapshots > them so it quickly phases out". A Cascades table seats every recorded Cascades game first, then
 * The Outskirts' games inside the Bronze band, then generated seats. The Outskirts never gets a Cascades game.
 *
 * Registers into the module-global opponent pool, so it lives in its own file.
 */
const CASCADES: SetId = 'set5';
const OUTSKIRTS: SetId = 'set2';
const PLAYER_HERO = 'warden';
const SEED = 9191;
const rivals = playableHeroes().filter((h) => h.id !== PLAYER_HERO).map((h) => h.id);

/** A ten-round recorded game. `final` / `mid` are its round scores (the Bronze band caps both at 40); absent = unscored. */
const recording = (setId: SetId, heroId: string, seed: number, author: string, scores?: { mid: number; final: number }): BoardSnapshot[] =>
  Array.from({ length: 10 }, (_, i) => ({
    v: 1, wave: i + 1, heroId, resolve: 30, tier: Math.min(6, 1 + Math.floor(i / 3)), triples: 0, tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], threat: 'glass', power: 10, seed,
    origin: 'self', author, ownerId: author, setId, minions: [{ cardId: 'venom', attack: 1, health: 1, keywords: [], golden: false }],
    ...(scores ? { runStrength: scores.final, runStrengthMid: scores.mid, runStrengthFinal: scores.final } : {}),
  } as unknown as BoardSnapshot));

const BRONZE = { mid: 20, final: 30 };
const STRONG = { mid: 70, final: 85 };
const snapshotSeats = (lobby: ReturnType<typeof createRunLobby>) => lobby.seats.filter((s) => s.kind === 'snapshot');
const setOfSeat = (runKey: string): string | undefined =>
  heldPlayerRuns(undefined, undefined, CASCADES).find((r) => r.key === runKey)?.snaps[0]?.setId;

describe('snapshot fallback: a Cascades table fills with Bronze Outskirts games', { timeout: 120_000 }, () => {
  it('Cascades names The Outskirts at Bronze, and The Outskirts names nothing', () => {
    expect(snapshotFallbackOf(CASCADES)).toEqual({ setId: OUTSKIRTS, rank: 'Bronze' });
    expect(snapshotFallbackOf(OUTSKIRTS)).toBeNull();
    expect(SETS[CASCADES].snapshotFallback && STRENGTH_BANDS[SETS[CASCADES].snapshotFallback.rank]).toBeTruthy();
  });

  it('seats Bronze Outskirts games, and never a strong or unscored one', () => {
    const bronze = [0, 1, 2].map((i) => recording(OUTSKIRTS, rivals[i]!, 100 + i, `Bronze${i}`, BRONZE));
    const strong = recording(OUTSKIRTS, rivals[3]!, 200, 'Strong', STRONG);
    const unscored = recording(OUTSKIRTS, rivals[4]!, 201, 'Unscored');
    for (const r of [...bronze, strong, unscored]) registerOpponents(r);
    const lobby = createRunLobby(SEED, PLAYER_HERO, {}, CASCADES);
    try {
      expect(lobby.seats).toHaveLength(8);
      const keys = snapshotSeats(lobby).map((s) => s.runKey);
      expect(keys.sort()).toEqual(bronze.map((r) => runKeyOf(r[0]!)).sort());
      expect(lobby.seats.filter((s) => s.kind === 'hybrid'), 'generated seats fill the rest').toHaveLength(4);
      expect(lobby.unrated, 'a table with recorded games is a rated table').toBeUndefined();
      // A rank's band does not move the fill: a Gold player still gets Bronze Outskirts games.
      const gold = createRunLobby(SEED, PLAYER_HERO, {}, CASCADES, { strengthBand: STRENGTH_BANDS.Gold });
      try { expect(snapshotSeats(gold).map((s) => s.runKey).sort()).toEqual(keys.sort()); } finally { resetLobbyDrivers(gold.seats); }
    } finally { resetLobbyDrivers(lobby.seats); }
  });

  it('a seated Outskirts game resolves by key from a Cascades table: its driver, the saved seats, no stand-in', () => {
    const lobby = createRunLobby(SEED, PLAYER_HERO, {}, CASCADES);
    try {
      const seated = snapshotSeats(lobby);
      expect(seated.length).toBeGreaterThan(0);
      for (const seat of seated) {
        expect(playerRunByKey(seat.runKey!, undefined, CASCADES)?.snaps[0]?.setId).toBe(OUTSKIRTS);
        expect(driverFor(seat, lobby.setId)?.realPlayer, seat.id).toBeTruthy();
        expect(driverFor(seat, lobby.setId)?.prepare(1)?.snapshot?.minions.length, `${seat.id} fields its recorded board`).toBe(1);
      }
      expect(lobbyStandIns(lobby)).toEqual([]);
      expect(lobbySeatRuns(lobby)).toHaveLength(seated.length);
    } finally { resetLobbyDrivers(lobby.seats); }
  });

  it('every Cascades game is seated before any Outskirts game, whatever its strength', () => {
    // Seven Cascades games on seven heroes the Outskirts games do not use: unscored, strong and weak alike.
    const cascades = [5, 6, 7, 8, 9, 10, 11].map((h, i) => recording(CASCADES, rivals[h]!, 300 + i, `Casc${i}`, i === 0 ? STRONG : i === 1 ? BRONZE : undefined));
    for (const r of cascades) registerOpponents(r);
    const lobby = createRunLobby(SEED, PLAYER_HERO, {}, CASCADES, { strengthBand: STRENGTH_BANDS.Bronze, excludeRuns: new Set(cascades.map((r) => runKeyOf(r[0]!))) });
    try {
      const seated = snapshotSeats(lobby);
      // Two strong games at most share a table (R-LOBBY-17) and one player holds two seats; neither rule is touched here.
      expect(seated).toHaveLength(7);
      expect(seated.map((s) => setOfSeat(s.runKey!))).toEqual(Array(7).fill(CASCADES));
    } finally { resetLobbyDrivers(lobby.seats); }
    // Fewer Cascades games than seats: they sit first, Outskirts Bronze games take the rest.
    const some = createRunLobby(SEED, PLAYER_HERO, { snapshotSeats: 7 }, CASCADES, { excludeRuns: new Set() });
    try { expect(setOfSeat(snapshotSeats(some)[0]!.runKey!)).toBe(CASCADES); } finally { resetLobbyDrivers(some.seats); }
  });

  it('The Outskirts never seats a Cascades game', () => {
    const lobby = createRunLobby(SEED, PLAYER_HERO, {}, OUTSKIRTS);
    try {
      const seated = snapshotSeats(lobby);
      expect(seated.length).toBeGreaterThan(0);
      const cascadesKeys = new Set(playerRunsFrom(undefined, undefined, CASCADES).map((r) => r.key));
      for (const s of seated) expect(cascadesKeys.has(s.runKey!), s.runKey).toBe(false);
      expect(heldPlayerRuns(undefined, undefined, OUTSKIRTS).some((r) => r.snaps[0]?.setId === CASCADES)).toBe(false);
    } finally { resetLobbyDrivers(lobby.seats); }
  });
});
