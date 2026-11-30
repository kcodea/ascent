/**
 * A def read BEFORE the primitives register must not stay empty for the session (found 2026-11-29: on a slow first
 * load a mount-time reader parsed the registry early, every def cached with zero layers, and `playDef` declined
 * every authored effect as "empty" for the rest of the session).
 */
import { describe, expect, it } from 'vitest';
import { getDef } from './fxDefs';
import { hasPrimitives } from './registry';
import { ensureDefsReady } from './playDef';

describe('the def registry survives being read before the primitives load', () => {
  it('a def parsed early is empty, and is whole again once ensureDefsReady resolves', async () => {
    expect(hasPrimitives()).toBe(false);
    expect(getDef('minion-evolve')!.layers).toHaveLength(0); // the poisoned first read
    await ensureDefsReady();
    expect(hasPrimitives()).toBe(true);
    expect(getDef('minion-evolve')!.layers.length).toBeGreaterThan(0);
    expect(getDef('minion-quest-complete')!.layers.length).toBeGreaterThan(0);
    expect(getDef('strike-impact')!.layers.length).toBeGreaterThan(0); // every def, not only the new ones
  });
});
