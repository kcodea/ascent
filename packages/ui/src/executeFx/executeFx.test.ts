import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { compileMoments, DEFAULT_RULES } from '../choreo/compile';
import { cutBlow } from '../cleanCut/cutPlan';
import { FireBuf, K } from '../felFire/fireMesh';
import { PIECES, type PiecePose } from '../shardStream/shardDraw';
import { drawGain, drawKill, drawLead, EXECUTE, piecePose, sideOf } from './executeDraw';
import { executeKillsIn } from './executeKills';
import { EXECUTE_GAIN_MIX, EXECUTE_KILL_MIX } from './executeSound';

/** R-FX-EXECUTE-THROUGH-01 (owner 2026-12-22: "use mike's idea for execute - build it"). */
const bm = (cardId: string, attack: number, health: number, keywords: BoardMinion['keywords'] = []): BoardMinion => ({ cardId, attack, health, keywords });
const fight = (mine: BoardMinion[], theirs: BoardMinion[]): CombatEvent[] => simulate(mine, theirs, makeRng(3), CARD_INDEX, combatSide({ tier: 4 }), combatSide({ tier: 4 })).events;
const dummy = 'trainingdummy';

describe('who it killed', () => {
  it('names the attacker that executed, and the blow lies in the moment AFTER the swing (so the swing must look there)', () => {
    const events = fight([bm(dummy, 2, 90, ['V'])], [bm(dummy, 1, 90)]);
    const [k] = executeKillsIn(events, 0, events.length);
    expect(k).toMatchObject({ wearer: 'm0', victim: 'm1', returns: false });
    const moments = compileMoments(events, DEFAULT_RULES), at = moments.findIndex((m) => k!.i >= m.start && k!.i < m.end);
    expect(moments[at]!.primary.type).not.toBe('attack');
    expect(moments[at - 1]!.primary.type).toBe('attack');
  });
  it('names a DEFENDER that executed the one that hit it', () => {
    const events = fight([bm(dummy, 2, 90), bm(dummy, 0, 90)], [bm(dummy, 1, 90, ['V'])]);
    expect(executeKillsIn(events, 0, events.length)[0]).toMatchObject({ wearer: 'm2', victim: 'm0' });
  });
  it('finds a counter that executes even where the log gives the counter a moment of its own', () => {
    const events: CombatEvent[] = [
      { type: 'attack', attacker: 'm2', defender: 'm0', swing: 0, step: 3 }, { type: 'dmg', target: 'm0', amount: 1, remainingHp: 48, source: 'm2', step: 3 },
      { type: 'dmg', target: 'm2', amount: 6, remainingHp: 54, source: 'm0', step: 3 }, { type: 'poison', target: 'm2', step: 3 }, { type: 'venomLost', target: 'm0', step: 3 }, { type: 'death', target: 'm2', side: 'enemy', step: 4 },
    ] as CombatEvent[];
    const span = (start: number, end: number): { start: number; end: number; primary: CombatEvent } => ({ start, end, primary: events[start]! });
    const blow = cutBlow([span(0, 1), span(1, 2), span(2, 6)], 1, events, 'm2', 'm0');
    expect(blow).toEqual({ start: 1, end: 6 });
    expect(executeKillsIn(events, blow!.start, blow!.end)).toMatchObject([{ victim: 'm2', wearer: 'm0' }]);
    expect(readFileSync(new URL('../useCombatReplay.ts', import.meta.url), 'utf8')).toContain('const span = cutBlow(beats, beatIdx, events, atkUid, cur.primary.defender);');
  });
  it('knows a body that comes straight back: Rise has its own ending', () => {
    const events = fight([bm(dummy, 2, 90, ['V'])], [bm(dummy, 1, 90, ['R'])]);
    expect(executeKillsIn(events, 0, events.length)[0]).toMatchObject({ victim: 'm1', returns: true });
  });
  it('a Cleave names one killer for every minion it executes', () => {
    const events = fight([bm(dummy, 2, 900, ['V', 'C'])], [bm(dummy, 0, 90), bm(dummy, 0, 90, ['T']), bm(dummy, 0, 90)]);
    const kills = executeKillsIn(events, 0, events.length);
    expect(kills.length).toBeGreaterThan(1);
    expect(new Set(kills.map((k) => k.wearer))).toEqual(new Set(['m0']));
  });
});

const V = { x: 500, y: 300 }, W = { x: 500, y: 480 };
const kinds = (f: FireBuf): number[] => Array.from({ length: f.n }, (_, i) => Math.floor(f.v[i * 20 + 4]! + 0.001));

describe('the picture', () => {
  it('never darkens the table: no shadow and no smoke is ever drawn (owner: "the screen darkening has to go")', () => {
    const over = new FireBuf(500), under = new FireBuf(500);
    for (let t = 0; t <= EXECUTE.gainEnd; t += 10) { over.reset(); under.reset(); drawGain(over, under, t, V, { x: 260, y: 300 }, -1, false); for (const k of [...kinds(over), ...kinds(under)]) expect([K.DARK, K.SMOKE, K.HOLE]).not.toContain(k); expect(over.n).toBeLessThan(500); }
    for (let b = 0; b <= EXECUTE.killEnd; b += 10) { over.reset(); under.reset(); drawKill(over, under, b, V, -Math.PI / 2, false); for (const k of [...kinds(over), ...kinds(under)]) expect([K.DARK, K.SMOKE, K.HOLE]).not.toContain(k); expect(over.n).toBeLessThan(500); expect(under.n).toBeLessThan(500); expect(over.v.subarray(0, over.n * 20).every(Number.isFinite)).toBe(true); }
    drawLead(over, -40, W, -Math.PI / 2);
    expect(over.n).toBeLessThan(500);
  });
  it('leaves no ring round either card: under them there is only its light and the blood (owner 2026-12-22)', () => {
    const under = new FireBuf(500), bolt = new FireBuf(500);
    drawKill(bolt, under, 100, V, -Math.PI / 2, false);
    expect(kinds(bolt)).toContain(K.THREAD); // the bolt is a line, so a line under the cards would be seen here
    for (let b = 0; b <= EXECUTE.killEnd; b += 10) { under.reset(); drawKill(new FireBuf(500), under, b, V, -Math.PI / 2, false); expect(kinds(under)).not.toContain(K.THREAD); }
  });
  it('is the same for both sides, turned over', () => {
    const [a, b] = [-1, 1].map((s) => PIECES.map((_, j) => { const o: PiecePose = { x: 0, y: 0, r: 0, s: 0, er: 0, flash: 0 }; piecePose(j, 200, (s * Math.PI) / 2, o); return o.y * s; }));
    const mean = (l: number[]): number => l.reduce((x, y) => x + y, 0) / l.length;
    expect(mean(a!)).toBeGreaterThan(40);
    expect(Math.abs(mean(a!) - mean(b!))).toBeLessThan(12);
  });
  it('the pieces start as the whole card, fly the way the blow went, and are gone at the end', () => {
    PIECES.forEach((p, j) => {
      const o: PiecePose = { x: 0, y: 0, r: 0, s: 0, er: 0, flash: 0 };
      piecePose(j, EXECUTE.whole, 0.4, o);
      expect(o.x).toBeCloseTo(p.c.x, 5); expect(o.y).toBeCloseTo(p.c.y, 5); expect(o.s).toBeCloseTo(1, 5);
      piecePose(j, 400, 0, o);
      expect(o.x - p.c.x).toBeGreaterThan(-60);
      expect(piecePose(j, EXECUTE.killEnd, 0.4, o)).toBe(false);
    });
  });
  it('the light meets the frame on the side it came from', () => {
    expect(sideOf(V, { x: 800, y: 300 })).toBeCloseTo(0, 5);
    expect(sideOf(V, { x: 500, y: 900 })).toBeCloseTo(Math.PI / 2, 5);
  });
  it('is lighter on a phone', () => {
    const n = [false, true].map((lite) => { const o = new FireBuf(500), u = new FireBuf(500); drawKill(o, u, 100, V, 0, lite); return o.n + u.n; });
    expect(n[1]).toBeLessThan(n[0]!);
  });
});

describe('the sound', () => {
  it('every clip is there, and the old ding is gone', () => {
    for (const [, clip] of [...EXECUTE_GAIN_MIX, ...EXECUTE_KILL_MIX]) {
      expect(existsSync(new URL(`../audio/${clip}.mp3`, import.meta.url)), clip).toBe(true);
      expect(clip).not.toContain('ding');
    }
  });
});

describe('the fight', () => {
  const src = (f: string): string => readFileSync(new URL(f, import.meta.url), 'utf8');
  const replay = src('../useCombatReplay.ts'), css = src('../styles.css'), scene = src('./executeFx.ts');
  it('plays on the contact, once: the beat that carries the kill skips what the swing already played', () => {
    expect(replay).toContain('contactExecuteIdxRef.current.add(k.i)');
    expect(replay).toContain('!contactExecuteIdxRef.current.delete(k.i)');
    expect(replay).toContain('execute: kills.some((k) => k.wearer === atkUid)');
  });
  it('a seek, a new fight, leaving the fight and the hard stop all end it, and every card is whole again', () => {
    expect(replay.match(/clearExecutes\(\)/g)).toHaveLength(2);
    expect(scene).toContain('m.onCombatHardStop(clearExecutes)');
    expect(css).toContain('.unit[data-executed] .card { visibility: hidden !important; }');
    expect(scene).toContain("el.removeAttribute('data-executed')");
  });
});
