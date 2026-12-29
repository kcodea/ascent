// @vitest-environment jsdom
/**
 * R-FX-PICKED-UP-01 (Mike 2026-12-28, on Paymaster Pimm: "can we have it play in place instead? so if i go to sell the unit right away, it
 * doesnt drag along with him?"). The real player, on a card with a given box, with its canvas left out.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FireBuf } from '../felFire/fireMesh';

const at = vi.hoisted(() => ({ tick: null as ((ms: number) => void) | null, over: null as unknown }));
vi.mock('../pixiFx', () => ({ pixiFx: { renderer: {}, rendererFor: () => null, getTimeScale: () => 1, onRendererReady: () => {}, addUpdater: (f: (ms: number) => void) => { at.tick = f; return () => { at.tick = null; }; } } }));
vi.mock('../felFire/fireStage', async () => {
  const { FireBuf: Buf } = await import('../felFire/fireMesh');
  const layer = (): object => ({ buf: new Buf(4000), commit() {} });
  return { moveCard: () => null, FireStage: class { over = layer(); under = layer(); overBox = { children: [], addChildAt() {} }; constructor() { at.over = this.over; } mount() {} unmount() {} lift() {} destroy() {} } };
});
vi.mock('./lights', () => ({ lightCard: () => null, lightPicture: () => null, lightPictures: () => null }));
const { playLook } = await import('./moveFx');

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
afterEach(() => { document.body.innerHTML = ''; });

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
