import { describe, expect, it } from 'vitest';
import type { PerfBucket } from './perfMonitor';
import { gameStarted, perfGameSpan } from './perfGameSpan';

/** R-PERF-REPORT-EACH-GAME-01: every finished game of a sitting sends its own speed report, holding only its own seconds. */
const secs = (from: number, to: number): PerfBucket[] => Array.from({ length: to - from }, (_, i) => ({ t: (from + i + 1) * 1000, hidden: false }) as PerfBucket);

describe('one speed report per finished game', () => {
  it('two games in one sitting give two reports, each with only its own seconds', () => {
    const span = perfGameSpan();
    span.start(10_000); // ten seconds of menus first
    const first = span.take(secs(0, 70), 45)!;
    expect([first[0]!.t, first.length]).toEqual([11_000, 60]);
    expect(span.take(secs(0, 71), 45), 'the same game is never sent twice').toBeNull();
    span.start(80_000);
    const second = span.take(secs(0, 180), 45)!;
    expect([second[0]!.t, second.length]).toEqual([81_000, 100]);
  });

  it('a very short game sends nothing', () => {
    const span = perfGameSpan();
    span.start(0);
    expect(span.take(secs(0, 20), 45)).toBeNull();
  });

  it('a new run, a Continue and a same-seed rematch start a game; a phase change and the end do not', () => {
    const shop = { seed: 1, phase: 'recruit' };
    expect(gameStarted(null, shop)).toBe(true);
    expect(gameStarted(shop, { seed: 2, phase: 'recruit' })).toBe(true);
    expect(gameStarted({ seed: 1, phase: 'gameover' }, shop)).toBe(true);
    expect(gameStarted(shop, { seed: 1, phase: 'combat' })).toBe(false);
    expect(gameStarted(shop, { seed: 1, phase: 'gameover' })).toBe(false);
  });
});
