import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, reduceWithPresentation, type Action, type BoardCard, type RunState } from './index';

/** Which body had no room, told to the presentation outside a fight (R-SQUATIMUS-WRAITHS-01). Display only. */
const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const FULL = ['wolvesden', 'grim', 'steadfast', 'u3_squatimus', 'soulsman', 'soulsman', 'steadfast'];
const run = (over: Partial<RunState> = {}): RunState => ({ ...createRun(1), setId: 'set3', phase: 'recruit', embers: 20, tier: 6, board: FULL.map((id, i) => body(`b${i}`, id)), ...over }) as RunState;
const rite = (s: RunState): RunState => reduce({ ...s, hand: [body('rite', 'ossuaryrite')] } as RunState, { type: 'play', uid: 'rite', targetUid: 'b0' } as Action);

describe('an Overflow in the Shop names the body, the minion it came from and what the giver kept', () => {
  it('Ossuary Rite on a Wolves Den with a full board: three bodies, six gifts each, and nobody else claims his own gain', () => {
    const s = rite(run()), his = s.recruitBuffFx.filter((r) => r.sourceUid === 'b3');
    expect([...new Set(his.map((r) => r.overflow?.n))]).toEqual([1, 2, 3]);
    expect(his).toHaveLength(18);
    expect(his[0]!.overflow).toEqual({ n: 1, cardId: 'cryptwolf', own: { attack: 3, health: 4 }, from: 'b0' });
    expect(s.recruitBuffFx.filter((r) => r.targetUid === 'b3')).toEqual([]);
    // Every minion's records (and his own share) add up to what it really gained.
    for (const c of s.board) {
      const before = body('x', c.cardId), mine = his.filter((r) => r.targetUid === c.uid);
      const got = c.uid === 'b3' ? { a: 9, h: 12 } : { a: mine.reduce((n, r) => n + r.attack, 0), h: mine.reduce((n, r) => n + r.health, 0) };
      expect([c.attack - before.attack, c.health - before.health], c.cardId).toEqual([got.a, got.h]);
    }
  });

  it('gilded he gives twice as much, and another Overflow minion keeps the records it had', () => {
    const board = run().board.map((c) => (c.uid === 'b3' ? { ...c, golden: true } : c));
    expect(rite(run({ board })).recruitBuffFx.find((r) => r.sourceUid === 'b3')).toMatchObject({ attack: 6, health: 8 });
  });

  it('End of Turn: the beat that set the Echo off says who paid, for which body', () => {
    const { batch } = reduceWithPresentation(run({ questRecurringEndOfTurn: ['triggerLeftmostEcho'] } as Partial<RunState>), { type: 'faceOmen' } as Action, true);
    const said = JSON.stringify(batch).match(/"overflows":\[[^\]]*\]/g) ?? [];
    expect(said.length).toBeGreaterThanOrEqual(7); // the whole board, him included
    expect(said[0]).toContain('"cardId":"u3_squatimus"');
    expect(said[0]).toContain('"body":"cryptwolf"');
    expect(said[0]).toContain('"from":"b0"');
  });

  it('Bicycle Bob and Flowing Monk say whom they picked, never themselves', () => {
    for (const [id, n] of [['u3_bicyclebob', 3], ['monk', 6]] as const) {
      const board = run().board.map((c) => (c.uid === 'b3' ? body('b3', id) : c)), s = rite(run({ board })), his = s.recruitBuffFx.filter((r) => r.sourceUid === 'b3');
      expect([his.length, new Set(his.map((r) => r.overflow?.n)).size], id).toEqual([n, 3]);
      expect(his.some((r) => r.targetUid === 'b3' || r.overflow?.own), id).toBe(false);
    }
  });

  it('a card whose Overflow buffs only itself says so too, in the Shop and at End of Turn (a made-up card: no live one does)', () => {
    const real = CARD_INDEX.steadfast!;
    CARD_INDEX.steadfast = { ...real, effects: [{ on: 'summonOverflow', do: 'scBuffSelf', params: { attack: 2, health: 3 } }] } as unknown as typeof real;
    try {
      const board = FULL.map((id, i) => body(`b${i}`, id === 'u3_squatimus' ? 'soulsman' : id)).map((c, i) => (i === 6 ? body('b6', 'soulsman') : c));
      const s = rite(run({ board })), mine = s.recruitBuffFx.filter((r) => r.sourceUid === 'b2');
      expect(mine.map((r) => [r.targetUid, r.attack, r.health, r.overflow?.n])).toEqual([['b2', 2, 3, 1], ['b2', 2, 3, 2], ['b2', 2, 3, 3]]);
      expect(s.board[2]!.attack - board[2]!.attack).toBe(6);
      const { batch } = reduceWithPresentation(run({ board, questRecurringEndOfTurn: ['triggerLeftmostEcho'] } as Partial<RunState>), { type: 'faceOmen' } as Action, true);
      expect(JSON.stringify(batch)).toContain('"body":"cryptwolf","to":"b2"');
    } finally { CARD_INDEX.steadfast = real; }
  });
});
