import { describe, expect, it } from 'vitest';
import type { SetId } from '@game/content';
import type { BoardSnapshot } from '../snapshot';
import { registerOpponents } from '../opponents';
import { playableHeroes } from '../heroes';
import { createRunLobby, resetLobbyDrivers } from './runLobby';
import { heldPlayerRuns, runKeyOf } from './snapshotSeats';
import { STRENGTH_BANDS, bandDistanceOf, type StrengthBand } from './strengthBands';

/**
 * SNAPSHOT FALLBACK, the set's OWN games (owner 2026-12-14, R-LOBBY-FALLBACK-01): "it should then start filtering the
 * snapshots the same way outskirts does with rank/strength etc but use \"closest snapshot\" if it cannot perfectly fit".
 * A Cascades table seats Cascades games of the player's rank first, then its other Cascades games nearest that rank
 * first, and only then The Outskirts' Bronze games.
 *
 * Registers into the module-global opponent pool, so it lives in its own file; the tests run in order on one pool.
 */
const CASCADES: SetId = 'set5';
const OUTSKIRTS: SetId = 'set2';
const PLAYER_HERO = 'warden';
const SEED = 4242;
const rivals = playableHeroes().filter((h) => h.id !== PLAYER_HERO).map((h) => h.id);

const recording = (setId: SetId, heroId: string, seed: number, author: string, scores?: { mid: number; final: number }): BoardSnapshot[] =>
  Array.from({ length: 10 }, (_, i) => ({
    v: 1, wave: i + 1, heroId, resolve: 30, tier: Math.min(6, 1 + Math.floor(i / 3)), triples: 0, tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], threat: 'glass', power: 10, seed,
    origin: 'self', author, ownerId: author, setId, minions: [{ cardId: 'venom', attack: 1, health: 1, keywords: [], golden: false }],
    ...(scores ? { runStrength: scores.final, runStrengthMid: scores.mid, runStrengthFinal: scores.final } : {}),
  } as unknown as BoardSnapshot));

// Cascades: two Bronze games, then games 5, 20 and 45 points over the Bronze caps (40 / 40), then an unscored one.
const own = {
  b0: recording(CASCADES, rivals[0]!, 500, 'B0', { mid: 20, final: 30 }),
  b1: recording(CASCADES, rivals[1]!, 501, 'B1', { mid: 25, final: 40 }),
  m45: recording(CASCADES, rivals[2]!, 502, 'M45', { mid: 30, final: 45 }),
  m60: recording(CASCADES, rivals[3]!, 503, 'M60', { mid: 50, final: 60 }),
  s85: recording(CASCADES, rivals[4]!, 504, 'S85', { mid: 70, final: 85 }),
  un: recording(CASCADES, rivals[5]!, 505, 'Unscored'),
};
const fill = [6, 7, 8].map((h, i) => recording(OUTSKIRTS, rivals[h]!, 600 + i, `Fill${i}`, { mid: 20, final: 30 }));
const fillStrong = recording(OUTSKIRTS, rivals[9]!, 610, 'FillStrong', { mid: 70, final: 85 });
const key = (r: BoardSnapshot[]): string => runKeyOf(r[0]!);
const seatedKeys = (band: StrengthBand | null, snapshotSeats: number): string[] => {
  const lobby = createRunLobby(SEED, PLAYER_HERO, { snapshotSeats }, CASCADES, band ? { strengthBand: band } : {});
  try { return lobby.seats.filter((s) => s.kind === 'snapshot').map((s) => s.runKey!); } finally { resetLobbyDrivers(lobby.seats); }
};
const setOf = (runKey: string): string | undefined => heldPlayerRuns(undefined, undefined, CASCADES).find((r) => r.key === runKey)?.snaps[0]?.setId;

describe('snapshot fallback: a Cascades table picks its own games by rank, then by closest', { timeout: 120_000 }, () => {
  it('measures how far a game is outside a band', () => {
    const bronze = STRENGTH_BANDS.Bronze;
    expect(bandDistanceOf({ strength: 30, mid: 20, final: 30 }, bronze)).toBe(0);
    expect(bandDistanceOf({ strength: 40, mid: 25, final: 40 }, bronze), 'exactly the cap is inside').toBe(0);
    expect(bandDistanceOf({ strength: 45, mid: 30, final: 45 }, bronze)).toBe(5);
    expect(bandDistanceOf({ strength: 60, mid: 65, final: 60 }, bronze), 'the larger miss counts').toBe(25);
    expect(bandDistanceOf({}, bronze), 'an unscored game is the farthest').toBe(Number.POSITIVE_INFINITY);
    expect(bandDistanceOf({ strength: 99, mid: 99, final: 99 }, null), 'no band: everything is inside').toBe(0);
  });

  it('a Bronze player gets the Bronze Cascades games first, then the next closest, one seat at a time', () => {
    expect(rivals.length).toBeGreaterThanOrEqual(13);
    for (const r of [...Object.values(own), ...fill, fillStrong]) registerOpponents(r);
    const bronze = STRENGTH_BANDS.Bronze;
    expect(seatedKeys(bronze, 2).sort()).toEqual([key(own.b0), key(own.b1)].sort());
    const order = [own.m45, own.m60, own.s85, own.un].map(key);
    for (let n = 3; n <= 6; n++) {
      const seated = seatedKeys(bronze, n);
      expect(seated.slice(0, 2).sort(), `${n} seats: the Bronze games still sit first`).toEqual([key(own.b0), key(own.b1)].sort());
      expect(seated.slice(2), `${n} seats: then the closest games, nearest first`).toEqual(order.slice(0, n - 2));
    }
  });

  it('The Outskirts fills only what the Cascades games leave, and only with Bronze games', () => {
    const seated = seatedKeys(STRENGTH_BANDS.Bronze, 7);
    expect(seated.slice(0, 6).map(setOf)).toEqual(Array(6).fill(CASCADES));
    expect(setOf(seated[6]!)).toBe(OUTSKIRTS);
    expect(fill.map(key)).toContain(seated[6]);
    // A Gold player's fill is Bronze too: the fill rank is the set's, not the player's.
    expect(seatedKeys(STRENGTH_BANDS.Gold, 7)).not.toContain(key(fillStrong));
  });

  it('a higher rank moves which Cascades games count as its own', () => {
    // Gold caps both scores at 70: four games are inside, the 85 is the closest outside.
    const gold = STRENGTH_BANDS.Gold;
    expect(seatedKeys(gold, 4).sort()).toEqual([own.b0, own.b1, own.m45, own.m60].map(key).sort());
    expect(seatedKeys(gold, 5)[4]).toBe(key(own.s85));
    expect(seatedKeys(gold, 6)[5]).toBe(key(own.un));
    // No band (Ascendant, no rank): every Cascades game, in one walk.
    expect(seatedKeys(null, 6).map(setOf)).toEqual(Array(6).fill(CASCADES));
  });

  it('records the band the table asked for', () => {
    const lobby = createRunLobby(SEED, PLAYER_HERO, {}, CASCADES, { strengthBand: STRENGTH_BANDS.Bronze });
    try { expect(lobby.poolAtStart?.band?.requested).toEqual(STRENGTH_BANDS.Bronze); } finally { resetLobbyDrivers(lobby.seats); }
  });

  it('with enough Bronze Cascades games, a Bronze table seats nothing else: no stronger game, no Outskirts game', () => {
    const more = [6, 7, 8, 9, 10, 11, 12].map((h, i) => recording(CASCADES, rivals[h]!, 700 + i, `More${i}`, { mid: 10 + i, final: 20 + i }));
    for (const r of more) registerOpponents(r);
    const inBand = [own.b0, own.b1, ...more].map(key);
    const seated = seatedKeys(STRENGTH_BANDS.Bronze, 7);
    expect(seated).toHaveLength(7);
    for (const k of seated) expect(inBand).toContain(k);
    // The same draw from the same seed.
    expect(seatedKeys(STRENGTH_BANDS.Bronze, 7)).toEqual(seated);
  });
});
