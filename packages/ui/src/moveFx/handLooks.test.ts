import { describe, expect, it } from 'vitest';
import { RANK_MEDALS } from '../rank/types';
import { HAND_LOOKS, medalColour, PASS_LANDS, RANK_DOWN_AT, RANK_UP_AT } from './handLooks';
import { type Look, type LookId, LOOKS } from './looks';
import { Pen } from '../tribeBuff/tribeMesh';
import { FireBuf } from '../felFire/fireMesh';
import { lightAt, poseAt, Trail, travels } from './moveFx';
import { type Ctx, MOVES } from './moves';
import { COLOURS, HEART, MOVE_FUEL } from './moveMesh';

const all = Object.entries(HAND_LOOKS) as [LookId, Look][];
const once = all.filter(([, l]) => !l.lasts), lasting = all.filter(([, l]) => l.lasts);
const at = (l: Look, move: string): number => l.steps.find((s) => s.move === move)!.at;

describe('R-FX-HAND-LOOKS-01: the hand, rank and hero effects as Mike picked them', () => {
  it('each is made of moves that exist, and those that do not last are gone in about a second', () => {
    for (const [id, l] of all) for (const s of l.steps) expect(MOVES[s.move], `${id} ${s.move}`).toBeDefined();
    for (const [id, l] of once) expect(l.ms / l.pace, id).toBeLessThanOrEqual(1550);
  });
  it('a card, a medal or a minion that moves is back at rest at the end', () => {
    for (const [id, l] of once) {
      const p = poseAt(l.steps, 'T', l.ms, 0);
      expect([p.s, p.x, p.y, p.r, p.a], id).toEqual([1, 0, 0, 0, 1]);
      expect(lightAt(l.steps, 'T', l.ms, 0).a, id).toBe(0);
    }
  });
  it('only the Enchanted offer and the card on loan last, and every move in them repeats', () => {
    expect(lasting.map(([id]) => id).sort()).toEqual(['cia-hp', 'funeral-on-loan']);
    for (const [id, l] of lasting) for (const s of l.steps) expect((MOVES[s.move] as { loops?: boolean }).loops, `${id} ${s.move}`).toBe(true);
    for (const [id, l] of Object.entries(LOOKS) as [LookId, Look][]) if (!l.lasts) for (const s of l.steps) expect((MOVES[s.move] as { loops?: boolean }).loops, `${id} ${s.move}`).toBeFalsy();
  });
  it('those two are in front of the card', () => {
    for (const [id, l] of lasting) for (const s of l.steps) {
      if (s.move !== 'mistloop') expect((MOVES[s.move] as { over?: boolean }).over || s.p.over, `${id} ${s.move}`).toBeTruthy();
    }
  });
  it('the medal bursts when the new one takes its place, in the colour of the rank reached', () => {
    const up = HAND_LOOKS['rank-up'] as Look;
    for (const m of ['punch', 'hot', 'mistring', 'fly']) expect(at(up, m), m).toBe(RANK_UP_AT);
    expect(at(HAND_LOOKS['down-rank'], 'ripple')).toBe(RANK_DOWN_AT);
    expect(new Set(RANK_MEDALS.map(medalColour)).size).toBe(RANK_MEDALS.length);
  });
  it('a pass travels from its giver and lands with its last ring', () => {
    for (const id of ['duos-pass-send', 'duos-pass-arrive'] as const) { expect(travels(id)).toBe(true); expect(HAND_LOOKS[id].steps.at(-1)!.at).toBe(PASS_LANDS); }
    expect(travels('rank-up')).toBe(false);
  });
  it('a heart that slipped off a moving card lies where it was left, at any frame rate', () => {
    const p = { ...MOVES.drift.d, ms: MOVES.drift.ms, ...HAND_LOOKS['cia-hp'].steps.find((s) => s.move === 'drift')!.p } as Record<string, number>;
    for (const dt of [7, 16.7, 41]) {
      const trail = new Trail(), pen = new Pen(), X: Ctx = { bend: () => {}, play: 0, lite: false, was: (ms) => trail.was(ms) };
      pen.buf = new FireBuf();
      let before = new Map<number, [number, number]>(), seen = 0;
      for (let t = 0; t < 4000; t += dt) {
        // dragged fast and unevenly across the board, and lifted (a little bigger) on the way
        const x = 200 + t * 0.6 + 60 * Math.sin(t / 300), y = 500 + 90 * Math.sin(t / 210), k = 1 + 0.1 * Math.sin(t / 500);
        trail.add(t, x, y, k);
        pen.buf.reset();
        MOVES.drift.f(pen, t % p.ms!, { x, y, rx: 90, ry: 108, k }, p, 0, X);
        const now = new Map<number, [number, number]>();
        for (let n = 0; n < pen.buf.n; n++) {
          const o = n * 20, v = pen.buf.v;
          if (v[o + 4] !== HEART || v[o + 6]! < 0.25) continue;
          const id = v[o + 8]! % 64, was = before.get(id);
          now.set(id, [v[o]!, v[o + 1]!]);
          if (t < 1600 || !was) continue;
          seen++;
          expect(Math.hypot(v[o]! - was[0], v[o + 1]! - was[1]), `heart ${id} at ${t}`).toBeLessThan(0.6);
        }
        before = now;
      }
      expect(seen).toBeGreaterThan(100);
    }
  });
  it('Lucky Seat hearts are red with a gold outline and a red glow', () => {
    const l = HAND_LOOKS['cia-hp'] as Look;
    expect(l.c).toBe('blood');
    for (const s of l.steps) expect(s.c, s.move).toBeUndefined();
    expect(MOVE_FUEL.own).toContain('vec3 gold');
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(COLOURS.blood[2].slice(i, i + 2), 16)) as [number, number, number];
    expect(r).toBeGreaterThan(200); expect(Math.max(g, b)).toBeLessThan(60);
  });
});
