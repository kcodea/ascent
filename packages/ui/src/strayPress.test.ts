import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isStrayPress, STRAY_PRESS_MS } from './strayPress';

/**
 * R-STRAY-PRESS-SELL-01. The gaps below are real ones, release to next press, from the 1,372 replays stored on
 * 2026-12-17 (46,719 sells).
 */
describe('isStrayPress', () => {
  const drop = { uid: 'ale', at: 1000 };

  it('catches the three recorded accidents: another minion grabbed 49, 58 and 60 ms after a spell was let go', () => {
    for (const gap of [49, 58, 60]) expect(isStrayPress(drop, 'valyou', 1000 + gap), `${gap} ms`).toBe(true);
  });

  it('never catches the fastest real sells of another minion (113 ms and up)', () => {
    for (const gap of [113, 116, 119, 237]) expect(isStrayPress(drop, 'valyou', 1000 + gap), `${gap} ms`).toBe(false);
  });

  it('never catches the minion that was just dropped, however fast (play it, sell it)', () => {
    for (const gap of [0, 40, 66, 80]) expect(isStrayPress(drop, 'ale', 1000 + gap), `${gap} ms`).toBe(false);
  });

  it('is off with no earlier drop, at the cutoff itself, and for a clock that ran backwards', () => {
    expect(isStrayPress(null, 'valyou', 1010)).toBe(false);
    expect(isStrayPress(drop, 'valyou', 1000 + STRAY_PRESS_MS)).toBe(false);
    expect(isStrayPress(drop, 'valyou', 990)).toBe(false);
  });
});

/** `Recruit` has no render harness, so the wiring is a source contract, like `dragSession.test.ts`. */
describe('the sell drop honours it (Recruit.tsx source contract)', () => {
  const src = readFileSync(join(__dirname, 'Recruit.tsx'), 'utf8');

  it('the press is judged by the input clock and carried on the drag', () => {
    expect(src).toContain('isStrayPress(lastDropRef.current, uid, e.timeStamp)');
    expect(src).toContain('lastDropRef.current = { uid: d.uid, at: e.timeStamp };');
  });

  it('a stray press returns before the only sell dispatch, so the card springs back', () => {
    const guard = src.indexOf("if (d.strayPress && d.source === 'board' && zone === 'tavern') return false;");
    const sell = src.indexOf("dispatch({ type: 'sell', uid: d.uid });");
    expect(guard).toBeGreaterThan(-1);
    expect(sell).toBeGreaterThan(guard);
    expect(src.split("dispatch({ type: 'sell'").length - 1, 'one sell dispatch in the screen').toBe(1);
  });
});
