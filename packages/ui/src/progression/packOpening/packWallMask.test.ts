import { describe, expect, it } from 'vitest';
import { paintWallMask } from './packTextures';

/** A canvas that records what was drawn on it (jsdom has no 2d context). */
function fakeCanvas(width: number, height: number): { c: HTMLCanvasElement; ops: string[] } {
  const ops: string[] = [];
  const g = {
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    clearRect: () => ops.push('clear'),
    fillRect: (x: number, y: number, w: number, h: number) => ops.push(`fill ${g.fillStyle} ${x},${y},${w},${h} ${g.globalCompositeOperation}`),
    drawImage: (src: unknown, x: number, y: number, w: number, h: number) => ops.push(`draw ${src === body.c ? 'body' : 'other'} ${x},${y},${w},${h} ${g.globalCompositeOperation}`),
  };
  return { c: { width, height, getContext: () => g } as unknown as HTMLCanvasElement, ops };
}
const body = fakeCanvas(600, 800);

describe('R-PACK-ART-02: the dark wall behind the pack is cut to the wrapper body\'s own outline', () => {
  it('fills the wall, then keeps only where the body is painted (its alpha), over the whole canvas', () => {
    const wall = fakeCanvas(300, 400);
    expect(paintWallMask(body.c, wall.c)).toBe(wall.c);
    expect(wall.ops).toEqual(['clear', 'fill #fff 0,0,300,400 source-over', 'draw body 0,0,300,400 destination-in']);
  });

  it('a repaint (the wrapper art arriving) starts from a cleared canvas, so an old, wider outline never stays', () => {
    const wall = fakeCanvas(300, 400);
    paintWallMask(body.c, wall.c);
    paintWallMask(body.c, wall.c);
    expect(wall.ops.filter((o) => o === 'clear')).toHaveLength(2);
    expect(wall.ops[3]).toBe('clear');
  });
});
