import { describe, it, expect } from 'vitest';
import { simulate, makeRng, combatSide, BROODPIT_AVENGE, type BoardMinion, type CombatResult, type QuestCombatMods } from '@game/core';
import { CARD_INDEX, RUNE_DUP_UNIQUE, RUNE_INDEX, runeStacks } from '@game/content';
import { createRun, type RunState } from './state';
import { reduce, questCombatMods, runeCombatModsFor } from './reducer';

/**
 * BROODPIT IS AVENGE (5) (owner 2026-12-03, R-RUNE-BROODPIT-AVENGE5-01). Rooks held Rune of Duplication and two
 * Broodpits: at Avenge (4), two copies summoned 4 Taunt Imps per 4 friendly deaths, so the Imps refilled their own
 * meter and the side could not lose. Owner: "okay let's make it work with duplication and instead make it avenge (5)
 * cause that'll remove the exodia portion of it right? that'll also retroactively fix the snapshot".
 *
 * The rule of thumb: a fight loops when the Imps per window reach the window, i.e. 2 x Broodpit copies x
 * (1 + Fury copies) >= 5. Every fight here must end in a real result well inside the iteration guard (300 swings).
 */
const GUARD = 300;
const fodder = (n: number): BoardMinion[] => Array.from({ length: n }, (): BoardMinion => ({ cardId: 'sandbag', attack: 1, health: 1 }));
const wall: BoardMinion[] = [{ cardId: 'sandbag', attack: 40, health: 40000 }];
const fight = (player: BoardMinion[], enemy: BoardMinion[], mods: Partial<QuestCombatMods>): CombatResult =>
  simulate(player, enemy, makeRng(3), CARD_INDEX, combatSide({ tier: 6, questMods: mods as QuestCombatMods }), combatSide({ tier: 6 }));
const swings = (r: CombatResult): number => r.events.filter((e) => e.type === 'attack').length;
const imps = (r: CombatResult): number => r.events.filter((e) => e.type === 'summon' && e.side === 'player' && e.minion.cardId === 'impscrap').length;

const base = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1, 'runesmith'), wave: 9, phase: 'recruit', embers: 30, setId: 'set2', tribes: ['demon', 'kobold', 'dwarf', 'dragon', 'beast'], ...over } as RunState);
const buy = (s: RunState, id: string, epic: boolean): RunState =>
  reduce({ ...s, runeforgeOffer: [id], runeforgeDiscounts: undefined, runeforgeEpic: epic || undefined, embers: 30 } as RunState, { type: 'buyRune', index: 0 });

describe('Broodpit: Avenge (5)', () => {
  it('prints and runs Avenge (5)', () => {
    expect(BROODPIT_AVENGE).toBe(5);
    expect(RUNE_INDEX['rune_broodpit']!.text).toBe('**Avenge (5):** summon **2 Imps with Taunt**.');
    // 5 deaths: one pair of Imps. 4 deaths: none (it was Avenge (4)).
    expect(imps(fight(fodder(5), wall, { runeBroodpit: true }))).toBe(2);
    expect(imps(fight(fodder(4), wall, { runeBroodpit: true }))).toBe(0);
  });

  it('works with Duplication again: two copies stack (no unique ruling)', () => {
    expect(RUNE_DUP_UNIQUE.has('rune_broodpit')).toBe(false);
    expect(runeStacks(RUNE_INDEX['rune_broodpit']!)).toBe(true);
    const s = buy(base({ runeDuplication: true } as Partial<RunState>), 'rune_broodpit', true);
    expect(s.flagCopies?.runeBroodpit).toBe(2);
  });
});

describe('the exodia is gone (real fights, normal result inside the guard)', () => {
  it('two Broodpits (4 Imps per 5 deaths) lose to a wall', () => {
    const r = fight(fodder(7), wall, { runeBroodpit: true, flagCopies: { runeBroodpit: 2 } });
    expect(r.result).toBe('lose');
    expect(swings(r)).toBeLessThan(GUARD / 4);
  });

  it('Broodpit + Rune of Fury (4 Imps per 5 deaths) lose to a wall', () => {
    let s = buy(base(), 'rune_broodpit', true);
    s = buy(s, 'rune_fury', false);
    const r = fight(fodder(7), wall, questCombatMods(s));
    expect(r.result).toBe('lose');
    expect(swings(r)).toBeLessThan(GUARD / 4);
  });

  it("Rooks' board: Duplication + two Broodpits on a Taunt-Imp board loses to a strong board", () => {
    const s = buy(base({ runeDuplication: true } as Partial<RunState>), 'rune_broodpit', true);
    expect(s.flagCopies?.runeBroodpit).toBe(2);
    const rooks: BoardMinion[] = Array.from({ length: 7 }, (): BoardMinion => ({ cardId: 'impscrap', attack: 6, health: 8, keywords: ['T'] }));
    const strong: BoardMinion[] = Array.from({ length: 7 }, (): BoardMinion => ({ cardId: 'sandbag', attack: 25, health: 120, keywords: [] }));
    for (const seed of [1, 2, 3, 4, 5]) {
      const r = simulate(rooks, strong, makeRng(seed), CARD_INDEX,
        combatSide({ tier: 6, tribes: ['demon'], questMods: questCombatMods(s) }), combatSide({ tier: 6 }));
      expect(r.result, `seed ${seed}`).toBe('lose');
      expect(swings(r), `seed ${seed}`).toBeLessThan(GUARD / 2);
    }
  });

  it('a recorded seat holding two Broodpits fights at Avenge (5) too (the threshold is engine code, not snapshot data)', () => {
    const mods = runeCombatModsFor(['rune_broodpit', 'rune_broodpit']);
    expect(mods.flagCopies?.runeBroodpit).toBe(2);
    expect(fight(fodder(7), wall, mods).result).toBe('lose');
  });

});

// OWNER-ACCEPTED, DOCUMENTATION ONLY (owner ruling 2026-12-03, R-RUNE-BROODPIT-AVENGE5-01): at 6+ Imps per 5 deaths the
// Imps still refill the board and the fight draws at the iteration guard. Owner: "i dont think any hero can get those
// combinations of runes anymore, so it's fine". These pin the CURRENT behaviour so the ruling stays visible. Do NOT
// "fix" these loops without a new owner ruling; if one lands, change the expectations here with it.
describe('Broodpit loops the owner accepted (2026-12-03): current behaviour, not a target', () => {
  const draws = (mods: Partial<QuestCombatMods>) => {
    const r = fight(fodder(7), wall, mods);
    expect(r.result).toBe('draw');
    expect(swings(r)).toBe(GUARD);
  };
  it('OWNER-ACCEPTED: two Broodpits + Fury (8 Imps per 5 deaths) draws at the guard', () => {
    draws({ runeBroodpit: true, runeFury: true, flagCopies: { runeBroodpit: 2 } });
  });
  it('OWNER-ACCEPTED: one Broodpit + two Furies (6 Imps per 5 deaths) draws at the guard', () => {
    draws({ runeBroodpit: true, runeFury: true, flagCopies: { runeFury: 2 } });
  });
  it('OWNER-ACCEPTED: three Broodpits (6 Imps per 5 deaths) draws at the guard', () => {
    draws({ runeBroodpit: true, flagCopies: { runeBroodpit: 3 } });
  });
});
