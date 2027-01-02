import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HERO_AIM_DEF_ID, LOOKS, eyeOf, lookOf, type AimLook } from './looks';
import { HEAD_LEN, buildPath, outline, project, seatTip, FRAMES } from './shape';

// R-AIM-POINTER-01 (owner 2027-01-01): the three hard light targeting pointers.
const src = (f: string): string => readFileSync(new URL(f, import.meta.url), 'utf8');
const NO = { x: 0, y: 0 };
const AIMS = [[{ x: -600, y: 170 }, { x: -450, y: 60 }], [{ x: -600, y: 170 }, { x: 500, y: 40 }], [{ x: 70, y: 260 }, { x: 180, y: -250 }], [{ x: 70, y: 260 }, { x: -800, y: -400 }]] as const;
const at = (look: AimLook, [A, B]: (typeof AIMS)[number]) => {
  const v = LOOKS[look], z = v.size * v.head, { path } = buildPath(A, seatTip(B, eyeOf(v)), v, NO, HEAD_LEN[v.tip] * z * 0.9);
  return { v, z, path, rows: outline(v, path.len, z, 1) };
};

describe('the targeting pointers', () => {
  it('each kind of aim has its own pointer, and anything else gets the everyday blue one', () => {
    expect([lookOf('spell-target'), lookOf(HERO_AIM_DEF_ID), lookOf('ruby-target'), lookOf('whatever')]).toEqual(['spell', 'hero', 'ruby', 'spell']);
  });
  it.each(['spell', 'hero', 'ruby'] as const)('%s: the drawn tip is exactly under the cursor, wherever it is', (look) => {
    for (const aim of AIMS) {
      const { v, path } = at(look, aim), o = FRAMES * 12, p = project(path.f[o]!, path.f[o + 1]!, path.f[o + 2]!, eyeOf(v));
      expect(Math.hypot(p.x - aim[1].x, p.y - aim[1].y)).toBeLessThan(0.5);
    }
  });
  it.each(['spell', 'hero'] as const)('%s: the head is one size at any distance', (look) => {
    const heads = AIMS.map((aim) => { const { rows, path, z } = at(look, aim); return [Math.max(...rows.map((r) => r.w)), path.len - rows[60]!.s].map((n) => +(n / z).toFixed(3)); });
    for (const h of heads) expect(h).toEqual(heads[0]);
    expect(heads[0]![1]).toBe(104);
  });
  it.each(['spell', 'hero', 'ruby'] as const)('%s: the line and its head are one unbroken sheet that closes to a point', (look) => {
    const { rows, path } = at(look, AIMS[1]);
    for (let i = 1; i < rows.length; i++) { expect(rows[i]!.s).toBeGreaterThan(rows[i - 1]!.s); expect(Math.abs(rows[i]!.w - rows[i - 1]!.w)).toBeLessThan(12); }
    expect(rows.find((r) => r.s >= path.len - 0.01)!.w).toBeCloseTo(0, 1);
  });
  it('the tip never jumps to the target: firing keeps the aim where the player clicked and only sends the hit to the middle', () => {
    const fire = /fire\(center: Pt\): void \{([^\n]*)\}/.exec(src('./engine.ts'))![1]!;
    expect(fire).toContain('hit: this.world(center)');
    expect(fire).not.toMatch(/\.B\s*=/);
  });
  it('the ring on a minion sits over the frame (z3) and under the badges (z6), and every ring is cleared beneath the line', () => {
    expect(/\.aimring \{[^}]*z-index: (\d+)/.exec(src('./hardAim.css'))![1]).toBe('4');
    expect(src('./gl.ts')).toMatch(/this\.line\(true\); this\.finish\(box, 0, true\)/);
    expect(src('./gl.ts')).toMatch(/gl\.ZERO, gl\.ONE_MINUS_SRC_ALPHA\); this\.line\(true\)/);
  });
  it('holding an aim is cheap on a slow processor: the line is built and sent once a frame, as one sheet, ring or no ring', () => {
    const engine = src('./engine.ts'), gl = src('./gl.ts'), count = (s: string, of: RegExp): number => s.match(of)?.length ?? 0;
    expect(count(engine, /this\.build\(/g)).toBe(1);
    expect(count(engine, /gl\.load\(\)/g)).toBe(1);
    expect(count(engine, /\.drawImage\(/g)).toBe(1);
    expect(count(engine, /this\.copy\(/g)).toBe(1);
    expect(gl).toMatch(/drawElementsInstanced\([^\n]*LAYERS\)/);
  });
  it('the aim is stored before the clock starts, so the first aim after a rest is not dropped', () => {
    const set = /\n {2}set\(from[^]*?\n {2}\}/.exec(src('./engine.ts'))![0];
    expect(set.indexOf('this.wake()')).toBeGreaterThan(set.indexOf('this.aim ='));
  });
});
