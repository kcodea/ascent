import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOSE_AFTER_MS, loseContextSoon } from './glRelease';

// THE GAME START NEVER FLASHES WHITE (R-START-FLASH-01, owner 2026-11-30: "im still getting the white flashes in the start game
// animation"). A WebGL context force-lost in the same frame as its canvas left the page gave one whole frame of pure white, three
// times a game start (the location reveal ending, the hero's frame finishing its opening, Good Luck ending). Measured on a
// production bench build; gone with the loss held back. These pin the helper and that nothing on screen loses a context directly.

afterEach(() => { vi.useRealTimers(); });

function fakeGl(lost = false): { gl: WebGL2RenderingContext; lose: ReturnType<typeof vi.fn> } {
  const lose = vi.fn();
  const gl = { getExtension: (n: string) => (n === 'WEBGL_lose_context' ? { loseContext: lose, restoreContext: vi.fn() } : null), isContextLost: () => lost } as unknown as WebGL2RenderingContext;
  return { gl, lose };
}

describe('the game start never flashes white (R-START-FLASH-01)', () => {
  it('a context is lost only once its canvas has been off the screen for a while, never in the same frame', () => {
    vi.useFakeTimers();
    const { gl, lose } = fakeGl();
    loseContextSoon(gl);
    expect(lose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(LOSE_AFTER_MS - 1);
    expect(lose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(lose).toHaveBeenCalledTimes(1);
    expect(LOSE_AFTER_MS).toBeGreaterThanOrEqual(100); // several frames, even at 60 Hz
  });

  it('nothing, an already lost context, or one with no extension: no throw, no second loss', () => {
    vi.useFakeTimers();
    expect(() => loseContextSoon(null)).not.toThrow();
    const { gl, lose } = fakeGl(true);
    loseContextSoon(gl);
    vi.advanceTimersByTime(LOSE_AFTER_MS);
    expect(lose).not.toHaveBeenCalled();
    const bare = { getExtension: () => null, isContextLost: () => false } as unknown as WebGL2RenderingContext;
    expect(() => loseContextSoon(bare)).not.toThrow();
  });

  it('no on-screen canvas loses its context directly: every one goes through loseContextSoon', () => {
    const SRC = join(__dirname, '..');
    const walk = (dir: string, out: string[] = []): string[] => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p, out);
        else if (/\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p)) out.push(p);
      }
      return out;
    };
    // popIn.ts: a throwaway canvas that is never on the page (it only reads the GPU's name).
    const ALLOW = new Set(['locationReveal/glRelease.ts', 'popIn.ts']);
    const offenders = walk(SRC)
      .map((f) => relative(SRC, f).replace(/\\/g, '/'))
      .filter((f) => !ALLOW.has(f) && /\.loseContext\(\)/.test(readFileSync(join(SRC, f), 'utf8')));
    expect(offenders).toEqual([]);
  });
});
