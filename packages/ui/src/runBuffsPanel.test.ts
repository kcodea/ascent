import { describe, it, expect } from 'vitest';
import { createRun, reduce, type BoardCard, type BoardSnapshot, type RunState } from '@game/sim';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { combatBuffDelta, gatherRunBuffs, gatherSnapshotBuffs } from './runBuffs';

/** Owner report 2026-08-15: the Buffs panel never showed the SHOP-SLOT enchants, and it showed a "Fodder Aura"
 *  row in set 2 — a set with no Fodder in it at all. */

const run = (over: Partial<RunState>): RunState => ({ ...createRun(5), ...over } as RunState);

describe('Buffs panel — shop-slot enchants', () => {
  it('shows the right-most slot buff (Market Tormentor / Vhal / Right Hand Hank)', () => {
    const rows = gatherRunBuffs(run({ rightmostSlotBuff: { attack: 7, health: 6 } }));
    const row = rows.find((r) => r.key === 'shopright');
    expect(row, 'the right-most Shop slot has a row').toBeTruthy();
    expect(row!.value).toBe('+7/+6');
  });

  it('shows the left-most slot buff (Rune of the Display Case)', () => {
    const rows = gatherRunBuffs(run({ leftmostSlotBuff: { attack: 4, health: 4 } }));
    expect(rows.find((r) => r.key === 'shopleft')?.value).toBe('+4/+4');
  });

  it('stays quiet when no slot enchant is banked', () => {
    const rows = gatherRunBuffs(run({}));
    expect(rows.some((r) => r.key === 'shopright' || r.key === 'shopleft')).toBe(false);
  });
});

describe('Buffs panel — the Fodder row is set-aware', () => {
  it('is hidden in set 2, which has no Fodder', () => {
    // A stale value can ride a save; the SET decides whether the row means anything.
    const rows = gatherRunBuffs(run({ setId: 'set2', cardBuffs: { fred: { attack: 5, health: 5 } } } as Partial<RunState>));
    expect(rows.some((r) => r.key === 'fodder'), 'no Fodder row in a set without Fodder').toBe(false);
  });

  it('still shows in set 1, where Fodder exists', () => {
    const rows = gatherRunBuffs(run({ setId: 'set1', cardBuffs: { fred: { attack: 5, health: 5 } } } as Partial<RunState>));
    expect(rows.find((r) => r.key === 'fodder')?.value, 'set 1 keeps its Fodder row').toBe('+5/+5');
  });
});

describe('Buffs panel — Veinstorm Stats + Shop Stats rename', () => {
  it('shows the Veinstorm Stats row from the veinstormRubies bank (per-offer stamp)', () => {
    const rows = gatherRunBuffs(run({ veinstormRubies: { atk: 2, hp: 2 } }));
    const row = rows.find((r) => r.key === 'veinstorm');
    expect(row, 'a Veinstorm Stats row exists').toBeTruthy();
    expect(row!.label).toBe('Veinstorm Stats');
    expect(row!.value).toBe('+2/+2');
  });

  it('has no Veinstorm row when the bank is absent or zero', () => {
    expect(gatherRunBuffs(run({})).some((r) => r.key === 'veinstorm')).toBe(false);
    expect(gatherRunBuffs(run({ veinstormRubies: { atk: 0, hp: 0 } })).some((r) => r.key === 'veinstorm')).toBe(false);
  });

  it('renames the tavern buy-bonus row to "Shop Stats"', () => {
    const rows = gatherRunBuffs(run({ tavernBuyBonus: { atk: 1, hp: 1 } }));
    const row = rows.find((r) => r.key === 'tavern');
    expect(row, 'the tavern buy-bonus row exists').toBeTruthy();
    expect(row!.label).toBe('Shop Stats');
    expect(row!.value).toBe('+1/+1');
  });
});

/** R-ORCHESTRAL-BUFFS-01 (owner 2026-12-30): Orchestral improves have their own row. */
describe('Buffs panel: Orchestral xN', () => {
  const row = (rows: { key: string; label: string; value: string }[]): string | undefined => {
    const r = rows.find((x) => x.key === 'orchestral');
    return r && `${r.label} ${r.value}`;
  };

  it('counts the improves, and nothing before the first one', () => {
    expect(row(gatherRunBuffs(run({ setId: 'set7', orchestralImproves: 5 })))).toBe('Orchestral x5');
    expect(row(gatherRunBuffs(run({ setId: 'set7' })))).toBeUndefined();
  });

  it('ticks up during a fight from your own improvements only', () => {
    const events = [
      { type: 'improve', target: 'a', side: 'player', orchestral: 2 },
      { type: 'improve', target: 'b', side: 'enemy', orchestral: 4 },
      { type: 'improve', target: 'a', side: 'player', orchestral: 2 },
    ] as unknown as CombatEvent[];
    const at = (n: number) => row(gatherRunBuffs(run({ setId: 'set7', orchestralImproves: 3 }), combatBuffDelta(events, n)));
    expect([at(0), at(1), at(2), at(3)]).toEqual(['Orchestral x3', 'Orchestral x5', 'Orchestral x5', 'Orchestral x7']);
  });

  it('a Conductor played in the Shop, then one triggered in a real fight: the row matches what the run keeps', () => {
    const d = CARD_INDEX.s6_n2_conductor!;
    const card = { uid: 'c', cardId: d.id, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false } as BoardCard;
    const s = reduce(run({ setId: 'set7', phase: 'recruit', embers: 10, board: [], hand: [card] }), { type: 'play', uid: 'c', toIndex: 0 });
    expect(row(gatherRunBuffs(s))).toBe('Orchestral x1');

    const bm = (cardId: string, uid: string, extra: Partial<BoardMinion> = {}): BoardMinion => ({ cardId, attack: 1, health: 90, sourceUid: uid, keywords: [], ...extra } as BoardMinion);
    const band = [bm('dw_orin', 'l'), bm(d.id, 'c', { health: 1, partingCry: true } as Partial<BoardMinion>), bm('dw_orin', 'r')];
    const fight = simulate(band, [bm('sandbag', 'x', { attack: 6 })], makeRng(5), CARD_INDEX, combatSide({ tier: 4, orchestralImproves: 1 }), combatSide({ tier: 4 }));
    const kept = fight.playerShoutCarry?.orchestralImproves ?? 0;
    expect(kept).toBeGreaterThan(0);
    expect(row(gatherRunBuffs(s, combatBuffDelta(fight.events, fight.events.length)))).toBe(`Orchestral x${1 + kept}`);
  });

  it("shows on the opponent's panel too", () => {
    expect(row(gatherSnapshotBuffs({ setId: 'set7', orchestralImproves: 4 } as BoardSnapshot))).toBe('Orchestral x4');
  });
});
