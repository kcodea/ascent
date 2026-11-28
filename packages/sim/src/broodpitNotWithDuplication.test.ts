import { describe, it, expect } from 'vitest';
import { createRun, type RunState } from './state';
import { reduce, runeforgePool } from './reducer';

/**
 * R-RUNEDUP-09 (owner 2026-11-28): Broodpit "cannot be available when the player selected duplication as their
 * rune". While Duplication is armed (waiting to copy the first Epic Rune), the Epic forge never offers Broodpit.
 */
const epicForge = (over: Partial<RunState> = {}): string[] =>
  runeforgePool({ ...createRun(5, 'warden'), setId: 'set2', tribes: ['demon', 'beast', 'dragon', 'kobold', 'dwarf'], runeforgeEpic: true, ...over } as RunState);

describe('Broodpit is not offered while Duplication is armed (R-RUNEDUP-09)', () => {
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
