/** R-GANGPLANK-LANDHO-01 (owner 2026-12-17: "lets do A in dwarf gold"). */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const playDef = vi.hoisted(() => vi.fn(() => null));
vi.mock('./playDef', () => ({ playDef, canPlayDefs: () => true }));
vi.mock('../sfx', () => ({ sfx: new Proxy({}, { get: () => () => {} }) }));

import bindings from '../choreo/bindings.json';
import landHoDef from './defs/gangplank-land-ho.json';
import { shopSourceBuffDefFor, sourceBuffDefFor } from '../choreo/bindings';
import { defImpactMs, fireBuffFx } from '../buffFxRender';
import { refreshDefs } from './fxDefs';
import { playLifetimeMs } from './playLifetime';
import { heldFor, holdStat, releaseAllStats, scheduleFor } from './statHold';
import {
  BEAM, FLOATS_PER_VERTEX, GLOW, HOT, LAND_HO_END_MS, LAND_HO_HIT_MS, LEAF, LandHoQuads, MAX_QUADS, PAINT,
  hotAt, lensClose, lightOn, writeLandHo, type LandHoShot,
} from './landHoDraw';
import './primitives';

const MID = 540;
/** Gangplank on the player's row, buffing the Dwarf three slots to his right. */
const mine: LandHoShot = { sx: 600, sy: 700, tx: 1080, ty: 700, card: 150 };
/** The same on the other side of the board. */
const theirs: LandHoShot = { sx: 600, sy: 380, tx: 1080, ty: 380, card: 150 };

interface Quad { kind: number; x: number; y: number; alpha: number; heat: number }

/** Every quad drawn at `t`, by its centre. */
function quads(half: 'over' | 'under', t: number, shot: LandHoShot): Quad[] {
  const q = new LandHoQuads();
  writeLandHo(q, half, t, shot, MID);
  const out: Quad[] = [];
  for (let i = 0; i < q.quads; i++) {
    let x = 0;
    let y = 0;
    for (let v = 0; v < 4; v++) {
      const o = (i * 4 + v) * FLOATS_PER_VERTEX;
      x += q.data[o]! / 4;
      y += q.data[o + 1]! / 4;
    }
    const o = i * 4 * FLOATS_PER_VERTEX;
    out.push({ kind: q.data[o + 4]!, x, y, alpha: q.data[o + 6]!, heat: q.data[o + 5]! });
  }
  return out;
}
const count = (half: 'over' | 'under', t: number, shot = mine): number => quads(half, t, shot).length;

describe('Land Ho, the drawing', () => {
  it('draws nothing before it starts or after it ends', () => {
    for (const half of ['over', 'under'] as const) {
      expect(count(half, -1)).toBe(0);
      expect(count(half, LAND_HO_END_MS)).toBe(0);
      expect(count(half, LAND_HO_END_MS + 500)).toBe(0);
    }
  });

  it('is gone within about a second, and fades out instead of cutting', () => {
    expect(LAND_HO_END_MS).toBeLessThanOrEqual(1050);
    const late = [...quads('under', LAND_HO_END_MS - 15, mine), ...quads('over', LAND_HO_END_MS - 15, mine)];
    for (const q of late) expect(q.alpha).toBeLessThan(0.12);
  });

  it('never runs out of room, at any moment', () => {
    for (let t = 0; t < LAND_HO_END_MS; t += 5) {
      expect(count('under', t)).toBeLessThan(MAX_QUADS);
      expect(count('over', t)).toBeLessThan(MAX_QUADS);
    }
  });

  it('the card goes white hot on the hit, and nothing else is drawn on the art', () => {
    // Just before the hit the card is only faintly warm; on it, it is white.
    const before = quads('over', LAND_HO_HIT_MS - 1, mine).filter((q) => q.kind === HOT);
    expect(before).toHaveLength(1);
    expect(before[0]!.alpha).toBeLessThan(0.2);
    const hit = quads('over', LAND_HO_HIT_MS + 10, mine).filter((q) => q.kind === HOT);
    expect(hit).toHaveLength(1);
    expect(hit[0]!.alpha).toBeGreaterThan(0.9);
    expect(hit[0]!.heat).toBeGreaterThan(0.95); // white, not gold
    expect(hit[0]!.x).toBeCloseTo(mine.tx, 3);
    expect(hit[0]!.y).toBeCloseTo(mine.ty, 3);
    // After the light is gone, the white-hot card is the ONLY thing drawn in front of the cards: no sparks, no star.
    for (let t = LAND_HO_HIT_MS + 70; t < LAND_HO_END_MS; t += 10) {
      expect(quads('over', t, mine).every((q) => q.kind === HOT)).toBe(true);
    }
  });

  it('white hot is a moment: white for a beat, cooled within a quarter second, while the card punches up and settles', () => {
    expect(hotAt(-1).flash).toBe(0);
    expect(hotAt(0).flash).toBeGreaterThan(0.9);
    expect(hotAt(50).flash).toBeGreaterThan(0.9);
    expect(hotAt(250).flash).toBeLessThan(0.01);
    expect(hotAt(0).scale).toBeCloseTo(1.2, 5);
    expect(Math.abs(hotAt(600).scale - 1)).toBeLessThan(0.01);
  });

  it('rings, arcs and shards lie under the cards; only light is in front of them', () => {
    for (let t = 0; t < LAND_HO_END_MS; t += 20) {
      for (const q of quads('over', t, mine)) expect([GLOW, LEAF, BEAM, HOT]).toContain(q.kind);
      for (const q of quads('under', t, mine)) expect([GLOW, PAINT, LEAF]).toContain(q.kind);
      // The only shards in front of the cards are the wink on the spyglass, at the source.
      for (const q of quads('over', t, mine).filter((x) => x.kind === LEAF)) expect(Math.hypot(q.x - mine.sx, q.y - mine.sy)).toBeLessThan(110);
    }
    expect(quads('over', 300, mine).some((q) => q.kind === PAINT)).toBe(false);
  });

  it('the light leaves Gangplank and ends on the Dwarf, and the lens is shut on the hit', () => {
    const pool = (t: number): Quad => quads('under', t, mine).find((q) => q.kind === GLOW)!;
    expect(Math.abs(pool(30).x - mine.sx)).toBeLessThan(40);
    expect(Math.abs(pool(390).x - mine.tx)).toBeLessThan(3);
    expect(Math.abs(pool(390).y - mine.ty)).toBeLessThan(1);
    expect(lensClose(250)).toBe(0);
    expect(lensClose(LAND_HO_HIT_MS)).toBe(1);
    expect(lightOn(LAND_HO_HIT_MS + 60)).toBe(0);
  });

  it('the hit pushes out from the card on the table, evenly all round', () => {
    const b = LAND_HO_HIT_MS + 120;
    const shards = quads('under', b, mine).filter((q) => q.kind === LEAF);
    expect(shards.length).toBeGreaterThan(30);
    const side = (f: (q: Quad) => boolean): number => shards.filter(f).length;
    expect(side((q) => q.x < mine.tx)).toBeGreaterThan(10);
    expect(side((q) => q.x > mine.tx)).toBeGreaterThan(10);
    expect(side((q) => q.y < mine.ty)).toBeGreaterThan(10);
    expect(side((q) => q.y > mine.ty)).toBeGreaterThan(10);
    expect(quads('under', b, mine).filter((q) => q.kind === PAINT).length).toBeGreaterThan(40); // two rings and the swooshes
    expect(count('under', LAND_HO_HIT_MS - 120)).toBeLessThan(count('under', b)); // nothing of the hit shows early
  });

  it('both sides get the same picture, turned over', () => {
    for (const t of [40, 120, 300, 420, 700]) {
      for (const half of ['over', 'under'] as const) {
        const a = quads(half, t, mine);
        const b = quads(half, t, theirs);
        expect(b).toHaveLength(a.length);
        // What lies on the table is the same to the pixel across. The fan of light is not: it leaves the spyglass, which
        // is painted at the top of the card on both sides.
        if (half === 'under') a.forEach((q, i) => expect(b[i]!.x).toBeCloseTo(q.x, 3));
      }
    }
    // The pool starts toward the middle of the board on each side.
    const pool = (shot: LandHoShot): Quad => quads('under', 30, shot).find((q) => q.kind === GLOW)!;
    expect(pool(mine).y).toBeLessThan(mine.sy);
    expect(pool(theirs).y).toBeGreaterThan(theirs.sy);
  });

  it('a smaller reach pulls everything in toward the card, and the white-hot card stays the card\'s size', () => {
    const small: LandHoShot = { ...mine, reach: 0.75 };
    const past = (shot: LandHoShot, t: number): number => Math.max(...quads('under', t, shot).filter((q) => q.kind === LEAF).map((q) => Math.hypot(q.x - shot.tx, q.y - shot.ty)));
    expect(past(small, LAND_HO_HIT_MS + 200)).toBeLessThan(past(mine, LAND_HO_HIT_MS + 200) * 0.9);
    // The card shape is drawn the card's size either way (same four corners); only its punch on the hit is smaller.
    const corners = (shot: LandHoShot): number[] => {
      const q = new LandHoQuads();
      writeLandHo(q, 'over', LAND_HO_HIT_MS - 1, shot, MID);
      const out: number[] = [];
      for (let i = 0; i < q.quads; i++) {
        if (q.data[i * 4 * FLOATS_PER_VERTEX + 4] !== HOT) continue;
        for (let v = 0; v < 4; v++) out.push(q.data[(i * 4 + v) * FLOATS_PER_VERTEX]!, q.data[(i * 4 + v) * FLOATS_PER_VERTEX + 1]!);
      }
      return out;
    };
    expect(corners(small)).toEqual(corners(mine));
    expect(corners(mine)).toHaveLength(8);
  });

  it('scales with the card', () => {
    const big: LandHoShot = { ...mine, card: 300 };
    const r = (shot: LandHoShot): number => Math.max(...quads('under', LAND_HO_HIT_MS + 200, shot).filter((q) => q.kind === LEAF).map((q) => Math.hypot(q.x - shot.tx, q.y - shot.ty)));
    expect(r(big) / r(mine)).toBeCloseTo(2, 1);
  });
});

describe('Land Ho, bound to Gangplank', () => {
  beforeEach(() => { playDef.mockClear(); releaseAllStats(); refreshDefs(); });

  it('only Gangplank uses it, in combat and in the Shop', () => {
    const rows = (bindings as unknown as { cards: Record<string, { buffWave?: { def: string } }> }).cards;
    expect(Object.keys(rows).filter((id) => rows[id]!.buffWave?.def === 'gangplank-land-ho')).toEqual(['dw_gangplank']);
    expect(sourceBuffDefFor('dw_gangplank')).toBe('gangplank-land-ho');
    expect(shopSourceBuffDefFor('dw_gangplank')).toBe('gangplank-land-ho');
  });

  it('the cards bound before keep their Shop tendril', () => {
    for (const id of ['b2_oona', 'n2_paragon', 'n2_standardbearer']) {
      expect(sourceBuffDefFor(id)).not.toBeNull();
      expect(shopSourceBuffDefFor(id)).toBeNull();
    }
    expect(shopSourceBuffDefFor('')).toBeNull();
    expect(shopSourceBuffDefFor(null)).toBeNull();
  });

  it('the number is held to the hit: the def reaches its target at the moment the card goes white', () => {
    const at = landHoDef.layers.filter((l) => l.anchor === 'target').map((l) => l.at);
    expect(Math.max(...at)).toBe(LAND_HO_HIT_MS);
    expect(defImpactMs('gangplank-land-ho')).toBe(LAND_HO_HIT_MS);
    expect(landHoDef.duration).toBe(LAND_HO_END_MS);
    expect(playLifetimeMs(landHoDef as never)).toBeGreaterThanOrEqual(LAND_HO_END_MS);
  });

  it('in the Shop it plays in place of the Dwarf tendril, from Gangplank to the Dwarf', () => {
    const ms = fireBuffFx({
      source: { x: 100, y: 500 }, target: { x: 400, y: 500 }, cardId: 'dw_gangplank', tribe: 'dwarf', sourceless: false,
      uids: { source: 'gp', target: 'd1' },
    });
    expect(ms).toBe(LAND_HO_HIT_MS);
    expect(playDef).toHaveBeenCalledTimes(1);
    const [id, anchors, opts] = playDef.mock.calls[0]! as unknown as [string, { source: unknown; target: unknown }, { uids: unknown }];
    expect(id).toBe('gangplank-land-ho');
    expect(anchors.source).toEqual({ x: 100, y: 500 });
    expect(anchors.target).toEqual({ x: 400, y: 500 });
    expect(opts.uids).toEqual({ source: 'gp', target: 'd1' });
  });

  it('plays at three quarters of its drawn reach, and at 60% of its first volume (owner 2026-12-17: 25% down, then 20% more)', () => {
    const layer = landHoDef.layers.find((l) => l.primitive === 'landHo');
    expect((layer?.params as { reach?: number }).reach).toBe(0.75);
    const gains = landHoDef.layers.filter((l) => l.primitive === 'sound').map((l) => (l.params as { gain?: number }).gain);
    expect(gains).toEqual([0.042, 0.6]);
  });

  it('rides both cards while it plays, so it stays on them as they move', () => {
    expect((landHoDef as { followSource?: boolean }).followSource).toBe(true);
  });

  it('has a sound for the light and a sound for the hit, and the hit sound is on the hit', () => {
    const sounds = landHoDef.layers.filter((l) => l.primitive === 'sound');
    expect(sounds.map((l) => [l.anchor, l.at])).toEqual([['source', 0], ['target', LAND_HO_HIT_MS]]);
    for (const l of sounds) expect((l.params as { clip?: string }).clip).toMatch(/^fx\//);
  });

  it('three Dwarves buffed at once ring once', () => {
    const fire = (uid: string): void => { fireBuffFx({ source: { x: 100, y: 500 }, target: { x: 400, y: 500 }, cardId: 'dw_gangplank', tribe: 'dwarf', sourceless: false, uids: { source: 'gp', target: uid } }); };
    const real = performance.now;
    let t = 1e9;
    performance.now = () => t;
    try {
      fire('a'); fire('b'); fire('c');
      t += 60_000;
      fire('d');
    } finally { performance.now = real; }
    const muted = playDef.mock.calls.map((c) => (c as unknown as [string, unknown, { muteSound?: boolean }])[2].muteSound === true);
    expect(muted).toEqual([false, true, true, false]);
  });

  it('in the Shop the withheld number waits for the hit', () => {
    holdStat('d1', { attack: 2, health: 2 }, { origin: 'intrinsic' });
    expect(scheduleFor('d1')!.startAt).toBe(0);
    fireBuffFx({ source: { x: 100, y: 500 }, target: { x: 400, y: 500 }, cardId: 'dw_gangplank', tribe: 'dwarf', sourceless: false, uids: { source: 'gp', target: 'd1' } });
    expect(heldFor('d1')).toEqual({ attack: 2, health: 2 });
    expect(scheduleFor('d1')!.startAt).toBe(LAND_HO_HIT_MS);
  });

  it('a number an effect already owns is left alone', () => {
    holdStat('d2', { attack: 2, health: 2 }, { origin: 'effect' });
    fireBuffFx({ source: { x: 100, y: 500 }, target: { x: 400, y: 500 }, cardId: 'dw_gangplank', tribe: 'dwarf', sourceless: false, uids: { source: 'gp', target: 'd2' } });
    expect(scheduleFor('d2')!.startAt).toBe(0);
  });

  it('with no source on the board it draws nothing new (the stock path decides)', () => {
    fireBuffFx({ target: { x: 400, y: 500 }, cardId: 'dw_gangplank', tribe: 'dwarf', sourceless: true });
    expect(playDef).not.toHaveBeenCalled();
  });

  it('another Dwarf still throws the stock Dwarf tendril', () => {
    fireBuffFx({ source: { x: 100, y: 500 }, target: { x: 400, y: 500 }, cardId: 'dw_mountainbond', tribe: 'dwarf', sourceless: false });
    expect((playDef.mock.calls[0]! as unknown as [string])[0]).toBe('tendril-trail-dwarf');
  });
});
