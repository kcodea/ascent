// @vitest-environment jsdom
/**
 * R-FX-CARD-FOLLOW-01 (Mike 2026-12-21: "i noticed that the new dwarf tribe effect doesnt move with the card. this is a must on all of
 * these effects"). A card effect is drawn where its card is this frame: what is on a card goes with it, what joins two cards stays on
 * both, and only what belongs to the board stays put.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { atHome, carry, type Home, span } from './cardCarry';
import { CardFollow } from './cardFollow';
import { noteMove } from './cardMoves';
import { FireBuf } from './felFire/fireMesh';
import { arcOver, drawPicks, pickEnd, type PickScene } from './overflow/pickDraw';
import { settle } from './overflow/payoff';
import { drawPayoff, payoffEnd, type Payoff } from './overflow/squatDraw';
import { buildOpening, drawOpening } from './overflow/wraithDraw';
import { buildStir, drawStir } from './shopStir/stirDraw';
import { TRIBE_ART } from './tribeBuff/tribeDraw';
import type { Node, Row } from './tribeBuff/tribeKit';
import { Pen } from './tribeBuff/tribeMesh';
import type { TribeLook } from './tribeBuff/tribeTiming';

const W = 190, H = 230;
/** A card with a box where its slot is. jsdom lays nothing out, so its size and its place are given. */
function card(left = 100, top = 500, cls = 'card'): { el: HTMLElement; reads: () => number } {
  const el = document.createElement('div'), inner = document.createElement('div');
  let n = 0;
  el.className = cls; inner.className = 'cinner';
  const box = (): DOMRect => { n++; return { left, top, width: W, height: H, right: left + W, bottom: top + H, x: left, y: top, toJSON: () => ({}) }; };
  el.getBoundingClientRect = inner.getBoundingClientRect = box;
  for (const [k, v] of [['offsetWidth', W], ['offsetHeight', H], ['offsetLeft', left]] as const) Object.defineProperty(el, k, { get: () => { n++; return v; }, configurable: true });
  el.style.transformOrigin = `${W / 2}px ${H / 2}px`;
  el.append(inner);
  document.body.append(el);
  return { el, reads: () => n };
}
afterEach(() => { document.body.innerHTML = ''; });

describe('where a card is', () => {
  it('goes with a lunge, a shift, a lean and a swell, and never measures the card again', () => {
    const { el, reads } = card(), f = CardFollow.of(el)!, first = reads();
    expect([f.now.x - f.x0, f.now.y - f.y0, f.now.s, f.now.tilt]).toEqual([0, 0, 1, 0]);
    el.style.transform = 'translate(200px, -90px) rotate(10deg) scale(1.2)';
    f.update();
    // (Its frame's middle is a pixel or two off the point it turns about.)
    expect(Math.abs(f.now.x - f.x0 - 200)).toBeLessThan(1);
    expect(Math.abs(f.now.y - f.y0 + 90)).toBeLessThan(1);
    expect(f.now.s).toBeCloseTo(1.2);
    expect(f.now.tilt).toBeCloseTo((10 * Math.PI) / 180);
    expect(f.moving).toBe(true);
    el.style.transform = 'none';
    f.update();
    expect([f.now.x, f.now.y, f.now.s]).toEqual([f.x0, f.y0, 1]);
    expect(reads()).toBe(first);
  });
  it('leaves out the effect\'s own swell, and no one else\'s', () => {
    const { el } = card(), f = CardFollow.of(el)!, move = (): Animation => ({ playState: 'running', effect: null }) as unknown as Animation;
    // jsdom has no `scale` property of its own in computed style: give it the one a running animation would show.
    const real = window.getComputedStyle.bind(window), spy = vi.spyOn(window, 'getComputedStyle').mockImplementation((e) => new Proxy(real(e), { get: (t, k) => (k === 'scale' ? (e === el ? '1.1' : 'none') : Reflect.get(t, k)) }));
    const mine = move();
    noteMove(el, mine, { scale: '1' });
    expect(f.update().now.s).toBeCloseTo(1.1);
    f.own(mine);
    expect(f.update().now.s).toBe(1);
    noteMove(el, move(), { scale: '1' }); // another effect's, over it
    expect(f.update().now.s).toBeCloseTo(1.1);
    spy.mockRestore();
  });
  it('one that leaves the board keeps its last place', () => {
    const { el } = card(), f = CardFollow.of(el)!;
    el.style.transform = 'translate(60px, 20px)';
    const at = { ...f.update().now };
    el.remove();
    expect({ ...f.update().now }).toEqual(at);
    expect(f.gone).toBe(true);
  });
  it('one in the player\'s hand is where the pointer has it, and no card at all is null', () => {
    const { el } = card(), f = CardFollow.of(el)!;
    const held = document.createElement('div');
    held.className = 'dragcard';
    held.style.cssText = `width:${W}px;height:${H}px;transform:translate(900px, 300px);transform-origin:50% 50%`;
    document.body.append(held);
    el.classList.add('dragsrc');
    f.update();
    expect(f.now.x).toBeCloseTo(900 + W / 2 + (f.x0 - 100 - W / 2), 0);
    expect(f.now.y).toBeCloseTo(300 + H / 2 + (f.y0 - 500 - H / 2), 0);
    expect(CardFollow.of(null)).toBeNull();
  });
});

const D = { dx: 140, dy: -65 };
/** Every piece of `b` is a piece of `a`, moved by `d` (a ribbon's piece has two ends; a picture's second pair is its size). */
function movedBy(a: FireBuf, b: FireBuf, d: { dx: number; dy: number }, what: string): void {
  expect(b.n, what).toBe(a.n);
  let worst = 0;
  for (let i = 0; i < a.n * 20; i += 20) {
    const x = b.v[i]! - a.v[i]! - d.dx, y = b.v[i + 1]! - a.v[i + 1]! - d.dy;
    worst = Math.max(worst, Math.abs(x), Math.abs(y));
  }
  expect(worst, what).toBeLessThan(0.05);
}
const slot = (x: number, y: number, off = false): Home => ({ x, y, off: off ? { ...D, s: 1, tilt: 0 } : atHome() });

describe('what is drawn goes with it', () => {
  it('a card in its slot changes nothing; a point on one that turned turns with it; one between two keeps an end on each', () => {
    const a = slot(100, 100), b = slot(500, 100, true);
    expect({ ...carry(a, 130, 80) }).toEqual({ x: 130, y: 80 });
    const over: Home = { x: 0, y: 0, off: { dx: 10, dy: 0, s: 2, tilt: Math.PI / 2 } }, p = carry(over, 5, 0);
    expect([Math.round(p.x), Math.round(p.y)]).toEqual([10, 10]);
    expect({ ...span(a, b, 0, 120, 90) }).toEqual({ x: 120, y: 90 });
    expect({ ...span(a, b, 1, 480, 90) }).toEqual({ x: 480 + D.dx, y: 90 + D.dy });
  });

  it('every tribe effect: the giver\'s light, the way to each ally and the landing', () => {
    const node = (i: number, hit: number, look: TribeLook, off: boolean): Node => ({ x: 200 + i * 212, y: 700, k: 1, i, hit, d: Math.sign(i - 1) || 1, gap: Math.abs(i - 1), set: TRIBE_ART[look].set, off: off ? { ...D, s: 1, tilt: 0 } : atHome() });
    for (const look of Object.keys(TRIBE_ART) as TribeLook[]) {
      const pic = (all: boolean, t: number, who = [all, all, all, all]): FireBuf => {
        const r: Row = { S: node(1, 0, look, who[1]!), T: [node(0, 340, look, who[0]!), node(2, 340, look, who[2]!), node(3, 420, look, who[3]!)], ln: -1, lite: false, key: 1 };
        const pen = new Pen();
        pen.buf = new FireBuf(6000); pen.set = TRIBE_ART[look].set;
        TRIBE_ART[look].draw(pen, t, r);
        TRIBE_ART[look].over?.(pen, t, r);
        return pen.buf;
      };
      let most = 0, near = 0;
      for (let t = 0; t < 1300; t += 40) {
        const still = pic(false, t), all = pic(true, t);
        movedBy(still, all, D, `${look}, ${t} ms`);
        most = Math.max(most, still.n);
        // Only the last ally moves: something goes with it, and what is round the first ally does not stir.
        const one = pic(false, t, [false, false, false, true]);
        for (let i = 0; i < still.n * 20; i += 20) {
          const dx = one.v[i]! - still.v[i]!;
          if (Math.abs(dx - D.dx) < 0.1) near++;
          if (still.v[i]! < 230) expect(Math.abs(dx), `${look}, ${t} ms`).toBeLessThan(0.05);
        }
      }
      expect(most, look).toBeGreaterThan(5);
      expect(near, look).toBeGreaterThan(5);
    }
  });

  it('the Shop\'s mist: it leaves the giver, and closes round each Shop minion, wherever they are', () => {
    const pic = (t: number, giver: boolean, shop: boolean, all: boolean): FireBuf[] => {
      const row = (all ? [0, 1, 2] : [2]).map((i) => slot(600 + i * 212, 212, shop)), from = { x: 800, y: 560 };
      const s = buildStir(from, row, all, slot(800, 700, giver)), out = [new FireBuf(9000), new FireBuf(9000), new FireBuf(9000)];
      drawStir(out[0]!, out[1]!, out[2]!, t, s);
      return out;
    };
    for (const all of [true, false]) for (let t = 0; t < 1200; t += 40) {
      const still = pic(t, false, false, all), both = pic(t, true, true, all), only = pic(t, false, true, all);
      still.forEach((b, i) => movedBy(b, both[i]!, D, `layer ${i}, ${t} ms`));
      movedBy(still[1]!, only[1]!, D, `the aura, ${t} ms`);
      movedBy(still[2]!, only[2]!, D, `the ring, ${t} ms`);
      // The mist's near end is still the giver's: with the Shop alone moving it has hardly stirred as it leaves.
      if (t === 40) for (let i = 0; i < still[0]!.n * 20; i += 20) expect(Math.abs(only[0]!.v[i]! - still[0]!.v[i]!)).toBeLessThan(D.dx * 0.2);
    }
  });

  it('Overflow: every minion\'s light and both ends of a ribbon; Squatimus\'s waves stay on the board', () => {
    const x = (i: number): number => 300 + i * 212, uids = ['sq', 'a', 'bob', 'b'];
    const s = settle(2, [{ uid: 'sq', kind: 'all' }, { uid: 'bob', kind: 'pick' }], [{ body: 0, giver: 'bob', to: 'a' }, { body: 1, giver: 'bob', to: 'b' }]);
    const homes = (off: boolean): Home[] => uids.map((_, i) => slot(x(i), 700, off)), at = (u: string): number => uids.indexOf(u);
    const picks = (off: boolean): PickScene => { const h = homes(off); return { y: 700, shared: s.shared, own: s.own.map((o) => ({ ...o, x: x(at(o.uid)), b: h[at(o.uid)]! })), picks: s.picks.map((p) => ({ ...p, x: x(at(p.to)), a: h[at(p.giver)]!, b: h[at(p.to)]!, arc: arcOver(x(at(p.giver)), x(at(p.to)), 700, -1, 1) })) }; };
    const waves = (off: boolean): Payoff => ({ row: uids.map((_, i) => x(i)), y: 700, cards: homes(off), givers: [0], slams: s.slams, rings: (i, j) => s.waveRings(i, uids[j]!) });
    let stayed = 0, went = 0;
    for (let t = 0; t < Math.max(pickEnd(picks(false)), payoffEnd(waves(false))); t += 20) {
      const a = new FireBuf(9000), b = new FireBuf(9000), c = new FireBuf(9000), d = new FireBuf(9000);
      drawPicks(a, t, picks(false)); drawPicks(b, t, picks(true)); movedBy(a, b, D, `the picks, ${t} ms`);
      drawPayoff(c, t, waves(false)); drawPayoff(d, t, waves(true));
      expect(d.n).toBe(c.n);
      for (let i = 0; i < c.n * 20; i += 20) { const m = d.v[i]! - c.v[i]!; if (Math.abs(m) < 0.05) stayed++; else { expect(m).toBeCloseTo(D.dx, 1); went++; } }
    }
    expect(stayed).toBeGreaterThan(20);
    expect(went).toBeGreaterThan(20);
    // …and the magic a payer draws in ends on it, while the bodies hang where they were.
    const open = (off: boolean, t: number): FireBuf => { const o = buildOpening({ bodies: 1, from: 500, left: 300, right: x(3), y: 700, inw: -1, hang: 200, into: [x(0)] }), b = new FireBuf(9000); o.cards = [slot(x(0), 700, off)]; drawOpening(b, t, o); return b; };
    const far = (t: number): number => { const a = open(false, t), b = open(true, t); let m = 0; for (let i = 0; i < a.n * 20; i += 20) m = Math.max(m, Math.abs(b.v[i]! - a.v[i]!)); return m; };
    expect(far(60)).toBeLessThan(1);
    expect(far(560)).toBeGreaterThan(D.dx * 0.8);
  });
});
