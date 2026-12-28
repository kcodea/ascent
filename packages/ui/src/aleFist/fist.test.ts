// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), on: true, rapid: false, acted: [] as ((r: boolean) => void)[] }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, getTimeScale: () => 1, onRendererReady: () => {}, mountLayer: () => () => {},
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireStage', async () => {
  const { FireBuf } = await vi.importActual<typeof import('../felFire/fireMesh')>('../felFire/fireMesh');
  class Layer { buf = new FireBuf(); commit(): void {} link(): void {} }
  return { FireStage: class { over = new Layer(); under = new Layer(); overBox = { addChild() {} }; underBox = { addChild() {} }; mount(): void {} unmount(): void {} } };
});
vi.mock('../aleSigns/signMesh', () => ({
  signSheet: () => ({ names: ['fist'], source: {}, load: async () => {} }),
  SignMesh: class { buf = { reset() {}, sign() {} }; mesh = {}; commit(): void {} clear(): void {} link(): void {} },
}));
vi.mock('../spellEdge/spellEdgeFx', () => ({ canSpellEdge: () => fx.on }));
vi.mock('../fx/actionPressure', () => ({ shopInputRapid: () => fx.rapid, onShopAction: (f: (r: boolean) => void) => { fx.acted.push(f); return () => {}; } }));
vi.mock('../shardStream/cardCut', () => ({ frameBox: () => null }));

import { CARD_INDEX, poolFor } from '@game/content';
import { type BoardMinion, combatSide, type CombatEvent, makeRng, simulate } from '@game/core';
import { type BoardCard, createRun, prepareActionWithPresentation, type RunState } from '@game/sim';
import { normalizePresentationBatch } from '../choreographer/adapters/presentationBatchAdapter';
import { compileTimeline } from '../choreographer/compileTimeline';
import { canFist, claimCard, clearFists, expectCard, fistsLive, oweCards, slam } from './fistFx';
import { ALE_ID, aleGrants, aleKeyAt, castsInFight, castsInTurn, FIST, giftsOf, landsAt, shopKey } from './fistPlan';
import { cardPose, cardsWaiting, handMoved } from './handFlight';

const run = (ms: number): void => { for (let i = 0; i < ms; i += 10) for (const f of [...fx.ticks]) f(10); };
/** A card in the hand, `left` px along it. */
function card(uid: string, left = 0): HTMLElement {
  let hand = document.querySelector<HTMLElement>('[data-zone="hand"]');
  if (!hand) { hand = document.createElement('div'); hand.dataset.zone = 'hand'; document.body.appendChild(hand); }
  const el = document.createElement('div');
  el.className = 'card'; el.dataset.uid = uid;
  Object.defineProperties(el, { offsetParent: { get: () => hand }, offsetWidth: { value: 150 }, offsetHeight: { value: 200 }, offsetTop: { value: 0 }, offsetLeft: { configurable: true, value: left } });
  hand.appendChild(el);
  return el;
}
const seen = (el: HTMLElement): boolean => el.style.opacity === '';
const copies = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.alefist-card')];
const shown = (): number => copies().filter((c) => Number(c.style.opacity) > 0.01).length;

beforeEach(() => { vi.useFakeTimers(); fx.on = true; fx.rapid = false; });
afterEach(() => { clearFists(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('the new minion jumps up off the table and joins its own card in the hand (R-FX-REINFORCING-ALE-01)', () => {
  it('is out of sight in the hand until its copy lands on it; every other card is left alone', () => {
    const mine = card('b1'), other = card('b2', 150);
    expect(expectCard(shopKey('b1'), mine)).toBe(true);
    expect([seen(mine), seen(other)]).toEqual([false, true]);
    expect(slam({ x: 500, y: 300 }, [shopKey('b1')])).toBe(landsAt(1));
    run(FIST.pop - 20);
    expect(shown(), 'nothing jumps up before the fist lands').toBe(0);
    run(100);
    expect(shown()).toBe(1);
    expect(document.querySelectorAll('[data-uid="b1"]'), 'the copy never answers to the card\'s name').toHaveLength(1);
    run(landsAt(1) - FIST.pop - 100);
    expect(seen(mine)).toBe(false);
    run(60);
    expect([seen(mine), copies().length, cardsWaiting()]).toEqual([true, 0, 0]);
    run(400);
    expect(fistsLive()).toBe(0);
    expect(fx.ticks.size, 'nothing runs when nothing plays').toBe(0);
  });
  it('ends exactly on the card at rest', () => {
    const p = cardPose(FIST.land, { x: 10, y: 20 }, { x: 300, y: 900 }, 1.3);
    expect([p.x, p.y, p.scale, p.rot, p.alpha].map((n) => Math.round(n * 1000) / 1000 + 0)).toEqual([300, 900, 1, 0, 1]);
  });
  it('two minions: the second follows 130 ms behind, and each joins its own card', () => {
    const a = card('a'), b = card('b', 150);
    expectCard(shopKey('a'), a); expectCard(shopKey('b'), b);
    expect(slam({ x: 500, y: 300 }, [shopKey('a'), shopKey('b')])).toBe(landsAt(1) + FIST.next);
    run(FIST.pop + 60);
    expect(shown()).toBe(1);
    run(FIST.next);
    expect(shown()).toBe(2);
    run(landsAt(1) - FIST.pop - 60 - FIST.next + 20);
    expect([seen(a), seen(b)]).toEqual([true, false]);
    run(FIST.next);
    expect([seen(a), seen(b), copies().length]).toEqual([true, true, 0]);
  });
  it('touched early (a hover, a grab), it is simply in the hand, once', () => {
    for (const kind of ['pointerenter', 'pointerdown']) for (const at of [0, 200, 600]) {
      const el = card(kind + at);
      expectCard(shopKey(kind + at), el); slam({ x: 1, y: 1 }, [shopKey(kind + at)]);
      run(at);
      el.dispatchEvent(new Event(kind));
      expect([seen(el), copies().length], `${kind} at ${at}`).toEqual([true, 0]);
      run(1200);
      expect([seen(el), copies().length]).toEqual([true, 0]);
    }
  });
  it('played, sold or used up while it flies: its copy goes with it', () => {
    const el = card('b1');
    expectCard(shopKey('b1'), el); slam({ x: 1, y: 1 }, [shopKey('b1')]);
    run(450);
    el.remove();
    run(10);
    expect([copies().length, cardsWaiting()]).toEqual([0, 0]);
  });
  it('the hand moves under it: it still lands on its card', () => {
    const el = card('b1');
    expectCard(shopKey('b1'), el); slam({ x: 1, y: 1 }, [shopKey('b1')]);
    run(700);
    Object.defineProperty(el, 'offsetLeft', { configurable: true, value: 300 });
    handMoved();
    run(FIST.pop + FIST.land - 710);
    const x = /translate\(([-\d.]+)px/.exec(copies()[0]!.style.transform)![1];
    expect(Number(x)).toBeGreaterThan(280);
    run(20);
    expect([seen(el), copies().length]).toEqual([true, 0]);
  });
  it('a new phase, a Skip or a reset: every card is in sight at once', () => {
    const a = card('a'), b = card('b');
    expectCard(shopKey('a'), a); expectCard(shopKey('b'), b); slam({ x: 1, y: 1 }, [shopKey('a')]);
    run(400);
    clearFists();
    expect([seen(a), seen(b), copies().length, fistsLive()]).toEqual([true, true, 0, 0]);
  });
  it('if nobody comes for it, it shows itself', () => {
    const el = card('b1');
    expectCard(shopKey('b1'), el);
    vi.advanceTimersByTime(3300);
    expect(seen(el)).toBe(true);
  });
  it('a stopped frame clock (a hidden tab) never keeps it', () => {
    const el = card('b1');
    expectCard(shopKey('b1'), el); slam({ x: 1, y: 1 }, [shopKey('b1')]);
    vi.advanceTimersByTime(4000);
    expect([seen(el), fistsLive()]).toEqual([true, 0]);
  });
  it('cannot be drawn: the card is there, and the caller plays the plain cast', () => {
    const el = card('b1');
    expectCard(shopKey('b1'), el);
    fx.on = false;
    expect(canFist()).toBe(false);
    expect(slam({ x: 1, y: 1 }, [shopKey('b1')])).toBeNull();
    expect(seen(el)).toBe(true);
    expect(expectCard(shopKey('b2'), card('b2')), 'and a new one keeps its dust').toBe(false);
  });
  it('rapid input: the cards are simply there, the fist still lands (R-PERF-APM-01)', () => {
    const el = card('b1');
    expectCard(shopKey('b1'), el); slam({ x: 1, y: 1 }, [shopKey('b1')]);
    run(400);
    for (const f of fx.acted) f(true);
    expect([seen(el), copies().length, fistsLive()]).toEqual([true, 0, 1]);
    fx.rapid = true;
    const two = card('b2');
    expectCard(shopKey('b2'), two); slam({ x: 1, y: 1 }, [shopKey('b2')]);
    expect(seen(two)).toBe(true);
    expect(fistsLive()).toBe(2);
  });
  it('nothing given: the fist lands and no card jumps up', () => {
    expect(slam({ x: 1, y: 1 }, [])).toBe(0);
    run(500);
    expect([fistsLive(), copies().length]).toEqual([1, 0]);
  });
  it('three casts in a row play over each other, each with its own card', () => {
    const els = ['a', 'b', 'c'].map((u, i) => card(u, i * 150));
    els.forEach((el, i) => { expectCard(shopKey('abc'[i]!), el); slam({ x: 300 + i * 100, y: 300 }, [shopKey('abc'[i]!)]); run(200); });
    expect(fistsLive()).toBe(3);
    expect(shown()).toBe(2);
    run(1200);
    expect([els.every(seen), copies().length, fistsLive()]).toEqual([true, 0, 0]);
  });
});

describe('which cards are the Ale\'s own', () => {
  it('the Shop: a cast by a minion or a rune gets its own cards, never the hand\'s, and only the ones you hold', () => {
    const ales = [{ uids: ['h'], source: { kind: 'hand' }, phase: 'recruit' }, { uids: ['m1', 'gone'], source: { kind: 'minion', uid: 'z' }, phase: 'recruit' }] as never;
    const casts = [{ spellId: 'growth', source: { kind: 'minion', uid: 'z' }, phase: 'recruit' }, { spellId: ALE_ID, source: { kind: 'minion', uid: 'z' }, phase: 'recruit' }, { spellId: ALE_ID, source: { kind: 'rune', id: 'r' }, phase: 'recruit' }];
    expect(giftsOf(casts, ales, new Set(['h', 'm1'])).map((c) => c.gave)).toEqual([undefined, ['shop:m1'], []]);
  });
  it('a fight: both sides, and any other card given keeps its own arrival', () => {
    const ev = [
      { type: 'toHand', side: 'player', cardId: 'dw_orin', source: 'x', uid: 'g1' },
      { type: 'toHand', side: 'player', cardId: 'dw_foreman', source: 'm', uid: 'g2', spellId: ALE_ID },
      { type: 'sc', source: 'm', spellId: ALE_ID, side: 'player' },
      { type: 'toHand', side: 'enemy', cardId: 'dw_orin', source: 'e', uid: 'g3', spellId: ALE_ID },
      { type: 'sc', source: 'e', spellId: ALE_ID, side: 'enemy' },
      { type: 'sc', source: 'e', spellId: 'growth', side: 'enemy' },
    ] as unknown as CombatEvent[];
    const { casts } = castsInFight(ev);
    expect([...casts].map(([i, c]) => [i, c.keys])).toEqual([[2, ['player:g2']], [4, ['enemy:g3']]]);
    expect([...aleGrants(ev, () => true)], 'your second new card').toEqual([[1, 'player:g2']]);
    expect([aleKeyAt(ev, 3), aleKeyAt(ev, 0)]).toEqual(['enemy:g3', undefined]);
  });
  it('a real fight: the card says which spell gave it, on either side', () => {
    const cards = { ...CARD_INDEX, dw_brakka: { ...CARD_INDEX.dw_brakka!, keywords: ['RL'], effects: [{ on: 'onAttack', do: 'rallyCastNamedSpell', params: { spellId: ALE_ID } }] } } as unknown as typeof CARD_INDEX;
    const us = [{ cardId: 'dw_brakka', attack: 1, health: 60, keywords: ['RL'] }] as unknown as BoardMinion[], them = [{ cardId: 'stray', attack: 1, health: 60 }] as unknown as BoardMinion[];
    for (const side of ['player', 'enemy'] as const) {
      const ev = simulate(side === 'player' ? us : them, side === 'player' ? them : us, makeRng(3), cards, combatSide({ tier: 5 }), combatSide({ tier: 5 }), { playerAttacksFirst: true }).events;
      const cast = [...castsInFight(ev).casts.values()][0]!;
      expect(cast.keys, side).toHaveLength(1);
      expect(cast.keys[0]!.startsWith(side)).toBe(true);
    }
  });
  it('the hand asks for exactly the Ale\'s cards; the rest still gather out of the dust', () => {
    const src = readFileSync(join(__dirname, '../Recruit.tsx'), 'utf8');
    expect(src).toMatch(/if \(ales\.some\(\(r\) => r\.uids\.includes\(c\.uid\)\) && expectCard\(shopKey\(c\.uid\), card\)\) continue;[^\n]*\n\s*playPlateCoalesce\(card\);/);
  });
  it('an old fight, recorded before cards said which spell gave them: they form in the hand as they did', () => {
    const ev = [{ type: 'toHand', side: 'player', cardId: 'dw_orin', source: 'm' }, { type: 'sc', source: 'm', spellId: ALE_ID, side: 'player' }] as unknown as CombatEvent[];
    expect(castsInFight(ev).casts.get(1)!.keys).toEqual([]);
    expect(aleGrants(ev, () => true).size).toBe(0);
  });
  it('End of Turn: a real turn\'s casts, one card each, claimed in order by the cards that show up in the hand', () => {
    const d = CARD_INDEX.dw_brakka!;
    const l: BoardCard = { uid: 'l', cardId: 'dw_brakka', tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false };
    const s = { ...createRun(1), setId: 'set2', phase: 'recruit', embers: 20, tier: 6, tribes: ['dwarf'], pool: Object.fromEntries(poolFor('set2').buyable.map((c) => [c.id, 5])), board: [l], hand: [], ownedRunes: ['rune_recurrence'], questRecurringEndOfTurn: ['recastFirstSpell'], firstSpellThisTurnId: ALE_ID } as unknown as RunState;
    const turn = prepareActionWithPresentation(s, { type: 'faceOmen' } as never);
    const casts = castsInTurn(compileTimeline(normalizePresentationBatch(turn.batch!)));
    const got = turn.after.hand.map((c) => c.cardId);
    expect(got).toHaveLength(2);
    expect(casts.map((c) => [c.by, c.keys.map((k) => k.split(':')[2])])).toEqual(got.map((id) => ['rune_recurrence', [id]]));

    casts.forEach((c) => oweCards(c.keys));
    expect(claimCard('stray', card('x')), 'another card given that turn').toBe(false);
    const els = got.map((id) => { const el = card(id); expect(claimCard(id, el)).toBe(true); return el; });
    casts.forEach((c) => slam({ x: 1, y: 1 }, c.keys));
    run(1300);
    expect(els.every(seen)).toBe(true);
  });
});
