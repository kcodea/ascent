/**
 * SWAP EQUIPS (owner ruling 2026-11-30, R-EQUIP-SWAP-01): "swapping in an equip minion should equip the equipment".
 *
 * Darah's Swap ("Swap a friendly minion with a random minion in the Shop.") and the Displacement spell share one
 * mechanic (`swapWithTavern`). A swapped-in Equip minion grants its Equipment at once, exactly as playing it would:
 * the same grant, the same Gilded precedence, the same `equip` cue. Its Shout still does not fire (a placement, not a
 * play). Swapping it back OUT behaves like a sale: the Equipment stays for the rest of the turn, and the
 * Start-of-Turn rebuild drops it when no source is left.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState, type ShopCard } from './index';
import { equipmentState } from './equipment';

const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const offer = (uid: string, cardId: string, over: Partial<ShopCard> = {}): ShopCard => ({ uid, cardId, ...over } as ShopCard);
const darah = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, 'darah'), phase: 'recruit', embers: 20, hand: [], wave: 3, ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const swap = (s: RunState, uid: string): RunState => act(s, { type: 'heroPower', uid });
const held = (s: RunState) => equipmentState(s).available.map((g) => [g.equipmentId, g.version]);
const equipCues = (s: RunState) => (s.equipFx ?? []).filter((c) => c.kind === 'equip');
const nextTurn = (s: RunState): RunState => {
  const next = act(act(act(s, { type: 'faceOmen' }), { type: 'settleCombat' }), { type: 'resolveCombat' });
  expect(next.phase).toBe('recruit');
  return next;
};

describe('Swap equips (R-EQUIP-SWAP-01)', () => {
  it("Darah's Swap bringing in Alchemist Frank grants Bloodpot at once, selected, with the equip cue on the new body", () => {
    let s = darah({ board: [body('a', 'sandbag')], shop: [offer('o', 'e3_frank')] });
    expect(held(s)).toEqual([]);
    s = swap(s, 'a');
    const frank = s.board.find((c) => c.cardId === 'e3_frank')!;
    expect(frank, 'Frank is on the board').toBeTruthy();
    expect(held(s)).toEqual([['bloodpot', 'plain']]);
    expect(equipmentState(s).selectedEquipmentId).toBe('bloodpot');
    expect(equipmentState(s).available[0]!.sourceUids).toEqual([frank.uid]);
    expect(equipCues(s).map((c) => [c.uid, c.equipmentId])).toEqual([[frank.uid, 'bloodpot']]);
  });

  it('the Equipment works this turn: Bloodpot gives +3/+3', () => {
    let s = darah({ board: [body('a', 'sandbag'), body('t', 'sandbag')], shop: [offer('o', 'e3_frank')] });
    s = swap(s, 'a');
    const t = s.board.find((c) => c.uid === 't')!;
    const [a, h] = [t.attack, t.health];
    s = act(s, { type: 'activateEquipment', targetUid: 't' });
    const t2 = s.board.find((c) => c.uid === 't')!;
    expect([t2.attack, t2.health]).toEqual([a + 3, h + 3]);
  });

  it('a Gilded Frank offer swapped in grants the Gilded Bloodpot, and upgrades a held plain one (announced)', () => {
    let s = darah({ board: [body('a', 'sandbag')], shop: [offer('o', 'e3_frank', { golden: true })] });
    s = swap(s, 'a');
    expect(held(s)).toEqual([['bloodpot', 'gilded']]);

    let u = darah({ board: [body('a', 'sandbag')], hand: [body('f', 'e3_frank')], shop: [offer('o', 'e3_frank', { golden: true })] });
    u = act(u, { type: 'play', uid: 'f', toIndex: 1 });
    expect(held(u)).toEqual([['bloodpot', 'plain']]);
    u = swap(u, 'a');
    expect(held(u)).toEqual([['bloodpot', 'gilded']]);
    expect(equipCues(u).length, 'the upgrade is news').toBe(1);
  });

  it('no double grant: swapping in a second Frank while Bloodpot is held collapses into the entry, and plays the equip effect', () => {
    let s = darah({ board: [body('a', 'sandbag')], hand: [body('f', 'e3_frank')], shop: [offer('o', 'e3_frank')] });
    s = act(s, { type: 'play', uid: 'f', toIndex: 1 });
    expect(held(s)).toEqual([['bloodpot', 'plain']]);
    s = swap(s, 'a');
    expect(held(s)).toEqual([['bloodpot', 'plain']]);
    expect(equipmentState(s).available[0]!.sourceUids.length).toBe(2);
    expect(equipCues(s).map((c) => c.equipmentId), 'it added a charge (R-FX-EQUIP-COPY-01)').toEqual(['bloodpot']);
  });

  it('swapping Frank back OUT is like selling: the Equipment stays this turn, and is gone next turn', () => {
    let s = darah({ board: [body('a', 'sandbag')], shop: [offer('o', 'e3_frank')] });
    s = swap(s, 'a');
    expect(held(s)).toEqual([['bloodpot', 'plain']]);
    // Next turn Frank is still on the board, so it re-equips; now swap him out.
    s = nextTurn(s);
    expect(held(s)).toEqual([['bloodpot', 'plain']]);
    const frank = s.board.find((c) => c.cardId === 'e3_frank')!;
    s = { ...s, shop: [offer('p', 'sandbag')] } as RunState;
    s = swap(s, frank.uid);
    expect(s.board.some((c) => c.cardId === 'e3_frank')).toBe(false);
    expect(held(s), 'the grant outlives its source for the turn').toEqual([['bloodpot', 'plain']]);
    s = nextTurn(s);
    expect(held(s), 'no source, no Equipment').toEqual([]);
  });

  it('the Displacement spell (the same swap) equips too', () => {
    let s = darah({ board: [body('a', 'sandbag')], hand: [body('d', 'displacement')], shop: [offer('o', 'e3_frank')], embers: 20 });
    s = act(s, { type: 'play', uid: 'd', targetUid: 'a' });
    expect(s.board.some((c) => c.cardId === 'e3_frank')).toBe(true);
    expect(held(s)).toEqual([['bloodpot', 'plain']]);
  });
});
