import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { auraFxTargets, createRun, reduce, reduceWithPresentation, type Action, type BoardCard, type RunState } from './index';

/**
 * WHERE A RUNE'S EFFECT STARTS (owner 2026-12-23: "all runes and otherwise ancients/etc should trigger appropriate effects"). The Shop
 * and End of Turn are told which rune gave what, so the effect can start at its badge. Display only: no outcome changes.
 */
const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const run = (over: Partial<RunState> = {}): RunState => ({ ...createRun(1), setId: 'set3', phase: 'recruit', embers: 20, tier: 6, ...over }) as RunState;
const eot = (s: RunState): string => JSON.stringify(reduceWithPresentation(s, { type: 'faceOmen' } as Action, true).batch);
const IMP = Object.values(CARD_INDEX).find((c) => c.imp && !c.effects.length)!.id;
const DWARF = Object.values(CARD_INDEX).find((c) => c.tribe === 'dwarf' && !c.tribe2 && !c.universalTribe && c.effects.length === 0)!.id;

describe('a rune that raises the Imp Aura (R-RUNE-IMP-GRIN-01)', () => {
  const held = { runeSummoning: true, ownedRunes: ['rune_summoning'], runeIdByKind: { runeSummoning: 'rune_summoning' } } as unknown as Partial<RunState>;
  const cast = (over: Partial<RunState>): RunState => {
    const s = run({ board: [body('i', IMP), body('t', 'steadfast')], hand: [body('g', 'growth')], ...over });
    return reduce(s, { type: 'play', uid: 'g', targetUid: 't' } as Action);
  };
  it('the Shop: each Imp on the board has a record that names the rune, and so has the rise', () => {
    const s = cast(held), his = s.recruitBuffFx.filter((r) => r.fromRune);
    expect(his.map((r) => [r.targetUid, r.fromRune])).toEqual([['i', 'rune_summoning']]);
    expect(his[0]!.attack).toBe(s.board[0]!.attack - cast({}).board[0]!.attack);
    expect(s.auraFx?.find((a) => a.tribe === 'demon')?.rune).toBe('rune_summoning');
    expect(cast({}).recruitBuffFx.some((r) => r.fromRune)).toBe(false);
  });
  it('with no Imp the rise still names it', () => {
    expect(cast({ ...held, board: [body('t', 'steadfast')] }).auraFx?.find((a) => a.tribe === 'demon')?.rune).toBe('rune_summoning');
  });
  it('End of Turn: the beat says which rune raised it', () => {
    const defiler = Object.values(CARD_INDEX).find((c) => c.name === 'Soul Defiler')!.id;
    expect(eot(run({ ...held, board: [body('i', IMP), body('d', defiler)] }))).toMatch(/"aura":"impAura"[^}]*"rune":"rune_summoning"/);
  });
});

describe('a rune that raises the Undead Aura (R-RUNE-SOUL-EDGE-01)', () => {
  it('the Grim Toast: your Dwarves, on the board and in the Shop, show the rise too', () => {
    const s = run({ board: [body('w', DWARF), body('k', 'knit'), body('b', IMP)], shop: [{ uid: 'o', cardId: DWARF, cost: 3 }] as unknown as RunState['shop'] });
    expect(auraFxTargets(s, 'undead')).toEqual(['k']);
    expect(auraFxTargets({ ...s, questFlags: { runeGrimToast: true } } as RunState, 'undead')).toEqual(['w', 'k', 'o']);
    expect(auraFxTargets({ ...s, questFlags: { runeGrimToast: true } } as RunState, 'demon')).not.toContain('w');
  });
});
