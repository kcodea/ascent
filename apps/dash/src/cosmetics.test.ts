import { describe, expect, it } from 'vitest';
import { ALL, byCategory, inCategory, leastEquipped, leastOwned, lookName, mostEquipped, mostOwned, renderCosmetics, nextLookSort, sortLooks, type LookSort } from './cosmetics';
import { fixtureCosmetics } from './fixtureCosmetics';
import type { CosmeticItem } from './types';

const it_ = (id: string, owners: number, equipped: number, category = 'emote', rarity = 'common'): CosmeticItem => ({ id, category, rarity, owners, equipped });
const ITEMS = [it_('a', 5, 1), it_('b', 9, 0, 'title'), it_('c', 0, 0), it_('d', 3, 3, 'title'), it_('s', 0, 0, 'title', 'secret'), it_('e', 9, 4)];

describe('cosmetics rankings', () => {
  it('most owned sorts by owners then equips', () => {
    expect(mostOwned(ITEMS).map((i) => i.id)).toEqual(['e', 'b', 'a', 'd', 'c', 's']);
  });
  it('least owned leaves secret items out', () => {
    expect(leastOwned(ITEMS, 3).map((i) => i.id)).toEqual(['c', 'd', 'a']);
  });
  it('most equipped lists only worn items', () => {
    expect(mostEquipped(ITEMS).map((i) => i.id)).toEqual(['e', 'd', 'a']);
  });
  it('least equipped is owned items by wear rate, more owners first on a tie', () => {
    expect(leastEquipped(ITEMS).map((i) => i.id)).toEqual(['b', 'a', 'e', 'd']);
  });
  it('filters by category', () => {
    expect(inCategory(ITEMS, 'title').map((i) => i.id)).toEqual(['b', 'd', 's']);
    expect(inCategory(ITEMS, ALL)).toHaveLength(ITEMS.length);
  });
  it('rolls up by category', () => {
    expect(byCategory(ITEMS)).toEqual([
      { category: 'emote', items: 3, ownedAny: 2, copies: 14, equipped: 5 },
      { category: 'title', items: 3, ownedAny: 2, copies: 12, equipped: 3 },
    ]);
  });
  it('names pack looks', () => {
    expect(lookName('rarity-epic')).toBe('Epic');
    expect(lookName('themed-watercolor')).toBe('Watercolor');
  });
  it('renders the fixture with every block', () => {
    const html = renderCosmetics(fixtureCosmetics({}, new Date('2026-12-06T12:00:00Z')), { chartWidth: 800, names: null } as never, { category: ALL, looks: { key: 'spent', dir: -1 } });
    for (const t of ['Packs opened', 'Most owned', 'Least owned', 'Most equipped', 'Least equipped', 'By category', 'cos-cat']) expect(html).toContain(t);
  });
});

describe('packs by look: sorting by the headings (owner 2026-12-27)', () => {
  const looks = [
    { kind: 'rarity', id: 'rarity-rare', opened: 417, bought: 301, spent: 54425 },
    { kind: 'themed', id: 'themed-chibi', opened: 238, bought: 238, spent: 90840 },
    { kind: 'category', id: 'category-emote', opened: 137, bought: 137, spent: 47980 },
  ];
  const ids = (s: LookSort) => sortLooks(looks, s).map((l) => l.id.split('-')[1]);
  it('numbers read high to low first, words A to Z first, and a second press turns it round', () => {
    const spent = nextLookSort({ key: 'opened', dir: -1 }, 'spent');
    expect(ids(spent)).toEqual(['chibi', 'rare', 'emote']);
    expect(ids(nextLookSort(spent, 'spent'))).toEqual(['emote', 'rare', 'chibi']);
    expect(ids(nextLookSort(spent, 'name'))).toEqual(['chibi', 'emote', 'rare']);
    expect(ids(nextLookSort(spent, 'kind'))).toEqual(['emote', 'rare', 'chibi']);
    expect(looks[0]!.id).toBe('rarity-rare'); // the read itself is never reordered
  });
});
