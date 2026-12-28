import { readFileSync } from 'node:fs';
import { ANCIENT_IDS } from '@game/sim';
import { describe, expect, it } from 'vitest';
import { questMoment, type QuestNodeState } from '../questNodeFx';
import { Pen } from '../tribeBuff/tribeMesh';
import { type Look, type LookId, LOOKS } from './looks';
import { lightAt, poseAt } from './moveFx';
import { MOVES } from './moves';
import { ANCIENT_COLOUR, colourOf } from './runeColour';
import { CAST_HIT, OFFER_HIT, RUNE_LOOKS, TENDRIL_HIT, TRAIL_HIT } from './runeLooks';
import { TENDRIL, tendrilPath } from './runeMoves';

const src = (f: string): string => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const all = Object.keys(RUNE_LOOKS).map((id): [LookId, Look] => [id as LookId, LOOKS[id as LookId]]);
const hot = (id: LookId): number => Math.min(...LOOKS[id].steps.filter((s) => s.move === 'hot').map((s) => s.at));

describe('R-FX-RUNE-LOOKS-01: the rune, quest and Ancient effects as Mike picked them', () => {
  it('each is made of moves that exist, is gone in about a second and a half, and leaves its thing at rest', () => {
    for (const [id, l] of all) {
      for (const s of l.steps) expect(MOVES[s.move], `${id} ${s.move}`).toBeDefined();
      expect(l.ms / l.pace, id).toBeLessThanOrEqual(1550);
      for (const on of ['S', 'T'] as const) {
        const p = poseAt(l.steps, on, l.ms, 0);
        expect([p.s, p.x, p.y, p.r, p.a], `${id} ${on}`).toEqual([1, 0, 0, 0, 1]);
        expect(lightAt(l.steps, on, l.ms, 0).a, `${id} ${on}`).toBe(0);
      }
    }
  });
  it('the number, the sound and the next effect wait for the frame it lights what it reaches', () => {
    expect(hot('rune-buff-trail')).toBe(TRAIL_HIT);
    expect(Math.abs(hot('rune-cast-mote') - CAST_HIT)).toBeLessThanOrEqual(10);
    expect(Math.abs(hot('ancient-pick') - OFFER_HIT)).toBeLessThanOrEqual(10);
    for (const a of ANCIENT_IDS) expect(hot(`ancient-tendril-${a}`), a).toBe(TENDRIL_HIT);
  });
  it('what reaches a unit is drawn in front of it', () => {
    for (const a of ANCIENT_IDS) expect(LOOKS[`ancient-tendril-${a}`].steps.find((s) => s.move === 'tendril')!.p.over).toBe(1);
    for (const m of ['run', 'orb'] as const) expect(LOOKS['rune-buff-trail'].steps.find((s) => s.move === m)!.p.over).toBe(1);
  });
  it('what plays on a dialog is drawn over it', () => {
    for (const id of ['discover', 'ancient-pick'] as const) expect((LOOKS[id] as Look).above, id).toBe(true);
  });
  it('an Ancient plays in one colour everywhere, on the offer, the button and its tendril', () => {
    for (const a of ANCIENT_IDS) expect(LOOKS[`ancient-tendril-${a}`].c, a).toBe(ANCIENT_COLOUR[a]);
    for (const f of ['ancients/AncientOffer.tsx', 'ancients/ancientPickSlam.ts', 'ancientProcFx.ts']) expect(src(f), f).toContain('ANCIENT_COLOUR[');
  });
});

describe('R-FX-RUNE-LOOKS-01: an Ancient tendril is never twice the same, and never misses', () => {
  const S = { x: 200, y: 900 }, T = { x: 900, y: 500 };
  const st = { arc: 0.17, waves: [0.6, 0.02] as const, n: 1, w: 23 };
  it('starts on the giver and ends on the ally for every seed, along a different line each time', () => {
    const mids = new Set<string>();
    for (let sd = 0; sd < 40; sd++) {
      const P = tendrilPath(S, T, st, sd, 0, 120, 1), a = P(0), b = P(1);
      expect(Math.hypot(a[0] - S.x, a[1] - S.y)).toBeLessThan(0.01);
      expect(Math.hypot(b[0] - T.x, b[1] - T.y)).toBeLessThan(0.01);
      mids.add(P(0.5).map(Math.round).join());
    }
    expect(mids.size).toBeGreaterThan(30);
  });
  it('has a shape for each Ancient', () => {
    expect(Object.keys(TENDRIL).sort()).toEqual([...ANCIENT_IDS].sort());
  });
});

describe("R-FX-RUNE-LOOKS-01: a rune's colour is its picture's", () => {
  const flat = (r: number, g: number, b: number, side = 12): number[] => Array.from({ length: side * side }, () => [r, g, b, 255]).flat();
  it('names the plain colours, and silver for a picture with none', () => {
    expect(colourOf(flat(40, 90, 230), 12)).toBe('blue');
    expect(colourOf(flat(60, 200, 40), 12)).toBe('green');
    expect(colourOf(flat(230, 40, 20), 12)).toBe('fire');
    expect(colourOf(flat(240, 180, 40), 12)).toBe('gold');
    expect(colourOf(flat(150, 60, 230), 12)).toBe('purple');
    expect(colourOf(flat(120, 122, 125), 12)).toBe('silver');
  });
  it('a glowing glyph beats the brown stone it is cut in', () => {
    const px = flat(120, 85, 50);
    for (let y = 4; y < 8; y++) for (let x = 4; x < 8; x++) px.splice((y * 12 + x) * 4, 4, 40, 230, 210, 255);
    expect(colourOf(px, 12)).toBe('teal');
  });
});

describe('R-FX-RUNE-LOOKS-01: the Discover outline', () => {
  it('leaves Attack and Health clear, and is whole on a card without them', () => {
    const drawn = (nums: boolean): number[] => {
      const seen: number[] = [], pen = Object.create(Pen.prototype) as Pen;
      Object.assign(pen, { start() {}, pt(_x: number, _y: number, w: number) { seen.push(w); }, rib() {} });
      const spot = { x: 0, y: 0, k: 1, rx: 78, ry: 101, nums } as unknown as Parameters<typeof MOVES.edge.f>[2];
      (MOVES.edge.f as (...a: unknown[]) => void)(pen, 300, spot, { ...MOVES.edge.d, ms: MOVES.edge.ms }, 0, { play: 0 });
      return seen;
    };
    expect(drawn(true).filter((w) => w === 0).length).toBeGreaterThan(3);
    expect(drawn(false).length).toBeGreaterThan(0);
    expect(drawn(false).every((w) => w > 0)).toBe(true);
  });
});

describe("R-FX-RUNE-LOOKS-01: a quest's own two effects", () => {
  const q = (o: Partial<QuestNodeState> = {}): QuestNodeState => ({ id: 'q', done: false, now: false, count: 0, fires: 0, seq: 0, ...o });
  it('plays as it completes, and again each time its reward goes off', () => {
    expect(questMoment(q(), q({ done: true, count: 1 }))).toBe('questComplete');
    expect(questMoment(q({ done: true, count: 1 }), q({ done: true, count: 1, fires: 1 }))).toBe('questTrigger');
    expect(questMoment(q({ done: true, count: 1 }), q({ done: true, count: 2 }))).toBe('questTrigger');
    expect(questMoment(q({ done: true }), q({ done: true, seq: 7 }))).toBe('questTrigger');
  });
  it('stays quiet on the first look, when a fight resets its counts, and when the run catches up with the fight', () => {
    expect(questMoment(undefined, q({ done: true, count: 3 }))).toBeNull();
    expect(questMoment(q({ done: true, fires: 4 }), q({ done: true }))).toBeNull();
    expect(questMoment(q({ done: true, now: true }), q({ done: true, count: 1 }))).toBeNull();
  });
});
