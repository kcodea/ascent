/** R-SHOP-STIR-02 (owner 2026-12-20): a Shop buff given in a fight. Where its pop-up stands, what it says, and what it does to time. */
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '@game/core';
import { buildBeats } from '../combatBeats';
import { compileMoments } from '../choreo/compile';
import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { buildPop, drawPop, popEnd } from './fightDraw';
import { EDGE_BOX, popHoldMs, popsIn, popSpot } from './fightPlan';
import { shopNoteOf } from './shopNote';
import { fightStirMix } from '../shopStirFight/fightMix';
import { POP, repeatGap } from './stirTiming';

const sc = (source: string, text: string): CombatEvent => ({ type: 'sc', source, side: 'player', text }) as CombatEvent;
const dmg = (target: string): CombatEvent => ({ type: 'dmg', target, amount: 3, remainingHp: 0, source: 'x' }) as CombatEvent;
const death = (target: string): CombatEvent => ({ type: 'death', target, side: 'player' }) as CombatEvent;
const swing = (attacker: string): CombatEvent => ({ type: 'attack', attacker, defender: 'f', side: 'player' }) as unknown as CombatEvent;

describe('what the fight says', () => {
  it('reads one Shop minion and the whole Shop, with the real amounts, and nothing else', () => {
    expect(shopNoteOf(sc('h', '+6/+3 right-most Shop minion'))).toEqual({ uid: 'h', one: true, attack: 6, health: 3 });
    expect(shopNoteOf(sc('d', '+0/+4 Shop'))).toEqual({ uid: 'd', one: false, attack: 0, health: 4 });
    expect(shopNoteOf(sc('r', '+4/+3 next Shop'))).toEqual({ uid: 'r', one: false, attack: 4, health: 3 });
    expect(shopNoteOf(sc('r', '+3/+3 next Shop (x3)')), 'Rocket Power says how many times').toEqual({ uid: 'r', one: false, attack: 9, health: 9 });
    for (const t of ['+0/+0 Shop', '+2/+0 Spell Power', 'Star Seed feeds the Starform when the Shop opens']) expect(shopNoteOf(sc('d', t))).toBeNull();
  });
  it('one pop-up for each giver, its repeats inside it, yours only', () => {
    const ev = [sc('a', '+2/+2 Shop'), sc('b', '+4/+4 Shop'), sc('a', '+2/+2 Shop'), sc('foe', '+9/+9 Shop')];
    const pops = popsIn(ev, 0, ev.length, (u) => u !== 'foe');
    expect(pops.map((p) => [p.uid, p.fires.map((f) => f.at)])).toEqual([['a', [0, repeatGap(2)]], ['b', [0]]]);
  });
});

describe('where it stands', () => {
  const card = 0.92, board = { left: 366, right: 1580 }, foeY = 354.8;
  it('is always directly above the giver, all along the row', () => {
    for (const one of [true, false]) for (const x of [506, 662, 818, 973, 1129, 1285, 1441]) {
      const s = popSpot({ x, y: 585 }, card, foeY, one, board);
      expect(s.x).toBe(x);
      expect(s.y).toBeLessThan(585 - 60);
      expect(s.from.x).toBe(x);
    }
  });
  it('a giver at the very end nudges it in only as far as the board goes', () => {
    const l = popSpot({ x: 420, y: 585 }, card, foeY, false, board), half = 150 * l.scale;
    expect(l.x).toBeCloseTo(board.left + half);
    expect(l.x - 420).toBeLessThan(half);
    expect(popSpot({ x: 1560, y: 585 }, card, foeY, false, board).x).toBeCloseTo(board.right - half);
    expect(popSpot({ x: 420, y: 585 }, card, foeY, false, board).from.x).toBe(420); // the mist still leaves the giver
  });
  it('never covers the numbers of the opponent above, and keeps its place with nobody left there', () => {
    const s = popSpot({ x: 973, y: 585 }, card, foeY, false, board), wordTop = s.y - (52 + 14) * s.scale;
    expect(wordTop).toBeGreaterThanOrEqual(foeY + 89.5); // the badges' lower edge at 1920 x 1080, measured
    expect(Math.abs(popSpot({ x: 973, y: 585 }, card, null, false, board).y - s.y)).toBeLessThan(2);
  });
  it('its medallions are the size of a card’s own', () => {
    const s = popSpot({ x: 973, y: 585 }, card, foeY, true, board);
    const { medal } = drawPop(new FireBuf(), new FireBuf(), new FireBuf(), 760, buildPop(true, { x: 0, y: 43 }), [{ at: 0 }]);
    expect(Math.abs(medal.z * s.scale - 51)).toBeLessThan(4);
  });
});

describe('the picture', () => {
  it('fits its buffers, shows nothing before it lands, and counts repeats up', () => {
    for (const one of [true, false]) {
      const p = buildPop(one, { x: 0, y: 43 }, true), fires = [0, 170, 340, 510, 680].map((at) => ({ at }));
      let most = 0;
      for (let t = 0; t <= popEnd(680); t += 8) {
        const b = [new FireBuf(), new FireBuf(), new FireBuf()] as const, d = drawPop(...b, t, p, fires);
        most = Math.max(most, ...b.map((x) => x.n));
        for (const x of b) for (let i = 0; i < x.n; i += 7) expect(Number.isFinite(x.v[i])).toBe(true);
        if (t < POP.hit - 5) expect(d.medal.al).toBe(0);
        if (t > POP.hit + 60 && t < 680 + POP.out) expect(d.medal.al).toBe(1);
      }
      expect(most).toBeLessThan(MAX_PICTURES);
      const landed = (t: number): number => drawPop(new FireBuf(), new FireBuf(), new FireBuf(), t, p, fires).medal.landed;
      expect([480, 650, 820, 990, 1160].map(landed)).toEqual([1, 2, 3, 4, 5]);
    }
  });
  it('the edge light covers the approved box of the board art, and its maps stay small', () => {
    expect(EDGE_BOX.x * 2540.02 + (1920 - 2540.02) / 2).toBeCloseTo(258.85, 1);
    expect(EDGE_BOX.w * 2540.02).toBeCloseTo(1415.53, 1);
    for (const f of ['edge-map', 'along-map', 'felt']) expect(statSync(resolve(__dirname, `${f}.webp`)).size).toBeLessThan(50_000);
    expect(readFileSync(resolve(__dirname, 'edgeLight.ts'), 'utf8')).toContain("mountLayer(stage.box, 'under')"); // under the opponent's minions
  });
  it('it is heard landing as it lands', () => {
    for (const one of [true, false]) { const land = fightStirMix(one)[2]!; expect(land[0] + 20 / land[3]).toBeCloseTo(POP.hit); }
  });
});

describe('what it does to the fight', () => {
  it('an Echo’s Shop buff joins the beat its minion falls in, and never makes a beat of its own', () => {
    const base = [swing('m'), dmg('h'), death('h'), dmg('k')];
    for (const text of ['+6/+3 right-most Shop minion', '+8/+8 Shop']) {
      const ev = [swing('m'), dmg('h'), death('h'), sc('h', text), dmg('k')];
      expect(buildBeats(ev).map((b) => [b.start, b.end])).toEqual([[0, 1], [1, 5]]);
      expect(compileMoments(ev).map((b) => [b.start, b.end])).toEqual([[0, 1], [1, 5]]);
      expect(compileMoments(ev)).toHaveLength(compileMoments(base).length);
    }
    expect(compileMoments([dmg('h'), sc('h', '+2/+0 Spell Power')])).toHaveLength(2); // any other narration keeps its beat
  });
  it('one Rally buff adds nothing to the swing; repeats hold it only until the last has played', () => {
    const pop = (n: number) => popsIn(Array.from({ length: n }, () => sc('a', '+2/+2 Shop')), 0, n, () => true);
    expect(popHoldMs(pop(1), 'a', 540, 440)).toBe(0);
    expect(popHoldMs(pop(2), 'a', 540, 440)).toBe(140);
    expect(popHoldMs(pop(2), 'other', 540, 440)).toBe(0);
    expect(popHoldMs([], 'a', 540, 440)).toBe(0);
  });
});
