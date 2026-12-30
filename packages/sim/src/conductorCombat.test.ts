/**
 * CONDUCTOR: "Shout: give adjacent minions +2/+2. Improves for every Conductor played this game." (owner balance
 * 2026-12-05, R-CONDUCTOR-PER-PLAYED-01; Gilded +4/+4). The improvement N is RUN-WIDE (`conductorBuff`) and grows by +2
 * for every Conductor PLAYED from hand, after that Conductor's own Shout has paid. A Shout RE-FIRE (Moira, Ryme,
 * Dawnclaw, a hero power, a combat re-fire) pays the current grant (2 + N) x golden and leaves N alone. This replaces
 * the 2026-10-24 rule ("it improves by +3/+3 each trigger of the shout").
 */
import { describe, expect, it } from 'vitest';
import { conductorText } from '../../ui/src/cardText';
import { snapshotBoard } from './snapshot';
import { opponentBoard } from './opponents';
import { replayBattlecry } from './recruit';
import { ANCIENT_IDS, createRun, enableAncients, reduce, type AncientId, type BoardCard, type BoardSnapshot, type RunState } from './index';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';

const card = (uid: string, cardId: string, extra: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...extra };
};
const bm = (cardId: string, uid: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId, attack, health, sourceUid: uid, keywords: [], ...extra } as BoardMinion);
const buffs = (events: readonly CombatEvent[]) =>
  events.filter((e) => e.type === 'buff').map((e) => e as unknown as { attack: number; health: number; target: string; source?: string });
const recruit = (over: Partial<RunState>): RunState => ({ ...createRun(1), phase: 'recruit', embers: 40, hand: [], shop: [], ...over } as RunState);
const ALLEY = CARD_INDEX['alley']!;

describe('Conductor: improves for every Conductor PLAYED, never on a re-trigger (owner 2026-12-05)', () => {
  it('play 1 grants +2/+2, play 2 grants +4/+4, a re-trigger pays +6/+6 but does not improve', () => {
    let s = recruit({
      board: [card('a', 'alley'), card('b', 'alley')],
      hand: [card('c1', 'n2_conductor'), card('c2', 'n2_conductor')],
    });
    s = reduce(s, { type: 'play', uid: 'c1', toIndex: 1 });
    expect(s.board.map((c) => [c.attack, c.health])).toEqual([[ALLEY.attack + 2, ALLEY.health + 2], [2, 4], [ALLEY.attack + 2, ALLEY.health + 2]]);
    expect(s.conductorBuff, 'one Conductor played: +2').toBe(2);
    expect(s.board[1]!.summonBonus ?? 0, 'nothing per-copy is written').toBe(0);
    // The SECOND copy (still in hand) already grants the improved value: +4/+4 to its one neighbour.
    s = reduce(s, { type: 'play', uid: 'c2', toIndex: 0 });
    expect([s.board[1]!.attack, s.board[1]!.health]).toEqual([ALLEY.attack + 2 + 4, ALLEY.health + 2 + 4]);
    expect(s.conductorBuff, 'two played: +4').toBe(4);
    // A RE-TRIGGER of the first copy (Moira / Ryme / Dawnclaw / hero power: `replayBattlecry`) pays +6/+6 and stops there.
    const c1 = s.board.find((c) => c.uid === 'c1')!;
    replayBattlecry(s, c1);
    expect(s.conductorBuff, 'a re-trigger is not a Conductor played').toBe(4);
    const right = s.board.find((c) => c.uid === 'b')!;
    expect([right.attack, right.health]).toEqual([ALLEY.attack + 2 + 6, ALLEY.health + 2 + 6]);
  });

  it('a Conductor still in the SHOP prints the improved grant', () => {
    let s = recruit({ board: [card('a', 'alley')], hand: [card('c', 'n2_conductor')] });
    s = reduce(s, { type: 'play', uid: 'c', toIndex: 1 });
    expect(conductorText('n2_conductor', false, s.conductorBuff ?? 0)).toContain('{{+4/+4}}');
  });

  it('Gilded doubles the whole grant; a Gilded Conductor played is one Conductor played (+2)', () => {
    let s = recruit({ board: [card('a', 'alley')], hand: [card('g', 'n2_conductor', { golden: true, attack: 4, health: 8 })], conductorBuff: 4 });
    s = reduce(s, { type: 'play', uid: 'g', toIndex: 1 });
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([ALLEY.attack + 12, ALLEY.health + 12]); // (2 + 4) x 2
    expect(s.conductorBuff).toBe(6);
  });

  it('Rune of Mastery multiplies the improvement', () => {
    let s = recruit({ board: [card('a', 'alley')], hand: [card('c', 'n2_conductor')], runeMastery: true });
    s = reduce(s, { type: 'play', uid: 'c', toIndex: 1 });
    expect(s.conductorBuff).toBe(4);
  });

  it('a legacy per-copy accrual (the 2026-09-23 design) still pays on top', () => {
    const s = recruit({ board: [card('a', 'alley'), card('c', 'n2_conductor', { summonBonus: 2 })], conductorBuff: 3 });
    replayBattlecry(s, s.board[1]!);
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([ALLEY.attack + 7, ALLEY.health + 7]); // 2 + N 3 + accrual 2
    expect(s.conductorBuff).toBe(3);
  });
});

describe('Conductor in combat: a re-fire pays the side grant and never improves it', () => {
  it("a Parting Cry re-fire pays (2 + the side's N) and carries no improvement back", () => {
    const r = simulate(
      [bm('dw_orin', 'L', 4, 99), bm('n2_conductor', 'C', 1, 1, { partingCry: true }), bm('dw_orin', 'R', 4, 99)],
      [bm('sandbag', 'B', 6, 30)],
      makeRng(5), CARD_INDEX,
      combatSide({ tier: 4, conductorBuff: 6 }), combatSide({ tier: 6 }),
    );
    expect(buffs(r.events).filter((b) => b.attack === 8 && b.health === 8).length, 'both live neighbours get +8/+8').toBe(2);
    expect(r.playerShoutCarry?.conductorBuff ?? 0, 'a combat trigger is not a Conductor played').toBe(0);
  });

  it("an ENEMY Conductor uses its own run's value", () => {
    const r = simulate(
      [bm('sandbag', 'B', 6, 30)],
      [bm('dw_orin', 'L', 4, 99), bm('n2_conductor', 'C', 1, 1, { partingCry: true }), bm('dw_orin', 'R', 4, 99)],
      makeRng(5), CARD_INDEX,
      combatSide({ tier: 6, conductorBuff: 30 }), combatSide({ tier: 4, conductorBuff: 3 }),
    );
    expect(buffs(r.events).filter((b) => b.attack === 5 && b.health === 5).length, "the foe's N = 3: +5/+5").toBe(2);
    expect(r.playerShoutCarry?.conductorBuff ?? 0).toBe(0);
  });

  it('a recorded board carries its run-wide value into the fight (snapshot)', () => {
    const s = recruit({ board: [card('c', 'n2_conductor')], conductorBuff: 9 });
    const snap = snapshotBoard(s);
    expect(snap.conductorBuff).toBe(9);
    expect(opponentBoard(snap)[0]!.cardId).toBe('n2_conductor');
  });
});

// End to end: Auctioneer x Time fires the EDGE Shouts at Start of Combat, then settle.
const tough = (uid: string, cardId: string): BoardCard => ({ ...card(uid, cardId), health: 400 });
const withTime = (over: Partial<RunState>): RunState => {
  const id: AncientId = 'time';
  let s = enableAncients({ ...createRun(7, 'myra'), phase: 'recruit', embers: 60, hand: [], ...over } as RunState);
  s = { ...s, ancients: { ...s.ancients!, points: s.ancients!.cost, offer: [id, ...ANCIENT_IDS.filter((a) => a !== id).slice(0, 2)] } };
  return reduce(s, { type: 'pickAncient', id });
};
const foes = (wave: number): BoardSnapshot => ({
  v: 1, wave, heroId: 'indy', resolve: 30, tier: 7, triples: 0, tribes: [], threat: 'glass', power: 400,
  minions: [{ cardId: 'sandbag', attack: 0, health: 400, keywords: [] }], seed: 1, origin: 'self',
});

describe('Conductor end to end: combat Shouts pay the grant, the next Shop keeps the same improvement', () => {
  it('two edge Conductors fire in combat; nothing is banked and the middle minion keeps only its Shop stats', () => {
    const s = withTime({ board: [tough('c1', 'n2_conductor'), tough('w', 'whelpling'), tough('c2', 'n2_conductor')], conductorBuff: 2 });
    const fought = reduce({ ...s, servedBoards: { [s.wave]: foes(s.wave) } }, { type: 'faceOmen' });
    const settled = reduce(fought, { type: 'resolveCombat' });
    expect(settled.conductorBuff, 'combat triggers are not Conductors played').toBe(2);
    expect(settled.board.find((c) => c.uid === 'w')!.attack, 'the combat grant was combat-only').toBe(CARD_INDEX['whelpling']!.attack);
    expect(conductorText('n2_conductor', false, settled.conductorBuff ?? 0)).toContain('{{+4/+4}}');
  });
});

describe("Conductor's live text", () => {
  it('prints (base + run-wide improvement) x golden in place; the rest is the card text', () => {
    expect(conductorText('n2_conductor', false, 0)).toBeNull();
    expect(conductorText('n2_conductor', false, 3)).toBe('**Shout:** give adjacent minions **{{+5/+5}}**. Improves for every Conductor played this game.');
    expect(conductorText('n2_conductor', true, 3), 'gilded doubles the applied grant').toContain('{{+10/+10}}');
    expect(conductorText('n2_conductor', true, 0, 2), 'the older Conductor reads no Orchestral improves').toBeNull();
  });
});
