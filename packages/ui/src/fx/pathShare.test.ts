import { describe, expect, it } from 'vitest';
import { publishPath, readPath, retirePath } from './pathShare';
import { beamArcPoint, makeBeamBuffers, writeBeamMesh } from './beamGeometry';

describe('a layer sharing its path with its siblings', () => {
  it('the first publisher owns the effect\'s path until it retires', () => {
    const root = {}, first = {}, second = {};
    expect(readPath(root)).toBeUndefined();
    publishPath(root, first, 0, 0, 100, 0, 0.2, 0.5);
    publishPath(root, second, 9, 9, 9, 9, 9, 9); // a second beam does not steal it
    expect(readPath(root)).toMatchObject({ tx: 100, arc: 0.2, reach: 0.5 });
    publishPath(root, first, 0, 0, 100, 0, 0.2, 0.9);
    expect(readPath(root)!.reach).toBe(0.9);
    retirePath(root, second); // not the owner: nothing happens
    expect(readPath(root)).toBeDefined();
    retirePath(root, first);
    expect(readPath(root)).toBeUndefined();
    publishPath(undefined, first, 0, 0, 1, 1, 0, 0); // no root (a bare spawn): a no-op
    expect(readPath(undefined)).toBeUndefined();
  });

  it('beamArcPoint is the centreline the beam strip is laid on', () => {
    const buf = makeBeamBuffers();
    const segs = 12, arc = 0.24;
    writeBeamMesh(buf, 100, 400, 700, 150, { width: 40, segments: segs, waver: 0, arc }, 0);
    for (let i = 0; i <= segs; i++) {
      const cx = (buf.position[i * 4]! + buf.position[i * 4 + 2]!) / 2, cy = (buf.position[i * 4 + 1]! + buf.position[i * 4 + 3]!) / 2;
      const p = beamArcPoint(100, 400, 700, 150, arc, i / segs);
      expect(p.x).toBeCloseTo(cx, 3);
      expect(p.y).toBeCloseTo(cy, 3);
    }
    expect(beamArcPoint(5, 5, 5, 5, 0.3, 0.5)).toEqual({ x: 5, y: 5 }); // no length, no bow
  });
});
