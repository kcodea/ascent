/** EVERY PLAYABLE HERO HAS A SELECTION LINE (R-HERO-LINE-01): `sfx.heroSelect` is silent, with no error, when a clip is missing. */
import { describe, expect, it } from 'vitest';
import { playableHeroes } from '@game/sim';

const CLIPS = new Set(Object.keys(import.meta.glob('./audio/heroes/*.mp3')).map((k) => k.slice('./audio/heroes/'.length, -'.mp3'.length)));

describe('hero selection lines (R-HERO-LINE-01)', () => {
  it('every hero a player can be offered, Duos heroes included, has a spoken line', () => {
    const heroes = [...playableHeroes(), ...playableHeroes(undefined, { duos: true })];
    expect(heroes.some((h) => h.duosOnly)).toBe(true);
    expect([...new Set(heroes.filter((h) => !CLIPS.has(h.id)).map((h) => h.id))]).toEqual([]);
  });
});
