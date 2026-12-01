/**
 * THE MINION / HERO PICKER'S MODEL (owner 2026-11-30: "a dropdown with search bar where you can actually search all skins
 * related to a single minion, both owned and not owned"; 2026-12-01: "a filter by tribe and by tier option ... checkboxes so
 * they can select multiple ... click a checkbox on a tribe or tier to select all in that section"). `skinTargets` lists the
 * minions an album has skins for; `groupSkinTargets` puts them under tribe or tier headings; `filterAlbum`'s `targets` keeps
 * the ticked ones' skins, owned and missing alike.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { TRIBE_LABELS, albumOf, filterAlbum, groupSkinTargets, skinTargets } from './collectionModel';

const album = albumOf('minion_skin');
const brian = album.filter((c) => c.target?.id === 'blackbelt');
const targets = skinTargets(album, new Set());

describe('skinTargets', () => {
  it('lists each minion once, A to Z, with every skin it has in the album', () => {
    expect(new Set(targets.map((t) => t.id)).size).toBe(targets.length);
    expect(targets.map((t) => t.name)).toEqual([...targets.map((t) => t.name)].sort((a, b) => a.localeCompare(b)));
    expect(targets.reduce((n, t) => n + t.total, 0)).toBe(album.length);
    const t = targets.find((x) => x.id === 'blackbelt')!;
    expect(t.name).toBe('Black Belt Brian');
    expect(t.total).toBe(brian.length);
    expect([...t.skins].sort()).toEqual(brian.map((c) => c.name).sort());
  });

  it('counts the skins you own, per minion', () => {
    expect(brian.length).toBeGreaterThan(1);
    const mine = skinTargets(album, new Set([brian[0]!.id]));
    expect(mine.find((x) => x.id === 'blackbelt')!.owned).toBe(1);
    expect(mine.filter((x) => x.id !== 'blackbelt').every((x) => x.owned === 0)).toBe(true);
  });

  it('a minion carries its card\'s tribes and tier; a hero carries neither', () => {
    for (const t of targets) {
      const card = CARD_INDEX[t.id]!;
      expect(t.tribes).toEqual(card.tribe2 ? [card.tribe, card.tribe2] : [card.tribe]);
      expect(t.tier).toBe(card.tier);
    }
    const heroes = skinTargets(albumOf('hero_skin'), new Set());
    expect(heroes.length).toBeGreaterThan(0);
    expect(heroes.every((h) => h.tribes === undefined && h.tier === undefined)).toBe(true);
  });

  it('an album with no targets (titles) lists nobody', () => {
    expect(skinTargets(albumOf('title'), new Set())).toEqual([]);
  });
});

describe('groupSkinTargets', () => {
  it('by name: one unnamed section with everything, in order', () => {
    expect(groupSkinTargets(targets, 'name')).toEqual([{ key: '', label: '', targets }]);
  });

  it('by tribe: a section per tribe present, A to Z by heading, each A to Z inside; a dual-type minion sits under both', () => {
    const groups = groupSkinTargets(targets, 'tribe');
    expect(groups.map((g) => g.label)).toEqual([...groups.map((g) => g.label)].sort((a, b) => a.localeCompare(b)));
    for (const g of groups) {
      expect(g.label).toBe(TRIBE_LABELS[g.key as keyof typeof TRIBE_LABELS]);
      expect(g.targets.length).toBeGreaterThan(0);
      expect(g.targets.every((t) => t.tribes!.includes(g.key as keyof typeof TRIBE_LABELS))).toBe(true);
      expect(g.targets.map((t) => t.name)).toEqual([...g.targets.map((t) => t.name)].sort((a, b) => a.localeCompare(b)));
    }
    // Every minion is under each of its tribes, and nowhere else.
    expect(groups.reduce((n, g) => n + g.targets.length, 0)).toBe(targets.reduce((n, t) => n + t.tribes!.length, 0));
  });

  it('by tier: Tier 1 upward, every minion under exactly its tier', () => {
    const groups = groupSkinTargets(targets, 'tier');
    const tiers = groups.map((g) => Number(g.label.replace('Tier ', '')));
    expect(tiers).toEqual([...tiers].sort((a, b) => a - b));
    expect(groups.every((g) => g.targets.every((t) => `Tier ${t.tier}` === g.label))).toBe(true);
    expect(groups.reduce((n, g) => n + g.targets.length, 0)).toBe(targets.length);
  });

  it('heroes have no tribe or tier, so those two list nothing', () => {
    const heroes = skinTargets(albumOf('hero_skin'), new Set());
    expect(groupSkinTargets(heroes, 'tribe')).toEqual([]);
    expect(groupSkinTargets(heroes, 'tier')).toEqual([]);
  });
});

describe('filterAlbum with minions ticked', () => {
  it('one ticked: every skin of that minion, owned and missing, and nothing else', () => {
    const owned = new Set([brian[0]!.id]);
    const got = filterAlbum(album, owned, 'all', 'all', undefined, new Set(['blackbelt']));
    expect(got.map((c) => c.id).sort()).toEqual(brian.map((c) => c.id).sort());
    expect(got.some((c) => owned.has(c.id))).toBe(true);
    expect(got.some((c) => !owned.has(c.id))).toBe(true);
  });

  it('several ticked: the skins of all of them', () => {
    const other = targets.find((t) => t.id !== 'blackbelt')!;
    const got = filterAlbum(album, new Set(), 'all', 'all', undefined, new Set(['blackbelt', other.id]));
    expect(got).toHaveLength(brian.length + other.total);
    expect(new Set(got.map((c) => c.target!.id))).toEqual(new Set(['blackbelt', other.id]));
  });

  it('still narrows by the Show tab and the rarity', () => {
    const owned = new Set([brian[0]!.id]);
    const ticked = new Set(['blackbelt']);
    expect(filterAlbum(album, owned, 'owned', 'all', undefined, ticked).map((c) => c.id)).toEqual([brian[0]!.id]);
    expect(filterAlbum(album, owned, 'all', brian[0]!.rarity, undefined, ticked).every((c) => c.rarity === brian[0]!.rarity)).toBe(true);
  });

  it('none ticked (empty, null or left out): the album as before', () => {
    const plain = filterAlbum(album, new Set(), 'all', 'all');
    expect(filterAlbum(album, new Set(), 'all', 'all', undefined, new Set())).toEqual(plain);
    expect(filterAlbum(album, new Set(), 'all', 'all', undefined, null)).toEqual(plain);
  });
});
