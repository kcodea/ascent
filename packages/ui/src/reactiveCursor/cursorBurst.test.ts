// @vitest-environment jsdom
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const played: { id: string; anchors: unknown; opts: Record<string, unknown> }[] = [];
let canPlay = true;
vi.mock('../fx/playDef', () => ({
  canPlayDefs: () => canPlay,
  playDef: (id: string, anchors: unknown, opts: Record<string, unknown>) => {
    played.push({ id, anchors, opts });
    return () => {};
  },
}));

const { CURSOR_BURST_DEF, burstCursor, tribeBurstPalette } = await import('./cursorBurst');

describe('Reactive Cursor swap burst', () => {
  beforeEach(() => {
    played.length = 0;
    canPlay = true;
    document.documentElement.style.setProperty('--t-beast', '#4ea83b');
  });

  it("plays the owner's workbench def, which exists on disk", () => {
    expect(CURSOR_BURST_DEF).toBe('cursor-swap-burst');
    expect(existsSync(join(__dirname, '..', 'fx', 'defs', `${CURSOR_BURST_DEF}.json`))).toBe(true);
  });

  it('plays at the given screen point, re-coloured to the tribe', () => {
    expect(burstCursor('beast', { x: 120, y: 80 })).toBe(true);
    expect(played).toHaveLength(1);
    const p = played[0]!;
    expect(p.id).toBe('cursor-swap-burst');
    expect(p.anchors).toEqual({ source: { x: 120, y: 80 }, target: { x: 120, y: 80 }, cursor: { x: 120, y: 80 } });
    expect(p.opts.recolor).toEqual(tribeBurstPalette('#4ea83b'));
  });

  it('the palette keeps the hue at the rim and ends on a white core', () => {
    const pal = tribeBurstPalette('#4ea83b');
    expect(pal).toHaveLength(4);
    expect(pal[3]).toBe(0xffffff);
    const g = (n: number) => (n >> 8) & 255, r = (n: number) => n >> 16;
    expect(g(pal[0]!)).toBeGreaterThan(r(pal[0]!)); // green tribe: green rim
  });

  it('does nothing before the mouse has a position, or when effects cannot play', () => {
    expect(burstCursor('beast', null)).toBe(false);
    canPlay = false;
    expect(burstCursor('beast', { x: 1, y: 1 })).toBe(false);
    expect(played).toHaveLength(0);
  });
});
