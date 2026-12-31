// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), sounds: [] as number[], drawn: 0, still: false }));
vi.mock('../pixiFx', () => ({ pixiFx: { renderer: {}, getTimeScale: () => 1, addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; } } }));
vi.mock('../sfx', () => ({ sfx: { goldRush: (topIn: number) => { fx.sounds.push(topIn); return null; }, warmGoldRush: () => {} } }));
vi.mock('../felFire/fireStage', () => ({ moveCard: () => null }));
vi.mock('../heroAttack/easing', () => ({ prefersReducedMotion: () => fx.still }));
vi.mock('./goldDraw', () => ({ W: 192, H: 248, goldTextures: () => ({}), drawGold: () => { fx.drawn++; } }));

import type { CombatEvent, ConsequenceEvent } from '@game/core';
import { CARD_INDEX, poolFor } from '@game/content';
import { createRun, ownLedger, prepareActionWithPresentation, reduce, type Action, type BoardCard, type RunState } from '@game/sim';
import { heldFor, holdStat, releaseAllStats, scheduleFor } from '../fx/statHold';
import { addTop, frontAt, GOLD, isTankerchief, lightAt, rushAt, topFor } from './goldTiming';
import { raisesHimself } from './goldWho';
import { clearGold, goldLive, goldRush, shopGold } from './goldFx';

const tick = (ms: number): void => { for (let t = 0; t < ms; t += 10) for (const f of [...fx.ticks]) f(10); };
/** Him on the Shop board, as `Card` draws him: the art's window, then the frame and the badge over it. */
const seat = (uid: string): HTMLElement => {
  document.body.insertAdjacentHTML('beforeend', `<div data-zone="warband"><div class="card" data-uid="${uid}"><div class="archbox"><div class="art"><img></div><img class="cframe"><span class="badge atk"></span></div></div></div>`);
  return document.querySelector<HTMLElement>(`[data-uid="${uid}"]`)!;
};
beforeEach(() => { HTMLCanvasElement.prototype.getContext = (() => ({})) as never; fx.sounds = []; fx.drawn = 0; fx.still = false; });
afterEach(() => { clearGold(); releaseAllStats(); document.body.innerHTML = ''; });

describe('the light (R-TANKERCHIEF-GOLD-01)', () => {
  it('starts under the bottom of his art, is at the top at 230 ms, and is gone soon after', () => {
    expect(frontAt(0)).toBeLessThan(-1);
    expect(frontAt(GOLD.top)).toBeGreaterThanOrEqual(1);
    for (let u = 1; u < GOLD.end; u++) expect(frontAt(u)).toBeGreaterThan(frontAt(u - 1)); // only ever up
    expect(GOLD.top).toBe(230);
    expect(lightAt(GOLD.top)).toBe(1);
    expect(lightAt(GOLD.end)).toBe(0);
  });

  it('is his, and his Season 1 copy\'s, and nobody else\'s', () => {
    expect([isTankerchief('dw3_tankerchief'), isTankerchief('s6_dw3_tankerchief'), isTankerchief('dw3_kneel'), isTankerchief(undefined)]).toEqual([true, true, false, false]);
  });

  it('a fast chain of triggers is a few whole rushes, never one on top of another', () => {
    const tops = Array.from({ length: 10 }, (_, i) => 230 + i * 80).reduce<number[]>(addTop, []);
    expect(tops).toEqual([230, 470, 710, 950]);
    expect(rushAt(tops, 950).u).toBe(GOLD.top);
    expect(rushAt(tops, 950 - 230 + GOLD.end).over).toBe(true);
  });

  it('it never reaches the top before the gains that set it off, or before it has had time to rise', () => {
    expect([topFor([]), topFor([400]), topFor([], 2), topFor([400, 90], 2)]).toEqual([230, 400, 115, 400]);
  });
});

describe('playing it', () => {
  it('is drawn inside his art only, under the frame and the badges, and cleans up after itself', () => {
    const el = seat('t');
    expect(goldRush(el, 230)).toBe(true);
    tick(200);
    const all = document.querySelectorAll('canvas');
    expect(all.length).toBe(1);
    expect(all[0]!.parentElement!.className).toBe('art');
    expect(all[0]!.style.pointerEvents).toBe('none');
    expect(fx.drawn).toBeGreaterThan(5);
    tick(600);
    expect([goldLive(), document.querySelectorAll('canvas').length, fx.ticks.size]).toEqual([0, 0, 0]);
  });

  it('six Dwarves at once are one rush with one sound; a later trigger starts a new one on the same light', () => {
    const el = seat('t');
    for (let i = 0; i < 6; i++) goldRush(el, 230 + i * 8);
    expect([document.querySelectorAll('canvas').length, fx.sounds.length]).toEqual([1, 1]);
    tick(300);
    goldRush(el, 230);
    expect([document.querySelectorAll('canvas').length, fx.sounds.length, goldLive()]).toEqual([1, 2, 1]);
  });

  it('a Skip draws nothing, and a card that leaves the board takes its light with it', () => {
    const el = seat('t');
    expect([goldRush(el, 20, 12), goldRush(null, 230)]).toEqual([false, false]);
    goldRush(el, 230); tick(50);
    el.remove(); tick(20);
    expect(goldLive()).toBe(0);
  });

  it('in the Shop his number waits for the light, and the light for the Dwarves it answers', async () => {
    seat('t');
    shopGold('t', { attack: 1, health: 4 }, ['a', 'b']);
    holdStat('a', { attack: 2 }, { origin: 'cue', startAt: 410 }); // placed after his, in the same beat
    holdStat('b', { health: 5 }, { origin: 'cue', startAt: 900 }); // no Attack: he is not answering that one
    await Promise.resolve();
    expect(scheduleFor('t')!.startAt).toBe(410);
    expect(heldFor('t')).toMatchObject({ attack: 1, health: 4 });
    expect(fx.sounds).toEqual([410]);
    tick(180);
    expect(fx.drawn).toBe(0); // still waiting at the bottom
    tick(230);
    expect(fx.drawn).toBeGreaterThan(15);
  });
});

describe('the sim says which part of a gain is his own', () => {
  const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
    const d = CARD_INDEX[cardId]!;
    return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over } as BoardCard;
  };
  const run = (board: BoardCard[], over: Partial<RunState> = {}): RunState => ({ ...createRun(1), setId: 'set3', phase: 'recruit', embers: 20, tier: 6, tribes: ['dwarf'],
    pool: Object.fromEntries(poolFor('set3').buyable.map((c) => [c.id, 5])), shop: [], hand: [], board, ...over } as RunState);
  const his = (s: RunState): Array<Extract<ConsequenceEvent, { type: 'statsChanged' }>> =>
    (prepareActionWithPresentation(s, { type: 'faceOmen' } as Action).batch?.events ?? []).filter((e): e is Extract<ConsequenceEvent, { type: 'statsChanged' }> => e.type === 'statsChanged' && e.target.uid === 't');

  it('at End of Turn: all of it when Kringle only buffed the others, and the rest is Kringle\'s when he is an end himself', () => {
    const middle = his(run([body('l', 'dw_brakka'), body('k', 'dw_foreman'), body('t', 'dw3_tankerchief'), body('r', 'dw_edward')]));
    expect(middle.length).toBeGreaterThan(0);
    for (const e of middle) expect([e.attack, e.health, e.own]).toEqual([2, 8, { attack: 2, health: 8 }]);
    const end = his(run([body('t', 'dw3_tankerchief'), body('k', 'dw_foreman'), body('r', 'dw_edward')]));
    for (const e of end) expect([e.attack, e.health, e.own]).toEqual([2, 6, { attack: 1, health: 4 }]);
  });

  it('in a fight: a buff he gives himself, on either side, and not one another Dwarf, a spell or a Ruby gives him', () => {
    const card = (uid: string): string | undefined => ({ t: 'dw3_tankerchief', foe: 's6_dw3_tankerchief', k: 'dw3_kneel' })[uid];
    const buff = (source: string, target: string, more: object = {}): CombatEvent => ({ type: 'buff', source, target, attack: 1, health: 4, ...more }) as CombatEvent;
    const log = [buff('k', 't'), buff('t', 't'), buff('foe', 'foe'), buff('k', 'k'), buff('t', 't', { spellId: 'growth' }), buff('t', 't', { ruby: true })];
    expect([...raisesHimself({ start: 0, end: 6 }, log, card)]).toEqual(['t', 'foe']);
    expect([...raisesHimself({ start: 0, end: 1 }, log, card), ...raisesHimself({ start: 3, end: 6 }, log, card)]).toEqual([]);
  });

  it('in a Shop action: his own row grows once for each other Dwarf that gained Attack, and stays put otherwise', () => {
    const s = run([body('b', SELLER), body('t', 'dw3_tankerchief'), body('x', 'dw_edward')]);
    const sold = reduce(s, { type: 'sell', uid: 'x' } as Action) as RunState, t = sold.board.find((c) => c.uid === 't')!;
    expect(ownLedger(s.board[1]!).count).toBe(0);
    expect(ownLedger(t)).toEqual({ attack: 1, health: 4, count: 1 });
    // Nothing is recorded as a gift to him: a record is what draws a line from the Dwarf that set it off.
    expect(sold.recruitBuffFx.filter((e) => e.targetUid === 't')).toEqual([]);
  });
});
const SELLER = Object.values(CARD_INDEX).find((c) => c.text === 'When you **Sell** a minion, gain **+2 Attack**.' && c.id.startsWith('dw'))!.id;
