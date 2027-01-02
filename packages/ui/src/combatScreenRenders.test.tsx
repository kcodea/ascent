// @vitest-environment jsdom
/**
 * R-PERF-COMBAT-RENDERS-01: HOW OFTEN A FIGHT RE-RENDERS THE WHOLE SCREEN (perf 2027-01-01).
 *
 *  1. A fixed 7v7 fight played on the mounted `Recruit` re-renders it under twice a beat. It was over four times: a second
 *     forced render for the lunge mark and the (empty) bolts, and one more for every number and shake coming and going.
 *  2. The numbers, the shake and the lunge mark still show, and nothing is left on screen after the fight.
 *  3. The beat mark (`CombatFxStore.beat`) runs the beat's effects before the paint, which the second render used to do.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CARD_INDEX } from '@game/content';
import { makeRng, simulate } from '@game/core';

vi.hoisted(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] });
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
  class Nothing { observe(): void {} unobserve(): void {} disconnect(): void {} takeRecords(): [] { return []; } }
  const g = globalThis as Record<string, unknown>;
  g.ResizeObserver ??= Nothing;
  g.IntersectionObserver ??= Nothing;
  HTMLElement.prototype.getAnimations ??= () => [];
  Element.prototype.animate ??= (() => ({ cancel() {}, finish() {}, finished: Promise.resolve(), play() {}, pause() {}, addEventListener() {}, playbackRate: 1 })) as unknown as typeof Element.prototype.animate;
  // A unit is on screen only when it measures something: the numbers and the swing both read a box.
  Element.prototype.getBoundingClientRect = () => ({ x: 100, y: 100, left: 100, top: 100, width: 140, height: 180, right: 240, bottom: 280, toJSON() {} }) as DOMRect;
});

import { CombatFloats, CombatShake } from './CombatFloats';
import { createCombatFxStore, type CombatFxStore } from './combatFxStore';
import { Recruit } from './Recruit';
import { replayBeats } from './choreo/replayOrder';
import { perfMonitor } from './perfMonitor';
import { mount, type Mounted } from './renderedText.mount';
import { useGame } from './store';
import { standsStill, useCombatReplay, type CombatReplay } from './useCombatReplay';

let ui: Mounted | null = null;
beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { ui?.unmount(); ui = null; vi.restoreAllMocks(); });

const BODIES = ['drummer', 'sylus', 'chronos', 'yazzus', 'echowarden', 'lazarus', 'trailforager'];

describe('a fight on the mounted screen', () => {
  it('re-renders it under twice a beat, and still shows every number, shake and swing', async () => {
    let renders = 0;
    const count = perfMonitor.count.bind(perfMonitor);
    vi.spyOn(perfMonitor, 'count').mockImplementation((label, n) => { if (label === 'recruit renders') renders++; count(label, n); });
    const team = BODIES.map((cardId) => ({ cardId, attack: 4, health: 14 }));
    const fight = simulate(team, [...team].reverse(), makeRng(7), CARD_INDEX);
    const beats = replayBeats(fight.events).length;
    expect(beats).toBeGreaterThan(40);

    act(() => { useGame.getState().newRun(4242); });
    act(() => {
      useGame.setState({ presentationTx: null, compactCards: false, combatSpeed: 1, run: { ...useGame.getState().run, wave: 6,
        board: team.map((m, i) => ({ uid: `b${i}`, ...m, tribe: CARD_INDEX[m.cardId]!.tribe, keywords: [...CARD_INDEX[m.cardId]!.keywords], golden: false })) } });
    });
    ui = mount(<Recruit />);
    act(() => { useGame.getState().dispatch({ type: 'faceOmen' }); });
    act(() => { const run = useGame.getState().run; useGame.setState({ run: { ...run, lastCombat: { ...run.lastCombat!, ...fight } } }); });

    renders = 0;
    const numbers = new Set<Element>();
    const swings = new Set<string>();
    let shakes = 0;
    let wasShaking = false;
    for (let t = 0; t < 60_000 && !useGame.getState().run.combatSettled; t += 32) {
      await act(async () => { await vi.advanceTimersByTimeAsync(32); });
      document.querySelectorAll('.floatanchor, .deathfloat').forEach((n) => numbers.add(n));
      document.querySelectorAll('.unit.attacking').forEach((n) => swings.add(n.getAttribute('data-uid')!));
      const shaking = document.querySelector('.app')!.hasAttribute('data-shake');
      if (shaking && !wasShaking) shakes++;
      wasShaking = shaking;
    }
    expect(useGame.getState().run.combatSettled).toBe(true);
    // One number per swing (on the body it hit), a shake per kill (two inside 300 ms are one), and several minions swung.
    expect(numbers.size).toBe(fight.events.filter((e) => e.type === 'attack').length);
    expect(shakes).toBeGreaterThan(5);
    expect(swings.size).toBeGreaterThan(5);
    // 238 renders over 57 beats before (4.2 a beat); 86 when this was written (1.5 a beat).
    expect(renders / beats).toBeLessThan(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(document.querySelectorAll('.floatanchor, .deathfloat').length).toBe(0);
    expect(document.querySelector('.app')!.hasAttribute('data-shake')).toBe(false);
  }, 60_000);
});

describe('which body is lunging', () => {
  it('is settled by the time a beat commits: the attacker of that beat, or nobody when a body of the swing is not on screen', () => {
    const team = BODIES.slice(0, 3).map((cardId) => ({ cardId, attack: 4, health: 9 }));
    const fight = simulate(team, team, makeRng(3), CARD_INDEX);
    const beats = replayBeats(fight.events);
    let replay: CombatReplay | null = null;
    const found = document.createElement('div');
    const Player = ({ findEl }: { findEl: () => Element | null }): null => { replay = useCombatReplay(fight, { active: true, findEl, combatSpeed: 4 }); return null; };
    for (const onScreen of [true, false]) {
      const findEl = (): Element | null => (onScreen ? found : null);
      ui = mount(<Player findEl={findEl} />);
      let swings = 0;
      for (let t = 0; t < 20_000 && !replay!.done; t += 20) {
        act(() => { vi.advanceTimersByTime(20); });
        const beat = beats[replay!.beatIdx - 1];
        const attacker = beat?.primary.type === 'attack' ? beat.primary.attacker : null;
        if (attacker) swings++;
        expect(replay!.lungeUid).toBe(onScreen ? attacker : null);
      }
      expect(swings).toBeGreaterThan(3);
      // A jump back onto a swing marks it again, and a jump onto the start marks nobody.
      const at = beats.findIndex((b) => b.primary.type === 'attack');
      act(() => { replay!.seekTo(at + 1); });
      expect(replay!.beatIdx).toBe(at + 1);
      const b = beats[at]!;
      expect(replay!.lungeUid).toBe(onScreen && b.primary.type === 'attack' ? b.primary.attacker : null);
      act(() => { replay!.seekTo(0); });
      expect(replay!.lungeUid).toBeNull();
      ui.unmount();
    }
    ui = null;
  }, 30_000);
});

describe('the numbers and the shake, off the screen\'s own state', () => {
  const number = (id: number, text: string) => ({ id, uid: 'm1', text, kind: 'dmg', x: 0, y: 0, w: 1, h: 1 });

  it('a number appears, ticks up in place and leaves without its parent rendering', () => {
    const fx = createCombatFxStore();
    let parent = 0;
    const Screen = (): JSX.Element => { parent++; return <CombatFloats fx={fx} />; };
    ui = mount(<Screen />);
    act(() => { fx.set({ floats: [number(1, '-3')] }); });
    const el = document.querySelector('.floatanchor')!;
    expect(el.textContent).toBe('-3');
    act(() => { fx.set({ floats: [number(1, '-6')] }); });
    expect(document.querySelector('.floatanchor')).toBe(el);
    expect(el.textContent).toBe('-6');
    act(() => { fx.set({ floats: [] }); });
    expect(document.querySelector('.floatanchor')).toBeNull();
    expect(parent).toBe(1);
  });

  it('a shake stands 300 ms from the LAST one asked for, survives a class change on .app, and a reset drops it', () => {
    const fx = createCombatFxStore();
    const Screen = ({ cls }: { cls: string }): JSX.Element => {
      const app = useRef<HTMLDivElement>(null);
      return <div className={`app ${cls}`} ref={app}><CombatShake fx={fx} app={app} /></div>;
    };
    ui = mount(<Screen cls="combat" />);
    const mark = (): string | null => document.querySelector('.app')!.getAttribute('data-shake');
    const ask = (): void => act(() => { fx.set({ shake: fx.get().shake + 1 }); });
    const wait = (ms: number): void => act(() => { vi.advanceTimersByTime(ms); });
    ask();
    expect(mark()).toBe('kill');
    act(() => { fx.set({ critShake: 1 }); });
    expect(mark()).toBe('kill crit');
    ui.render(<Screen cls="combat fighting" />);
    expect(mark()).toBe('kill crit');
    wait(200); ask(); wait(200);
    expect(mark()).toBe('kill');
    wait(110);
    expect(mark()).toBeNull();
    ask();
    act(() => { fx.set({ shake: 0, shaking: false, critShaking: false }); });
    expect(mark()).toBeNull();
    ask();
    expect(mark()).toBe('kill');
  });

  it('a lunging body takes one render only when its new class leaves it standing where it was', () => {
    for (const cls of [undefined, 'attacking', 'struck', 'struck stripped', 'buffed']) expect(standsStill(cls), String(cls)).toBe(true);
    for (const cls of ['dying', 'dying returning', 'dying rising', 'reborn', 'summoned inslot', 'ascendpop', 'buffed reborn']) expect(standsStill(cls), cls).toBe(false);
  });
});

describe('the beat mark', () => {
  /** Commit one slow update outside `act`, and say whether its passive effect had run before the browser could paint. */
  async function ranBeforePaint(mark: (fx: CombatFxStore) => void): Promise<boolean> {
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    env.IS_REACT_ACT_ENVIRONMENT = false;
    const real = performance.now.bind(performance);
    let slow = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => real() + slow);
    const fx = createCombatFxStore();
    let ran = 0;
    let go: (n: number) => void = () => {};
    const Screen = (): JSX.Element => {
      const [beat, setBeat] = useState(0);
      const app = useRef<HTMLDivElement>(null);
      go = setBeat;
      slow += 20; // a render long enough that React hands the thread back after the commit
      useLayoutEffect(() => { if (beat > 0) mark(fx); }, [beat]);
      useEffect(() => { ran = beat; }, [beat]);
      return <div ref={app} data-beat={beat}><CombatShake fx={fx} app={app} /></div>;
    };
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const until = async (ok: () => boolean): Promise<void> => { for (let i = 0; i < 200 && !ok(); i++) await vi.advanceTimersByTimeAsync(1); };
    root.render(<Screen />);
    await until(() => host.querySelector('[data-beat="0"]') !== null);
    await vi.advanceTimersByTimeAsync(50);
    let atCommit = -1;
    // A MutationObserver runs at the end of the task that made the change: the last moment before a paint.
    const seen = new MutationObserver(() => { if (atCommit < 0) atCommit = ran; });
    seen.observe(host, { subtree: true, attributes: true });
    go(1);
    await until(() => atCommit >= 0);
    await vi.advanceTimersByTimeAsync(50);
    expect(ran).toBe(1);
    seen.disconnect();
    env.IS_REACT_ACT_ENVIRONMENT = true;
    act(() => { root.unmount(); });
    host.remove();
    clock.mockRestore();
    return atCommit === 1;
  }

  it('runs the beat\'s effects before the paint; without it they can come after', async () => {
    expect(await ranBeforePaint((fx) => fx.beat())).toBe(true);
    expect(await ranBeforePaint(() => {})).toBe(false);
  });
});
