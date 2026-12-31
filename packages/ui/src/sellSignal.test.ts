import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boardDropZone } from './dragDecision';

const read = (f: string): string => readFileSync(join(__dirname, f), 'utf8');
const recruit = read('Recruit.tsx');
const css = read('styles.css');

describe('the sell line (R-SELL-LINE-01)', () => {
  it('sells above the line, whatever lies there', () => {
    expect(boardDropZone(400, 417, true, 'tavern')).toBe('tavern');
    expect(boardDropZone(100, 417, true, null)).toBe('tavern');
    expect(boardDropZone(430, 440, true, 'warband')).toBe('tavern'); // a line tuned down into the row
  });
  it('is still the row below the line, though the Shop box reaches down there', () => {
    expect(boardDropZone(417, 417, true, 'tavern')).toBe('warband');
    expect(boardDropZone(500, 417, true, 'tavern')).toBe('warband');
    expect(boardDropZone(900, 417, true, 'hand')).toBe('hand');
    expect(boardDropZone(500, 417, true, null)).toBeNull();
  });
  it('never turns a place into a sale once time is up', () => {
    expect(boardDropZone(100, 417, false, null)).toBeNull();
  });
  it('is read by both the preview and the release', () => {
    expect(recruit).toContain('boardDropZone(e.clientY, wbTop, !timeUp, zoneAtCached(e.clientX, e.clientY))');
    expect(recruit).toContain('boardDropZone(e.clientY, wbTop, !timeUp, zoneAt(e.clientX, e.clientY))');
  });
});

describe('the sell signal (R-SELL-SIGNAL-01)', () => {
  it('asks what the release asks', () => {
    const line = /const willSell = .*;/.exec(recruit)?.[0] ?? '';
    for (const part of ["drag.source === 'board'", "overZone === 'tavern'", '!drag.view.spell', '!timeUp', '!drag.strayPress', '!snapping']) expect(line).toContain(part);
  });
  it('fades both ways and only ever animates opacity', () => {
    expect(css).toMatch(/\.sellsig \{[^}]*opacity: 0; transition: opacity/);
    expect(css).toMatch(/\.sellsig \{[^}]*z-index: 0;/); // behind the frame, like the hover glow
    expect(css).toContain('.dragcard.willsell .sellsig { opacity: 1; ');
    expect(css).toContain('@keyframes sellpulse { from { opacity: 1; } to { opacity: var(--sg-low); } }');
  });
  it('does not stay on the copy a sale plays on', () => {
    expect(read('moveFx/moveFx.ts')).toContain("el.classList.remove('willsell')");
  });
});
