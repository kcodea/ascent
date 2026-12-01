import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '@game/core';
import { hitDamageOf, planClatter, type SlotRect } from './clatterPlan';
import { HIT_CLATTER_DEFAULTS, hitStrength } from './hitClatterConfig';

/** Five a side, 100 px cards 110 apart, the enemy row (e0..e4) 250 px above yours (p0..p4). */
const SLOTS: SlotRect[] = (['enemy', 'player'] as const).flatMap((side) =>
  Array.from({ length: 5 }, (_, index) => ({
    uid: `${side[0]}${index}`, side, index, cx: 100 + index * 110, cy: side === 'enemy' ? 200 : 450, w: 100,
  })));

const dmg = (target: string, amount: number, source?: string): CombatEvent =>
  ({ type: 'dmg', target, amount, remainingHp: 1, ...(source ? { source } : {}) });
const attack = (attacker: string, defender: string, swing = 0): CombatEvent => ({ type: 'attack', attacker, defender, swing });
const death = (target: string): CombatEvent => ({ type: 'death', target, side: target[0] === 'p' ? 'player' : 'enemy' });
const plan = (events: CombatEvent[], slots = SLOTS): ReturnType<typeof planClatter> => planClatter(events, 0, events.length, slots);
const strengths = (hits: { uid: string; input: { strength: number } }[]): Record<string, number> =>
  Object.fromEntries(hits.map((h) => [h.uid, h.input.strength]));

describe('planClatter: who is hit', () => {
  it('with no swing named, each card clatters at its own damage', () => {
    const p = plan([dmg('e2', 600, 'p2'), dmg('p2', 40, 'e2')]);
    expect(strengths(p.hits)).toEqual({ e2: hitStrength(600), p2: hitStrength(40) });
    expect(p.tier).toBe('massive');
    expect(p.centre).toEqual({ x: 320, y: 200 });
    expect(p.topUid).toBe('e2');
  });
  it('the largest amount wins when a card is hit twice', () => {
    expect(strengths(plan([dmg('e2', 20, 'p2'), dmg('e2', 80, 'p3'), dmg('e2', 30, 'p4')]).hits)).toEqual({ e2: hitStrength(80) });
  });
  it('zero damage and unknown uids do nothing', () => {
    const p = plan([dmg('e2', 0, 'p2'), dmg('ghost', 900, 'p2')]);
    expect(p).toEqual({ hits: [], aftershock: [], tier: null, centre: null, topUid: null });
  });
  it('a Ward gives 0.15 and no aftershock, unless the card also took damage', () => {
    const p = plan([{ type: 'shield', target: 'e2' }, { type: 'wardDowngrade', target: 'e4' }, { type: 'shield', target: 'e0' }, dmg('e0', 60, 'p2')]);
    expect(strengths(p.hits)).toEqual({ e0: hitStrength(60), e2: 0.15, e4: 0.15 });
    expect(p.aftershock).toEqual([]);
    expect(p.tier).toBe('medium');
  });
  it('pushes away from the source, and straight down when there is none on screen', () => {
    const up = plan([dmg('e2', 60, 'p2')]).hits[0]!.input.dir;
    expect(up.x).toBeCloseTo(0, 6);
    expect(up.y).toBeCloseTo(-1, 6);
    expect(plan([dmg('e2', 60)]).hits[0]!.input.dir).toEqual({ x: 0, y: 1 });
    expect(plan([dmg('e2', 60, 'gone')]).hits[0]!.input.dir).toEqual({ x: 0, y: 1 });
    expect(plan([dmg('e2', 60, 'e2')]).hits[0]!.input.dir).toEqual({ x: 0, y: 1 }); // its own damage
  });
  it('only the melee attacker carries a lever', () => {
    const ev = [dmg('e2', 60, 'p2'), dmg('p2', 60, 'e2')];
    const p = planClatter(ev, 0, 2, SLOTS, { attacker: 'p2', lever: { x: 1, y: -1 } });
    expect(Object.fromEntries(p.hits.map((h) => [h.uid, h.input.lever]))).toEqual({ e2: { x: 0, y: 0 }, p2: { x: 1, y: -1 } });
  });
  it('reads only its own moment', () => {
    expect(planClatter([dmg('e0', 900), dmg('e2', 60), dmg('e4', 900)], 1, 2, SLOTS).hits.map((h) => h.uid)).toEqual(['e2']);
  });
});

describe('planClatter: a swing is as big as the ATTACKER hits (owner 2026-11-30)', () => {
  const melee = { attacker: 'p2', lever: { x: 0, y: -1 } };
  it('a 10 Attack unit swinging into a 5,000 Attack unit is a small hit: no aftershock, no massive extras', () => {
    const ev = [dmg('e2', 10, 'p2'), dmg('p2', 5000, 'e2')];
    const p = planClatter(ev, 0, 2, SLOTS, melee);
    expect(p.tier).toBe('small');
    expect(p.topUid).toBe('e2');
    expect(p.aftershock).toEqual([]);
    expect(strengths(p.hits).e2).toBeCloseTo(hitStrength(10), 6);
  });
  it('the attacker reacts to the counter-blow only by the counter-blow dial (off by default)', () => {
    const ev = [dmg('e2', 10, 'p2'), dmg('p2', 5000, 'e2')];
    expect(strengths(planClatter(ev, 0, 2, SLOTS, melee).hits).p2).toBeCloseTo(hitStrength(5000) * HIT_CLATTER_DEFAULTS.counterShare, 6);
  });
  it('a 5,000 Attack unit swinging into a 10 Attack unit is massive, centred on the defender', () => {
    const p = planClatter([dmg('e2', 5000, 'p2'), dmg('p2', 10, 'e2')], 0, 2, SLOTS, melee);
    expect(p.tier).toBe('massive');
    expect(p.centre).toEqual({ x: 320, y: 200 });
    expect(p.aftershock.length).toBeGreaterThan(0);
  });
  it('a swing a Ward took has no size at all, however hard the counter-blow', () => {
    const p = planClatter([{ type: 'shield', target: 'e2' }, dmg('p2', 5000, 'e2')], 0, 2, SLOTS, melee);
    expect(p.tier).toBeNull();
    expect(p.aftershock).toEqual([]);
    expect(p.hits.map((h) => h.uid).sort()).toEqual(['e2', 'p2']);
  });
  it('a cleave counts its splash; damage with no swing behind it (a spell) is sized by itself as before', () => {
    expect(planClatter([dmg('e2', 20, 'p2'), dmg('e3', 600, 'p2'), dmg('p2', 9, 'e2')], 0, 3, SLOTS, melee).tier).toBe('massive');
    expect(plan([dmg('p2', 5000, 'e2')]).tier).toBe('massive');
  });
});

describe('planClatter: the aftershock', () => {
  const shock = (events: CombatEvent[], slots = SLOTS): ReturnType<typeof plan>['aftershock'] => plan(events, slots).aftershock;

  it('medium sends none', () => { expect(shock([dmg('e2', 149, 'p2')])).toEqual([]); });
  it('large reaches only the two neighbours in its row', () => {
    const s = strengths(shock([dmg('e2', 150, 'p2')]));
    expect(Object.keys(s).sort()).toEqual(['e1', 'e3']);
    expect(s.e1).toBeCloseTo(hitStrength(150) * HIT_CLATTER_DEFAULTS.adjacentShare, 6);
  });
  it('large at the row end reaches one, and a lone card reaches none', () => {
    expect(shock([dmg('e0', 499, 'p2')]).map((h) => h.uid)).toEqual(['e1']);
    const lone = SLOTS.filter((x) => x.side === 'player' || x.uid === 'e2');
    expect(shock([dmg('e2', 499, 'p2')], lone)).toEqual([]);
  });
  it('massive reaches both rows, fades and arrives later with distance, and tips away', () => {
    const s = shock([dmg('e2', 500)]);
    const by = Object.fromEntries(s.map((h) => [h.uid, h]));
    expect(by.p2).toBeDefined();
    expect(s.map((h) => h.uid)).not.toContain('e2');
    expect(by.e1!.input.strength).toBeGreaterThan(by.e0!.input.strength);
    expect(by.e1!.delayMs).toBeLessThan(by.e0!.delayMs);
    expect(by.e1!.delayMs).toBeCloseTo(HIT_CLATTER_DEFAULTS.waveDelayMs * 1.1, 6);
    expect(by.e1!.input.dir.x).toBeCloseTo(-1, 6);
    expect(by.e3!.input.dir.x).toBeCloseTo(1, 6);
  });
  it('massive stops at its reach', () => {
    const far = [...SLOTS, { uid: 'e9', side: 'enemy' as const, index: 9, cx: 320 + 500, cy: 200, w: 100 }];
    expect(shock([dmg('e2', 900)], far).map((h) => h.uid)).not.toContain('e9');
  });
  it('excludes cards hit or dying in the moment, even two dying at once', () => {
    const s = shock([dmg('e2', 900, 'p2'), dmg('p2', 900, 'e2'), death('e2'), death('p2'), death('e1')]).map((h) => h.uid);
    for (const uid of ['e2', 'p2', 'e1']) expect(s).not.toContain(uid);
    expect(s).toContain('e3');
  });
  it('does not replace an excluded neighbour with the next card along', () => {
    expect(shock([dmg('e2', 200, 'p2'), dmg('e1', 60, 'p2')]).map((h) => h.uid)).toEqual(['e3']);
  });
  it('sends one per moment, from the strongest hit, even when that target dies', () => {
    const p = plan([dmg('e1', 550, 'p2'), dmg('e2', 600, 'p2'), dmg('e3', 500, 'p2'), death('e2')]);
    expect(p.centre).toEqual({ x: 320, y: 200 });
    expect(new Set(p.aftershock.map((h) => h.uid)).size).toBe(p.aftershock.length);
    expect(p.aftershock.length).toBeGreaterThan(0);
  });
});

describe('hitDamageOf', () => {
  it('is what the attacker landed on its defender', () => {
    expect(hitDamageOf([attack('p2', 'e2'), dmg('e2', 600, 'p2'), dmg('p2', 40, 'e2')], 0)).toBe(600);
    expect(hitDamageOf([attack('p2', 'e2'), dmg('p2', 40, 'e2'), dmg('e1', 5, 'p2'), dmg('e2', 600, 'p2')], 0)).toBe(600);
  });
  it('is 0 for a blow a Ward absorbed or that landed nothing', () => {
    expect(hitDamageOf([attack('p2', 'e2'), { type: 'shield', target: 'e2' }, dmg('p2', 40, 'e2')], 0)).toBe(0);
    expect(hitDamageOf([attack('p2', 'e2')], 0)).toBe(0);
  });
  it('never reads a later swing of the same attacker, but sees past another unit attacking in between', () => {
    expect(hitDamageOf([attack('p2', 'e2'), { type: 'shield', target: 'e2' }, attack('p2', 'e2', 1), dmg('e2', 600, 'p2')], 0)).toBe(0);
    expect(hitDamageOf([attack('p2', 'e2'), attack('p3', 'e1'), dmg('e1', 7, 'p3'), dmg('e2', 600, 'p2')], 0)).toBe(600);
  });
});
