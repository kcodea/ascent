import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FireBuf, frag } from '../felFire/fireMesh';
import { BRAID_SPEED, braidConfig, resetBraidConfig, setBraidValue } from './braidConfig';
import { BRAID_CLIPS, braidCues, IMPACT_LEAD } from './braidSound';
import { BRAID_FUEL, BRAID_MAX, braidTimes, copyLook, drawBraid, lightAt, planBraid, type Place } from './braidDraw';

const P: Place[] = [{ x: 500, y: 560, hand: false }, { x: 900, y: 560, hand: false }, { x: 1300, y: 900, hand: true }], Z: Place = { x: 960, y: 930, hand: true };
const read = (f: string): string => readFileSync(new URL(f, import.meta.url), 'utf8');

describe('three become one (R-FX-TRIPLE-BRAID-01)', () => {
  it('turns gold at 0.66 s, at the 205% he set', () => {
    const t = braidTimes(3);
    expect(Math.round(t.gild)).toBe(658);
    expect(t.leave.map(Math.round)).toEqual([20, 90, 160]);
    expect(t.end).toBeLessThan(1100);
    expect(braidTimes(2).gild).toBeLessThan(t.gild);
  });
  it('the speed moves everything together: the copies, the gold and the sounds', () => {
    setBraidValue('speed', 190);
    try { expect(Math.round(braidTimes(3).gild)).toBe(709); expect(braidCues(3)[3]!.at + IMPACT_LEAD).toBe(braidTimes(3).gild); }
    finally { resetBraidConfig(); }
    expect(braidConfig()).toEqual(BRAID_SPEED);
  });
  it('each light leaves from its own copy, and all meet in the card as it turns gold', () => {
    const pl = planBraid(3);
    P.forEach((p, i) => {
      const at = lightAt(P, Z, i, pl.a[i]! + 50)!, end = lightAt(P, Z, i, pl.gild)!;
      expect(Math.hypot(at.x - p.x, at.y - p.y)).toBeLessThan(6);
      expect(Math.hypot(end.x - Z.x, end.y - Z.y)).toBeLessThan(1);
      expect(lightAt(P, Z, i, pl.a[i]!)).toBeNull();
    });
  });
  it('they move smoothly: never a jump, so never a jagged line', () => {
    const pl = planBraid(3);
    for (let i = 0; i < 3; i++) for (let t = pl.a[i]! + 60; t < pl.out - 10; t += 8) {
      const a = lightAt(P, Z, i, t - 8)!, b = lightAt(P, Z, i, t)!, c = lightAt(P, Z, i, t + 8)!;
      expect(Math.hypot(a.x + c.x - 2 * b.x, a.y + c.y - 2 * b.y)).toBeLessThan(3);
    }
  });
  it('a copy stands whole until its turn, and is gone when its light is on its way', () => {
    const pl = planBraid(3), o = { s: 1, a: 1, hot: 0, glow: 0 };
    expect(copyLook(pl, 2, 0, o)).toMatchObject({ s: 1, a: 1, hot: 0 });
    expect(copyLook(pl, 2, pl.a[2]! + 121, o).s).toBe(0);
  });
  it('is one draw that always fits, with nothing left at the end', () => {
    const buf = new FireBuf(BRAID_MAX + 500), pl = planBraid(3);
    let most = 0;
    for (let t = 0; t < pl.end; t += 16) { buf.reset(); drawBraid(buf, pl, P, Z, t); most = Math.max(most, buf.n); expect(buf.v.slice(0, buf.n * 20).every(Number.isFinite)).toBe(true); }
    expect(most).toBeGreaterThan(200);
    expect(most).toBeLessThan(BRAID_MAX);
    buf.reset(); drawBraid(buf, pl, P, Z, pl.end); expect(buf.n).toBe(0);
    expect(frag(BRAID_FUEL)).toContain('k == 19');
  });
  it("sounds: the triple's own two, a whoosh as each copy leaves and one impact on the gold", () => {
    const cues = braidCues(3), t = braidTimes(3), def = JSON.parse(read('../fx/defs/gild-trail.json')) as { layers: { primitive: string; params: { clip: string; gain: number; pitch: number } }[] };
    const was = def.layers.filter((l) => l.primitive === 'sound').map((l) => [l.params.clip, l.params.gain, l.params.pitch]);
    expect([cues[0]!, cues[3]!].map((c) => [c.clip, c.gain, c.rate])).toEqual(was);
    expect(cues.slice(0, 3).map((c) => c.at)).toEqual(t.leave);
    expect(cues[3]!.at + IMPACT_LEAD).toBe(t.gild);
    expect(BRAID_CLIPS).toEqual(was.map((w) => w[0]));
  });
  it('the Shop plays every set, keeps the copy let go of or picked, and holds the rows until the copies have left', () => {
    const shop = read('../Recruit.tsx');
    expect(shop).toContain('if (el && playGildTrail(g.sources, el, n)) rewardAfter = Math.max(rewardAfter, braidGoldMs(g.sources.length, ++n));');
    expect(shop).toContain('holdSlides(document.querySelectorAll(FLIP_SEL_WARBAND), gildHoldMsRef.current);');
    expect(shop).toContain('if (hold > 0) window.setTimeout(release, hold); else release();');
    expect(shop).toContain('if ((s1.triplesMade ?? 0) > triples0) gildCopyRef.current = {');
    expect(shop).toContain('onPicked(run.discover?.[i],');
    expect(read('../Game.tsx')).toContain('warmBraid();');
  });
});
