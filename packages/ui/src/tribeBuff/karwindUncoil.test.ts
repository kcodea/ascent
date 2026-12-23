// Karwind plays the Dragon tribe buff look, Uncoil, on the Dragons he buffs (R-TRIBE-BUFF-01, owner 2026-12-21:
// "lets add the new dragon tribe effect to karwind and remove his old effect").
import { describe, expect, it } from 'vitest';
import { tribeLookFor } from '../buffFxRender';
import { bindingFor, sourceBuffDefFor } from '../choreo/bindings';
import { tribeGift } from './tribeGift';

describe('Karwind uncoils (R-TRIBE-BUFF-01)', () => {
  it('has no buff effect of his own any more, only his voice', () => {
    expect(bindingFor('karwind', 'minionBuffed'), 'the Shop flame ring is gone').toBeNull();
    expect(sourceBuffDefFor('karwind'), 'the fight flame ring is gone').toBeNull();
    expect(bindingFor('karwind', 'buffWave')?.def, 'no card row: only the shared kind default is left').toBe(bindingFor(null, 'buffWave')?.def);
    expect([bindingFor('karwind', 'minionPlayed')?.def, bindingFor('karwind', 'death')?.def]).toEqual(['sfx-vo-karwind', 'sfx-vo-karwind-death']);
  });

  it('plays Uncoil in the Shop, at Start and End of Turn and in a fight', () => {
    expect([tribeLookFor('karwind'), tribeLookFor('karwind', { fight: true })]).toEqual(['uncoil', 'uncoil']);
    const gift = { targetUid: 'd', sourceUid: 'kw', sourceCardId: 'karwind', sourceTribe: 'dragon', attack: 4, health: 4, kind: 'minion' } as Parameters<typeof tribeGift>[0];
    expect(tribeGift(gift), 'each Dragon a Shout pulse reaches').toBe('uncoil');
    expect(tribeGift({ ...gift, targetUid: 'kw' }), 'his own +4/+4 is not a gift').toBeNull();
  });
});
