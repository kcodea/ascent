// @vitest-environment jsdom
/**
 * QUEST (minion keyword): the exclamation point and the evolve, as built for the polish pass.
 *
 *  - ONE timing table: the segments add up, and every sound sits on its visual landmark;
 *  - the card's pose is flat at both ends, lifted in the middle, and edge-on across the swap;
 *  - the scene allocates nothing after it is built, is deterministic for a seed, and ends;
 *  - at run time each sound starts on its landmark's own frame, and the swap lands inside the edge-on window;
 *  - interrupted at any point the card is exactly as it was (no inline style was ever written), the new form is still
 *    delivered exactly once, and no further sound fires;
 *  - a combat unit keeps its old face until the flip releases it, and can never be left holding it.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { Texture } from 'pixi.js';
import type { CardDef } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun } from '@game/sim';
import { evolveCardElement, evolveKeyframes, finishQuestFx, playEvolve, playQuestComplete, questFxLive, questSfxLog, recoilKeyframes } from './questFx';
import { EVOLVE_AT, QUEST_FX, QUEST_MARK, QUEST_SFX_AT, QUEST_SFX_CUES, resetQuestEvolveIndex } from './questFxConfig';
import { LIFT, LIFT_SCALE, QuestScene, evolvePose, landShake } from './questFxScene';
import { MARK_SHAPE } from './questFxTextures';
import type { QuestFxTextures } from './questFxTextures';
import { hardStopCombat, releaseCombatHold } from '../combatHardStop';
import { pixiFx } from '../pixiFx';
import { claimEvolveSwap, evolveSwapsHeld, releaseAllEvolveSwaps, releaseEvolveHold, releaseEvolveSwap } from './evolveHold';
import { Unit } from '../Unit';
import { useGame } from '../store';
import { descTextOf, mount } from '../renderedText.mount';
import type { UnitFrame } from '../useCombatReplay';

vi.mock('../sfx', async (orig) => ({ ...(await orig<typeof import('../sfx')>()), playFxSound: vi.fn(() => null) }));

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
const FRAME = 1000 / 60;
const E = Texture.EMPTY;
const fakeTex = (): QuestFxTextures => ({
  glow: E, star: E, shade: E, rim: E, emblem: E, emblemWhite: E, drop: E, sheen: [E, E, E, E, E, E], shard: [E, E, E, E], shock: [E, E], smoke: [E, E, E],
  spark: E, flare: E, lens: E, edge: E, markW: 224, markH: 400, glyphH: 250,
});

/** A card element with a stub Web Animation (jsdom has none): records what was asked of it. */
function fakeCard(): { el: HTMLElement; anims: { keyframes: Keyframe[]; options: KeyframeAnimationOptions; cancelled: boolean; paused: boolean; currentTime: number }[] } {
  const el = document.createElement('div');
  el.className = 'card';
  document.body.appendChild(el);
  const anims: ReturnType<typeof fakeCard>['anims'] = [];
  (el as unknown as { animate: unknown }).animate = (keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    const a = { keyframes, options, cancelled: false, paused: false, currentTime: 0, cancel() { a.cancelled = true; }, pause() { a.paused = true; } };
    anims.push(a);
    return a;
  };
  return { el, anims };
}
/** The FX clock, driven by hand: every updater the effects register is ticked one 60 Hz frame at a time. */
const updaters = new Set<(dt: number) => void>();
const tick = (): void => { for (const u of [...updaters]) u(FRAME); vi.advanceTimersByTime(FRAME); };
const frames = (n: number): void => { for (let i = 0; i < n; i++) tick(); };

beforeEach(() => {
  vi.useFakeTimers(); releaseCombatHold(); questSfxLog.length = 0; updaters.clear();
  vi.spyOn(pixiFx, 'addUpdater').mockImplementation((fn) => { updaters.add(fn); return () => { updaters.delete(fn); }; });
  vi.spyOn(pixiFx, 'mountLayer').mockImplementation(() => () => undefined);
});
afterEach(() => { vi.restoreAllMocks(); finishQuestFx(); releaseAllEvolveSwaps(); releaseCombatHold(); vi.useRealTimers(); document.body.innerHTML = ''; });

describe('the timing table', () => {
  it('the evolve segments add up to the beat, and the landmarks follow from them', () => {
    const q = QUEST_FX;
    expect(q.chargeMs + q.squashMs + q.liftMs + q.poiseMs + q.flipOutMs + q.edgeHoldMs + q.flipInMs + q.aloftMs + q.dropMs + q.settleMs).toBe(q.evolveMs);
    expect(EVOLVE_AT.end).toBe(q.evolveMs);
    expect(EVOLVE_AT.swap).toBeGreaterThan(EVOLVE_AT.edge);
    expect(EVOLVE_AT.swap).toBeLessThan(EVOLVE_AT.flipIn);
    expect(q.arriveAtMs).toBe(q.anticipateMs + q.slamMs);
    expect(q.completeMs).toBeGreaterThan(q.burstAtMs + 250); // the burst reads before the next beat
    expect(q.evolveSceneMs).toBeGreaterThanOrEqual(q.evolveMs);
  });

  it('every sound sits on its visual landmark', () => {
    const at = Object.fromEntries([...QUEST_SFX_AT.complete, ...QUEST_SFX_AT.evolve].map((c) => [c.cue, c.at]));
    expect(at['quest-shimmer']).toBe(0); // the anticipation
    expect(at['quest-arrive']).toBe(QUEST_FX.arriveAtMs); // the impact frame
    expect(at['quest-burst']).toBe(QUEST_FX.burstAtMs);
    expect(at['evolve-charge']).toBe(0);
    expect(EVOLVE_AT.lift - at['evolve-whoosh']!).toBeGreaterThanOrEqual(0); // it leads the spring up (its swell peaks late)
    expect(EVOLVE_AT.lift - at['evolve-whoosh']!).toBeLessThanOrEqual(100);
    expect(at['evolve-reveal']).toBe(EVOLVE_AT.reveal);
    expect(at['evolve-land']).toBe(EVOLVE_AT.land);
    expect(QUEST_SFX_CUES).toHaveLength(7);
    expect(QUEST_MARK).toBe('!');
    // The mark is two shapes: a gap of 12 to 15% of its height, and a round dot no wider than the stem top.
    expect(MARK_SHAPE.gap).toBeGreaterThanOrEqual(0.12);
    expect(MARK_SHAPE.gap).toBeLessThanOrEqual(0.15);
    expect(MARK_SHAPE.dotOverStemTop).toBeLessThanOrEqual(1);
    // End of Turn: the tally ticks (and pops) first and the emblem lands 6 to 8 frames after it, never later (critic D6).
    expect(QUEST_FX.eotTallyLeadMs).toBeGreaterThanOrEqual(0);
    expect(QUEST_FX.eotTallyLeadMs + QUEST_FX.arriveAtMs - QUEST_FX.slamMs).toBeGreaterThanOrEqual(100);
    expect(QUEST_FX.eotTallyLeadMs + QUEST_FX.arriveAtMs - QUEST_FX.slamMs).toBeLessThanOrEqual(134);
  });
});

describe('the card pose (shake, squash, lift, flip, land)', () => {
  const h = 200;
  it('is flat on the board at both ends', () => {
    for (const t of [0, EVOLVE_AT.end, EVOLVE_AT.end + 500]) expect(evolvePose(t, h)).toEqual({ x: 0, y: 0, sx: 1, sy: 1, tilt: 0, flip: 0 });
  });
  it('the shake ramps: bigger at the end of the charge than at its start', () => {
    const amp = (from: number, to: number): number => { let m = 0; for (let t = from; t < to; t += 2) m = Math.max(m, Math.abs(evolvePose(t, h).x)); return m; };
    expect(amp(300, EVOLVE_AT.squash)).toBeGreaterThan(amp(0, 120) * 4);
  });
  it('squashes down before it springs up, and springs past its height', () => {
    expect(evolvePose(EVOLVE_AT.lift - 1, h).sy).toBeLessThan(0.93);
    expect(evolvePose(EVOLVE_AT.lift - 1, h).y).toBeGreaterThan(0); // pressed into the board
    let top = 0;
    for (let t = EVOLVE_AT.lift; t < EVOLVE_AT.poise; t += 2) top = Math.min(top, evolvePose(t, h).y);
    expect(top).toBeLessThan(-h * LIFT); // ease-out-back: past where it settles
    expect(evolvePose(EVOLVE_AT.flipOut, h).y).toBeCloseTo(-h * LIFT, 5);
    expect(evolvePose(EVOLVE_AT.flipOut, h).sx).toBeCloseTo(LIFT_SCALE, 5);
  });
  it('LIFTS BY SCALE, not by travel: its centre never moves more than about 10 px, so it cannot cover the row above', () => {
    expect(LIFT_SCALE).toBeGreaterThanOrEqual(1.18);
    let far = 0;
    for (let t = EVOLVE_AT.lift; t < EVOLVE_AT.land; t += 4) far = Math.max(far, Math.abs(evolvePose(t, 150).y));
    expect(far).toBeLessThanOrEqual(11);
    // The wait between the spring up and the turn is three or four frames, never a dead hold.
    expect(Math.round(QUEST_FX.poiseMs / FRAME)).toBeLessThanOrEqual(4);
  });
  it('is at its narrowest across the swap, mirrored at it, and NEVER exactly edge-on (a card at 90 degrees has no pixels)', () => {
    const narrow = evolvePose(EVOLVE_AT.edge, h).flip;
    expect(narrow).toBeGreaterThan(80);
    expect(narrow).toBeLessThan(88);
    expect(evolvePose(EVOLVE_AT.swap - 0.01, h).flip).toBe(narrow);
    expect(evolvePose(EVOLVE_AT.swap, h).flip).toBe(-narrow);
    expect(evolvePose(EVOLVE_AT.flipIn - 0.01, h).flip).toBe(-narrow);
    for (let t = EVOLVE_AT.flipOut; t < EVOLVE_AT.aloft; t += 1) expect(Math.abs(evolvePose(t, h).flip)).toBeLessThan(88);
  });
  it('THE TURN IS SEEN: the card visibly changes width on at least 12 of its frames', () => {
    const width = (t: number): number => Math.cos((evolvePose(t, h).flip * Math.PI) / 180);
    let seen = 0;
    for (let t = EVOLVE_AT.flipOut + FRAME; t <= EVOLVE_AT.aloft + 0.01; t += FRAME) if (Math.abs(width(t) - width(t - FRAME)) > 0.025) seen++;
    expect(seen).toBeGreaterThanOrEqual(12);
  });
  it('the turn is 12 to 14 frames, easing in then out; the drop is 6 frames and accelerates; the landing squashes and shakes', () => {
    const turn = QUEST_FX.flipOutMs + QUEST_FX.edgeHoldMs + QUEST_FX.flipInMs;
    expect(Math.round(turn / FRAME)).toBeGreaterThanOrEqual(12);
    expect(Math.round(turn / FRAME)).toBeLessThanOrEqual(14);
    const w = (t: number): number => Math.cos((evolvePose(t, h).flip * Math.PI) / 180);
    expect(w(EVOLVE_AT.edge - 18) - w(EVOLVE_AT.edge - 1)).toBeGreaterThan(w(EVOLVE_AT.flipOut + 1) - w(EVOLVE_AT.flipOut + 18)); // ease-in
    expect(w(EVOLVE_AT.flipIn + 18) - w(EVOLVE_AT.flipIn + 1)).toBeGreaterThan(w(EVOLVE_AT.aloft - 1) - w(EVOLVE_AT.aloft - 18)); // ease-out
    expect(Math.round(QUEST_FX.dropMs / FRAME)).toBe(6);
    const y = (u: number): number => evolvePose(EVOLVE_AT.drop + u * QUEST_FX.dropMs, h).y;
    expect(y(0.5) - y(0)).toBeLessThan((y(0.999) - y(0.5)) * 0.4); // accelerating
    const hit = evolvePose(EVOLVE_AT.land + 8, h);
    expect(hit.sx).toBeCloseTo(1.1, 2);
    expect(hit.sy).toBeCloseTo(0.9, 2);
    expect([0, 17, 34, 51, 70].map((d) => landShake(d))).toEqual([3, -3, 2, -1, 0]); // 3 px, four frames, then still
    expect(hit.x).toBe(3);
  });
  it('the keyframes are transform only, in order, and carry the edge-on jump as two frames at one instant', () => {
    const k = evolveKeyframes(h);
    for (const f of k) expect(Object.keys(f).filter((p) => !['offset', 'easing', 'transform'].includes(p))).toEqual([]);
    for (let i = 1; i < k.length; i++) expect(Number(k[i]!.offset)).toBeGreaterThanOrEqual(Number(k[i - 1]!.offset));
    const flip = (f: Keyframe): number => Number(/rotateY\((-?[\d.]+)deg\)/.exec(String(f.transform))![1]);
    const i = k.findIndex((f) => flip(f) < -80);
    expect(flip(k[i - 1]!)).toBe(-flip(k[i]!));
    expect((Number(k[i]!.offset) - Number(k[i - 1]!.offset)) * EVOLVE_AT.end).toBeLessThan(0.05);
    expect(flip(k.at(-1)!)).toBe(0);
    expect(k.length).toBeGreaterThan(90); // one per frame: the eased curve, not a handful of linear tweens
    expect(recoilKeyframes(h)[0]!.transform).toBe(recoilKeyframes(h).at(-1)!.transform);
  });
});

describe('the scene (headless, pooled)', () => {
  it('Quest complete: every sprite exists once it is built, nothing is added per frame, and it ends', () => {
    const s = new QuestScene(fakeTex(), 'complete', 7);
    const n = s.spriteCount;
    expect(n).toBeGreaterThan(90);
    let alive = true, steps = 0;
    while (alive && steps < 400) { alive = s.update(FRAME); steps++; expect(s.spriteCount).toBe(n); }
    expect(alive).toBe(false);
    expect(steps * FRAME).toBeLessThanOrEqual(QUEST_FX.completeSceneMs + FRAME); // nothing outlives the play
    s.destroy();
  });
  it('a scene is REUSED: rewound, it plays the same picture again without creating a sprite', () => {
    const s = new QuestScene(fakeTex(), 'evolve', 11);
    const n = s.spriteCount;
    const shot = (): number[] => { for (let i = 0; i < 62; i++) s.update(FRAME); return s.over.children.filter((c) => c.visible).flatMap((c) => [Math.round(c.x * 10), Math.round(c.y * 10)]); };
    const a = shot();
    expect(a.length).toBeGreaterThan(40);
    s.reset();
    expect(s.over.children.some((c) => c.visible) || s.under.children.some((c) => c.visible)).toBe(false);
    expect(shot()).toEqual(a);
    expect(s.spriteCount).toBe(n);
    s.destroy();
  });
  it('place() moves both layers onto the card and scales them to it', () => {
    const s = new QuestScene(fakeTex(), 'evolve', 1);
    s.place({ cx: 400, cy: 300, w: 256, h: 192 });
    for (const c of [s.over, s.under]) { expect([c.x, c.y]).toEqual([400, 300]); expect([c.scale.x, c.scale.y]).toEqual([2, 1.5]); }
    expect(s.under.children.length).toBeGreaterThanOrEqual(4); // the shadow, the light behind the card, the landing dust
  });
  it('NOTHING DARK LINGERS and the dust is under the cards: after the landing only the under layer has dust, and it is gone in 0.45 s', () => {
    const s = new QuestScene(fakeTex(), 'evolve', 3);
    while (s.time < EVOLVE_AT.land + 460) s.update(FRAME);
    expect(s.under.children.filter((c) => c.visible)).toHaveLength(0);
    expect(s.over.children.filter((c) => c.visible && c.blendMode === 'normal')).toHaveLength(0);
  });
  it('reduced motion has its own quiet scene: a handful of sprites, no particles', () => {
    expect(new QuestScene(fakeTex(), 'complete', 1, true).spriteCount).toBeLessThanOrEqual(3);
    expect(new QuestScene(fakeTex(), 'evolve', 1, true).spriteCount).toBeLessThanOrEqual(3);
  });
  it('a cue fires once, on the frame its time is crossed, and a reset drops it', () => {
    const s = new QuestScene(fakeTex(), 'complete', 1);
    const at: number[] = [];
    s.cue(100, () => at.push(s.time));
    for (let i = 0; i < 20; i++) s.update(FRAME);
    expect(at).toHaveLength(1);
    expect(at[0]! - 100).toBeLessThan(FRAME);
    s.reset();
    for (let i = 0; i < 20; i++) s.update(FRAME);
    expect(at).toHaveLength(1);
  });
});

describe('Quest complete at run time', () => {
  it('starts each sound on its landmark frame, moves the card only by a paused additive animation, and ends clean', () => {
    const { el, anims } = fakeCard();
    playQuestComplete('u1', box, { card: el });
    expect(anims).toHaveLength(0); // nothing is animated on the start frame (it is also the commit frame)
    frames(Math.ceil(QUEST_FX.arriveAtMs / FRAME));
    expect(anims).toHaveLength(1); // the recoil exists by the time the emblem lands
    expect(anims[0]!.options).toMatchObject({ composite: 'add', fill: 'none' });
    expect(anims[0]!.paused).toBe(true);
    frames(Math.ceil(QUEST_FX.completeSceneMs / FRAME) + 4);
    expect(questSfxLog.map((x) => x[0])).toEqual(['quest-shimmer', 'quest-arrive', 'quest-burst']);
    expect(questSfxLog.map((x) => x[1])).toEqual([0, QUEST_FX.arriveAtMs, QUEST_FX.burstAtMs]);
    expect(anims[0]!.cancelled).toBe(true);
    expect(el.getAttribute('style')).toBeNull();
    expect(questFxLive()).toBe(0);
  });
  it('End Combat removes it at once and no further sound fires', () => {
    playQuestComplete('u1', box);
    frames(4);
    hardStopCombat(stopDeps);
    expect(questFxLive()).toBe(0);
    frames(120);
    expect(questSfxLog.map((x) => x[0])).toEqual(['quest-shimmer']);
    playQuestComplete('u2', box); // held: nothing starts
    expect(questFxLive()).toBe(0);
  });
});

describe('Evolve at run time', () => {
  it('swaps inside the edge-on window, plays its four sounds on their frames, and leaves the card untouched', () => {
    const { el, anims } = fakeCard();
    const edgeAt: number[] = [];
    let t = 0;
    const onDone = vi.fn();
    playEvolve('u1', el, box, { onEdge: () => edgeAt.push(t), onDone });
    expect(anims.length).toBeGreaterThanOrEqual(1);
    const total = Math.ceil(QUEST_FX.evolveSceneMs / FRAME) + 6;
    for (let i = 0; i < total; i++) { t += FRAME; tick(); }
    expect(edgeAt).toHaveLength(1);
    expect(edgeAt[0]!).toBeGreaterThanOrEqual(EVOLVE_AT.swap - 1);
    expect(edgeAt[0]!).toBeLessThan(EVOLVE_AT.flipIn + FRAME); // delivered while the card is still edge-on
    expect(questSfxLog.map((x) => x[0])).toEqual(['evolve-charge', 'evolve-whoosh', 'evolve-reveal', 'evolve-land']);
    expect(questSfxLog.map((x) => x[1])).toEqual(QUEST_SFX_AT.evolve.map((c) => c.at));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(anims.every((a) => a.cancelled && a.paused)).toBe(true);
    expect(el.getAttribute('style')).toBeNull(); // no inline style was ever written
    expect(questFxLive()).toBe(0);
  });
  it('the new form keywords land with it: onLand fires once, on the landing frame, after the swap and before the end (owner 2026-11-30)', () => {
    const { el } = fakeCard();
    const order: string[] = [];
    let t = 0, landAt = -1;
    playEvolve('u1', el, box, { onEdge: () => order.push('edge'), onLand: () => { order.push('land'); landAt = t; }, onDone: () => order.push('done') });
    const total = Math.ceil(QUEST_FX.evolveSceneMs / FRAME) + 6;
    for (let i = 0; i < total; i++) { t += FRAME; tick(); }
    expect(order).toEqual(['edge', 'land', 'done']);
    expect(landAt).toBeGreaterThanOrEqual(EVOLVE_AT.land - 1);
    expect(landAt).toBeLessThan(EVOLVE_AT.land + FRAME); // the frame it plops down (the evolve-land sound's frame)
    for (const speed of [2, 4]) { // accelerated: the landing divides by the speed too
      const c = fakeCard(); const onLand = vi.fn();
      playEvolve('u2', c.el, box, { speed, onEdge: () => undefined, onLand });
      frames(Math.floor((EVOLVE_AT.land / speed - FRAME) / FRAME));
      expect(onLand).not.toHaveBeenCalled();
      frames(2);
      expect(onLand).toHaveBeenCalledTimes(1);
    }
  });
  it('skipped, held by the fight, or with no card: edge, land and done are all delivered at once, in order', () => {
    const { el } = fakeCard();
    const order: string[] = [];
    const finish = playEvolve('u1', el, box, { onEdge: () => order.push('edge'), onLand: () => order.push('land'), onDone: () => order.push('done') });
    frames(6);
    finish(); finish();
    expect(order).toEqual(['edge', 'land', 'done']);
    const none: string[] = [];
    playEvolve('u2', null, box, { onEdge: () => none.push('edge'), onLand: () => none.push('land'), onDone: () => none.push('done') });
    expect(none).toEqual(['edge', 'land', 'done']);
  });
  it('accelerated, everything divides by the fight speed', () => {
    const { el } = fakeCard();
    const onEdge = vi.fn();
    playEvolve('u1', el, box, { speed: 4, onEdge });
    frames(Math.ceil(EVOLVE_AT.swap / 4 / FRAME) + 1);
    expect(onEdge).toHaveBeenCalledTimes(1);
  });
  it('skipped mid-charge: the animation is cancelled (the card is as it was), the new form is delivered once, no more sound', () => {
    const { el, anims } = fakeCard();
    const onEdge = vi.fn(), onDone = vi.fn();
    const finish = playEvolve('u1', el, box, { onEdge, onDone });
    frames(6);
    finish();
    finish();
    expect(anims.every((a) => a.cancelled)).toBe(true);
    expect(onEdge).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(el.getAttribute('style')).toBeNull();
    frames(200);
    expect(questSfxLog.map((x) => x[0])).toEqual(['evolve-charge']);
    expect(questFxLive()).toBe(0);
  });
  it('End Combat finishes every flip in the air; a hidden tab still ends on the wall clock', () => {
    const a = fakeCard(), b = fakeCard();
    const edgeA = vi.fn(), edgeB = vi.fn();
    playEvolve('u1', a.el, box, { onEdge: edgeA });
    playEvolve('u2', b.el, box, { onEdge: edgeB });
    hardStopCombat(stopDeps);
    expect(edgeA).toHaveBeenCalledTimes(1);
    expect(edgeB).toHaveBeenCalledTimes(1);
    expect(questFxLive()).toBe(0);
    releaseCombatHold();
    const c = fakeCard(), done = vi.fn();
    playEvolve('u3', c.el, box, { onEdge: () => undefined, onDone: done });
    vi.advanceTimersByTime(QUEST_FX.evolveSceneMs + 700); // one jump: the frame clock would not have run
    expect(done).toHaveBeenCalledTimes(1);
  });
  it('with no card to move, the new form is delivered at once; the motion plays on the card, never the unit wrapper', () => {
    const onEdge = vi.fn();
    playEvolve('u1', null, box, { onEdge });
    expect(onEdge).toHaveBeenCalledTimes(1);
    const unit = document.createElement('div'); unit.className = 'unit';
    const card = document.createElement('div'); card.className = 'card';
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
  const face = (): string | null => m.container.querySelector('[data-card]')!.getAttribute('data-card');

  it('holds the old card through the engine swap, shows the new one on release, and the stats were never held', () => {
    expect(show(frame('qf_old'))).toContain('Quest');
    expect(show({ ...frame('qf_new'), attack: 7 }), 'still the old face').toContain('Quest: complete');
    expect(face()).toBe('qf_old');
    expect(m.container.textContent).toContain('7'); // the buff that landed with it is on screen
    expect(evolveSwapsHeld()).toBe(1);
    expect(claimEvolveSwap('p1')).toBe(true); // the evolve beat took it: no self-release now
    act(() => { vi.advanceTimersByTime(5000); });
    expect(face()).toBe('qf_old');
    act(() => { releaseEvolveSwap('p1'); }); // the flip is edge-on
    expect(face()).toBe('qf_new');
    expect(descTextOf(m.container)).toBe('The evolved form.');
    expect(evolveSwapsHeld()).toBe(0); // this form adds no keyword, so nothing waits for the landing (`evolveKeywords.test.tsx`)
    act(() => { releaseEvolveHold('p1'); }); // safe when nothing is held
  });
  it('unclaimed (a seek, a Skip past the cue), it lets go by itself', () => {
    show(frame('qf_old'));
    show(frame('qf_new'));
    expect(face()).toBe('qf_old');
    act(() => { vi.advanceTimersByTime(200); });
    expect(face()).toBe('qf_new');
  });
  it('a unit that mounts already evolved holds nothing', () => {
    m.render(null as unknown as JSX.Element);
    show(frame('qf_new'));
    expect(face()).toBe('qf_new');
    expect(evolveSwapsHeld()).toBe(0);
  });
});
