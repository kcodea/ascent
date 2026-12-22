import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FireBuf, K } from '../felFire/fireMesh';
import { PIECES, type PiecePose } from '../shardStream/shardDraw';
import { drawGather, drawLand, drawMist, drawnIn, ghostPose, piecePose, RISE, RISE_HUES } from './riseDraw';
import { RISE_SLAM } from './riseSound';
import { pairShopRises } from './shopRises';
import { riseTintOf } from './riseFx';
import { RISE_BEAM_TINTS } from '../fx/keywordBeam';

/** R-FX-RISE-RETURN-01 (owner 2026-12-22: "today amplified soft is great. let's build that"). */
const C = { x: 500, y: 400 };
const pose = (j: number, b: number, left: number | null, span: number = RISE.gather, seen = 1): PiecePose => { const o: PiecePose = { x: 0, y: 0, r: 0, s: 0, er: 0, flash: 0 }; piecePose(j, b, left, span, seen, o); return o; };

describe('the pieces', () => {
  it('start as the whole card and end as the whole card, on the frame it lands', () => {
    PIECES.forEach((p, j) => {
      for (const o of [pose(j, 0, null), pose(j, 800, 0), pose(j, 9000, 0)]) {
        expect(o.x).toBeCloseTo(p.c.x, 5); expect(o.y).toBeCloseTo(p.c.y, 5); expect(o.r).toBeCloseTo(0, 5); expect(o.s).toBeCloseTo(1, 5);
      }
    });
  });
  it('hang apart for as long as an Echo takes, and give up in the end', () => {
    const near = pose(0, 800, null), later = pose(0, 5000, null);
    expect(later.x).toBeCloseTo(near.x, 5);
    expect(Math.hypot(near.x - PIECES[0]!.c.x, near.y - PIECES[0]!.c.y)).toBeGreaterThan(60);
    expect(piecePose(0, 800, null, 0, 0, { x: 0, y: 0, r: 0, s: 0, er: 0, flash: 0 })).toBe(false);
  });
  it('come home in the last 240 ms, or in all of a shorter wait', () => {
    expect(pose(3, 600, RISE.home + 1).x).toBeCloseTo(pose(3, 600, null).x, 5);
    expect(drawnIn(null, 380)).toBe(0); expect(drawnIn(0, 380)).toBe(1); expect(drawnIn(100, 100)).toBe(0); expect(drawnIn(0, 100)).toBe(1);
    expect(ghostPose(600, 1, 1).s).toBe(1);
  });
});

describe('the light', () => {
  it('is the same at any frame rate, stays inside its surface, and is lighter on a phone', () => {
    for (const lite of [false, true]) for (let hue = 0; hue < RISE_HUES.length; hue++) {
      const low = new FireBuf(400), high = new FireBuf(400);
      for (let b = 0; b <= 800; b += 20) {
        low.reset(); high.reset();
        const left = 800 - b, w = drawnIn(left, RISE.gather);
        drawMist(low, high, C, b, w, hue, 1, lite); if (left < RISE.gather) drawGather(high, C, left, RISE.gather, w, hue, lite);
        expect(low.n).toBeLessThan(400); expect(high.n).toBeLessThan(400);
      }
      for (let b = 0; b <= RISE.land; b += 10) { low.reset(); drawLand(low, C, b, hue, lite); expect(low.n).toBeLessThan(400); }
      drawLand(low, C, RISE.land + 1, hue, lite);
    }
    const n = [false, true].map((lite) => { const f = new FireBuf(400); drawLand(f, C, 100, 0, lite); return f.n; });
    expect(n[1]).toBeLessThan(n[0]!);
  });
  it('its rings are the card\'s own shape', () => {
    const f = new FireBuf(400);
    drawLand(f, C, 100, 0, false);
    const rings = Array.from({ length: f.n }, (_, i) => i * 20).filter((o) => Math.round(f.v[o + 4]!) === K.SHOCK);
    expect(rings).toHaveLength(2);
    for (const o of rings) { expect(f.v[o + 3]! / f.v[o + 2]!).toBeCloseTo(1.2, 3); expect([f.v[o], f.v[o + 1]]).toEqual([C.x, C.y]); }
  });
});

describe('the sound', () => {
  it('is the slam alone here: no breath, no moan, no bell', () => {
    expect(RISE_SLAM.map((c) => c[1])).toEqual(['fx/ancient-slam']);
    expect(RISE_SLAM[0]![0] + (300 - RISE_SLAM[0]![4] * 1000)).toBe(0); // loudest on the landing
  });
});

describe('the Shop', () => {
  it('matches each fallen body to the one that came back for it', () => {
    const cues = [{ kind: 'death', uid: 'a', cardId: 'x', rise: true }, { kind: 'echo', uid: 'a', cardId: 'x' }, { kind: 'rise', uid: 'a2', cardId: 'x' },
      { kind: 'death', uid: 'b', cardId: 'x', rise: true }, { kind: 'death', uid: 'c', cardId: 'y' }, { kind: 'rise', uid: 'b2', cardId: 'x' },
      { kind: 'death', uid: 'd', cardId: 'z', rise: true }, { kind: 'rise', uid: 'd2', cardId: 'z', rebirth: true }];
    expect([...pairShopRises(cues)]).toEqual([['a', 'a2'], ['b', 'b2']]);
  });
});

describe('the red and blue Rises of the Risen Ancients', () => {
  const el = (own: string, inner = ''): Element => ({ matches: (q: string) => q === `.${own}`, querySelector: (q: string) => (q === `.${inner}` ? {} : null) }) as unknown as Element;
  it('are read off the card itself, so the Shop\'s copy of a fallen body keeps its colour', () => {
    expect(riseTintOf(el('risetint-red'))).toBe('red');
    expect(riseTintOf(el('unit', 'risetint-blue'))).toBe('blue');
    expect(riseTintOf(el('reborncard'))).toBeUndefined();
    const src = readFileSync(new URL('./riseFx.ts', import.meta.url), 'utf8');
    expect(src).toContain("open(uid, o.tint ?? riseTintOf(unit) ?? 'green', speed, f)");
  });
  it('arrive on the same beam as any Rise, in their own colour', () => {
    const def = (id: string): string => readFileSync(new URL(`../fx/defs/${id}.json`, import.meta.url), 'utf8');
    const plain = (id: string): unknown => JSON.parse(def(id), (k, v: unknown) => (/color$/i.test(k) || ['palette', 'id', 'label'].includes(k) ? undefined : v));
    for (const id of Object.values(RISE_BEAM_TINTS)) {
      expect(plain(id), 'only its colours differ: change rise-beam and these two together').toEqual(plain('rise-beam'));
      expect((JSON.parse(def(id)) as { id: string }).id).toBe(id);
      expect(def(id).match(/"coreColor": \d+/)![0]).not.toBe(def('rise-beam').match(/"coreColor": \d+/)![0]);
    }
  });
});

describe('the fight', () => {
  const replay = readFileSync(new URL('../useCombatReplay.ts', import.meta.url), 'utf8');
  it('gathers inside the wait the return already had, and adds nothing to it', () => {
    const at = replay.indexOf('A RISE GATHERS'), part = replay.slice(at, replay.indexOf('setBeatIdx((k) => k + 1), d)', at));
    expect(part).toContain('gatherRise(uid, Math.min(d, gatherMs))');
    expect(part).not.toMatch(/\bd\s*[+-]?=[^=]/);
  });
  it('a seek, a new fight and leaving the fight all end it', () => {
    expect(replay.match(/clearRiseReturns\(\)/g)).toHaveLength(2);
  });
});
