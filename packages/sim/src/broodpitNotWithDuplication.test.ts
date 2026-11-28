import { describe, it, expect } from 'vitest';
import { simulate, makeRng, combatSide, type BoardMinion } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, type RunState } from './state';
import { grantableRunePool, reduce, runeforgePool } from './reducer';

/**
 * R-RUNEDUP-09 (owner 2026-11-28): Broodpit is never doubled. Its Avenge fired twice (Duplication's copy, a second
 * Broodpit, or Fury) summons 4 Imps per 4 deaths, which refill the count forever — the fight stalls into hundreds
 * of Imps and ends on the iteration guard. So:
 *   · not offered while Duplication waits to copy ("cannot be available when the player selected duplication");
 *   · not offered to a run that owns Broodpit or Fury, and Fury is not offered / granted to a Broodpit run
 *     ("Yes, extend it").
 */
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(5, 'warden'), setId: 'set2', tribes: ['demon', 'beast', 'dragon', 'kobold', 'dwarf'], ...over } as RunState);
const epicForge = (over: Partial<RunState> = {}): string[] => runeforgePool(run({ runeforgeEpic: true, ...over } as Partial<RunState>));
const basicForge = (over: Partial<RunState> = {}): string[] => runeforgePool(run({ runeforgeEpic: false, ...over } as Partial<RunState>));

describe('why: a doubled Broodpit stalls the fight', () => {
  it('Broodpit with Fury summons far more Imps than Broodpit alone', () => {
    const p: BoardMinion[] = Array.from({ length: 7 }, () => ({ cardId: 'sandbag', attack: 1, health: 1 }));
    const e: BoardMinion[] = [{ cardId: 'sandbag', attack: 3, health: 4000 }];
    const imps = (mods: object): number => simulate(p, e, makeRng(1), CARD_INDEX, combatSide({ tier: 6, questMods: mods }), combatSide())
      .events.filter((ev) => ev.type === 'summon' && ev.minion?.cardId === 'impscrap').length;
    expect(imps({ runeBroodpit: true, runeFury: true })).toBeGreaterThan(10 * Math.max(1, imps({ runeBroodpit: true })));
  });
});

describe('Broodpit is not offered while Duplication is armed', () => {
  it('a Demon run without Duplication can be offered Broodpit', () => {
    expect(epicForge()).toContain('rune_broodpit');
  });

  it('with Duplication armed, the Epic forge never offers Broodpit', () => {
    const pool = epicForge({ runeDuplication: true } as Partial<RunState>);
    expect(pool).not.toContain('rune_broodpit');
    expect(pool.length).toBeGreaterThan(0); // every other eligible Epic rune stays offerable
  });

  it('buying Duplication itself arms the block; once Duplication is spent, Broodpit is offerable again', () => {
    const bought = reduce({ ...createRun(5, 'runesmith'), wave: 7, phase: 'recruit', embers: 30, setId: 'set2', runeforgeOffer: ['rune_duplication'] } as RunState, { type: 'buyRune', index: 0 });
    expect(bought.runeDuplication).toBe(true);
    expect(epicForge({ runeDuplication: bought.runeDuplication } as Partial<RunState>)).not.toContain('rune_broodpit');
    expect(epicForge({ runeDuplication: undefined, ownedRunes: ['rune_duplication', 'rune_spellstone', 'rune_spellstone'] } as Partial<RunState>)).toContain('rune_broodpit');
  });
});

describe('Broodpit is never held twice, nor with Fury', () => {
  it('a run that owns Broodpit is not offered it again', () => {
    expect(epicForge({ ownedRunes: ['rune_broodpit'] })).not.toContain('rune_broodpit');
  });

  it('a run that owns Fury is not offered Broodpit', () => {
    expect(epicForge({ ownedRunes: ['rune_fury'] })).not.toContain('rune_broodpit');
  });

  it('a run that owns Broodpit is not offered Fury; without Broodpit, Fury is offered', () => {
    expect(basicForge()).toContain('rune_fury');
    expect(basicForge({ ownedRunes: ['rune_broodpit'] })).not.toContain('rune_fury');
  });

  it('a random rune grant never hands Fury to a Broodpit run, or Broodpit to a Fury run', () => {
    expect(grantableRunePool(run(), 'basic').map((r) => r.id)).toContain('rune_fury');
    expect(grantableRunePool(run({ ownedRunes: ['rune_broodpit'] }), 'basic').map((r) => r.id)).not.toContain('rune_fury');
    expect(grantableRunePool(run(), 'epic').map((r) => r.id)).toContain('rune_broodpit');
    expect(grantableRunePool(run({ ownedRunes: ['rune_fury'] }), 'epic').map((r) => r.id)).not.toContain('rune_broodpit');
  });
});
