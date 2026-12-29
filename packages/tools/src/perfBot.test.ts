import { describe, expect, it } from 'vitest';
import { createLobbyRun, playableHeroes, type RunState } from '@game/sim';
import { assertMoved, playRun } from './perfBot';

/** R-PERF-CHECK-ALIVE-01: the speed checks play whole games, and a bot that cannot move fails the check. */
describe('the speed check bot', () => {
  const heroes = playableHeroes().map((h) => h.id);

  it('plays every hero past the Runeforge without getting stuck', () => {
    let deepest = 0;
    heroes.forEach((h, i) => {
      const r = playRun(2000 + i, h);
      expect(r.dispatches, h).toBeLessThan(2000);
      deepest = Math.max(deepest, r.waves);
    });
    expect(deepest).toBeGreaterThan(9); // past both forges (turns 6 and 9)
  }, 60_000);

  it('plays a lobby game past the Ancient awakening', () => {
    let deepest = 0;
    for (const seed of [4100, 4101, 4102]) deepest = Math.max(deepest, playRun(seed, 'warden', (s, h) => createLobbyRun(s, h)).waves);
    expect(deepest).toBeGreaterThan(9);
  }, 60_000);

  it('a refused End Turn stops the check, naming the hero and the round', () => {
    const run = { heroId: 'warden', seed: 7, wave: 6 } as RunState;
    expect(() => assertMoved(run, run, { type: 'faceOmen' }, new Set())).toThrow(/stuck \(hero warden, seed 7, round 6/);
    expect(() => assertMoved(run, run, { type: 'upgrade' }, new Set())).not.toThrow(); // refused once: the bot tries something else
    expect(() => assertMoved(run, { ...run }, { type: 'faceOmen' }, new Set())).not.toThrow();
  });

  it('is deterministic', () => {
    expect(playRun(5, heroes[0]!)).toEqual(playRun(5, heroes[0]!));
  });
});
