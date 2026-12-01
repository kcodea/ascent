/**
 * THE ONE-MINION PICKER'S MODEL (owner 2026-11-30: "a dropdown with search bar where you can actually search all skins
 * related to a single minion, both owned and not owned"). `skinTargets` lists the minions an album has skins for;
 * `filterAlbum`'s `targetId` keeps one minion's skins, owned and missing alike.
 */
import { describe, expect, it } from 'vitest';
import { albumOf, filterAlbum, skinTargets } from './collectionModel';

const album = albumOf('minion_skin');
const brian = album.filter((c) => c.target?.id === 'blackbelt');

describe('skinTargets', () => {
  it('lists each minion once, A to Z, with every skin it has in the album', () => {
    const targets = skinTargets(album, new Set());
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
    const targets = skinTargets(album, new Set([brian[0]!.id]));
    expect(targets.find((x) => x.id === 'blackbelt')!.owned).toBe(1);
    expect(targets.filter((x) => x.id !== 'blackbelt').every((x) => x.owned === 0)).toBe(true);
  });

  it('an album with no targets (titles) lists nobody', () => {
    expect(skinTargets(albumOf('title'), new Set())).toEqual([]);
  });
});

describe('filterAlbum with one minion picked', () => {
  it('keeps every skin of that minion, owned and missing, and nothing else', () => {
    const owned = new Set([brian[0]!.id]);
    const got = filterAlbum(album, owned, 'all', 'all', undefined, 'blackbelt');
    expect(got.map((c) => c.id).sort()).toEqual(brian.map((c) => c.id).sort());
    expect(got.some((c) => owned.has(c.id))).toBe(true);
    expect(got.some((c) => !owned.has(c.id))).toBe(true);
  });

  it('still narrows by the Show tab and the rarity', () => {
    const owned = new Set([brian[0]!.id]);
    expect(filterAlbum(album, owned, 'owned', 'all', undefined, 'blackbelt').map((c) => c.id)).toEqual([brian[0]!.id]);
    expect(filterAlbum(album, owned, 'all', brian[0]!.rarity, undefined, 'blackbelt').every((c) => c.rarity === brian[0]!.rarity)).toBe(true);
  });

  it('no minion picked: the album as before', () => {
    expect(filterAlbum(album, new Set(), 'all', 'all', undefined, null)).toEqual(filterAlbum(album, new Set(), 'all', 'all'));
  });
});
