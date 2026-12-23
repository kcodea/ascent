import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { benchFight, fightBenchSummary, fightNumbers, FIGHT_VARIANTS } from './fightBench';

/** R-PHONE-FIGHT-BENCH-01: `?fightbench=1` plays one fixed heavy fight several ways on the phone itself. */
describe('the fight bench', () => {
  it('reports the average, and the worst two seconds an average hides', () => {
    const steady = Array.from({ length: 600 }, () => 1000 / 60);
    const dip = Array.from({ length: 60 }, () => 1000 / 30);
    const n = fightNumbers([...steady, ...dip, ...steady], [4, 6]);
    expect(n.fps).toBe(57);
    expect(n.low).toBe(30);
    expect([n.over50, n.worst, n.busy, n.frames]).toEqual([0, 33, 5, 1260]);
    expect(n.late).toBeCloseTo(4.8, 1);
  });
  it('an empty recording reads as zero, not as a crash', () => {
    expect(fightNumbers([], [])).toEqual({ fps: 0, low: 0, late: 0, over50: 0, worst: 0, busy: 0, frames: 0 });
  });
  it('is the same heavy fight every time', () => {
    const a = benchFight();
    expect(a.events.length).toBeGreaterThan(150);
    expect(benchFight().events).toEqual(a.events);
  });
  it('starts and ends on the untouched game, so heat and noise show', () => {
    for (const v of [FIGHT_VARIANTS[0]!, FIGHT_VARIANTS.at(-1)!]) expect([v.diag, v.css]).toEqual([undefined, undefined]);
    const r = fightNumbers([16, 17], [3]);
    const text = fightBenchSummary({ full: r }, 'x');
    expect(text.split('\n')).toHaveLength(FIGHT_VARIANTS.length + 1);
    expect(text).toMatch(/No effects: did not run/);
  });
  it('a normal load never fetches it', () => {
    const game = readFileSync(new URL('./Game.tsx', import.meta.url), 'utf8');
    expect(game).toMatch(/const FightBenchCard = lazy\(\(\) => import\('\.\/FightBenchCard'\)\)/);
    expect(game).toMatch(/\{FIGHT_BENCH_ON && <Suspense/);
    expect(readFileSync(new URL('./introFilm.ts', import.meta.url), 'utf8')).toMatch(/automated: .*FIGHT_BENCH_ON/); // the film never covers it
  });
});
