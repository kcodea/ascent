import { describe, expect, it } from 'vitest';
import { HEROES } from './heroes';
import { ANCIENTS_LIVE as RELEASE_SWITCH, heroHasAncientPairings } from './ancientsRelease';
import { ANCIENTS_LIVE, HEROES_WITHOUT_ANCIENTS } from './ancientsSwitch';

/** The lean mirror (ancientsSwitch.ts) must agree with the real pairing registry, so the Versus Worker's gate and the
 *  client's gate archive exactly the same heroes (owner report 2026-12-06: Runesmith dealt in Duos). */
describe('the lean Ancients archive mirror matches ANCIENT_PAIRINGS', () => {
  it('HEROES_WITHOUT_ANCIENTS is exactly the heroes with no six pairings written', () => {
    const unpaired = HEROES.filter((h) => !heroHasAncientPairings(h.id)).map((h) => h.id).sort();
    expect([...HEROES_WITHOUT_ANCIENTS].sort(), 'update ancientsSwitch.ts HEROES_WITHOUT_ANCIENTS').toEqual(unpaired);
  });
  it('one switch: ancientsRelease re-exports the lean value', () => {
    expect(RELEASE_SWITCH).toBe(ANCIENTS_LIVE);
  });
});
