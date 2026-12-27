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

  it('Rune of the Crowded Crypt (R-RUNE-OVERFLOW-FX-01): its gifts name the body and the rune, in the Shop and at End of Turn', () => {
    const board = FULL.map((id, i) => body(`b${i}`, id === 'u3_squatimus' ? 'soulsman' : id));
    const crypt = { board, ownedRunes: ['rune_crowded_crypt'], runeCrowdedCrypt: { attack: 1, health: 1, times: 2 } } as Partial<RunState>;
    const s = rite(run(crypt)), his = s.recruitBuffFx.filter((r) => r.overflow);
    expect(his).toHaveLength(21); // three bodies, the whole board each
    expect(his[0]).toMatchObject({ attack: 2, health: 2, overflow: { n: 1, cardId: 'cryptwolf', rune: 'rune_crowded_crypt', from: 'b0' } });
    expect([...new Set(his.map((r) => r.overflow!.n))]).toEqual([1, 2, 3]);
    const bare = rite(run({ board: structuredClone(board) }));
    s.board.forEach((c, i) => expect(c.attack - bare.board[i]!.attack).toBe(6)); // and it gives exactly what it gave
    const { batch } = reduceWithPresentation(run({ ...crypt, questRecurringEndOfTurn: ['triggerLeftmostEcho'] } as Partial<RunState>), { type: 'faceOmen' } as Action, true);
    expect(JSON.stringify(batch)).toContain('"uid":"rune:rune_crowded_crypt"');
    // Beside a Squatimus both answer the same bodies.
    const both = rite(run({ ...crypt, board: run().board }));
    for (const n of [1, 2, 3]) expect(new Set(both.recruitBuffFx.filter((r) => r.overflow?.n === n).map((r) => r.overflow!.rune ?? r.sourceUid))).toEqual(new Set(['rune_crowded_crypt', 'b3']));
  });

  it('Rune of Overflow (R-RUNE-OVERFLOW-SHOP-01) gives +4/+4 per Overflow in the Shop, each copy, beside Crowded Crypt too', () => {
    const board = FULL.map((id, i) => body(`b${i}`, id === 'u3_squatimus' ? 'soulsman' : id));
    const bare = rite(run({ board: structuredClone(board) }));
    const gain = (over: Partial<RunState>): number[] => { const s = rite(run({ board: structuredClone(board), ...over })); return s.board.map((c, i) => c.attack - bare.board[i]!.attack); };
    const all = (n: number): number[] => bare.board.map(() => n); // (the three Soulsmen combine, so four are left)
    expect(gain({ ownedRunes: ['rune_overflow'], questFlags: { runeOverflow: 4 } })).toEqual(all(12)); // three bodies
    expect(gain({ ownedRunes: ['rune_overflow', 'rune_overflow'], runeStacks: { rune_overflow: 2 }, questFlags: { runeOverflow: 8 } })).toEqual(all(24));
    const cc = { runeCrowdedCrypt: { attack: 1, health: 1, times: 2 } };
    expect(gain({ ...cc, ownedRunes: ['rune_crowded_crypt'], questFlags: { runeOverflow: 1 } }), 'Crowded Crypt alone keeps its own amount').toEqual(all(6));
    expect(gain({ ...cc, ownedRunes: ['rune_crowded_crypt', 'rune_overflow'], questFlags: { runeOverflow: 5 } })).toEqual(all(18));
    const s = rite(run({ board: structuredClone(board), ownedRunes: ['s6_rune_overflow'], questFlags: { runeOverflow: 4 } }));
    expect(s.runeProcs?.['s6_rune_overflow']).toBe(3);
    expect(s.recruitBuffFx.find((r) => r.overflow)!.overflow).toMatchObject({ n: 1, cardId: 'cryptwolf', rune: 's6_rune_overflow' });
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
