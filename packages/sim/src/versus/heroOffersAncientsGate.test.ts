import { describe, expect, it } from 'vitest';
// ONLY the Worker's entry: this file must never import '@game/sim' or '../ancientsRelease', or the full gate gets
// installed and the test stops modelling the Worker bundle (owner report 2026-12-06: Runesmith dealt in Duos).
import { versusDisjointHeroOffers } from './server';
import { HEROES_WITHOUT_ANCIENTS } from '../ancientsSwitch';

describe('the Worker deal (versus/server only) never offers a hero without Ancients', () => {
  it('Versus 1v1, Group and Duos deals across many seeds hold no Runesmith / Guardian', () => {
    expect(HEROES_WITHOUT_ANCIENTS.size).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (let k = 1; k <= 300; k++) {
      for (const duos of [false, true]) {
        const seats = [0, 1, 2, 3].map((i) => ({ heroSeed: k * 7919 + i * 104729, runSeed: k * 31 + i }));
        for (const offer of versusDisjointHeroOffers(seats, 'set2', undefined, { duos })) for (const id of offer) seen.add(id);
      }
    }
    for (const id of HEROES_WITHOUT_ANCIENTS) expect(seen.has(id), id).toBe(false);
  });
});
