// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0 }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, rendererFor: () => ({}), getTimeScale: () => 1, ensureUnderSlot: async () => null, ensureAboveSlot: async () => null, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} destroy(): void {} } }));

import { CARD_INDEX } from '@game/content';
import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { isSoulBuff, isUndeadCard, raisesUndeadAura, soulsInShop } from '../choreo/undeadAura';
import { EDGE, type Edged, drawEdge, edgeKick } from './edgeDraw';
import { clearEdges, edgesLive, settledRect, soulEdge, soulEdges } from './edgeFx';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) tick(16); };
const at = (i = 0, from = 0): Edged => ({ x: 200 + i * 210, y: 700, from, seed: i });
function card(i: number): HTMLElement {
  const unit = document.createElement('div'), c = document.createElement('div');
  c.className = 'card';
  c.getBoundingClientRect = () => ({ left: 100 + i * 200, top: 500, width: 190, height: 230, right: 290 + i * 200, bottom: 730, x: 100 + i * 200, y: 500, toJSON: () => ({}) });
  c.animate = vi.fn() as unknown as HTMLElement['animate'];
  unit.appendChild(c); document.body.appendChild(unit);
  return unit;
}
const drawn = (t: number, cards: Edged[]): [number, number] => {
  const o = new FireBuf(), u = new FireBuf();
  for (const c of cards) drawEdge(o, u, t, c);
  return [o.n, u.n];
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { clearEdges(); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('the Soul Edge picture (R-UNDEAD-SOUL-EDGE-01)', () => {
  it('draws nothing before it starts or after it ends', () => {
    expect(drawn(0, [at()])).toEqual([0, 0]);
    expect(drawn(EDGE.end + 1, [at()])).toEqual([0, 0]);
    expect(drawn(100, [at(0, 300)])).toEqual([0, 0]);
  });
  it('is a pure function of time', () => {
    const a = new FireBuf(), b = new FireBuf(), ua = new FireBuf(), ub = new FireBuf();
    drawEdge(a, ua, 200, at(1)); drawEdge(b, ub, 200, at(1));
    expect(a.n).toBe(b.n);
    expect(a.n).toBeGreaterThan(0);
    expect([...a.v.subarray(0, 64)]).toEqual([...b.v.subarray(0, 64)]);
  });
  it('a full board of seven Undead fits the picture budget at every moment', () => {
    const cards = Array.from({ length: 7 }, (_, i) => at(i));
    for (let t = 0; t <= EDGE.end; t += 10) { const [o, u] = drawn(t, cards); expect(o).toBeLessThan(MAX_PICTURES); expect(u).toBeLessThan(MAX_PICTURES); }
  });
  it('the blades run before the hit and the glint comes with it', () => {
    expect(drawn(EDGE.hit - 60, [at()])[0]).toBeGreaterThan(0);
    expect(drawn(EDGE.hit + 20, [at()])[0]).toBeGreaterThan(drawn(EDGE.hit + 400, [at()])[0]);
  });
  it('the card swells at the hit and settles', () => {
    expect(edgeKick(-1)).toBe(1);
    expect(edgeKick(0)).toBeGreaterThan(1.05);
    expect(Math.abs(edgeKick(600) - 1)).toBeLessThan(0.001);
  });
});

describe('playing the Soul Edge', () => {
  it('a whole board asked in one task is ONE play, and it ends', () => {
    expect(soulEdges([card(0), card(1), card(2), null])).toBe(3);
    expect(edgesLive()).toBe(1);
    expect(fx.layers).toBeGreaterThan(0);
    run(EDGE.end + 40);
    expect(edgesLive()).toBe(0);
    expect(fx.layers).toBe(0);
  });
  it('says when the number goes up, at the playback speed', () => {
    expect(soulEdge(card(0), 1)).toBe(EDGE.hit);
    expect(soulEdge(card(1), 2)).toBe(EDGE.hit / 2);
  });
  it('a second rise on the same card in the same moment follows the first', () => {
    const c = card(0);
    expect(soulEdge(c)).toBe(EDGE.hit);
    expect(soulEdge(c)).toBe(EDGE.hit + 300);
    expect(edgesLive()).toBe(1);
  });
  it('draws nothing on a Skip', () => {
    expect(soulEdge(card(0), 16)).toBe(-1);
    expect(edgesLive()).toBe(0);
  });
  it('the card is pressed at the hit', () => {
    const c = card(0), inner = c.querySelector('.card') as HTMLElement;
    soulEdge(c);
    run(EDGE.hit - 40);
    expect(inner.animate).not.toHaveBeenCalled();
    run(80);
    expect(inner.animate).toHaveBeenCalledTimes(1);
  });
  it('a reset ends every play', () => {
    soulEdge(card(0));
    clearEdges();
    expect(edgesLive()).toBe(0);
    expect(fx.layers).toBe(0);
  });
});

describe('a minion just played (owner 2026-12-18)', () => {
  const rect = (left: number, top: number, width: number, height: number): DOMRect => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
  const played = (transform: string): { unit: HTMLElement; card: HTMLElement } => {
    const row = document.createElement('div'), unit = document.createElement('div'), card = document.createElement('div');
    row.append(unit); unit.append(card); document.body.append(row);
    // The slot: 100x120 at (300,400) in the row. The unit is drawn where it was let go, 260 right and 190 up, at 1.25x.
    row.getBoundingClientRect = () => rect(0, 0, 1000, 600);
    Object.defineProperties(unit, { offsetParent: { value: row }, offsetLeft: { value: 300 }, offsetTop: { value: 400 }, offsetWidth: { value: 100 }, offsetHeight: { value: 120 } });
    unit.style.transform = transform;
    const k = transform ? 1.25 : 1, dx = transform ? 260 : 0, dy = transform ? -190 : 0;
    unit.getBoundingClientRect = () => rect(300 + dx - 50 * (k - 1), 400 + dy - 60 * (k - 1), 100 * k, 120 * k);
    // The card is the middle 80x100 of the unit.
    card.getBoundingClientRect = () => { const u = unit.getBoundingClientRect(); return rect(u.left + 10 * k, u.top + 10 * k, 80 * k, 100 * k); };
    return { unit, card };
  };
  it('the blades go on its slot, not where the card was let go', () => {
    const { unit, card } = played('translate(260px, -190px) scale(1.25)');
    const r = settledRect(unit, card);
    expect(r.left).toBeCloseTo(310, 3); expect(r.top).toBeCloseTo(410, 3);
    expect(r.width).toBeCloseTo(80, 3); expect(r.height).toBeCloseTo(100, 3);
  });
  it('a card at rest is read as drawn', () => {
    const { unit, card } = played('');
    expect(settledRect(unit, card)).toMatchObject({ left: 310, top: 410, width: 80, height: 100 });
  });
});

describe('which buffs are the Undead Aura rising', () => {
  const cards = new Map([['ds', 'deathswarmer'], ['k', 'knit'], ['b', 'beetle'], ['w', 'watcher'], ['sp', 'spore']]);
  it('knows an Undead and a card that raises the Aura', () => {
    expect(isUndeadCard('knit')).toBe(true);
    expect(isUndeadCard('beetle')).toBe(false);
    for (const id of ['deathswarmer', 'karthus', 'forsakenweaver', 'u3_ending']) expect(raisesUndeadAura(id), id).toBe(true);
    expect(raisesUndeadAura('spore')).toBe(false);
  });
  it('every minion whose text gives the Undead Aura something is known here', () => {
    for (const d of Object.values(CARD_INDEX)) {
      if (!/give your \**Undead Aura/i.test(d.text ?? '') || d.effects.length === 0 || d.spell) continue;
      expect(raisesUndeadAura(d.id), d.id).toBe(true);
    }
  });
  it('combat: the rise on an Undead is a Soul Edge, from a minion, a rune or the Lantern', () => {
    expect(isSoulBuff({ source: 'ds', target: 'k' }, cards)).toBe(true);
    expect(isSoulBuff({ source: 'ds', target: 'ds' }, cards)).toBe(true);
    expect(isSoulBuff({ source: 'Soul Toll', target: 'k' }, cards)).toBe(true);
    expect(isSoulBuff({ source: 'w', target: 'k', spellId: 'lanternofsouls' }, cards)).toBe(true);
  });
  it('combat: any other buff keeps its ribbon', () => {
    expect(isSoulBuff({ source: 'ds', target: 'b' }, cards)).toBe(false); // not an Undead
    expect(isSoulBuff({ source: 'sp', target: 'k' }, cards)).toBe(false); // "give your minions"
    expect(isSoulBuff({ source: 'ds', target: 'k', spellId: 'growth' }, cards)).toBe(false);
    expect(isSoulBuff({ source: 'Blade Mastery', target: 'k' }, cards)).toBe(false);
  });
  it('the Shop: the buff that matches the rise, on a card the Aura reaches', () => {
    const aura = [{ tribe: 'undead', attack: 1, health: 0, targets: ['k'] }];
    expect(soulsInShop(aura, { targetUid: 'k', attack: 1, health: 0 })).toBe(true);
    expect(soulsInShop(aura, { targetUid: 'k', attack: 1, health: 1 })).toBe(false);
    expect(soulsInShop(aura, { targetUid: 'b', attack: 1, health: 0 })).toBe(false);
    expect(soulsInShop(aura, { targetUid: 'k', attack: 1, health: 0, damage: 1 })).toBe(false);
    expect(soulsInShop([{ tribe: 'demon', attack: 1, health: 0, targets: ['k'] }], { targetUid: 'k', attack: 1, health: 0 })).toBe(false);
    expect(soulsInShop(undefined, { targetUid: 'k', attack: 1, health: 0 })).toBe(false);
  });
});
