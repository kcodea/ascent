// @vitest-environment jsdom
/** A whole stack plays itself (R-PROG-PACK-51), under jsdom with a fake scene and fake timers. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import type { CrateRarity, PackOpenResult } from '@game/progression';
import { mount, type Mounted } from '../../renderedText.mount';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });
const soundCalls: string[] = [];
vi.mock('./packSounds', () => ({ createPackSounds: () => new Proxy({}, { get: (_t, k) => (...a: unknown[]) => { soundCalls.push([String(k), ...a.filter((x) => typeof x === 'string')].join(':')); } }) }));
vi.mock('./packBackImage', () => ({ cardBackImage: () => Promise.resolve('back.webp'), sealImage: () => Promise.resolve('seal.webp') }));

import type { PackOpenOutcome } from './PackOpener';
import type { PackScene, PackSceneEvents } from './packScene';
import { StackOpener, type StackOpenerProps } from './StackOpener';
import { STACK_RUN } from './stackRun';

const LOOK = { kind: 'rarity', id: 'rare', name: 'Rare Pack', guaranteedFloor: 'rare' } as const;
const result = (id: string, rarities: CrateRarity[] = ['common', 'common', 'common', 'common', 'rare'], dupAt: number[] = [], holoAt = -1): PackOpenResult => ({
  packId: id, pack: LOOK, cards: rarities.map((rarity, i) => ({
    rewardId: `${id}-${i}`, rarity, guaranteed: i === rarities.length - 1, duplicate: dupAt.includes(i) ? { aether: 10 } : null, ...(i === holoAt ? { holo: true } : null),
  })),
});

let m: Mounted | null = null;
let calls: string[] = [];
let events: PackSceneEvents | null = null;
let scenes = 0;
let results: Record<string, PackOpenResult | 'fail' | 'hang'> = {};
let opened: string[] = [], landed: string[] = [], paid: number[] = [], closes: string[] = [];
const sceneFactory: NonNullable<StackOpenerProps['sceneFactory']> = (_h, _l, _n, _s, ev) => {
  events = ev; scenes++;
  const rec = (n: string) => (...a: unknown[]): undefined => { calls.push([n, ...a.filter((x) => typeof x !== 'object' && typeof x !== 'function')].join(':')); return undefined; };
  return {
    setBacks: rec('setBacks'), onTopCard: () => false, flipTop: () => false, resetSealed: rec('resetSealed'), setInputEnabled: rec('input'), showSummary: rec('summary'),
    faceTurnStarted: rec('turn'), setLit: rec('lit'), aetherBurst: rec('burst'), setSpeed: rec('speed'), destroy: rec('destroy'), nextPack: rec('nextPack'),
    // the scene's script: it pops at once, and the sleeve is off a little later
    quickOpen: () => { calls.push('quickOpen'); act(() => { ev.onPop(); }); setTimeout(() => { act(() => { ev.onSleeveDropped(); }); }, STACK_RUN.packMs - STACK_RUN.riseMs); },
    handOffStack: () => { calls.push('handOff'); return { left: 800, top: 300, width: 300, height: 450 }; },
    lightCard: (s, settle) => { calls.push(`light:${s ? s.rarity : settle !== undefined && settle < 1 ? 'down' : 'off'}`); },
    aetherFlow: (_f, _t, progress) => { calls.push('flow'); progress(1, true); },
  } as PackScene;
};
const render = (ids: string[], over: Partial<StackOpenerProps> = {}): void => {
  const left = ids.slice();
  m = mount(<StackOpener look={LOOK} count={ids.length} next={() => left[0] ?? null} reducedMotion={false} sceneFactory={sceneFactory} aether={100} session={[]}
    open={(id) => new Promise<PackOpenOutcome>((done) => {
      const r = results[id] ?? result(id);
      if (r === 'hang') return;
      if (r === 'fail') done({ status: 'error', reason: 'x' }); else { left.shift(); done({ status: 'ok', result: r }); }
    })}
    onOpened={(id) => opened.push(id)} onLanded={(r) => landed.push(r.packId)} onAether={(n) => paid.push(n)}
    onClose={() => closes.push('close')} onClosed={() => closes.push('closed')} {...over} />);
};
const pass = async (ms: number): Promise<void> => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
/** Long enough for a quick pack, from coming up to its cards being in the deck. */
const PACK = STACK_RUN.packMs + STACK_RUN.fanMs + 4 * STACK_RUN.cardMs + STACK_RUN.turnMs + STACK_RUN.lookMs + STACK_RUN.nextMs;
const esc = (): void => { act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }); };
const cells = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-testid="so-cell"]')];
const stopBtn = (): HTMLButtonElement | undefined => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Stop here');

beforeEach(() => { vi.useFakeTimers(); calls = []; events = null; scenes = 0; results = {}; opened = []; landed = []; paid = []; closes = []; soundCalls.length = 0; });
afterEach(() => { m?.unmount(); m = null; vi.useRealTimers(); });

describe('a whole stack plays itself (R-PROG-PACK-51)', () => {
  it('opens every pack with no input, in one scene, then closes', async () => {
    render(['a', 'b', 'c']);
    await pass(3 * PACK + 1500);
    expect(opened).toEqual(['a', 'b', 'c']);
    expect(landed).toEqual(['a', 'b', 'c']);
    expect(scenes).toBe(1);
    expect(calls.filter((c) => c === 'quickOpen')).toHaveLength(3);
    expect(calls.filter((c) => c === 'nextPack')).toHaveLength(2); // the first is already up
    expect(closes).toEqual(['close', 'closed']);
  });

  it('fans all five cards out at once, then turns them over in a wave', async () => {
    render(['a']);
    await pass(STACK_RUN.packMs + 10);
    expect(cells()).toHaveLength(5);
    expect(cells().filter((c) => c.dataset.turned)).toHaveLength(0);
    await pass(STACK_RUN.fanMs);
    expect(cells().filter((c) => c.dataset.turned)).toHaveLength(1);
    await pass(2 * STACK_RUN.cardMs);
    expect(cells().filter((c) => c.dataset.turned)).toHaveLength(3);
  });

  it('waits on a Legendary and steps it forward before the next card turns', async () => {
    results.a = result('a', ['legendary', 'common', 'common', 'common', 'rare']);
    render(['a']);
    await pass(STACK_RUN.packMs + STACK_RUN.fanMs + 10);
    expect(cells()[0]!.dataset.pace).toBe('standard');
    expect(cells()[0]!.className).toContain('so-top');
    await pass(1300);
    expect(cells().filter((c) => c.dataset.turned)).toHaveLength(1);
    expect(calls).toContain('light:legendary');
    expect(soundCalls).toContain('bigPull:legendary');
    await pass(100);
    expect(cells().filter((c) => c.dataset.turned)).toHaveLength(2);
    expect(cells()[0]!.className).not.toContain('so-top');
    expect(calls).toContain('light:down'); // its light comes back to its size with it, never a box standing round it
  });

  it('a holographic version lands as a duplicate, charges, then bursts, at the standard speed', async () => {
    results.a = result('a', ['rare', 'common', 'common', 'common', 'rare'], [], 0);
    render(['a']);
    const stage = (): string | undefined => document.querySelector<HTMLElement>('[data-testid="pkop-holo"]')?.dataset.stage;
    await pass(STACK_RUN.packMs + STACK_RUN.fanMs + 400);
    expect(stage()).toBeUndefined();
    expect(cells()[0]!.textContent).toContain('Duplicate');
    await pass(200);
    expect(stage()).toBe('charge');
    await pass(1100);
    expect(stage()).toBe('blast');
    expect(cells()[0]!.textContent).not.toContain('Duplicate');
    expect(cells().filter((c) => c.dataset.turned)).toHaveLength(1);
  });

  it('pays each duplicate into the wallet, once', async () => {
    results.a = result('a', undefined, [0, 2]); results.b = result('b', undefined, [1]);
    render(['a', 'b']);
    await pass(2 * PACK + 1500);
    expect(paid.at(-1)).toBe(30);
    expect(landed).toEqual(['a', 'b']);
  });

  it('a pack of nothing but duplicates still joins the session and lets the run go on', async () => {
    results.a = result('a', undefined, [0, 1, 2, 3, 4]);
    render(['a', 'b']);
    await pass(2 * PACK + 1500);
    expect(landed).toEqual(['a', 'b']);
    expect(closes).toEqual(['close', 'closed']);
  });

  it('"Stop here" finishes the open pack and leaves the rest sealed', async () => {
    render(['a', 'b', 'c']);
    await pass(600);
    act(() => { stopBtn()!.click(); });
    expect(stopBtn()).toBeUndefined();
    await pass(PACK + 1500);
    expect(opened).toEqual(['a']);
    expect(landed).toEqual(['a']);
    expect(closes).toEqual(['close', 'closed']);
  });

  it('stopped as the next pack comes up, that pack stays sealed', async () => {
    render(['a', 'b', 'c']);
    while (!calls.includes('nextPack')) await pass(20);
    esc();
    await pass(PACK);
    expect(opened).toEqual(['a']);
    expect(closes).toEqual(['close', 'closed']);
  });

  it('Escape before anything is opened leaves at once; twice after that, too, and the opened pack is not lost', async () => {
    render(['a', 'b']);
    esc();
    expect(closes[0]).toBe('close');
    expect(opened).toEqual([]);
    m!.unmount(); closes = [];
    render(['a', 'b']);
    await pass(STACK_RUN.packMs + 400);
    esc();
    expect(closes).toEqual([]);
    esc();
    expect(closes[0]).toBe('close');
    expect(landed).toEqual(['a']);
  });

  it('a pack the server could not open ends the run, says so, and keeps what was opened', async () => {
    results.b = 'fail';
    render(['a', 'b', 'c']);
    await pass(PACK + 600);
    expect(document.body.textContent).toContain('It is still yours');
    await pass(4000);
    expect(opened).toEqual(['a']);
    expect(landed).toEqual(['a']);
    expect(closes).toEqual(['close', 'closed']);
  });

  it('a slow answer holds the cards, and nothing runs on without it', async () => {
    results.a = 'hang';
    render(['a', 'b']);
    await pass(8000);
    expect(cells()).toHaveLength(0);
    expect(calls).not.toContain('nextPack');
  });

  it('plays to the end under reduced motion, and with no scene', async () => {
    results.a = result('a', ['legendary', 'common', 'common', 'common', 'rare'], [1]);
    render(['a', 'b'], { reducedMotion: true });
    await pass(2 * PACK + 4000);
    expect(scenes).toBe(0);
    expect(opened).toEqual(['a', 'b']);
    expect(paid.at(-1)).toBe(10);
    expect(closes).toEqual(['close', 'closed']);
    m!.unmount(); opened = []; closes = [];
    render(['a', 'b']);
    act(() => { events!.onUnavailable!(); });
    await pass(2 * PACK + 4000);
    expect(opened).toEqual(['a', 'b']);
    expect(closes).toEqual(['close', 'closed']);
  });
});
