import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRun, handCap, type BoardCard, type RunState } from '@game/sim';
import { REFUSED_DROP, refusedForGold, shakeSteps } from './refusedDrop';

const card = (uid: string): BoardCard => ({ uid, cardId: 'pack', attack: 3, health: 3, keywords: [], golden: false }) as unknown as BoardCard;
/** A Shop with one plain minion to buy. */
const shop = (patch: Partial<RunState>): RunState => ({ ...createRun(7), phase: 'recruit', shop: [{ uid: 'o1', cardId: 'pack' }], hand: [], board: [], ...patch }) as RunState;
const BUY = { type: 'buy', uid: 'o1' } as const;

/** R-REFUSED-DROP-01. */
describe('refusedForGold', () => {
  it('is true only when Gold is what stopped the buy', () => {
    expect(refusedForGold(shop({ embers: 0 }), BUY)).toBe(true);
    expect(refusedForGold(shop({ embers: 2 }), BUY)).toBe(true);
    expect(refusedForGold(shop({ embers: 10 }), BUY), 'it can be bought').toBe(false);
  });

  it('stays false when the hand is full, rich or poor', () => {
    const full = shop({ embers: 10 });
    const hand = Array.from({ length: handCap(full) }, (_, i) => card(`h${i}`));
    expect(refusedForGold({ ...full, hand }, BUY)).toBe(false);
    expect(refusedForGold({ ...full, hand, embers: 0 }, BUY)).toBe(false);
  });

  it('leaves the run as it was', () => {
    const run = shop({ embers: 0 });
    const before = JSON.stringify(run);
    refusedForGold(run, BUY);
    expect(JSON.stringify(run)).toBe(before);
  });
});

describe('the feel', () => {
  it('keeps the numbers the owner picked', () => {
    expect(REFUSED_DROP.glideMs).toBe(160);
    expect(REFUSED_DROP.shakePx).toBe(3);
  });

  it('shakes both ways, never past the pick, and ends at rest', () => {
    const s = shakeSteps(3);
    expect(s[0]).toBe(0);
    expect(s.at(-1)).toBe(0);
    expect(Math.max(...s)).toBeGreaterThan(1.5);
    expect(Math.min(...s)).toBeLessThan(-1.5);
    expect(Math.max(...s.map(Math.abs))).toBeLessThanOrEqual(3);
  });
});

/** `Recruit` has no render harness, so the wiring is a source contract, like `strayPress.test.ts`. */
describe('the drop uses it (Recruit.tsx source contract)', () => {
  const src = readFileSync(join(__dirname, 'Recruit.tsx'), 'utf8');

  it('a refused buy and a play onto a full board both go home as refusals, and the full board sounds the deny', () => {
    expect(src).toMatch(/if \(s1 === s0\) \{\s+if \(refusedForGold\(s0, \{ type: 'buy', uid: d\.uid \}\)\) glowGoldShort\(\);\s+return 'refused';/);
    expect(src).toContain("if (run.board.length >= CONFIG.boardMax) { sfx.deny(); return 'refused'; }");
  });

  it('a refusal is never treated as a drop that happened', () => {
    expect(src).toContain('const acted = dropped === true;');
    expect(src).toContain('refused ? REFUSED_DROP.glideMs : getDragFeel().snapMs');
  });
});
