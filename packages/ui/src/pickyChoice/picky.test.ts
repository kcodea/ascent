// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: [] as string[], renderer: {} as object | null }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    get renderer() { return fx.renderer; }, getTimeScale: () => 1, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('../slotFollow', () => ({ followSlot: () => null }));
vi.mock('../sfx', () => ({ sfx: { pickyChoice: () => { fx.sounds.push('pick'); return { stop: () => { fx.sounds.push('stopped'); } }; }, warmPicky: () => {} } }));
vi.mock('../spellEdge/spellEdgeFx', () => ({ canSpellEdge: (speed = 1) => fx.renderer !== null && speed <= 8 }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import { CARD_INDEX } from '@game/content';
import { type BoardMinion, combatSide, type CombatEvent, makeRng, simulate } from '@game/core';
import { canPick, claimPick, clearPicks, expectPick, picksLive, playPicks } from './pickyFx';
import { isPickAt, PICK, pickedGrants, picksIn, typeCell, TYPES } from './pickyPlan';

const m = (cardId: string, attack: number, health: number, x: object = {}): BoardMinion => ({ cardId, attack, health, ...x }) as unknown as BoardMinion;
const picky = (golden = false): BoardMinion[] => [m('s6_d3_choosey', 5, 30, { keywords: ['RL'], golden }), m('stray', 2, 20)];
const fight = (us: BoardMinion[], them: BoardMinion[], mine: object = {}, first = true): CombatEvent[] =>
  simulate(us, them, makeRng(3), CARD_INDEX, combatSide({ tier: 5, questMods: mine }), combatSide({ tier: 5 }), { playerAttacksFirst: first }).events;
const firstPick = (ev: CombatEvent[]): number => ev.findIndex((_, i) => isPickAt(ev, i));

function card(x = 400, y = 600, w = 120, h = 160): HTMLElement {
  const el = document.createElement('div');
  el.className = 'card';
  el.getBoundingClientRect = () => ({ left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, x, y, toJSON: () => ({}) });
  Object.defineProperty(el, 'offsetWidth', { value: w }); Object.defineProperty(el, 'offsetHeight', { value: h });
  el.getAnimations = () => [];
  document.body.appendChild(el);
  return el;
}
const flown: Element[] = [];
const run = (ms: number): void => { for (let i = 0; i < ms; i += 10) for (const f of [...fx.ticks]) f(10); };
const hidden = (el: HTMLElement): boolean => el.style.opacity === '0';

beforeEach(() => { fx.renderer = {}; fx.sounds.length = 0; flown.length = 0; Element.prototype.animate = function (this: Element) { flown.push(this); return {} as Animation; }; });
afterEach(() => { clearPicks(); document.body.innerHTML = ''; });

describe('what he picks comes from the fight\'s own events (R-PICKY-SAME-AGAIN-01)', () => {
  it('his swing: one card, from the minion to his right; two when Gilded', () => {
    const one = fight(picky(), [m('stray', 1, 60)]), at = one.findIndex((e) => e.type === 'attack');
    expect(picksIn(one, at, at + 5)).toEqual([{ picker: 'm0', picks: [{ key: 'player:hg0', side: 'player', from: 'm1' }] }]);
    const two = fight(picky(true), [m('stray', 1, 60)]);
    expect(picksIn(two, 0, 9)[0]?.picks.map((p) => p.key)).toEqual(['player:hg0', 'player:hg1']);
  });
  it('works the same for an enemy Picky Dragon', () => {
    const ev = fight([m('stray', 1, 60)], picky(), {}, false), i = firstPick(ev);
    expect(picksIn(ev, i, i + 1)[0]?.picks[0]).toMatchObject({ side: 'enemy', key: 'enemy:hg0' });
  });
  it('his Rally set off with no swing is found too', () => {
    const ev = fight(picky(), [m('stray', 1, 60)], { runeRallying: true }), i = firstPick(ev);
    expect(ev.slice(0, i).some((e) => e.type === 'attack')).toBe(false);
    expect(picksIn(ev, i, i + 1)[0]?.picks[0]?.from).toBe('m1');
  });
  it('names which cards of your hand are his', () => {
    const ev = fight(picky(true), [m('stray', 1, 60)]);
    expect([...pickedGrants(ev, () => true)].slice(0, 2)).toEqual([[0, 'player:hg0'], [1, 'player:hg1']]);
    expect(pickedGrants(ev, () => false).size).toBe(0);
  });
  it('every type in the game has its picture', () => {
    for (const c of Object.values(CARD_INDEX)) if (c.tribe !== 'neutral' && !c.spell && !c.token) expect(TYPES, `${c.id}: ${c.tribe}`).toContain(c.tribe);
    expect(typeCell('stray')).toBe(TYPES.indexOf(CARD_INDEX.stray!.tribe as (typeof TYPES)[number]));
    expect(typeCell('nope')).toBe(0);
  });
});

describe('the card in the hand', () => {
  it('is out of sight until its type card opens, then flies in', () => {
    const el = card(), from = card(300, 500);
    expect(expectPick('player:hg0', el)).toBe(true);
    expect(hidden(el)).toBe(true);
    expect(playPicks([{ key: 'player:hg0', cell: 1, from }], null)).toBe(PICK.land);
    run(PICK.lift + 100);
    expect(document.querySelectorAll('.pickytype')).toHaveLength(1);
    expect(hidden(el)).toBe(true);
    run(PICK.open - PICK.lift);
    expect(document.querySelectorAll('.pickytype')).toHaveLength(0);
    expect(hidden(el)).toBe(false);
    expect(flown).toContain(el);
    run(PICK.end);
    expect([picksLive(), fx.layers, fx.ticks.size]).toEqual([0, 0, 0]);
    expect(fx.sounds).toEqual(['pick']);
  });
  it('a play cut short leaves it in sight, with its sound stopped', () => {
    const el = card(), from = card(300, 500);
    expectPick('k', el);
    playPicks([{ key: 'k', cell: 1, from }], null);
    run(400);
    clearPicks();
    expect(hidden(el)).toBe(false);
    expect([picksLive(), fx.layers, document.querySelectorAll('.pickytype').length]).toEqual([0, 0, 0]);
    expect(fx.sounds).toEqual(['pick', 'stopped']);
  });
  it('is never hidden when nothing can be drawn, or when its minion has gone', () => {
    const el = card();
    fx.renderer = null;
    expect([canPick(), expectPick('k', el), hidden(el)]).toEqual([false, false, false]);
    fx.renderer = {};
    expect(expectPick('k', el)).toBe(true);
    expect(playPicks([{ key: 'k', cell: 1, from: null }], null)).toBe(0);
    expect(hidden(el)).toBe(false);
  });
  it('End of Turn: the next new card belongs to the play that has none yet', () => {
    const el = card(), other = card(500);
    playPicks([{ key: 'eot:a', cell: 1, from: card(300, 500) }], null);
    expect([claimPick('eot:', el), claimPick('eot:', other)]).toEqual([true, false]);
    run(PICK.open + 50);
    expect(hidden(el)).toBe(false);
  });
});

describe('it rides his own swing', () => {
  it('is timed back from the hit, and a swing held back holds it', () => {
    let s = 0;
    playPicks([{ key: 'k', cell: 1, from: card(300, 500) }], { tl: { time: () => s }, contactS: 1.14 });
    s = 0.2; run(10);
    expect(document.querySelectorAll('.pickytype')).toHaveLength(0);
    run(500); // time passes, his swing does not
    expect(document.querySelectorAll('.pickytype')).toHaveLength(0);
    s = 0.5; run(10);
    expect(document.querySelectorAll('.pickytype')).toHaveLength(1);
  });
  it('a swing too short for it does not cut it: it plays whole', () => {
    expect(playPicks([{ key: 'k', cell: 1, from: card(300, 500) }], { tl: { time: () => 0 }, contactS: 0.6 })).toBe(PICK.land);
  });
});
