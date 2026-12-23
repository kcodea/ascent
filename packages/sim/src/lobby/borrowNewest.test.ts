import { describe, expect, it } from 'vitest';
import { CARD_INDEX, SETS, borrowSourcesOf, poolFor, snapshotFallbackOf, type SetId } from '@game/content';
import type { BoardSnapshot } from '../snapshot';
import { registerOpponents } from '../opponents';
import { playableHeroes } from '../heroes';
import { createRunLobby, driverFor, lobbyStandIns, resetLobbyDrivers } from './runLobby';
import { borrowableRuns, cardsAbsentAt, heldPlayerRuns, playerRunsFrom, runKeyOf, runSetOf } from './snapshotSeats';
import { STRENGTH_BANDS } from './strengthBands';

/**
 * BORROW (owner 2026-12-22, R-SEASON-04): "Seat that location's own games first, then backfill with the newest games from
 * anywhere else. I'd only borrow boards whose tribes exist at that location." Later that day: at the Season 1
 * launch opponents are generated at first and no older set's games are borrowed, only the three places'. Registers into the module-global opponent
 * pool, so it lives in its own file.
 */
const PLACES: SetId[] = ['set7', 'set8', 'set9'];
const PLAYER_HERO = 'warden';
const rivals = playableHeroes(SETS.set8.tribes).filter((h) => h.id !== PLAYER_HERO && !h.tribes).map((h) => h.id);
const plain = (tribe: string): string => poolFor('set6').buyable.find((c) => c.tribe === tribe && !c.tribe2)!.id;
const CARD = { neutral: plain('neutral'), beast: plain('beast'), dwarf: plain('dwarf'), dragon: plain('dragon'), undead: plain('undead') };

/** A ten-round recorded game of `setId`, played on `day`; the last three boards add `late` cards. */
const recording = (setId: SetId, heroId: string, seed: number, day: string, late: string[] = [], extra: object = {}): BoardSnapshot[] =>
  Array.from({ length: 10 }, (_, i) => ({
    v: 1, wave: i + 1, heroId, resolve: 30, tier: Math.min(6, 1 + Math.floor(i / 3)), triples: 0, tribes: [], threat: 'glass', power: 10, seed,
    origin: 'self', author: `P${seed}`, ownerId: `P${seed}`, setId, capturedAt: day,
    minions: [CARD.neutral, CARD.dragon, ...(i >= 7 ? late : [])].map((cardId) => ({ cardId, attack: 1, health: 1, keywords: [], golden: false })), ...extra,
  } as unknown as BoardSnapshot));
const key = (r: BoardSnapshot[]): string => runKeyOf(r[0]!);
const seated = (seed: number, setId: SetId, opts = {}): { keys: string[]; hybrids: number } => {
  const lobby = createRunLobby(seed, PLAYER_HERO, {}, setId, opts);
  try {
    expect(lobby.seats).toHaveLength(8);
    expect(lobbyStandIns(lobby)).toEqual([]);
    for (const s of lobby.seats) if (s.kind === 'hybrid') {
      expect(s.setId).toBe(setId);
      for (const m of driverFor(s, setId)?.prepare(4)?.snapshot?.minions ?? []) expect(cardsAbsentAt(setId).has(m.cardId), m.cardId).toBe(false);
    }
    return { keys: lobby.seats.filter((s) => s.kind === 'snapshot').map((s) => s.runKey!), hybrids: lobby.seats.filter((s) => s.kind === 'hybrid').length };
  } finally { resetLobbyDrivers(lobby.seats); }
};

describe('a Season 1 place borrows the newest games that fit it (R-SEASON-04)', { timeout: 120_000 }, () => {
  it('only the three places borrow, and never beside a medal fallback', () => {
    for (const d of Object.values(SETS)) { expect(!!d.borrowsNewest, d.id).toBe(PLACES.includes(d.id)); if (d.borrowsNewest) expect(snapshotFallbackOf(d.id)).toBeNull(); }
  });

  it('with no recorded game anywhere it still fills: seven generated seats on its own tribes', () => {
    for (const p of PLACES) expect(seated(11, p)).toEqual({ keys: [], hybrids: 7 });
  });

  it('an older set lends nothing: with only Cascades and Outskirts games on hand every seat is generated', () => {
    for (const p of PLACES) expect(borrowSourcesOf(p)).toEqual(PLACES.filter((x) => x !== p));
    for (const s of ['set2', 'set5'] as SetId[]) { expect(borrowSourcesOf(s)).toEqual([]); for (let i = 0; i < 8; i++) registerOpponents(recording(s, rivals[i]!, (s === 'set2' ? 600 : 700) + i, '2026-12-22')); }
    for (const p of PLACES) expect(seated(11, p)).toEqual({ keys: [], hybrids: 7 });
  });

  const old = [0, 1, 2].map((i) => recording('set7', rivals[i]!, 100 + i, '2026-11-01'));
  const recent = [3, 4, 5, 6, 7].map((i) => recording('set7', rivals[i]!, 200 + i, '2026-12-20', [], i === 3 ? { runStrength: 70, runStrengthMid: 70, runStrengthFinal: 85 } : {}));
  const beasts = recording('set7', rivals[8]!, 300, '2026-12-22', [CARD.beast]);
  const dwarves = recording('set7', rivals[9]!, 301, '2026-12-22', [CARD.dwarf]);

  it('borrows the newest first, and refuses a game that fields a missing tribe even once, late on', () => {
    for (const r of [...old, ...recent, beasts, dwarves]) registerOpponents(r);
    const sunken = seated(12, 'set8').keys;
    expect(sunken).toContain(key(beasts));
    expect(sunken).not.toContain(key(dwarves));
    for (const r of recent) expect(sunken).toContain(key(r)); // newer than the old ones, so all five sit
    expect(sunken.filter((k) => old.map(key).includes(k))).toHaveLength(1); // the last seat
    const ember = seated(12, 'set9').keys;
    expect(ember).toContain(key(dwarves));
    expect(ember).not.toContain(key(beasts));
  });

  it("the player's medal does not filter a borrowed game", () => {
    expect(seated(13, 'set8', { strengthBand: STRENGTH_BANDS.Bronze }).keys).toContain(key(recent[0]!));
  });

  it('its own games sit first, whatever their strength or age; borrowing fades out by itself', () => {
    const own = [10, 11, 12].map((i) => recording('set8', rivals[i]!, 400 + i, '2026-10-01', [CARD.undead]));
    for (const r of own) registerOpponents(r);
    const t = seated(14, 'set8', { strengthBand: STRENGTH_BANDS.Gold });
    expect(t.keys.slice(0, 3).sort()).toEqual(own.map(key).sort());
    expect(t.keys).toHaveLength(7);
    for (const i of [13, 14, 15, 16]) registerOpponents(recording('set8', rivals[i]!, 400 + i, '2026-10-02'));
    const full = seated(15, 'set8').keys;
    const setOf = new Map(heldPlayerRuns(undefined, undefined, 'set8').map((r) => [r.key, runSetOf(r)]));
    expect(full.map((k) => setOf.get(k))).toEqual(Array(7).fill('set8'));
    // Another place borrows this one's games too, when they fit it: Undead are at The Emberforge, not at Cascades.
    const runs = playerRunsFrom();
    const fits = (p: SetId): boolean => borrowableRuns(runs, p).some((r) => r.key === key(own[0]!));
    expect([fits('set9'), fits('set7'), fits('set8')]).toEqual([true, false, false]);
  });

  it('The live Cascades and The Outskirts never seat a Season 1 game', () => {
    for (const p of ['set5', 'set2'] as SetId[]) for (const k of seated2(p)) expect(k.startsWith('P4'), k).toBe(false);
  });
  function seated2(p: SetId): string[] {
    const lobby = createRunLobby(16, PLAYER_HERO, {}, p);
    try { return lobby.seats.flatMap((s) => (s.runKey ? [s.runKey] : [])); } finally { resetLobbyDrivers(lobby.seats); }
  }

  it('the absent list is every card of a missing tribe, whatever set it is from, and no neutral', () => {
    for (const p of PLACES) for (const id of cardsAbsentAt(p)) expect(CARD_INDEX[id]!.tribe).not.toBe('neutral');
    expect(cardsAbsentAt('set8').has(CARD.dwarf)).toBe(true);
    expect(cardsAbsentAt('set9').has(CARD.beast)).toBe(true);
  });
});
