import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from './index';

/**
 * R-FX-SALE-GIVER-01 (owner 2026-12-29: "it seems like the buff itself effect is going off when selling a unit with
 * sailsey with other dwarves on the board"). The Shop shows a raised minion with no record as one that buffed ITSELF, so
 * a sale watcher that raises OTHERS must record each of them, with itself as the giver.
 */
const card = (id: string, uid: string): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false } as BoardCard;
};
const sellBeside = (watchers: string[]): { before: RunState; after: RunState } => {
  const board = [...watchers.map((id, i) => card(id, `w${i}`)), card('dw_brewer', 'd1'), card('dw_recruiter', 'd2'), card('dw_youngthane', 'd3'), card('pack', 'sold')];
  const before = { ...createRun(11, 'warden', 'ascent', undefined, 'set6'), phase: 'recruit', embers: 5, tier: 6, discover: undefined, discoverQueue: undefined, board, hand: [] } as RunState;
  return { before, after: reduce(before, { type: 'sell', uid: 'sold' }) };
};
/** Who rose, and who the records say was given something. */
const raised = ({ before, after }: ReturnType<typeof sellBeside>): string[] =>
  after.board.filter((c) => { const p = before.board.find((b) => b.uid === c.uid)!; return c.attack + c.health > p.attack + p.health; }).map((c) => c.uid);

describe('a sale watcher that buffs others is shown as the giver', () => {
  it('Sailsey: one record for each other Dwarf, from her, and none for herself', () => {
    const r = sellBeside(['s6_dw3_salezarsails']);
    expect(raised(r)).toEqual(['w0', 'd1', 'd2', 'd3']);
    expect(r.after.recruitBuffFx.map((e) => [e.sourceUid, e.targetUid, e.attack, e.health, e.kind])).toEqual([
      ['w0', 'd1', 1, 2, 'minion'], ['w0', 'd2', 1, 2, 'minion'], ['w0', 'd3', 1, 2, 'minion'],
    ]);
    expect(r.after.recruitFxSeq).toBe(r.before.recruitFxSeq + 1);
  });

  it('Hank Pepe: the three Dwarves he picks', () => {
    const r = sellBeside(['dw3_hankpepe']);
    expect(r.after.recruitBuffFx.map((e) => [e.sourceUid, e.targetUid]).sort()).toEqual([['w0', 'd1'], ['w0', 'd2'], ['w0', 'd3']]);
  });

  it('one that only grows itself still has no giver', () => {
    const r = sellBeside(['s6_dw3_valyou']);
    expect(raised(r)).toEqual(['w0']);
    expect(r.after.recruitBuffFx).toEqual([]);
  });

  it('every minion that watches a sale: whoever it raises besides itself has a record', () => {
    const watchers = Object.values(CARD_INDEX).filter((c) => c.effects.some((e) => e.on === 'minionSold')).map((c) => c.id);
    expect(watchers.length).toBeGreaterThan(5);
    for (const id of watchers) {
      const r = sellBeside([id]);
      const given = new Set(r.after.recruitBuffFx.map((e) => e.targetUid));
      expect(raised(r).filter((uid) => uid !== 'w0' && !given.has(uid)), id).toEqual([]);
    }
  });
});
