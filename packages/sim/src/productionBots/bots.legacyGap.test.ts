import { describe, it, expect } from 'vitest';
import { createRun, reduce, type RunState } from '../index';
import { DEFAULT_BOT } from '../bots/index';
import { playOut, winsOf } from './botsTestKit';

describe('difficulty is budget, never information', () => {
  it('expert is far stronger than the legacy greedy policy — measured against it, not against a threshold', () => {
    // The previous version of this test carried this title but never ran the legacy policy: it checked easy and
    // expert against an absolute wins floor (2.5) and called that "far stronger than legacy". Now the legacy
    // greedy bot (`bots/index.ts`, the balance report's default) plays the SAME seeds and the claim is the
    // comparison itself. Six seeds resolve only a LARGE effect — measured 2026-09-15 over 8 seeds: legacy 2.63
    // wins, expert 8.75 — so the assertion is a wide gap, not a fine ordering (`npm run bot:ladder` is where
    // fine-grained claims belong). A regression that halves expert would still trip it.
    const seeds = [1, 2, 3, 4, 5, 6];
    const legacy = (seed: number): number => {
      let s: RunState = createRun(seed, 'drakko');
      let guard = 0;
      while (s.phase !== 'gameover' && s.phase !== 'victory' && guard++ < 5000) {
        const next = reduce(s, DEFAULT_BOT.act(s));
        if (next === s) break;
        s = next;
      }
      return winsOf(s);
    };
    const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
    const legacyMean = mean(seeds.map(legacy));
    const expertMean = mean(seeds.map((s) => winsOf(playOut(s, 'expert').run)));
    expect(expertMean, `expert ${expertMean.toFixed(2)} vs legacy ${legacyMean.toFixed(2)} — the gap collapsed`).toBeGreaterThan(legacyMean + 2);
  }, 240_000);
});
