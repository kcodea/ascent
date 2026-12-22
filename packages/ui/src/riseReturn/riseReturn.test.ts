import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FireBuf, frag, K } from '../felFire/fireMesh';
import { PIECES, type PiecePose } from '../shardStream/shardDraw';
import { drawGather, drawLand, drawMist, drawnIn, drawWait, ghostPose, leanOf, piecePose, RISE, RISE_FUEL, RISE_HUES, waitPiece, type Wait } from './riseDraw';
import { RISE_SLAM } from './riseSound';
import { pairShopRises, shopRisesAhead } from './shopRises';
import { riseAhead } from './riseAhead';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type CombatEvent } from '@game/core';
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

/** Owner, 2026-12-22: "when a rise minion summons stuff it kinda looks a bit funky here", then "A for all 3 rise". */
describe('waiting for its own summons', () => {
  const at = (j: number, b: number, left: number | null, seen = 1): PiecePose & { a?: number } => { const o = { x: 0, y: 0, r: 0, s: 0, er: 0, flash: 0, a: 1 }; waitPiece(j, b, left, RISE.gather, seen, o); return o; };
  const dist = (o: PiecePose, j: number): number => Math.hypot(o.x - PIECES[j]!.c.x, o.y - PIECES[j]!.c.y);
  const drawn = (b: number, left: number | null, w: Wait, lite = false, seen = 1): number => { const low = new FireBuf(400), high = new FireBuf(400); drawWait(low, high, C, b, left, RISE.gather, w, 1, seen, lite); expect(low.n).toBeLessThan(400); expect(high.n).toBeLessThan(400); return low.n + high.n; };
  const none = (): Wait => ({ leaves: false, leans: [] });
  it('its pieces never leave its own place, are gone by 390 ms, and it is whole on the landing', () => {
    PIECES.forEach((_, j) => {
      for (let b = 0; b < 390; b += 10) expect(dist(at(j, b, null), j)).toBeLessThan(60);
      for (const b of [390, 1000, 4000]) expect(waitPiece(j, b, null, 0, 1, { x: 0, y: 0, r: 0, s: 0, er: 0, flash: 0 })).toBe(false);
      for (const o of [at(j, 0, null), at(j, 2000, 0)]) { expect(dist(o, j)).toBeCloseTo(0, 5); expect(o.s).toBeCloseTo(1, 5); expect(o.a).toBe(1); }
    });
  });
  it('its two souls stay for as long as the Echo takes, and fewer pictures are drawn on a phone', () => {
    for (const b of [100, 700, 1040, 3000]) expect(drawn(b, null, none())).toBeGreaterThan(10);
    expect(drawn(900, null, none(), true)).toBeLessThan(drawn(900, null, none()));
    for (let left = 380; left >= 0; left -= 20) drawn(2000 - left, left, none());
  });
  it('a body that cannot come back leaves nothing: all of it is gone before the first summon', () => {
    const w: Wait = { leaves: true, leans: [] };
    expect(drawn(500, null, w)).toBeGreaterThan(10);
    for (const b of [860, RISE.leave, 2000]) expect(drawn(b, null, w)).toBe(0);
    expect(RISE.leave).toBeLessThan(1040);
  });
  it('its vapor has a shape of its own in the shader: without one it draws as a dark smudge', () => {
    const low = new FireBuf(400), high = new FireBuf(400);
    drawWait(low, high, C, 900, null, 0, none(), 0, 1, false);
    const kinds = new Set(Array.from({ length: high.n }, (_, i) => Math.round(high.v[i * 20 + 4]!)));
    for (const k of kinds) expect(frag(RISE_FUEL)).toContain(`k == ${k})`);
  });
  it('leans toward each minion as it appears, and comes back', () => {
    const w: Wait = { leaves: false, leans: [{ at: 1000, side: -1 }, { at: 3000, side: 1 }] };
    expect(leanOf(w, 1000, 20)).toBe(0); expect(leanOf(w, 1160, 20)).toBe(-20); expect(leanOf(w, 1700, 20)).toBe(0); expect(leanOf(w, 3160, 20)).toBe(20);
  });
});

describe('what the log says comes next', () => {
  const fight = (friends: number, cardId: string): readonly CombatEvent[] => {
    const pup = { cardId: 'pup', attack: 1, health: 30 }, foe = { cardId: 'pup', attack: 9, health: 60 };
    return simulate([...Array.from({ length: friends }, () => pup), { cardId, attack: 4, health: 1, keywords: ['T', 'R'] }] as never, [foe, foe, foe, foe] as never, makeRng(7), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 })).events;
  };
  const first = (ev: readonly CombatEvent[]): number => ev.findIndex((e) => e.type === 'death' && e.rise);
  it('is read from a real fight: summons, no summons, and a board too full to come back to', () => {
    const cubs = fight(2, 'manasaber'), plain = fight(2, 'pup'), full = fight(6, 'manasaber');
    expect(riseAhead(cubs, first(cubs))).toEqual({ returns: true, summons: true });
    expect(riseAhead(plain, first(plain))).toEqual({ returns: true, summons: false });
    expect(riseAhead(full, first(full))).toEqual({ returns: false, summons: true });
  });
  it('is about that body and its own side only', () => {
    const ev = [{ type: 'death', target: 'a', side: 'player', rise: true }, { type: 'summon', side: 'enemy' }, { type: 'reborn', target: 'b' }, { type: 'reborn', target: 'a' }, { type: 'death', target: 'b', side: 'enemy' }] as unknown as CombatEvent[];
    expect(riseAhead(ev, 0)).toEqual({ returns: true, summons: false });
    expect(riseAhead(ev, 4)).toEqual({ returns: false, summons: false });
  });
  it('is known in the Shop too', () => {
    const fell = [{ kind: 'death', uid: 'a', cardId: 'x', rise: true }, { kind: 'echo', uid: 'a', cardId: 'x' }], back = { kind: 'rise', uid: 'a2', cardId: 'x' };
    expect(shopRisesAhead([...fell, back], ['cub', 'a2'], false).get('a')).toEqual({ returns: true, summons: true });
    expect(shopRisesAhead([...fell, back], ['a2'], false).get('a')).toEqual({ returns: true, summons: false });
    expect(shopRisesAhead(fell, ['cub'], true).get('a')).toEqual({ returns: false, summons: true });
    expect(shopRisesAhead(fell, ['cub'], false).size).toBe(0); // its return is reported by a later beat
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
