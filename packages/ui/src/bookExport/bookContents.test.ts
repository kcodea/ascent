import { describe, expect, it } from 'vitest';
import { GIFTS, duosPoolFor, runeOfferedIn } from '@game/content';
import { runeRewardCardsFor } from '../compendiumRewards';
import { DUOS_GIFTS, bookContentsFor, isDuosOnly, poolIds } from './bookContents';

describe('bookContentsFor (what the Compendium lists, unscoped by run)', () => {
  it('lists set5 with its tribes first, then the fixed categories', () => {
    const c = bookContentsFor('set5', false);
    // The rail sorts tribes ALPHABETICALLY by label (owner 2026-10-23), not in the set's declared order.
    expect(c.cats.map((x) => x.id)).toEqual(['beast', 'demon', 'dragon', 'dwarf', 'kobold', 'neutral', 'spells', 'gifts', 'runes', 'runeRewards', 'heroes']);
  });
  it('never lists a card from outside the set, an archived card, or a quest-only token', () => {
    for (const set of ['set2', 'set5'] as const) {
      const allowed = new Set([...duosPoolFor(set).all.map((x) => x.id), ...GIFTS.map((g) => g.id), ...DUOS_GIFTS.map((g) => g.id), ...runeRewardCardsFor(set, true).map((x) => x.id), ...poolIds(set, true).rubies.map((x) => x.id), ...poolIds(set, true).evolutions.map((x) => x.id)]);
      for (const { card } of bookContentsFor(set, true).cards) expect(allowed.has(card.id), card.id).toBe(true);
    }
  });
  it('adds Duos-only cards only when asked', () => {
    const off = bookContentsFor('set5', false).cards.filter((x) => isDuosOnly(x.card));
    const on = bookContentsFor('set5', true).cards.filter((x) => isDuosOnly(x.card));
    expect(off).toHaveLength(0);
    expect(on.length).toBeGreaterThan(0);
  });
  it('offers only runes the set offers', () => {
    for (const r of bookContentsFor('set5', false).runes) expect(runeOfferedIn(r, 'set5')).toBe(true);
  });
});
