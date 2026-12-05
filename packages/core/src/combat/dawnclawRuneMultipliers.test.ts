import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type QuestCombatMods } from '@game/core';

/**
 * R-RUNE-DAWNCLAW-MULT-01 (owner bug 2026-12-05: "i dont think the dawnclaw rune is triggering enough times w/ my
 * uron and sylus multipliers"). The Dawnclaw rune's Start of Combat Echo is a Start of Combat trigger AND an Echo:
 * Uron repeats the trigger, each rune copy repeats it, and Sylus fires each Echo extra times (like the Herald rune).
 * Counted at the signal: one `shout` event per Shout fire, all before the first swing.
 */
const bm = (cardId: string, attack: number, health: number, golden = false): BoardMinion =>
  ({ cardId, attack, health, keywords: [...(CARD_INDEX[cardId]?.keywords ?? [])], golden } as unknown as BoardMinion);
const socShouts = (board: BoardMinion[], mods: QuestCombatMods) => {
  const r = simulate(board, [bm('k_candleback', 1, 3000)], makeRng(1), CARD_INDEX, combatSide({ tier: 6, questMods: mods }), combatSide({ tier: 6 }));
  const first = r.events.findIndex((e) => e.type === 'attack');
  const dawn = r.initial.player.find((m) => m.cardId === 'b2_dawnclaw')!.uid;
  return r.events.slice(0, first).filter((e) => e.type === 'shout' && (e as { source: string }).source === dawn).length;
};
// Dawnclaw between two Shouts: one Echo fires both neighbours' Shouts once (2 Shout fires).
const core = () => [bm('dw_wardkeeper', 1, 500), bm('b2_dawnclaw', 1, 500), bm('dw_wardkeeper', 1, 500)];
const RUNE = { runeDawnclaw: true } as QuestCombatMods;

describe('the Dawnclaw rune counts every multiplier (R-RUNE-DAWNCLAW-MULT-01)', () => {
  it('plain: one Echo, both neighbours once', () => {
    expect(socShouts(core(), RUNE)).toBe(2);
  });
  it('Sylus: the Echo fires an extra time (gilded Sylus: two extra)', () => {
    expect(socShouts([...core(), bm('sylus', 1, 500)], RUNE)).toBe(4);
    expect(socShouts([...core(), bm('sylus', 1, 500, true)], RUNE)).toBe(6);
  });
  it('Uron: the Start of Combat trigger fires an extra time', () => {
    expect(socShouts([...core(), bm('uron', 1, 500)], RUNE)).toBe(4);
  });
  it('Uron and Sylus multiply: two triggers, each a doubled Echo', () => {
    expect(socShouts([...core(), bm('uron', 1, 500), bm('sylus', 1, 500)], RUNE)).toBe(8);
  });
  it('a second copy of the rune repeats it', () => {
    expect(socShouts(core(), { ...RUNE, flagCopies: { runeDawnclaw: 2 } } as unknown as QuestCombatMods)).toBe(4);
  });
});
