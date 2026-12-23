import { describe, expect, it } from 'vitest';
import { CARD_INDEX, activeSet, poolFor, type SetId } from '@game/content';
import type { BoardSnapshot } from '../snapshot';
import { makeRng } from '@game/core';
import { registerOpponents, pickOpponent } from '../opponents';
import { playableHeroes } from '../heroes';
import { DEFAULT_PRACTICE_CONFIG, type PracticeConfig, type RunState } from '../state';
import { reduce } from '../reducer';
import { poolOf } from '../cardPool';
import { pendingAimAnswer } from '../aimAnswer';
import { ancientsSetSupported } from '../ancientsRelease';
import { isPracticeDevSetRun, practiceSetOf, practiceSetOptions } from '../practiceTribes';
import { createLobbyRun, createRunLobby, driverFor, resetLobbyDrivers } from './runLobby';
import { pinLiveSet } from '../testPin';

pinLiveSet('set5'); // written for Season 0's Cascades and its cards

/**
 * A CASCADES LOBBY (Set 5, owner 2026-11-29). Cascades has no recorded player runs and no baked opponent pool, so its
 * table fills from generated seats that play Cascades' own pool. Since 2026-12-12 (R-LOBBY-FALLBACK-01) it also seats
 * The Outskirts' BRONZE games (`snapshotFallback.test.ts`); the Set 2 recording here carries no strength, so it is
 * outside the Bronze band and is still never seated.
 *
 * Registers into the module-global opponent pool, so it lives in its own file.
 */
const CASCADES: SetId = 'set5';
const HERO = 'warden';
const SEED = 4242;
const cfg = (): PracticeConfig => ({ ...DEFAULT_PRACTICE_CONFIG, health: 'normal', setId: CASCADES });
/** A card id belongs to Cascades when Cascades draws it, or it is a token / gift (resolved globally, never drawn). */
const inCascades = (id: string): boolean => poolFor(CASCADES).all.some((c) => c.id === id) || !!CARD_INDEX[id]?.token;
/** A Set 2 minion that Cascades does NOT have (one of the fifteen leavers). */
const SET2_ONLY = 'b2_beardsley';

/** A recorded Set 2 run (ten waves, enough to hold a seat) on a hero the player is not, holding a card Cascades lacks. */
const set2Recording = (): BoardSnapshot[] => {
  const hero = playableHeroes().find((h) => h.id !== HERO)!.id;
  return Array.from({ length: 10 }, (_, i) => ({
    v: 1, wave: i + 1, heroId: hero, resolve: 30, tier: Math.min(6, 1 + Math.floor(i / 3)), triples: 0, tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], threat: 'glass', power: 10, seed: 777,
    origin: 'self', author: 'Recorded', setId: 'set2', minions: [{ cardId: SET2_ONLY, attack: 1, health: 1, keywords: [], golden: false }],
  } as unknown as BoardSnapshot));
};

/** One greedy Shop turn and its fight: answer every modal, buy and play what it can, end the turn, resolve. */
function playTurn(s: RunState): RunState {
  const modals = (x: RunState): RunState => {
    for (let g = 0; g < 60; g++) {
      const next: RunState = x.discover ? reduce(x, { type: 'discover', index: 0 })
        : x.questOffer ? reduce(x, { type: 'buyQuest', index: 0 })
        : x.chooseOne ? reduce(x, { type: 'chooseOne', index: 0 })
        : x.pendingTarget ? reduce(x, pendingAimAnswer(x)!)
        : x.runeforgeOffer ? reduce(x, { type: 'skipRuneforge' })
        : x;
      if (next === x) return x;
      x = next;
    }
    return x;
  };
  s = modals(s);
  for (let g = 0; g < 12; g++) {
    const offer = s.shop.find((o) => !CARD_INDEX[o.cardId]?.spell);
    const bought = offer && s.board.length + s.hand.length < 7 ? modals(reduce(s, { type: 'buy', uid: offer.uid })) : s;
    const inHand = bought.hand.find((c) => !CARD_INDEX[c.cardId]?.spell);
    const played = inHand && bought.board.length < 7 ? modals(reduce(bought, { type: 'play', uid: inHand.uid, toIndex: bought.board.length })) : bought;
    if (played === s) break;
    s = played;
  }
  s = reduce(s, { type: 'faceOmen' });
  for (let g = 0; g < 60 && s.phase !== 'recruit' && s.phase !== 'gameover' && s.phase !== 'victory'; g++) {
    const next = s.phase === 'combat' ? reduce(s, { type: 'resolveCombat' }) : modals(s);
    if (next === s) break;
    s = next;
  }
  return modals(s);
}

describe('a Cascades lobby', { timeout: 180_000 }, () => {
  it('Practice offers Cascades by name, and while it is the live location it says so', () => {
    expect(practiceSetOptions().find((o) => o.id === CASCADES)).toEqual({ id: CASCADES, name: 'Cascades', live: true });
    expect(practiceSetOptions().filter((o) => o.live).map((o) => o.id)).toEqual([CASCADES]);
    expect(practiceSetOf({ setId: CASCADES })).toBe(CASCADES);
    expect(activeSet().id).toBe(CASCADES);
  });

  it('day one: a Ranked game is a Cascades game with all eight seats filled, with no recorded game anywhere', () => {
    for (const seed of [1, 2, 3]) {
      const run = createLobbyRun(SEED + seed, HERO);
      const lobby = run.lobby!;
      try {
        expect(run.mode).toBe('lobby');
        expect(run.setId).toBe(CASCADES);
        expect(lobby.setId).toBe(CASCADES);
        expect(lobby.seats).toHaveLength(8);
        const rivals = lobby.seats.filter((s) => s.kind !== 'player');
        expect(rivals).toHaveLength(7);
        for (const seat of rivals) {
          const d = driverFor(seat, lobby.setId);
          const prep = d?.prepare(3) ?? d?.finalBoard?.() ?? null;
          expect(prep, seat.id).not.toBeNull();
          for (const m of prep!.snapshot?.minions ?? []) expect(inCascades(m.cardId), `${seat.id}: ${m.cardId}`).toBe(true);
        }
      } finally { resetLobbyDrivers(lobby.seats); }
    }
  });

  it('fills all seven rival seats with generated seats that play Cascades, even with Set 2 recordings in the pool', () => {
    registerOpponents(set2Recording());
    const run = createLobbyRun(SEED, HERO, {}, 'practice', cfg());
    const lobby = run.lobby!;
    try {
      expect(run.setId).toBe(CASCADES);
      expect(poolOf(run).setId).toBe(CASCADES);
      // Cascades is the live set, so this is an ordinary Practice game. A Practice game on a set that is NOT live is the
      // dev-only kind that writes nothing (no Practice row, no XP): The Outskirts now.
      expect(isPracticeDevSetRun(run)).toBe(false);
      const outskirts = createLobbyRun(SEED, HERO, {}, 'practice', { ...cfg(), setId: 'set2' });
      try { expect([outskirts.setId, isPracticeDevSetRun(outskirts)]).toEqual(['set2', true]); } finally { resetLobbyDrivers(outskirts.lobby!.seats); }
      const rivals = lobby.seats.filter((s) => s.kind !== 'player');
      expect(rivals).toHaveLength(7);
      // Generated seats. None is stamped with a set: an unstamped seat plays the live set, which is Cascades (the stamp is
      // for a table on a set that is not live, as on the Outskirts table above).
      expect(rivals.every((s) => s.kind === 'hybrid' && s.setId === undefined)).toBe(true);
      expect(outskirts.lobby!.seats.filter((s) => s.kind !== 'player').every((s) => s.setId === 'set2')).toBe(true);
      expect(lobby.seats.some((s) => s.kind === 'snapshot'), 'no recorded run is seated').toBe(false);
      // Every rival fields a board, and every body on it is a Cascades card.
      for (const seat of rivals) {
        const d = driverFor(seat, lobby.setId);
        const prep = d?.prepare(3) ?? d?.finalBoard?.() ?? null;
        expect(prep, seat.id).not.toBeNull();
        const ids = (prep!.snapshot?.minions ?? []).map((m) => m.cardId);
        expect(ids.length, `${seat.id} fields minions`).toBeGreaterThan(0);
        for (const id of ids) expect(inCascades(id), `${seat.id}: ${id}`).toBe(true);
        expect(ids, `${seat.id} holds no Set 2 only card`).not.toContain(SET2_ONLY);
      }
    } finally { resetLobbyDrivers(lobby.seats); }
  });

  it('a table seated for Cascades outside Practice (the Scene Builder path) seats no Set 2 recording either', () => {
    registerOpponents(set2Recording());
    const lobby = createRunLobby(SEED, HERO, {}, CASCADES);
    try {
      expect(lobby.seats).toHaveLength(8);
      expect(lobby.seats.some((s) => s.kind === 'snapshot'), 'recorded runs belong to their own set').toBe(false);
      // The same pool does seat a Set 2 table: the recording is real, it is only the set that keeps it out.
      const set2 = createRunLobby(SEED, HERO, {}, 'set2');
      try { expect(set2.seats.some((s) => s.kind === 'snapshot')).toBe(true); } finally { resetLobbyDrivers(set2.seats); }
    } finally { resetLobbyDrivers(lobby.seats); }
  });

  it('the opponent picker never hands a Cascades run a Set 2 board', () => {
    const pool = set2Recording();
    for (let wave = 1; wave <= 6; wave++) {
      expect(pickOpponent(wave, 10, makeRng(1234 + wave), pool, new Set(), 0, 'set2')?.setId, `wave ${wave}: Set 2 gets it`).toBe('set2');
      expect(pickOpponent(wave, 10, makeRng(1234 + wave), pool, new Set(), 0, CASCADES), `wave ${wave}: Cascades does not`).toBeNull();
    }
  });

  it('plays: six turns of a Cascades Practice game run on Cascades cards only, with Set 2\'s set-gated rules', () => {
    let s: RunState = createLobbyRun(SEED, HERO, {}, 'practice', cfg());
    const seats = s.lobby!.seats;
    try {
      expect(ancientsSetSupported(s.setId), 'Ancients follow Set 2 (SetDef.rulesLike)').toBe(true);
      const seen = new Set<string>();
      for (let turn = 1; turn <= 6 && s.phase === 'recruit'; turn++) {
        for (const o of s.shop) seen.add(o.cardId);
        const before = s.wave;
        s = playTurn(s);
        expect(s.wave, `turn ${turn} advanced the game`).toBeGreaterThan(before);
        for (const c of [...s.board, ...s.hand]) expect(inCascades(c.cardId) || !!CARD_INDEX[c.cardId]?.gift || !!CARD_INDEX[c.cardId]?.ruby, c.cardId).toBe(true);
      }
      expect(s.wave).toBeGreaterThanOrEqual(6);
      for (const id of seen) expect(inCascades(id), `the Shop offered ${id}`).toBe(true);
      expect(s.setId).toBe(CASCADES);
    } finally { resetLobbyDrivers(seats); }
  });
});
