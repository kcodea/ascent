import { describe, it, expect } from 'vitest';
import { simulate, makeRng, combatSide, type BoardMinion } from '@game/core';
import { CARD_INDEX, EPIC_RUNES, RUNE_INDEX, runeStacks } from '@game/content';
import { createRun, type RunState } from './state';
import { reduce, questCombatMods, runeCombatModsFor, runeforgePool } from './reducer';
import { RUNE_DUP_UNIQUE, forgeFilteredDuplicate } from './runeDup';

/**
 * BROODPIT CAN NEVER BE DUPLICATED (owner 2026-12-03, R-RUNEDUP-BROODPIT-01): "Rooks found another infinite exodia
 * build that cannot lose. This is never an ok scenario. Please remove this rune from the duplication list so it
 * cannot break the game like this." Rooks held Rune of Duplication and two Broodpits ("Avenge (4): summon 2 Imps with
 * Taunt"). Two copies summon 4 Taunt Imps every 4 friendly deaths, so the Imps' own deaths refill the meter and the
 * board never empties. Broodpit joins the ruled-unique set: a second copy, however it arrives, does nothing, and the
 * forge never offers it again once owned.
 */
const ID = 'rune_broodpit';
const base = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1, 'runesmith'), wave: 9, phase: 'recruit', embers: 30, setId: 'set2', tribes: ['demon', 'kobold', 'dwarf', 'dragon', 'beast'], ...over } as RunState);
const buy = (s: RunState): RunState => reduce({ ...s, runeforgeOffer: [ID], runeforgeDiscounts: undefined, embers: 30 } as RunState, { type: 'buyRune', index: 0 });

describe('Broodpit is off the duplication list', () => {
  it('is ruled unique, so the Runeforge pill says a copy does not stack', () => {
    expect(RUNE_INDEX[ID]).toBeDefined();
    expect(RUNE_DUP_UNIQUE.has(ID)).toBe(true);
    expect(runeStacks(RUNE_INDEX[ID]!)).toBe(false);
  });

  it('Rune of Duplication copying it leaves ONE working copy (no second Imp pair)', () => {
    const s = buy(base({ runeDuplication: true, runeforgeEpic: true } as Partial<RunState>));
    expect(s.runeDuplication, 'Duplication was spent on the Epic buy').toBeUndefined();
    expect(s.questFlags?.runeBroodpit).toBe(true);
    expect(Math.max(1, s.flagCopies?.runeBroodpit ?? 1)).toBe(1);
    expect(Math.max(1, questCombatMods(s).flagCopies?.runeBroodpit ?? 1)).toBe(1);
  });

  it('a second Broodpit bought later does nothing either', () => {
    const one = buy(base({ runeforgeEpic: true } as Partial<RunState>));
    const two = buy({ ...one, runeforgeEpic: true } as RunState);
    expect(Math.max(1, two.flagCopies?.runeBroodpit ?? 1)).toBe(1);
  });

  it('the Epic forge pool never offers it again once owned', () => {
    const fresh = base({ runeforgeEpic: true } as Partial<RunState>);
    expect(runeforgePool(fresh), 'a Demon run can still find its first copy').toContain(ID);
    const owned = { ...fresh, ownedRunes: [ID] } as RunState;
    expect(forgeFilteredDuplicate(owned, ID)).toBe(true);
    expect(runeforgePool(owned)).not.toContain(ID);
  });

  it('a recorded seat holding two Broodpits fights with one', () => {
    expect(Math.max(1, runeCombatModsFor([ID, ID]).flagCopies?.runeBroodpit ?? 1)).toBe(1);
  });

  it('every Epic rune id on the unique list exists (no typo can silently re-open the loop)', () => {
    for (const id of RUNE_DUP_UNIQUE) expect(RUNE_INDEX[id], id).toBeDefined();
    expect(EPIC_RUNES.some((r) => r.id === ID)).toBe(true);
  });

  it('one Broodpit stays finite: a lone Imp wall dies to a big enough enemy', () => {
    const player: BoardMinion[] = Array.from({ length: 4 }, (): BoardMinion => ({ cardId: 'sandbag', attack: 0, health: 1 }));
    const s = buy(base({ runeDuplication: true, runeforgeEpic: true } as Partial<RunState>));
    const fight = (mods: ReturnType<typeof questCombatMods>) => simulate(player, [{ cardId: 'sandbag', attack: 40, health: 40000 }], makeRng(3), CARD_INDEX,
      combatSide({ tier: 6, questMods: mods }), combatSide({ tier: 6 })).result;
    expect(fight(questCombatMods(s)), 'the enemy clears the board: the side can lose').toBe('lose');
    // The loop this closes: what two working copies did (4 Imps per 4 deaths, so the board never empties).
    expect(fight({ ...questCombatMods(s), flagCopies: { runeBroodpit: 2 } }), 'two copies could not lose').not.toBe('lose');
  });
});
