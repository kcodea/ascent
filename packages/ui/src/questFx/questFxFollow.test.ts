// @vitest-environment jsdom
/**
 * ROUND 8 (owner 2026-11-30: "when the minions move or other actions are taken, the visuals dont stay with the minion
 * and sounds can seemingly get chopped"): a Quest effect stays on its minion, ends cleanly when the minion leaves,
 * several play at once without stealing from each other, and no sound it started is ever cut.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Container, Texture } from 'pixi.js';
import { finishQuestFx, LEAVE_MS, PILE_MAX, playEvolve, playQuestComplete, questAudioLog, questFxLive, questSfxLog, resetQuestAudio } from './questFx';
import { EVOLVE_AT, QUEST_FX } from './questFxConfig';
import { pixiFx } from '../pixiFx';
import { releaseCombatHold } from '../combatHardStop';
import { playFxSound } from '../sfx';
import type { QuestFxTextures } from './questFxTextures';

const E = Texture.EMPTY;
const TEX: QuestFxTextures = {
  glow: E, star: E, shade: E, rim: E, emblem: E, emblemWhite: E, drop: E, sheen: [E, E, E, E, E, E], shard: [E, E, E, E], shock: [E, E], smoke: [E, E, E],
  spark: E, flare: E, lens: E, edge: E, markW: 224, markH: 400, glyphH: 332,
};
vi.mock('./questFxTextures', async (orig) => ({ ...(await orig<typeof import('./questFxTextures')>()), questFxTextures: () => TEX }));
const stops: ReturnType<typeof vi.fn>[] = [];
vi.mock('../sfx', async (orig) => ({
  ...(await orig<typeof import('../sfx')>()),
  playFxSound: vi.fn(() => { const stop = vi.fn(); stops.push(stop); return { stop, ended: () => false }; }),
}));

const FRAME = 1000 / 60;
const updaters = new Set<(dt: number) => void>();
const mounted: Container[] = [];
const tick = (): void => { for (const u of [...updaters]) u(FRAME); vi.advanceTimersByTime(FRAME); };
const frames = (n: number): void => { for (let i = 0; i < n; i++) tick(); };

/** A board card: a `[data-uid]` element in the warband zone whose rect the test moves, with a stub Web Animation. */
function boardCard(uid: string, x: number, y = 300): { el: HTMLElement; move: (nx: number, ny?: number) => void; anims: { cancelled: boolean }[] } {
  let zone = document.querySelector<HTMLElement>('[data-zone="warband"]');
  if (!zone) { zone = document.createElement('div'); zone.dataset.zone = 'warband'; document.body.appendChild(zone); }
  const el = document.createElement('div');
  el.className = 'card'; el.dataset.uid = uid;
  zone.appendChild(el);
  const r = { x, y };
  el.getBoundingClientRect = () => ({ left: r.x - 64, top: r.y - 64, width: 128, height: 128, right: r.x + 64, bottom: r.y + 64, x: r.x - 64, y: r.y - 64, toJSON: () => ({}) }) as DOMRect;
  const anims: { cancelled: boolean }[] = [];
  (el as unknown as { animate: unknown }).animate = () => { const a = { cancelled: false, currentTime: 0, cancel() { a.cancelled = true; }, pause() { /* paused */ } }; anims.push(a); return a; };
  return { el, move: (nx, ny = r.y) => { r.x = nx; r.y = ny; }, anims };
}
const boxAt = (x: number, y = 300) => ({ cx: x, cy: y, w: 128, h: 128 });
/** The scene's two containers for the n-th play started (mounted in pairs: over, under). */
const overOf = (n: number): Container => mounted[n * 2]!;

beforeEach(() => {
  vi.useFakeTimers(); releaseCombatHold(); questSfxLog.length = 0; resetQuestAudio(); updaters.clear(); mounted.length = 0; stops.length = 0;
  vi.spyOn(pixiFx, 'addUpdater').mockImplementation((fn) => { updaters.add(fn); return () => { updaters.delete(fn); }; });
  vi.spyOn(pixiFx, 'mountLayer').mockImplementation((c) => { mounted.push(c); return () => undefined; });
  vi.mocked(playFxSound).mockClear();
});
afterEach(() => { finishQuestFx(); vi.restoreAllMocks(); vi.useRealTimers(); document.body.innerHTML = ''; });

describe('the effect stays with its minion', () => {
  it('Quest complete: the row re-centres mid-effect and the scene moves with the card, every frame', () => {
    const c = boardCard('q1', 300);
    playQuestComplete('q1', boxAt(300), { card: c.el });
    frames(5);
    expect(overOf(0).position.x).toBeCloseTo(300, 0);
    c.move(420, 310); // a buy re-centred the row
    frames(1);
    expect(overOf(0).position.x).toBeCloseTo(420, 0);
    expect(overOf(0).position.y).toBeCloseTo(310, 0);
  });
  it('Evolve: the card is dragged to a new slot between the charge and the landing; the scene follows, turn included', () => {
    const c = boardCard('e1', 300);
    playEvolve('e1', c.el, boxAt(300), { onEdge: () => undefined });
    frames(Math.ceil(100 / FRAME));
    c.move(500);
    frames(1);
    expect(overOf(0).position.x).toBeCloseTo(500, -1); // within the charge's shake, taken back out of the rect
    frames(Math.ceil((EVOLVE_AT.drop - 100) / FRAME));
    c.move(200);
    frames(1);
    expect(Math.abs(overOf(0).position.x - 200)).toBeLessThan(10);
  });
  it('React replaced the card element: the play finds it again by uid and keeps following it', () => {
    const c = boardCard('q2', 300);
    playQuestComplete('q2', boxAt(300), { card: c.el });
    frames(3);
    c.el.remove();
    const again = boardCard('q2', 260);
    frames(1);
    expect(questFxLive()).toBe(1);
    expect(overOf(0).position.x).toBeCloseTo(260, 0);
    again.move(280);
    frames(1);
    expect(overOf(0).position.x).toBeCloseTo(280, 0);
  });
});

describe('the minion leaves mid-effect', () => {
  it('sold / consumed / died: the picture fades out in LEAVE_MS and the play ends; no new cue starts; no started sound is cut', () => {
    const c = boardCard('q3', 300);
    playQuestComplete('q3', boxAt(300), { card: c.el });
    frames(Math.ceil(QUEST_FX.arriveAtMs / FRAME) + 1); // the shimmer and the arrival have started
    const started = questSfxLog.length;
    c.el.remove();
    frames(1);
    expect(overOf(0).alpha).toBeLessThan(1);
    frames(Math.ceil(LEAVE_MS / FRAME) + 1);
    expect(questFxLive()).toBe(0);
    frames(120);
    expect(questSfxLog.length).toBe(started); // the burst never starts over an empty slot
    for (const s of stops) expect(s).not.toHaveBeenCalled(); // and nothing already playing was stopped
  });
  it('an evolving card that leaves: its new form is delivered once, its card animations are cancelled (never left lifted)', () => {
    const c = boardCard('e2', 300);
    const onEdge = vi.fn(), onDone = vi.fn();
    playEvolve('e2', c.el, boxAt(300), { onEdge, onDone });
    frames(Math.ceil(EVOLVE_AT.lift / FRAME) + 3); // in the air
    c.el.remove();
    frames(Math.ceil(LEAVE_MS / FRAME) + 2);
    expect(onEdge).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(c.anims.length).toBeGreaterThan(0);
    expect(c.anims.every((a) => a.cancelled)).toBe(true);
    expect(questFxLive()).toBe(0);
  });
  it('picked up by a drag (the card becomes the invisible drag source): the effect fades out the same way', () => {
    const c = boardCard('q4', 300);
    playQuestComplete('q4', boxAt(300), { card: c.el });
    frames(4);
    c.el.classList.add('dragsrc');
    frames(Math.ceil(LEAVE_MS / FRAME) + 2);
    expect(questFxLive()).toBe(0);
  });
});

describe('several at once', () => {
  it('two Quests and an evolve in the same moment: three scenes, each plays every one of its cues, none cancels another', () => {
    const a = boardCard('a', 200), b = boardCard('b', 340), e = boardCard('e', 480);
    playQuestComplete('a', boxAt(200), { card: a.el });
    frames(6); // 100 ms apart
    playQuestComplete('b', boxAt(340), { card: b.el });
    playEvolve('e', e.el, boxAt(480), { onEdge: () => undefined });
    expect(questFxLive()).toBe(3);
    expect(new Set(mounted).size).toBe(6); // a separate pooled scene each (over + under)
    frames(Math.ceil(QUEST_FX.evolveSceneMs / FRAME) + 10);
    const by = (uid: string): string[] => questAudioLog.filter((x) => x.uid === uid).map((x) => x.cue);
    expect(by('a')).toEqual(['quest-shimmer', 'quest-arrive', 'quest-burst']);
    expect(by('b')).toEqual(['quest-shimmer', 'quest-arrive', 'quest-burst']);
    expect(by('e')).toEqual(['evolve-charge', 'evolve-whoosh', 'evolve-reveal', 'evolve-land']);
    expect(questAudioLog.every((x) => x.played)).toBe(true);
    for (const s of stops) expect(s).not.toHaveBeenCalled();
    expect(questFxLive()).toBe(0);
  });
  it('five Quests completing on the same frame do not stack five loud copies: at most PILE_MAX voices of a cue, each softer', () => {
    for (let i = 0; i < 5; i++) { const c = boardCard(`p${i}`, 100 + i * 120); playQuestComplete(`p${i}`, boxAt(100 + i * 120), { card: c.el }); }
    const shimmer = questAudioLog.filter((x) => x.cue === 'quest-shimmer');
    expect(shimmer).toHaveLength(5);
    expect(shimmer.filter((x) => x.played)).toHaveLength(PILE_MAX);
    const gains = shimmer.filter((x) => x.played).map((x) => x.gain);
    expect(gains[1]!).toBeLessThan(gains[0]!);
    expect(vi.mocked(playFxSound)).toHaveBeenCalledTimes(PILE_MAX);
  });
  it('a fight speeding up mid-effect speeds the effect up at once', () => {
    const c = boardCard('s', 300);
    let speed = 1;
    playQuestComplete('s', boxAt(300), { card: c.el, speed: () => speed });
    frames(10);
    speed = 4;
    frames(Math.ceil((QUEST_FX.completeSceneMs - 10 * FRAME) / 4 / FRAME) + 2);
    expect(questFxLive()).toBe(0);
  });
});
