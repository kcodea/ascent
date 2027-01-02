import { describe, expect, it } from 'vitest';
import { DISCOVER_LOOKS } from './discoverLook';
import { arc, LIGHT_LANDS, LIGHT_MS } from './discoverMoves';
import type { Look } from './look';

describe('R-DISCOVER-ENTER-01: the Discover\'s lights', () => {
  const spot = (x: number, y: number): Parameters<typeof arc>[0] => ({ x, y, rx: 90, ry: 108, k: 1 });
  it('are drawn over the dialog and gone in about a second', () => {
    for (const l of Object.values(DISCOVER_LOOKS) as Look[]) { expect(l.above).toBe(true); expect(l.ms).toBeLessThanOrEqual(1000); }
    expect(DISCOVER_LOOKS['discover-light'].steps.find((s) => s.move === 'opening')!.at).toBe(LIGHT_LANDS);
    expect(LIGHT_LANDS).toBeLessThan(LIGHT_MS);
  });
  it('go from the giver to the option, over the top of both, and only bend when they come down from the title', () => {
    const P = arc(spot(1370, 580), spot(700, 555), 0, 190), down = arc(spot(960, 260), spot(700, 555), 0, 190);
    expect(P(0)).toEqual([1370, 580]);
    expect(P(1)).toEqual([700, 555]);
    expect(P(0.5)[1]).toBeLessThan(500);
    for (let u = 0; u <= 1; u += 0.1) expect(down(u)[1]).toBeGreaterThanOrEqual(259);
  });
});
