// @vitest-environment jsdom
/**
 * QUEST (minion keyword): the exclamation point and the evolve flip.
 *
 *  - the mark shows, bursts on time, and never outlives its moment (a Skip or End Combat removes it at once);
 *  - the flip's keyframes are edge-on for the swap window, and the swap is delivered INSIDE that window;
 *  - interrupted at any point, the card is restored exactly (no inline style was ever written) and the new form is
 *    still delivered exactly once;
 *  - a combat unit keeps its old face until the flip releases it, and can never be left holding it.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import type { CardDef } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun } from '@game/sim';
import { EVOLVE_EDGE_AT_MS, EVOLVE_SPARKS_AT_MS, evolveCardElement, evolveKeyframes, finishQuestFx, playEvolve, playQuestComplete, questFxLive } from './questFx';
import { QUEST_FX, QUEST_MARK, resetQuestEvolveIndex } from './questFxConfig';
import { hardStopCombat, releaseCombatHold } from './combatHardStop';
import { claimEvolveSwap, evolveSwapsHeld, releaseAllEvolveSwaps, releaseEvolveSwap } from './evolveHold';
import { playDef } from './fx/playDef';
import { Unit } from './Unit';
import { useGame } from './store';
import { descTextOf, mount } from './renderedText.mount';
import type { UnitFrame } from './useCombatReplay';

vi.mock('./fx/playDef', () => ({ playDef: vi.fn(() => () => undefined), canPlayDefs: vi.fn(() => true), ensureDefsReady: vi.fn(async () => undefined) }));
const played = vi.mocked(playDef);

const OLD: CardDef = {
  id: 'qf_old', name: 'Flip Cub', tribe: 'beast', tier: 1, attack: 2, health: 9, keywords: [], effects: [], token: true,
  text: '**Quest:** this deals **6** damage. **Reward:** evolve.',
  quest: { goal: { kind: 'damageDealt', count: 6 }, reward: { kind: 'evolve', into: 'qf_new' } },
} as CardDef;
const NEW: CardDef = { id: 'qf_new', name: 'Flip Bear', tribe: 'beast', tier: 1, attack: 2, health: 9, keywords: [], effects: [], token: true, text: 'The evolved form.' } as CardDef;
for (const c of [OLD, NEW]) CARD_INDEX[c.id] = c;
resetQuestEvolveIndex();

const box = { cx: 300, cy: 300, w: 128, h: 128 };
const stopDeps = { sfx: () => undefined, retireFx: () => 0, clearParticles: () => undefined };

/** A card element with a stub Web Animation (jsdom has none): records the call and what was cancelled. */
function fakeCard(): { el: HTMLElement; anims: { keyframes: Keyframe[]; options: KeyframeAnimationOptions; cancelled: boolean; onfinish: (() => void) | null }[] } {
  const el = document.createElement('div');
  el.className = 'card';
  document.body.appendChild(el);
  const anims: ReturnType<typeof fakeCard>['anims'] = [];
  (el as unknown as { animate: unknown }).animate = (keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    const a = { keyframes, options, cancelled: false, onfinish: null as (() => void) | null, cancel() { a.cancelled = true; } };
    anims.push(a);
    return a;
  };
  return { el, anims };
}

beforeEach(() => { vi.useFakeTimers(); releaseCombatHold(); played.mockClear(); });
afterEach(() => { finishQuestFx(); releaseAllEvolveSwaps(); releaseCombatHold(); vi.useRealTimers(); document.body.innerHTML = ''; });

describe('Quest complete: the exclamation point', () => {
  const marks = (): Element[] => [...document.querySelectorAll('.questmark')];

  it('shows one mark, a glyph (never a drawn shape), over the minion', () => {
    playQuestComplete('u1', box);
    expect(marks()).toHaveLength(1);
    expect(marks()[0]!.textContent).toBe(QUEST_MARK);
    expect(QUEST_MARK).toBe('!');
    expect(marks()[0]!.querySelector('svg, canvas, img')).toBeNull();
    expect((marks()[0] as HTMLElement).style.animationDuration).toBe(`${QUEST_FX.markMs}ms`);
  });

  it('bursts on time (sparks and dust, where the mark stood), then is gone', () => {
    playQuestComplete('u1', box);
    vi.advanceTimersByTime(QUEST_FX.burstAtMs - 1);
    expect(played).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(played).toHaveBeenCalledTimes(1);
    expect(played.mock.calls[0]![0]).toBe('minion-quest-complete');
    const at = (played.mock.calls[0]![1] as { source: { x: number; y: number } }).source;
    expect(at.x).toBe(box.cx);
    expect(at.y).toBeLessThan(box.cy); // over the minion's upper half
    vi.advanceTimersByTime(QUEST_FX.markMs);
    expect(marks()).toHaveLength(0);
    expect(questFxLive()).toBe(0);
    expect(QUEST_FX.markMs).toBeLessThanOrEqual(QUEST_FX.completeMs); // the beat outlasts the mark
  });

  it('accelerated, every time divides by the fight speed', () => {
    playQuestComplete('u1', box, { speed: 4 });
    expect((marks()[0] as HTMLElement).style.animationDuration).toBe(`${QUEST_FX.markMs / 4}ms`);
    vi.advanceTimersByTime(QUEST_FX.burstAtMs / 4);
    expect(played).toHaveBeenCalledTimes(1);
  });

  it('End Combat (or a skipped fight returning to the Shop) removes it at once, fires no burst, and nothing new spawns', () => {
    playQuestComplete('u1', box);
    playQuestComplete('u2', box);
    expect(marks()).toHaveLength(2);
    hardStopCombat(stopDeps);
    expect(marks()).toHaveLength(0);
    playQuestComplete('u3', box);
    expect(marks()).toHaveLength(0);
    vi.advanceTimersByTime(5000);
    expect(played).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('Evolve: the flip', () => {
  const flipOf = (k: Keyframe): number => Number(/rotateY\((-?[\d.]+)deg\)/.exec(String(k.transform))![1]);
  const liftOf = (k: Keyframe): number => Number(/translateY\((-?[\d.]+)px\)/.exec(String(k.transform))![1]);

  it('the keyframes are transform only: shake, lift, edge-on, back round, land flat', () => {
    const frames = evolveKeyframes(24);
    for (const k of frames) expect(Object.keys(k).filter((p) => !['offset', 'easing', 'transform'].includes(p))).toEqual([]);
    expect(frames[0]!.offset).toBe(0);
    expect(frames.at(-1)!.offset).toBe(1);
    expect(flipOf(frames.at(-1)!)).toBe(0);
    expect(liftOf(frames.at(-1)!)).toBe(0); // flat on the board
    expect(String(frames.at(-1)!.transform)).toContain('scale(1)');
    expect(Math.min(...frames.map(liftOf))).toBe(-24); // lifted
    expect(frames.some((k) => /translateX\((7|-7)px\)/.test(String(k.transform)))).toBe(true); // the shake
  });

  it('the swap lands INSIDE the edge-on window (the old card is never seen turning into the new one)', () => {
    const frames = evolveKeyframes(24);
    const out = frames.find((k) => flipOf(k) === 90)!, back = frames.find((k) => flipOf(k) === -90)!;
    expect(out.easing).toBe('steps(1, end)'); // held at exactly 90 degrees until the far side takes over
    const from = Number(out.offset) * QUEST_FX.evolveMs, to = Number(back.offset) * QUEST_FX.evolveMs;
    expect(to - from).toBeCloseTo(QUEST_FX.edgeHoldMs, 5);
    expect(EVOLVE_EDGE_AT_MS).toBeGreaterThan(from);
    expect(EVOLVE_EDGE_AT_MS).toBeLessThan(to);
    expect(EVOLVE_SPARKS_AT_MS).toBeGreaterThan(to); // sparks and ring as the NEW face comes round
    expect(EVOLVE_SPARKS_AT_MS).toBeLessThan(to + QUEST_FX.flipInMs);
  });

  it('plays one additive animation on the card, swaps at the edge, fires sparks and ring after it, and ends clean', () => {
    const { el, anims } = fakeCard();
    const onEdge = vi.fn(), onDone = vi.fn();
    playEvolve('u1', el, box, { onEdge, onDone });
    expect(anims).toHaveLength(1);
    expect(anims[0]!.options).toMatchObject({ duration: QUEST_FX.evolveMs, composite: 'add', fill: 'none' });
    vi.advanceTimersByTime(EVOLVE_EDGE_AT_MS - 1);
    expect(onEdge).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onEdge).toHaveBeenCalledTimes(1);
    expect(played).not.toHaveBeenCalled();
    vi.advanceTimersByTime(EVOLVE_SPARKS_AT_MS - EVOLVE_EDGE_AT_MS);
    expect(played.mock.calls.map((c) => c[0])).toEqual(['minion-evolve']);
    anims[0]!.onfinish!();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onEdge).toHaveBeenCalledTimes(1);
    expect(el.getAttribute('style')).toBeNull(); // no inline style was ever written
    expect(questFxLive()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('skipped mid-shake: the animation is cancelled (the card is as it was), and the new form is still delivered once', () => {
    const { el, anims } = fakeCard();
    const onEdge = vi.fn(), onDone = vi.fn();
    const cancel = playEvolve('u1', el, box, { onEdge, onDone });
    vi.advanceTimersByTime(100);
    cancel();
    cancel();
    expect(anims[0]!.cancelled).toBe(true);
    expect(onEdge).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(el.getAttribute('style')).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(played).not.toHaveBeenCalled(); // no sparks for a flip nobody saw
    expect(vi.getTimerCount()).toBe(0);
  });

  it('End Combat finishes every flip in the air', () => {
    const a = fakeCard(), b = fakeCard();
    const edgeA = vi.fn(), edgeB = vi.fn();
    playEvolve('u1', a.el, box, { onEdge: edgeA });
    playEvolve('u2', b.el, box, { onEdge: edgeB });
    hardStopCombat(stopDeps);
    expect(a.anims[0]!.cancelled && b.anims[0]!.cancelled).toBe(true);
    expect(edgeA).toHaveBeenCalledTimes(1);
    expect(edgeB).toHaveBeenCalledTimes(1);
    expect(questFxLive()).toBe(0);
  });

  it('a hidden tab (the animation never reports finishing) still ends on the wall clock', () => {
    const { el } = fakeCard();
    const onDone = vi.fn();
    playEvolve('u1', el, box, { onEdge: () => undefined, onDone });
    vi.advanceTimersByTime(QUEST_FX.evolveMs + 300);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('with no card to move, the new form is delivered at once', () => {
    const onEdge = vi.fn();
    playEvolve('u1', null, box, { onEdge });
    expect(onEdge).toHaveBeenCalledTimes(1);
  });

  it('the motion plays on the card, never on the unit wrapper', () => {
    const unit = document.createElement('div');
    unit.className = 'unit';
    const card = document.createElement('div');
    card.className = 'card';
    unit.appendChild(card);
    expect(evolveCardElement(unit)).toBe(card);
    expect(evolveCardElement(card)).toBe(card);
    expect(evolveCardElement(null)).toBeNull();
  });
});

describe('Evolve in combat: the unit keeps its old face until the flip is edge-on', () => {
  const m = mount(null);
  afterAll(() => m.unmount());
  const frame = (cardId: string): UnitFrame => ({
    uid: 'p1', cardId, name: CARD_INDEX[cardId]!.name, tribe: 'beast', attack: 5, health: 9, baseAttack: 2, baseHealth: 9, alive: true,
    keywords: [], golden: false, divineShield: false, buffs: [], summonBonus: 0,
    ...(cardId === 'qf_old' ? { minionQuestProgress: 6 } : {}),
  } as unknown as UnitFrame);
  const show = (u: UnitFrame): string => {
    act(() => { useGame.setState({ run: createRun(7), compactCards: false }); });
    m.render(<Unit u={u} side="you" />);
    return descTextOf(m.container);
  };

  it('holds the old card through the engine swap, shows the new one on release, and the stats were never held', () => {
    expect(show(frame('qf_old'))).toContain('Quest');
    const held = show({ ...frame('qf_new'), attack: 7 });
    expect(held, 'still the old face').toContain('Quest: complete');
    expect(m.container.querySelector('[data-card]')!.getAttribute('data-card')).toBe('qf_old');
    expect(m.container.textContent).toContain('7'); // the buff that landed with it is on screen
    expect(evolveSwapsHeld()).toBe(1);
    expect(claimEvolveSwap('p1')).toBe(true); // the evolve beat took it: no self-release now
    act(() => { vi.advanceTimersByTime(5000); });
    expect(m.container.querySelector('[data-card]')!.getAttribute('data-card')).toBe('qf_old');
    act(() => { releaseEvolveSwap('p1'); }); // the flip is edge-on
    expect(m.container.querySelector('[data-card]')!.getAttribute('data-card')).toBe('qf_new');
    expect(descTextOf(m.container)).toBe('The evolved form.');
    expect(evolveSwapsHeld()).toBe(0);
  });

  it('unclaimed (a seek, a Skip past the cue), it lets go by itself', () => {
    show(frame('qf_old'));
    show(frame('qf_new'));
    expect(m.container.querySelector('[data-card]')!.getAttribute('data-card')).toBe('qf_old');
    act(() => { vi.advanceTimersByTime(200); });
    expect(m.container.querySelector('[data-card]')!.getAttribute('data-card')).toBe('qf_new');
  });

  it('a unit that mounts already evolved, or any other card change, holds nothing', () => {
    m.render(null as unknown as JSX.Element);
    show(frame('qf_new'));
    expect(m.container.querySelector('[data-card]')!.getAttribute('data-card')).toBe('qf_new');
    expect(evolveSwapsHeld()).toBe(0);
  });
});
