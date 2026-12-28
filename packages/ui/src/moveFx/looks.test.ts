import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isLook, type Look, type LookId, LOOKS, SMART_HIT } from './looks';
import { lightAt, poseAt } from './moveFx';
import { MOVES } from './moves';

const src = (f: string): string => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const BOARD = [
  'click-puff', 'coins', 'cursor-swap-burst', 'end-turn', 'final-countdown-tick', 'freeze-blast', 'freeze-break', 'gold-fuse-break', 'refresh', 'sell', 'shop-tier-up', 'smart-refresh',
] as const satisfies readonly LookId[];
const all = BOARD.map((id): [LookId, Look] => [id, LOOKS[id]]);

describe('R-FX-BOARD-LOOKS-01: the board and Gold effects as Mike picked them', () => {
  it('all twelve are made of moves that exist, and each is gone in about a second', () => {
    for (const [id, l] of all) {
      for (const s of l.steps) expect(MOVES[s.move], `${id} ${s.move}`).toBeDefined();
      expect(l.ms / l.pace, id).toBeLessThanOrEqual(1550);
      expect(l.ms / l.pace, id).toBeGreaterThan(250);
    }
    expect(isLook('strike-impact')).toBe(false);
    expect(isLook('toString')).toBe(false);
  });
  it('a thing that moves is back at rest when its effect ends', () => {
    for (const [id, l] of all) {
      if (id === 'sell') continue;
      for (const on of ['S', 'T', 'top'] as const) {
        const p = poseAt(l.steps, on, l.ms, 0);
        expect([p.s, p.x, p.y, p.r, p.a], `${id} ${on}`).toEqual([1, 0, 0, 0, 1]);
        expect(lightAt(l.steps, on, l.ms, 0).a, `${id} ${on}`).toBe(0);
      }
    }
  });
  it('the sold card turns to light first, then it is gone for good', () => {
    const { steps, ms } = LOOKS.sell as Look;
    expect(lightAt(steps, 'T', 60, 0).a).toBeGreaterThan(0.3);
    expect(poseAt(steps, 'T', 60, 0).a).toBe(1);
    expect(poseAt(steps, 'T', ms - 1, 0).a).toBe(0);
  });
  it('a sale is over in 60% of the time it was drawn at', () => {
    const { ms, pace } = LOOKS.sell as Look;
    expect(ms / pace).toBeCloseTo(ms * 0.6, 5);
  });
  it('the click on the table is a small puff: 30% of the size it was drawn at', () => {
    expect(LOOKS['click-puff'].size).toEqual([26 * 0.3, 26 * 0.3]);
  });
  it('the arrow grows with the bubble, then the bubble bursts', () => {
    const { steps } = LOOKS['shop-tier-up'] as Look, burst = Math.min(...steps.filter((s) => s.move === 'fly').map((s) => s.at));
    expect(poseAt(steps, 'top', burst - 60, 0).s).toBeGreaterThan(1.2);
    expect(poseAt(steps, 'T', burst - 60, 0).s).toBe(1); // the gem itself waits for the burst
  });
  it('the Upgrade bursts within half a second', () => {
    const { steps, pace } = LOOKS['shop-tier-up'] as Look;
    expect(steps.find((s) => s.move === 'fly')!.at / pace).toBeLessThan(500);
  });
  it('Refresh is one ripple, and it bends the table alone, never the cost or the rest of the UI', () => {
    const l = LOOKS.refresh as Look;
    expect(l.steps.filter((s) => s.move === 'ripple').map((s) => s.p.n)).toEqual([1]);
    expect(l.low).toBe(true);
    expect(src('moveFx/moveFx.ts')).toContain('z: look.low ? LENS_LOW_Z : LENS_Z');
    expect(src('moveFx/moveFx.ts')).toContain('const LENS_LOW_Z = 1;');
  });
  it('Thaw: small shards and a light mist that stays near its card', () => {
    const { steps } = LOOKS['freeze-break'] as Look, of = (m: string) => steps.find((s) => s.move === m)!.p;
    expect(of('fly').s).toBe(0.75);
    expect([of('mistring').far, of('mistring').al]).toEqual([1.61, 0.8]);
  });
  it('Smart Refresh swaps the cards on the frame the first thread lands', () => {
    expect(LOOKS['smart-refresh'].steps.find((s) => s.move === 'ripple')!.at).toBe(SMART_HIT);
  });
  it('the buttons, the sale and the thaw play them, and the old press effects are gone', () => {
    expect(src('RefreshButton.tsx')).toContain("playLook('refresh'");
    expect(src('EndTurnButton.tsx')).toContain("playLook('end-turn'");
    expect(src('FreezeButton.tsx')).toContain("playLook('freeze-break'");
    expect(src('Recruit.tsx')).toContain('playSold(dropRectsRef.current.sold, a.at)');
    expect(src('fx/playDef.ts')).toContain('playBoardLook(id, anchors, opts) ?? playDefInner(id, anchors, opts)');
    for (const f of ['RefreshButton.tsx', 'EndTurnButton.tsx']) expect(src(f)).not.toContain('impact-dust');
  });
});
