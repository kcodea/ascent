// @vitest-environment jsdom
/**
 * R-FX-PICKED-UP-01 (Mike 2026-12-28, on Paymaster Pimm: "can we have it play in place instead? so if i go to sell the unit right away, it
 * doesnt drag along with him?"). The real player, on a card with a given box, with its canvas left out.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FireBuf } from '../felFire/fireMesh';

const at = vi.hoisted(() => ({ tick: null as ((ms: number) => void) | null, over: null as unknown }));
vi.mock('../pixiFx', () => ({ pixiFx: { renderer: {}, rendererFor: () => null, getTimeScale: () => 1, onRendererReady: () => {}, addUpdater: (f: (ms: number) => void) => { at.tick = f; return () => { at.tick = null; }; } } }));
vi.mock('../felFire/fireStage', () => ({ moveCard: () => null }));
vi.mock('./lookStage', async () => {
  const { FireBuf: Buf } = await import('../felFire/fireMesh');
  return { LookStage: class { over = { buf: new Buf(4000) }; under = { buf: new Buf(4000) }; overBox = { children: [], addChildAt() {} }; constructor() { at.over = this.over; } begin() { this.over.buf.reset(); this.under.buf.reset(); } commit() {} mount() {} unmount() {} lift() {} destroy() {} } };
});
vi.mock('./lights', () => ({ lightCard: () => null, lightPicture: () => null, lightPictures: () => null }));
const { playLook } = await import('./moveFx');
const { forgetLandingSpots, leftSpotOf, noteLandingSpot, standingRect } = await import('../landingSpot');

const W = 190, H = 230;
function card(): HTMLElement {
  const el = document.createElement('div'), inner = document.createElement('div');
  el.className = 'card'; inner.className = 'cinner';
  el.getBoundingClientRect = inner.getBoundingClientRect = () => ({ left: 100, top: 500, width: W, height: H, right: 100 + W, bottom: 500 + H, x: 100, y: 500, toJSON: () => ({}) });
  for (const [k, v] of [['offsetWidth', W], ['offsetHeight', H], ['offsetLeft', 100]] as const) Object.defineProperty(el, k, { get: () => v });
  el.append(inner);
  document.body.append(el);
  return el;
}
/** The card is in the player's hand: its slot is empty and a copy goes with the pointer, far to the right. */
function pickUp(el: HTMLElement): void {
  el.classList.add('dragsrc');
  const held = document.createElement('div');
  held.className = 'dragcard';
  held.style.width = `${W}px`; held.style.height = `${H}px`; held.style.transform = 'translate(1500px, 100px)';
  document.body.append(held);
}
/** The coins drawn this frame, about the middle of them. */
const drawn = (): { n: number; x: number } => {
  const { v, n } = (at.over as { buf: FireBuf }).buf, stride = v.length / 4000;
  let x = 0;
  for (let i = 0; i < n; i++) x += v[i * stride]!;
  return { n, x: x / n };
};
const SLOT = 100 + W / 2;
afterEach(() => { document.body.innerHTML = ''; forgetLandingSpots(); });

describe('R-FX-PICKED-UP-01: Pimm\'s coins stay in the slot', () => {
  it('when he is picked up, and to the end when he is sold', () => {
    const el = card(), stop = playLook('coin-shout', { to: [{ x: SLOT, y: 600, card: el }] })!;
    at.tick!(100);
    expect(drawn().n).toBeGreaterThan(0);
    expect(Math.abs(drawn().x - SLOT)).toBeLessThan(60);
    pickUp(el);
    at.tick!(50);
    expect(drawn().n).toBeGreaterThan(0);
    expect(Math.abs(drawn().x - SLOT)).toBeLessThan(60);
    document.body.innerHTML = ''; // sold
    at.tick!(300); // longer than an effect takes to fade where its card left
    expect(drawn().n).toBeGreaterThan(0);
    expect(Math.abs(drawn().x - SLOT)).toBeLessThan(60);
    stop();
  });
  it('and still go with him while the board moves him', () => {
    const el = card(), stop = playLook('coin-shout', { to: [{ x: SLOT, y: 600, card: el }] })!;
    el.style.transformOrigin = `${W / 2}px ${H / 2}px`;
    el.style.transform = 'translate(300px, 0px)';
    at.tick!(100);
    expect(Math.abs(drawn().x - SLOT - 300)).toBeLessThan(60);
    stop();
  });
  it('an effect without the setting goes along with the pointer', () => {
    const el = card(), stop = playLook('coins', { to: [{ x: SLOT, y: 600, card: el }] })!;
    pickUp(el);
    at.tick!(150);
    expect(drawn().x).toBeGreaterThan(1200);
    stop();
  });
});

describe('R-FX-PICKED-UP-01: what a minion just played shows on itself belongs to the spot where it came down', () => {
  const spot = { x: SLOT, y: 615, fx: SLOT, fy: 615 };
  it.each([['started before the grab', false], ['starts after it', true]] as const)('an effect that %s stays there', (_, late) => {
    const el = card();
    el.dataset.uid = 'a';
    noteLandingSpot('a', spot, 40);
    if (late) pickUp(el);
    const stop = playLook('coins', { to: [{ x: SLOT, y: 600, card: el }] })!;
    at.tick!(50);
    if (!late) pickUp(el);
    at.tick!(100);
    expect(drawn().n).toBeGreaterThan(0);
    expect(Math.abs(drawn().x - SLOT)).toBeLessThan(60);
    el.classList.remove('dragsrc'); // put down somewhere else: it does not jump after it
    at.tick!(20);
    expect(Math.abs(drawn().x - SLOT)).toBeLessThan(60);
    stop();
  });
  it('answers only once the minion is not standing there any more', () => {
    const el = card();
    noteLandingSpot('a', spot, 40);
    expect(leftSpotOf('a', el)).toBeNull();
    pickUp(el);
    expect(leftSpotOf('a', el)).toMatchObject(spot);
    expect(leftSpotOf('a', null)).toMatchObject(spot); // sold
    expect(leftSpotOf('b', null)).toBeNull();
  });
  it('is where a beam, a buff trail, the horn or a burst leaves from, though the emptied slot has slid', () => {
    vi.stubGlobal('DOMRect', class { right: number; bottom: number; constructor(public left: number, public top: number, public width: number, public height: number) { this.right = left + width; this.bottom = top + height; } });
    const el = card(), slid = { ...spot, x: spot.x + 130 };
    el.dataset.uid = 'a';
    noteLandingSpot('a', slid, 40);
    expect(standingRect(el).left).toBe(100); // still standing there: its own box
    pickUp(el);
    expect(standingRect(el)).toMatchObject({ left: 230, top: 500, width: W, height: H });
    el.classList.remove('dragsrc');
    el.setAttribute('data-falling', ''); // not down yet, and its effect has already begun
    expect(standingRect(el).left).toBe(230);
    el.removeAttribute('data-falling');
    el.classList.add('dragsrc');
    forgetLandingSpots(); // a card picked up later in the turn
    expect(standingRect(el).left).toBe(100);
    vi.unstubAllGlobals();
  });
});
