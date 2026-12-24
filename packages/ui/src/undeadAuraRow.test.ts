import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { addBuff, conjuredStats, createRun, gildMinion, type BoardCard, type RunState } from '@game/sim';
import { liveBoardView } from './instView';

/** R-UNDEAD-AURA-ROW-01 (player report 2026-12-24): the BUFFS list names the whole Undead Aura, in one row, and adds up. */
const id = 's6_u3_poochy', def = CARD_INDEX[id]!;
const run = (over: Partial<RunState>): RunState => ({ ...createRun(5), phase: 'recruit', ...over }) as RunState;
const make = (s: RunState): BoardCard => ({ uid: 'a', cardId: id, tribe: 'undead', ...conjuredStats(s, def), keywords: [], golden: false }) as BoardCard;
const rows = (c: BoardCard, s: RunState) => liveBoardView(c, s).buffs?.filter((b) => b.source === 'Undead Aura').map((b) => [b.attack, b.health]);

describe('the Undead Aura in the BUFFS list', () => {
  it.each([[5, 2, 0], [0, 0, 4], [5, 2, 4]])('laid over +%i/+%i and written in +%i: one row with the total', (fa, fh, baked) => {
    const s = run({ undeadAttackBonus: fa, undeadHealthBonus: fh, undeadBuyAtk: baked });
    const c = make(s);
    expect(rows(c, s)).toEqual([[fa + baked, fh]]);
    addBuff(c, 'Apple', 3, 3);
    gildMinion(c, s);
    expect(rows(c, s), 'buffed and Gilded').toEqual([[fa + baked, fh]]);
    const v = liveBoardView(c, s);
    expect(v.buffs!.reduce((n, b) => n + b.attack, def.attack)).toBe(v.attack);
    expect(v.buffs!.reduce((n, b) => n + b.health, def.health)).toBe(v.health);
  });
  it('no Aura, no row; a minion that is no Undead has none', () => {
    const none = run({});
    expect(liveBoardView(make(none), none).buffs).toBeUndefined();
    const s = run({ undeadAttackBonus: 5, undeadBuyAtk: 4 });
    expect(liveBoardView({ uid: 'x', cardId: 'pup', tribe: 'beast', attack: 1, health: 1, keywords: [], golden: false } as BoardCard, s).buffs).toBeUndefined();
  });
});
