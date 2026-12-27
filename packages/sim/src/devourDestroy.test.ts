import { describe, expect, it } from 'vitest';
import { CARD_INDEX, poolFor } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from './index';
import { castSpell } from './recruit';

/** DEVOUR SOUL destroys its target (owner 2026-12-26, R-DEVOUR-DESTROY-01): a real Shop death. */
const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const run = (board: BoardCard[], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1), setId: 'set8', phase: 'recruit', embers: 20, tier: 6,
    pool: Object.fromEntries(poolFor('set8').buyable.map((c) => [c.id, 5])),
    board, hand: [body('d', 'devour')], ...over } as RunState);
const cast = (s: RunState, targetUid: string): RunState => reduce(reduce(s, { type: 'play', uid: 'd', targetUid }), { type: 'resolveShopDeath' });
const st = (s: RunState, uid: string): number[] | undefined => { const c = s.board.find((x) => x.uid === uid); return c && [c.attack, c.health]; };

describe('Devour Soul destroys (R-DEVOUR-DESTROY-01)', () => {
  it('Huntsman hears the death at the Shop rate, on top of the stats', () => {
    const s = cast(run([body('H', 'n2_huntsman'), body('v', 'sandbag', { attack: 6, health: 5 })]), 'v');
    expect(s.board.map((c) => c.uid)).toEqual(['H']);
    expect(st(s, 'H')).toEqual([12 + 6 + 12, 12 + 5 + 12]);
  });
  it('its Echo triggers', () => {
    const start = run([body('v', 'u3_adeptus'), body('f', 'sandbag')]);
    const before = start.spellBonus?.attack ?? 0;
    expect(cast(start, 'v').spellBonus?.attack ?? 0).toBe(before + 1);
  });
  it('Rise returns the printed body at 1 Health; Rebirth returns it whole; the friend keeps the stats either way', () => {
    const go = (kw: 'R' | 'RB') => cast(run([body('v', 'sandbag', { attack: 30, health: 30, keywords: [kw] }), body('f', 'alley', { attack: 1, health: 1 })]), 'v');
    const rise = go('R'), rebirth = go('RB');
    const back = (s: RunState) => s.board.filter((c) => c.cardId === 'sandbag').map((c) => [c.attack, c.health]);
    expect([st(rise, 'f'), back(rise)]).toEqual([[31, 31], [[CARD_INDEX.sandbag!.attack, 1]]]);
    expect([st(rebirth, 'f'), back(rebirth)]).toEqual([[31, 31], [[30, 30]]]);
  });
  it('a body its Echo summons never eats the stats, and a full board still pays', () => {
    const fill = ['gnash', 'knit', 'u3_adeptus', 'k_gemsage', 'dm_gasket', 'soulsman'].map((id) => body(id, id, { attack: 1, health: 1 })); // no triple
    const s = cast(run([body('v', 'alley', { attack: 50, health: 50 }), ...fill]), 'v');
    expect(s.board.filter((c) => c.attack === 51).map((c) => fill.some((f) => f.uid === c.uid))).toEqual([true]);
  });
  it('nothing "cast on this" answers from the dying minion: one death only', () => {
    for (const id of ['mirrorwing', 'n2_reflector', 'runefire', ...Object.values(CARD_INDEX).filter((c) => c.effects.some((e) => /^onSpellCastOnThis/.test(e.do))).map((c) => c.id)]) {
      if (!CARD_INDEX[id]) continue;
      const s = cast(run([body('l', 'sandbag'), body('v', id, { attack: 10, health: 10 }), body('r', 'sandbag')]), 'v');
      expect(s.board.map((c) => c.uid), id).toEqual(['l', 'r']);
      expect(s.board.reduce((n, c) => n + c.attack, 0), id).toBe(10 + 2 * CARD_INDEX.sandbag!.attack);
    }
  });
  it('alone on the board it still dies; cast by something else it dies at once', () => {
    expect(cast(run([body('v', 'sandbag')]), 'v').board).toEqual([]);
    const s = structuredClone(run([body('v', 'sandbag', { attack: 4, health: 4 }), body('f', 'alley', { attack: 1, health: 1 })]));
    castSpell(s, CARD_INDEX.devour!, s.board[0]);
    expect([s.board.map((c) => c.uid), st(s, 'f'), s.pendingDeath]).toEqual([['f'], [5, 5], undefined]);
  });
});
