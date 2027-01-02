// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface Call { id: string; cards: unknown[]; from: unknown; into: number; speed: number }
const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), sounds: [] as number[], played: [] as unknown[], stopped: 0 }));
vi.mock('../pixiFx', () => ({ pixiFx: { renderer: {}, getTimeScale: () => 1, addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; } } }));
vi.mock('../sfx', () => ({ sfx: { forgeBurst: (hitIn: number) => { fx.sounds.push(hitIn); return null; }, warmForge: () => {} } }));
vi.mock('../moveFx/moveFx', () => ({
  MAX_SPEED: 8,
  playLook: (id: string, c: { to: Array<{ card?: unknown }>; from?: unknown; into?: number; speed?: number }) => {
    fx.played.push({ id, cards: c.to.map((e) => e.card), from: c.from, into: c.into, speed: c.speed });
    return () => { fx.stopped++; };
  },
}));

import type { CombatEvent, ConsequenceEvent } from '@game/core';
import { CARD_INDEX, poolFor } from '@game/content';
import { createRun, ownLedger, prepareActionWithPresentation, reduce, type Action, type BoardCard, type RunState } from '@game/sim';
import { heldFor, holdStat, releaseAllStats, scheduleFor } from '../fx/statHold';
import { type Look, LOOKS } from '../moveFx/looks';
import { type Move, MOVES } from '../moveFx/moves';
import { addHit, FORGE, hitFor, isTankerchief } from './forgeTiming';
import { raisesHimself } from './forgeWho';
import { clearForge, forgeBurst, forgeLive, shopForge } from './forgeFx';

const played = (): Call[] => fx.played as Call[];
const tick = (ms: number): void => { for (let t = 0; t < ms; t += 10) for (const f of [...fx.ticks]) f(10); };
const seat = (uid: string): HTMLElement => {
  document.body.insertAdjacentHTML('beforeend', `<div data-zone="warband"><div class="card" data-uid="${uid}"></div></div>`);
  return document.querySelector<HTMLElement>(`[data-uid="${uid}"]`)!;
};
beforeEach(() => { fx.sounds = []; fx.played = []; fx.stopped = 0; });
afterEach(() => { clearForge(); releaseAllStats(); document.body.innerHTML = ''; });

describe('the look (R-TANKERCHIEF-FORGE-01)', () => {
  const steps = (LOOKS['tankerchief-forge'] as Look).steps;
  it('he heats up and swells first, and the sparks leave on the burst; it is all gone by its end', () => {
    for (const s of steps) expect(s.at, s.move).toBeLessThanOrEqual(FORGE.hit);
    for (const m of ['mistring', 'streaks', 'fly']) expect(steps.find((s) => s.move === m)!.at).toBe(FORGE.hit);
    for (const m of ['warm', 'grow']) expect(steps.find((s) => s.move === m)!.at).toBe(0);
    expect((LOOKS['tankerchief-forge'] as Look).ms).toBe(FORGE.end);
    expect((LOOKS['tankerchief-forge'] as Look).ember).toBe(true); // his own picture glows: it is never lost under flat light
  });

  it('plays on him alone: nothing on a giver, nothing that travels, and nothing drawn over the cards', () => {
    for (const s of steps) {
      const m = MOVES[s.move] as Move;
      expect([s.on, m.kind === 'run', !!s.p.over, m.kind === 'draw' && !!m.over], s.move).toEqual(['T', false, false, false]);
    }
  });
});

describe('when it plays', () => {
  it('is his, and his Season 1 copy\'s, and nobody else\'s', () => {
    expect([isTankerchief('dw3_tankerchief'), isTankerchief('s6_dw3_tankerchief'), isTankerchief('dw3_kneel'), isTankerchief(undefined)]).toEqual([true, true, false, false]);
  });

  it('a fast chain of triggers is a few whole bursts, never one on top of another', () => {
    expect(Array.from({ length: 13 }, (_, i) => 280 + i * 80).reduce<number[]>(addHit, [])).toEqual([280, 760, 1240]);
  });

  it('he never bursts before the gains that set it off, or before he has had time to heat up', () => {
    expect([hitFor([]), hitFor([400]), hitFor([], 2), hitFor([400, 90], 2)]).toEqual([280, 400, 140, 400]);
  });

  it('starts so that the burst is on the number, plays on his card only, and lets go of it after', () => {
    const el = seat('t');
    expect(forgeBurst(el, 480)).toBe(true);
    tick(190);
    expect(played()).toEqual([]); // the number is still on its way
    tick(20);
    expect(played()).toHaveLength(1);
    expect(played()[0]).toMatchObject({ id: 'tankerchief-forge', cards: [el], from: undefined, speed: 1 });
    expect(played()[0]!.into).toBeLessThanOrEqual(10);
    tick(900);
    expect([forgeLive(), fx.ticks.size]).toEqual([0, 0]);
  });

  it('a call that comes late starts part way in', () => {
    forgeBurst(seat('t'), 100);
    expect(played()[0]!.into).toBe(FORGE.hit - 100);
  });

  it('six Dwarves at once are one burst with one sound; a later trigger is a new one', () => {
    const el = seat('t');
    for (let i = 0; i < 6; i++) forgeBurst(el, 280 + i * 8);
    tick(20);
    expect([played().length, fx.sounds.length]).toEqual([1, 1]);
    tick(480);
    forgeBurst(el, 280);
    expect([played().length, fx.sounds.length, forgeLive()]).toEqual([2, 2, 1]);
  });

  it('a Skip draws nothing, a seek ends it, and a card that leaves the board has no more coming', () => {
    const el = seat('t');
    expect([forgeBurst(el, 20, 12), forgeBurst(null, 280)]).toEqual([false, false]);
    forgeBurst(el, 280); clearForge();
    expect([fx.stopped, forgeLive()]).toEqual([1, 0]);
    forgeBurst(el, 600); el.remove(); tick(700);
    expect([played().length, forgeLive()]).toEqual([1, 0]);
  });

  it('in the Shop his number waits for the burst, and the burst for the Dwarves it answers', async () => {
    seat('t');
    shopForge('t', { attack: 1, health: 4 }, ['a', 'b']);
    holdStat('a', { attack: 2 }, { origin: 'cue', startAt: 410 }); // placed after his, in the same beat
    holdStat('b', { health: 5 }, { origin: 'cue', startAt: 900 }); // no Attack: he is not answering that one
    await Promise.resolve();
    expect(scheduleFor('t')!.startAt).toBe(410);
    expect(heldFor('t')).toMatchObject({ attack: 1, health: 4 });
    expect(fx.sounds).toEqual([410]);
    tick(120);
    expect(played()).toEqual([]);
    tick(20);
    expect(played()).toHaveLength(1);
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
