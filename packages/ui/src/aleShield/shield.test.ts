import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_INDEX } from '@game/content';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), can: true }));
vi.mock('../aleSigns/signMesh', () => ({
  signsReady: () => true, loadSigns: async () => {},
  SignMesh: class { mesh = { removeFromParent() {}, destroy() {} }; buf = { reset() {}, sign() {} }; clear(): void {} commit(): void {} link(): void {} },
}));
vi.mock('../felFire/fireStage', async () => {
  const { FireBuf } = await import('../felFire/fireMesh');
  const layer = (): object => ({ buf: new FireBuf(), holes: [], commit() {}, link() {} });
  return { moveCard: () => ({}), FireStage: class { overBox = { addChild() {} }; underBox = { addChildAt() {} }; over = layer(); under = layer(); mount(): void {} unmount(): void {} destroy(): void {} } };
});
vi.mock('../spellEdge/spellEdgeFx', () => ({ canSpellEdge: () => fx.can }));
vi.mock('../tribeBuff/tribeFx', () => ({ readNumbers: () => {}, keepNumbersOff: () => {} }));
vi.mock('../pixiFx', () => ({ pixiFx: { addUpdater: (f: (dt: number) => void) => { fx.ticks.add(f); return () => fx.ticks.delete(f); }, getTimeScale: () => 1, onRendererReady: () => {} } }));
vi.mock('../cardFollow', () => ({ CardFollow: { of: (el: { uid: string; gone?: boolean }) => ({ card: el, w: 180, now: { x: 300, y: 600, s: 1, tilt: 0 }, get gone() { return el.gone === true; }, update() { return this; }, own() {} }) } }));
vi.mock('../cardCarry', async (real) => ({ ...(await real<typeof import('../cardCarry')>()), offFrom: () => {} }));

import { CONSEQUENCE_PRESENTERS } from '../choreographer/consequencePresenters';
import { atHome } from '../cardCarry';
import { FireBuf } from '../felFire/fireMesh';
import { heldFor, releaseAllStats } from '../fx/statHold';
import { type Crystal, drawShields, type ShieldPic, wayTo } from './shieldDraw';
import { clearShields, flyShields, pourAlone, shieldsLive } from './shieldFx';
import { landWithShields } from './shieldNumber';
import { isDefensiveAle, SHIELD, SHIELD_AGAIN, SHIELDS, splitCasts } from './shieldTiming';

/** R-FX-DEFENSIVE-ALE-01: one shield out of the froth, one in behind each minion the cast buffed, the number on the lock-in. */
describe('which casts, and whom they reached', () => {
  it('is Defensive Ale only, and it splits into as many shields as the card reaches', () => {
    expect(isDefensiveAle('wo_health')).toBe(true);
    for (const other of ['wo_attack', 'wo_gold', 'fronttoback', undefined]) expect(isDefensiveAle(other)).toBe(false);
    expect(CARD_INDEX['wo_health']!.effects![0]!.params).toMatchObject({ count: SHIELDS });
  });
  it('takes each cast\'s minions from what the engine recorded, in order', () => {
    const id = (x: string): string => x;
    expect(splitCasts([...'abcbcd'], 2, id)).toEqual([['a', 'b', 'c'], ['b', 'c', 'd']]);
    expect(splitCasts([...'abab'], 2, id)).toEqual([['a', 'b'], ['a', 'b']]);
    expect(splitCasts([...'abc'], 1, id)).toEqual([['a', 'b', 'c']]);
    expect(splitCasts([], 1, id)).toEqual([]);
  });
});

const pic = (n: number, behind = false): ShieldPic => { const p: ShieldPic = { x: 400, y: 300, behind, cards: [] }; for (let i = 0; i < n; i++) { const home = { x: 200 + i * 200, y: 600, off: atHome() }; p.cards.push({ home, way: wayTo(p, home), seen: 1 }); } return p; };
const shot = (p: ShieldPic, t: number): { signs: [boolean, Crystal][]; over: FireBuf; under: FireBuf } => { const signs: [boolean, Crystal][] = [], over = new FireBuf(), under = new FireBuf(); drawShields(over, under, (top, c) => signs.push([top, { ...c }]), t, p); return { signs, over, under }; };
const same = (a: FireBuf, b: FireBuf): boolean => a.n === b.n && a.v.every((v, i) => v === b.v[i]);
describe('the picture', () => {
  it('is one shield, then one for each minion, each BEHIND its card', () => {
    expect(shot(pic(3), 140).signs.map(([top]) => top)).toEqual([true]);
    const at = shot(pic(3), SHIELD.hit + 40).signs;
    expect(at.map(([top]) => top)).toEqual([false, false, false]);
    expect(at.map(([, c]) => Math.round(c.x))).toEqual([200, 400, 600]);
    for (const [, c] of at) expect(c.h).toBeGreaterThan(216); // taller than the card: its outline shows all round
  });
  it('never splits for one minion, and for none it rises and is gone', () => {
    for (let t = 20; t < SHIELD.gone - 20; t += 10) expect(shot(pic(1), t).signs.length).toBe(1);
    expect(shot(pic(0), 140).signs.length).toBe(1);
    expect(shot(pic(0), SHIELD.hit).signs.length).toBe(0);
  });
  it('rises from behind the card of a minion that casts it', () => {
    expect(shot(pic(3, true), 140).signs.every(([top]) => !top)).toBe(true);
    expect(shot(pic(3, true), 140).over.n).toBe(0);
  });
  it('draws the same frame from the same time, only numbers, and is all gone by a second', () => {
    for (let t = 0; t < 1000; t += 20) {
      const a = shot(pic(3), t), b = shot(pic(3), t);
      expect(same(a.over, b.over) && same(a.under, b.under)).toBe(true); expect(a.signs).toEqual(b.signs);
      expect(a.over.v.every(Number.isFinite) && a.under.v.every(Number.isFinite)).toBe(true);
    }
    const end = shot(pic(3), SHIELD.end);
    expect(end.over.n + end.under.n + end.signs.length).toBe(0);
  });
});

describe('playing it', () => {
  const cards = new Map<string, HTMLElement>(), el = (uid: string): HTMLElement => { if (!cards.has(uid)) cards.set(uid, { uid, closest: () => null } as never); return cards.get(uid)!; }, from = { x: 500, y: 300 };
  beforeEach(() => { fx.can = true; clearShields(); });
  it('puts every minion of one cast in the same cast, landing together', () => {
    expect(['a', 'b', 'c'].map((u) => flyShields({ key: 'k', from }, el(u)))).toEqual([[SHIELD.hit], [SHIELD.hit], [SHIELD.hit]]);
    expect(shieldsLive()).toBe(1);
  });
  it('sorts a repeated cast out whichever way its gains are told', () => {
    const told = (order: string): number[] => [...order].map((u) => flyShields({ key: order, from }, el(u))![0]!);
    const later = SHIELD.hit + SHIELD_AGAIN;
    expect(told('abcdab')).toEqual([SHIELD.hit, SHIELD.hit, SHIELD.hit, later, later, later]);
    clearShields();
    expect(told('aabbcc')).toEqual([SHIELD.hit, later, SHIELD.hit, later, SHIELD.hit, later]);
    expect(shieldsLive()).toBe(2);
  });
  it('gives a repeated cast in a fight one lock-in each, sooner at a higher speed', () => {
    expect(flyShields({ key: 'f', from: null, speed: 2 }, el('a'), 3)).toEqual([0, 1, 2].map((k) => (SHIELD.hit + k * SHIELD_AGAIN) / 2));
  });
  it('tells every number its time even when too many casts are on screen', () => {
    const out = flyShields({ key: 'many', from }, el('a'), 12)!;
    expect(out).toHaveLength(12);
    out.forEach((t, k) => expect(t).toBe(SHIELD.hit + k * SHIELD_AGAIN));
    expect(shieldsLive()).toBe(6);
  });
  it('steps aside when it cannot be drawn, and cleans up when it ends or its minion is sold', () => {
    fx.can = false;
    expect(flyShields({ key: 'k', from }, el('a'))).toBeNull();
    fx.can = true;
    const sold = { uid: 'a', gone: true, closest: () => null };
    flyShields({ key: 'k', from }, sold as never); pourAlone(from);
    for (let t = 0; t <= SHIELD.end; t += 16) for (const f of [...fx.ticks]) f(16);
    expect(shieldsLive()).toBe(0); expect(fx.ticks.size).toBe(0);
  });
});

describe('the number', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] }); });
  afterEach(() => { vi.runAllTimers(); releaseAllStats(); vi.useRealTimers(); });
  const owed = (u: string): number => heldFor(u)?.health ?? 0;
  it('goes up once, whole, as the shield locks in', () => {
    landWithShields('n1', [{ at: 370, gain: { attack: 0, health: 6 } }]);
    vi.advanceTimersByTime(360); expect(owed('n1')).toBe(6);
    vi.advanceTimersByTime(15); expect(owed('n1')).toBe(0);
  });
  it('goes up once for each cast, told together or one at a time', () => {
    const g = { attack: 0, health: 3 };
    landWithShields('n2', [{ at: 370, gain: g }, { at: 570, gain: g }]);
    landWithShields('n3', [{ at: 370, gain: g }]); landWithShields('n3', [{ at: 570, gain: g }]);
    for (const u of ['n2', 'n3']) expect(owed(u)).toBe(6);
    vi.advanceTimersByTime(380); for (const u of ['n2', 'n3']) expect(owed(u)).toBe(3);
    vi.advanceTimersByTime(200); for (const u of ['n2', 'n3']) expect(owed(u)).toBe(0);
  });
});

describe('End of Turn', () => {
  it('goes to the shields with who cast it, a minion or a rune', () => {
    for (const [by, told] of [[{ castByUid: 'm' }, { uid: 'm' }], [{ castByRune: 'rune_recurrence' }, { runeId: 'rune_recurrence' }]] as const) {
      const spellOnTarget = vi.fn(() => true), statGain = vi.fn(), runeCastGain = vi.fn(), castFanOutGain = vi.fn();
      CONSEQUENCE_PRESENTERS.statsChanged({ consequence: { type: 'statsChanged', target: { zone: 'board', uid: 'a', side: 'player' }, attack: 0, health: 3, permanent: true, channel: 'ordinary', spellId: 'wo_health', ...by }, beat: { id: 'b', source: { kind: 'spell', id: 'wo_health' } }, index: 0, ctx: { spellOnTarget, statGain, runeCastGain, castFanOutGain } } as never);
      expect(spellOnTarget).toHaveBeenCalledWith('wo_health', 'a', { attack: 0, health: 3 }, expect.objectContaining(told));
      expect(statGain).not.toHaveBeenCalled(); expect(runeCastGain).not.toHaveBeenCalled(); expect(castFanOutGain).not.toHaveBeenCalled();
    }
  });
});
