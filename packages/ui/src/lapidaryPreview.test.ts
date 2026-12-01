import { describe, expect, it } from 'vitest';
import { SPECIAL_RUBY_IDS } from '@game/core';
import { relatedCardIds, relatedPickOneIds } from './cardRefs';

// Owner 2026-11-30, on Lapidary's hover: "this should only show the special ruby not both".
describe('Lapidary previews a Special Ruby only', () => {
  it('no plain Ruby, one Special Ruby pool', () => {
    expect(relatedCardIds('k_lapidary')).not.toContain('ruby');
    expect(relatedPickOneIds('k_lapidary').length).toBeGreaterThan(0);
    for (const id of relatedPickOneIds('k_lapidary')) expect(SPECIAL_RUBY_IDS).toContain(id);
  });
  it('cards that use both kinds still preview both (Cave Cutter, Gem Sage)', () => {
    for (const id of ['k_veinbreaker', 'k_gemsage']) {
      expect(relatedCardIds(id), id).toContain('ruby');
      expect(relatedPickOneIds(id).length, id).toBeGreaterThan(0);
    }
  });
});
