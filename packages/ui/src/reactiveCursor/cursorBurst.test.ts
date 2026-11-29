// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { burstCursor } from './cursorBurst';

describe('Reactive Cursor swap burst', () => {
  it('appends a burst in the tribe colour at the given point, with a ring and sparks', () => {
    const el = burstCursor('dragon', { x: 120, y: 80 })!;
    expect(el).not.toBeNull();
    expect(el.isConnected).toBe(true);
    expect(el.style.left).toBe('120px');
    expect(el.style.top).toBe('80px');
    expect(el.style.getPropertyValue('--burst-c')).toBe('var(--t-dragon)');
    expect(el.querySelectorAll('.cb-ring')).toHaveLength(1);
    expect(el.querySelectorAll('.cb-spark').length).toBeGreaterThan(4);
    expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('does nothing before the mouse has a position', () => {
    expect(burstCursor('beast', null)).toBeNull();
  });

  it('animates only transform and opacity (performance rule: no paint properties in keyframes)', () => {
    const css = readFileSync(join(__dirname, 'cursorBurst.css'), 'utf8');
    const frames = [...css.matchAll(/@keyframes[^{]+\{([\s\S]*?)\n\}/g)].map((m) => m[1]);
    expect(frames.length).toBe(2);
    for (const f of frames) {
      const props = [...f.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      for (const p of props) expect(['transform', 'opacity']).toContain(p);
    }
  });
});
