// @vitest-environment jsdom
/**
 * The pack opener shell (Task 7), rendered under jsdom with a FAKE scene (jsdom has no WebGL): the request is asked at
 * the pop only, a failure resets to sealed, close before / after the pop, a late answer, a stale answer, one flip per
 * click, Reveal all, 3-card packs, Quick open, reduced motion and the portal.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StrictMode, act, useState } from 'react';
import { flushSync } from 'react-dom';
import type { PackOpenResult } from '@game/progression';
import { mount, type Mounted } from '../../renderedText.mount';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });

const soundCalls: string[] = [];
vi.mock('./packSounds', () => ({
  createPackSounds: () => {
    const rec = (n: string) => () => { soundCalls.push(n); };
    return { pop: rec('pop'), tear: rec('tear'), crackle: rec('crackle'), rip: rec('rip'), sleeveFree: rec('sleeveFree'), slide: rec('slide'),
      drop: rec('drop'), whoosh: rec('whoosh'), tease: rec('tease'), handle: rec('handle'), squeeze: rec('squeeze'), press: rec('press'), heartbeat: rec('heartbeat'), land: rec('land'), flip: rec('flip'), stamp: rec('stamp'), dissolve: rec('dissolve'), shatter: rec('shatter'), stream: rec('stream'), tally: rec('tally'), aetherLand: rec('aetherLand'), aether: rec('aether'), summary: rec('summary'),
      silence: rec('silence'), dispose: rec('dispose'), bigPull: (t: string) => { soundCalls.push('bigPull:' + t); }, bigLand: (t: string) => { soundCalls.push('bigLand:' + t); }, holoCharge: rec('holoCharge'), holoBlast: rec('holoBlast'), holoReveal: rec('holoReveal') };
  },
}));

import { PackOpener, SHOWCASE_FADE_DELAY_MS, STOW_DUP_HOLD_MS, STOW_HOLD_MS, STOW_MS, STOW_STAGGER_MS, type PackOpenerProps, type PackShowcase, type PackOpenOutcome } from './PackOpener';
import type { AetherProgress } from './packAether';
import { HOLO_CHARGE_MS, HOLO_HOLD_MS } from './holoPull';
import type { PackScene, PackSceneEvents } from './packScene';
import { stageHost } from '../../stage';
import { resetPackFeel, setPackFeel } from './packFxConfig';

const LOOK = { kind: 'rarity', id: 'rare', name: 'Rare Pack', guaranteedFloor: 'rare' } as const;
/** A 5-card result with the given rarities at the given indexes (the rest as `mk`). */
const withRarity = (at: Record<number, 'legendary' | 'ancient' | 'epic'>): PackOpenResult => {
  const r = mk(5);
  return { ...r, cards: r.cards.map((c, i) => (at[i] ? { ...c, rarity: at[i] } : c)) };
};
const mk = (n: number, dupAt: number[] = []): PackOpenResult => ({
  packId: 'p1', pack: LOOK, aether: 10,
  cards: Array.from({ length: n }, (_, i) => ({
    rewardId: 'unknown-' + i, rarity: i === n - 1 ? 'rare' : 'common', guaranteed: i === n - 1,
    duplicate: dupAt.includes(i) ? { aether: 5 } : null,
  })),
});

interface Fake { calls: string[]; events: PackSceneEvents; flipInFlight: boolean; onBack: boolean; scene: PackScene }
let fakes: Fake[] = [];
const sceneFactory: NonNullable<PackOpenerProps['sceneFactory']> = (_host, _look, _n, _sounds, events) => {
  const f: Fake = { calls: [], events, flipInFlight: false, onBack: true, scene: null as unknown as PackScene };
  f.scene = {
    setBacks: (b) => { f.calls.push('setBacks:' + (b ? b.length : 'null')); },
    onTopCard: () => f.onBack,
    flipTop: () => { if (f.flipInFlight) return false; f.calls.push('flipTop'); f.flipInFlight = true; return true; },
    quickOpen: () => { f.calls.push('quickOpen'); },
    resetSealed: () => { f.calls.push('resetSealed'); },
    setInputEnabled: (on) => { f.calls.push('input:' + on); },
    showSummary: (spots) => { f.calls.push('summary:' + spots.length); },
    faceTurnStarted: () => undefined,
    setLit: (on) => { f.calls.push('lit:' + on); },
    aetherFlow: (_from, to, progress) => { f.calls.push(`flow:${to.x},${to.y}`); progress(1, true); },
    aetherBurst: () => undefined,
    setSpeed: (m) => { f.calls.push('speed:' + m); },
    destroy: () => { f.calls.push('destroy'); },
  };
  fakes.push(f);
  return f.scene;
};
const fake = (): Fake => fakes[fakes.length - 1]!;
/** The scene's card reaches edge-on: ends the in-flight flip and fires the event. */
const edge = (index: number): void => { act(() => { fake().flipInFlight = false; fake().events.onFlipEdge(index, { left: 10, top: 10, width: 100, height: 150 }); }); };
const toZoom = (): void => { act(() => { const e = fake().events; e.onPop(); e.onStripFree(); e.onSleeveDropped(); e.onZoomed(); }); };

let m: Mounted | null = null;
let opens: string[] = [];
let resolveOpen: ((o: PackOpenOutcome) => void) | null = null;
const controllable = (): PackOpenerProps['open'] => (id) => { opens.push(id); return new Promise<PackOpenOutcome>((res) => { resolveOpen = res; }); };
const ok = (r: PackOpenResult): PackOpenOutcome => ({ status: 'ok', result: r });
const settle = async (o: PackOpenOutcome): Promise<void> => { await act(async () => { resolveOpen!(o); await Promise.resolve(); }); };
const q = [{ packId: 'p1', look: LOOK }];
const render = (over: Partial<PackOpenerProps> = {}): void => {
  m = mount(<PackOpener queue={q} open={controllable()} sceneFactory={sceneFactory} reducedMotion={false} {...over} />);
};
const text = (): string => document.body.textContent ?? '';
const btn = (label: string): HTMLButtonElement | undefined => [...document.querySelectorAll('button')].find((b) => b.textContent === label);
const click = (el: Element | null | undefined): void => { act(() => { el!.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); };
const key = (k: string): void => { act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); };
const fx = (): Element => document.querySelector('.pkop-fx')!;
const faceAt = (i: number): HTMLElement => document.querySelectorAll<HTMLElement>('[data-testid="pack-face"]')[i]!;
const inner = (i: number): HTMLElement => faceAt(i).querySelector<HTMLElement>('.pkf-card')!;
const wait = async (ms: number): Promise<void> => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
/**
 * Every face that mounts edge-on flushes that pose with ONE layout read (`offsetWidth`) before it turns in: record what
 * each face looked like at that read (its phase and its turn), so a face that skipped the edge pose is caught.
 */
const watchEdgeFlushes = (): { flushes: { phase: string | null; turn: string }[]; restore: () => void } => {
  const flushes: { phase: string | null; turn: string }[] = [];
  const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!;
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      if (this.dataset.testid === 'pack-face') {
        flushes.push({ phase: this.getAttribute('data-phase'), turn: (this.firstElementChild as HTMLElement).style.transform });
      }
      return desc.get!.call(this) as number;
    },
  });
  return { flushes, restore: () => { Object.defineProperty(HTMLElement.prototype, 'offsetWidth', desc); } };
};

beforeEach(() => { fakes = []; opens = []; resolveOpen = null; soundCalls.length = 0; });
afterEach(() => { m?.unmount(); m = null; vi.useRealTimers(); resetPackFeel(); });

describe('PackOpener', () => {
  it('applies the dev speed on scene creation and slows the DOM transitions with --pk-slow', () => {
    render({ speed: 0.25 });
    expect(fake().calls).toContain('speed:0.25');
    expect((document.querySelector('.pkop') as HTMLElement).style.getPropertyValue('--pk-slow')).toBe('4');
  });

  it('entryFadeMs mounts the dialog held transparent, then releases it after a frame; omitted, the class is never present', async () => {
    render({ entryFadeMs: 200 });
    const dlg = document.querySelector('.pkop') as HTMLElement;
    expect(dlg.classList.contains('pkop-entering')).toBe(true);
    expect(dlg.style.getPropertyValue('--pk-entry-ms')).toBe('200ms');
    await wait(60);
    expect(dlg.classList.contains('pkop-entering')).toBe(false);
    m?.unmount(); m = null;
    render();
    const plain = document.querySelector('.pkop') as HTMLElement;
    expect(plain.classList.contains('pkop-entering')).toBe(false);
    expect(plain.classList.contains('pkop-fade')).toBe(false);
    await wait(60);
    expect(plain.classList.contains('pkop-entering')).toBe(false);
  });

  it('entryFadeMs holds the dialog for TWO frames (one could release it before it was painted); an unmount between cancels the second', () => {
    const frames = new Map<number, FrameRequestCallback>();
    let next = 0;
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.set(++next, cb); return next; });
    const caf = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => { frames.delete(id); });
    const frame = (): void => { act(() => { const due = [...frames.values()]; frames.clear(); for (const cb of due) cb(0); }); };
    try {
      render({ entryFadeMs: 200 });
      const dlg = document.querySelector('.pkop') as HTMLElement;
      frame();
      expect(dlg.classList.contains('pkop-entering')).toBe(true);
      frame();
      expect(dlg.classList.contains('pkop-entering')).toBe(false);
      m?.unmount(); m = null;
      render({ entryFadeMs: 200 });
      frame();
      const second = raf.mock.results.at(-1)!.value as number;
      m!.unmount(); m = null;
      expect(caf).toHaveBeenCalledWith(second);
    } finally { raf.mockRestore(); caf.mockRestore(); }
  });

  it('entryFadeMs is slow-mo scaled, and does nothing under reduced motion', () => {
    render({ entryFadeMs: 200, speed: 0.5 });
    expect((document.querySelector('.pkop') as HTMLElement).style.getPropertyValue('--pk-entry-ms')).toBe('400ms');
    m?.unmount(); m = null;
    render({ entryFadeMs: 200, reducedMotion: true });
    expect(document.querySelector('.pkop')!.classList.contains('pkop-entering')).toBe(false);
  });

  it('does not request on press, requests once on pop', () => {
    render();
    expect(opens).toEqual([]);
    toZoom();
    expect(opens).toEqual(['p1']);
  });

  it('a failure mid-tear resets to sealed, shows the note, and asks again only on the next pop', async () => {
    render();
    act(() => { fake().events.onPop(); });
    await settle({ status: 'error', reason: 'x' });
    const c = fake().calls;
    expect(c.slice(-2)).toEqual(['input:false', 'resetSealed']);
    expect(text()).toContain('Could not open the pack. Try again.');
    expect(btn('Quick open')).toBeTruthy();
    expect(opens).toHaveLength(1);
    act(() => { fake().events.onPop(); });
    expect(opens).toHaveLength(2);
  });

  it('close before the pop closes with the pack sealed', () => {
    const onClose = vi.fn();
    render({ onClose });
    key('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(opens).toEqual([]);
  });

  it('close after the pop shows the summary instead', async () => {
    const onClose = vi.fn();
    render({ onClose });
    act(() => { fake().events.onPop(); });
    await settle(ok(mk(5)));
    key('Escape');
    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelectorAll('.pkop-summary li')).toHaveLength(5);
  });

  it('a late result holds at the zoom with "Still opening", then reveals', async () => {
    render();
    toZoom();
    expect(text()).toContain('Still opening');
    await settle(ok(mk(5)));
    expect(text()).not.toContain('Still opening');
    expect(fake().calls).toContain('setBacks:5');
    expect(btn('Reveal all')).toBeTruthy();
    // larger and raised (owner 2026-12-04): its own row class
    expect(btn('Reveal all')!.closest('.pkop-btns')!.classList.contains('pkop-btns-reveal')).toBe(true);
  });

  it('a result after close is ignored', async () => {
    const onOpened = vi.fn();
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render({ onOpened });
    act(() => { fake().events.onPop(); });
    m!.unmount(); m = null;
    await act(async () => { resolveOpen!(ok(mk(5))); await Promise.resolve(); });
    expect(onOpened).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });

  it('only a click on the card back turns a card: a click anywhere else, or on a face, does nothing (owner 2026-11-27)', async () => {
    render();
    toZoom();
    await settle(ok(mk(5)));
    fake().onBack = false;
    click(fx());
    expect(fake().calls.filter((c) => c === 'flipTop')).toHaveLength(0);
    fake().onBack = true;
    click(fx());
    expect(fake().calls.filter((c) => c === 'flipTop')).toHaveLength(1);
    edge(0);
    click(document.querySelector('.pkop-faces .pkf'));
    expect(fake().calls.filter((c) => c === 'flipTop')).toHaveLength(1);
  });

  it('rapid clicks flip exactly one card per click in order', async () => {
    render();
    toZoom();
    await settle(ok(mk(5)));
    click(fx()); click(fx()); click(fx());
    expect(fake().calls.filter((c) => c === 'flipTop')).toHaveLength(1);
    edge(0);
    expect(text()).toContain('New reward, Common, new');
    click(fx());
    expect(fake().calls.filter((c) => c === 'flipTop')).toHaveLength(2);
    edge(1);
    // Once both turns are done: one top face, the earlier one tucked under it.
    await wait(300);
    expect(document.querySelectorAll('[data-testid="pack-face"][data-phase="featured"]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-testid="pack-face"][data-phase="tray"]')).toHaveLength(1);
    expect(faceAt(1).getAttribute('data-phase')).toBe('featured');
  });

  it('a click mid-turn lets the turning face finish its turn before it tucks into the pile (no snap)', async () => {
    render();
    toZoom();
    await settle(ok(mk(5)));
    click(fx()); edge(0);
    expect(faceAt(0).getAttribute('data-phase')).toBe('handoff');
    // The next flip starts while face 0 is still turning: it keeps its phase and its turn's transition.
    click(fx());
    expect(fake().calls.filter((c) => c === 'flipTop')).toHaveLength(2);
    expect(faceAt(0).getAttribute('data-phase')).toBe('handoff');
    expect(inner(0).style.transition).toContain('transform 260ms');
    expect(inner(0).style.transform).toContain('rotateY(0deg)');
    // Its turn done, it tucks under while the next card is still flipping in; the turn's transition stays on.
    await wait(300);
    expect(faceAt(0).getAttribute('data-phase')).toBe('tray');
    expect(inner(0).style.transition).toContain('transform 260ms');
  });

  it('Reveal all: every face mounts edge-on in handoff and turns in, though the next flip chains in the same task', async () => {
    const w = watchEdgeFlushes();
    try {
      render();
      toZoom();
      await settle(ok(mk(5)));
      click(btn('Reveal all'));
      for (let i = 0; i < 5; i++) {
        edge(i); // the shell chains the next flipTop from inside this event (the real scene allows it)
        if (i < 4) expect(fake().calls.filter((c) => c === 'flipTop')).toHaveLength(i + 2);
        expect(faceAt(i).getAttribute('data-phase'), `face ${i}`).toBe('handoff');
        expect(faceAt(i).classList.contains('pkf-handoff')).toBe(true);
        // It was flushed at the scene's edge-on pose (turned -90 deg), in handoff, then let go to turn flat.
        expect(w.flushes[i], `face ${i} flush`).toEqual({ phase: 'handoff', turn: expect.stringContaining('rotateY(-90deg)') as unknown as string });
        expect(inner(i).style.transform).toContain('rotateY(0deg)');
        expect(inner(i).style.transition).toContain(i === 4 ? 'transform 380ms' : 'transform 260ms');
      }
      expect(w.flushes).toHaveLength(5);
    } finally {
      w.restore();
    }
  });

  it('slow-mo slows the DOM half of the flip too (the face turn and move, and how long it stays handed off)', async () => {
    render({ speed: 0.25 });
    toZoom();
    await settle(ok(mk(5)));
    click(fx()); edge(0);
    expect(faceAt(0).style.transition).toContain('transform 1040ms');
    expect(inner(0).style.transition).toContain('transform 1040ms');
    await wait(400);
    expect(faceAt(0).getAttribute('data-phase')).toBe('handoff');
  });

  it('when the scene reports Pixi unavailable (synchronously), the opener falls back to the reduced-motion path', async () => {
    const factory: NonNullable<PackOpenerProps['sceneFactory']> = (...args) => {
      const sc = sceneFactory(...args);
      args[4].onUnavailable();
      return sc;
    };
    render({ sceneFactory: factory });
    expect(fake().calls).toContain('destroy');
    expect(document.querySelector('.pkop-fx')).toBeNull();
    expect(btn('Quick open')).toBeUndefined();
    click(btn('Open'));
    expect(opens).toEqual(['p1']);
    await settle(ok(mk(5)));
    const row = document.querySelector('.pkop-row')!;
    for (let i = 0; i < 5; i++) click(row);
    expect(document.querySelectorAll('.pkop-back.flipped')).toHaveLength(5);
    key('Enter');
    expect(document.querySelectorAll('.pkop-summary li')).toHaveLength(5);
    expect(fakes).toHaveLength(1); // no second scene
  });

  it('when Pixi init fails later (asynchronously), the sealed pack switches to the reduced-motion Open', () => {
    render();
    expect(btn('Quick open')).toBeTruthy();
    const f = fake();
    act(() => { f.events.onUnavailable(); });
    expect(f.calls).toContain('destroy');
    expect(btn('Open')).toBeTruthy();
    click(btn('Open'));
    expect(opens).toEqual(['p1']);
  });

  it('Open next keeps focus in the dialog', async () => {
    render({ queue: [{ packId: 'p1', look: LOOK }, { packId: 'p2', look: LOOK }] });
    act(() => { fake().events.onPop(); });
    await settle(ok(mk(5)));
    key('Escape');
    const next = btn('Open next')!;
    act(() => { next.focus(); });
    click(next);
    expect(btn('Open next')).toBeUndefined();
    expect(document.activeElement).toBe(document.querySelector('[role="dialog"]'));
  });

  it('part of a whole stack: says which pack this is, and "Stop here" or Escape ends the run (R-PROG-PACK-51)', async () => {
    const stop = vi.fn(); const onClose = vi.fn();
    render({ run: { at: 2, of: 3, stop }, onClose });
    expect(document.querySelector('[data-testid="pkop-run"]')!.textContent).toContain('Pack 2 of 3');
    // once torn, the pack is opened: it plays out, and only the run ends
    toZoom();
    await settle(ok(mk(5)));
    click(btn('Stop here'));
    expect(stop).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('the last pack of a stack has nothing left to stop', () => {
    render({ run: { at: 3, of: 3, stop: vi.fn() } });
    expect(document.querySelector('[data-testid="pkop-run"]')!.textContent).toBe('Pack 3 of 3');
  });

  it('a pack opened on its own says nothing about a stack', () => {
    render();
    expect(document.querySelector('[data-testid="pkop-run"]')).toBeNull();
  });

  it('the summary lines every face up in one row', async () => {
    render();
    toZoom();
    await settle(ok(mk(5)));
    click(fx()); edge(0);
    key('Escape');
    const faces = document.querySelectorAll('[data-testid="pack-face"]');
    expect(faces).toHaveLength(5);
    for (const f of faces) expect(f.getAttribute('data-phase')).toBe('summary');
  });

  it('Reveal all flips the rest and shows the summary with the duplicate Aether total', async () => {
    render();
    toZoom();
    await settle(ok(mk(5, [1, 3])));
    click(btn('Reveal all'));
    for (let i = 0; i < 5; i++) {
      await act(async () => { await new Promise((r) => setTimeout(r, 60)); });
      edge(i);
    }
    await act(async () => { await new Promise((r) => setTimeout(r, 120)); });
    expect(document.querySelectorAll('.pkop-summary')).toHaveLength(0);
    await act(async () => { await new Promise((r) => setTimeout(r, 700)); });
    expect(document.querySelectorAll('.pkop-summary li')).toHaveLength(5);
    expect(text()).toContain('Duplicates: +10 Aether');
    expect(btn('Done')).toBeTruthy();
  });

  it('a 3-card result reveals 3 and the summary lists 3', async () => {
    render();
    toZoom();
    await settle(ok(mk(3)));
    for (let i = 0; i < 3; i++) { click(fx()); edge(i); }
    expect(document.querySelectorAll('.pkop-summary')).toHaveLength(0);
    click(fx());
    expect(document.querySelectorAll('.pkop-summary li')).toHaveLength(3);
  });

  it('Quick open and Reveal all sit in one spot, so ripping packs never moves the mouse (R-PROG-PACK-43)', async () => {
    // owner 2026-12-08: "it'd be nice if the Quick Open and Reveal All buttons in the pack opening screen were in the
    // same location so I didn't have to move my mouse when ripping packs": the same row class places and sizes both
    render();
    const quick = btn('Quick open')!.closest('.pkop-btns')!;
    expect(quick.classList.contains('pkop-btns-reveal')).toBe(true);
    toZoom();
    await settle(ok(mk(5)));
    expect(btn('Reveal all')!.closest('.pkop-btns')!.className).toBe(quick.className);
  });

  it('Quick open calls scene.quickOpen; Enter on sealed does the same', () => {
    render();
    click(btn('Quick open'));
    key('Enter');
    expect(fake().calls.filter((c) => c === 'quickOpen')).toHaveLength(2);
    expect(opens).toEqual([]);
  });

  it('announces an ancient card as Ancient (Ascendant is the Rank, not a rarity)', async () => {
    render({ reducedMotion: true });
    click(btn('Open'));
    const r = mk(5);
    await settle(ok({ ...r, cards: r.cards.map((c, i) => (i === 0 ? { ...c, rarity: 'ancient' as const } : c)) }));
    click(document.querySelector('.pkop-row')!);
    const live = document.querySelector('.pkop-live')!.textContent;
    expect(live).toBe('New reward, Ancient, new');
    expect(live).not.toContain('Ascendant');
  });

  it('reduced motion: Open, five flips, summary, duplicates announced, no scene created', async () => {
    render({ reducedMotion: true });
    expect(fakes).toHaveLength(0);
    click(btn('Open'));
    expect(opens).toEqual(['p1']);
    await settle(ok(mk(5, [2])));
    const row = document.querySelector('.pkop-row')!;
    expect(document.querySelectorAll('[data-testid="pack-face"]')).toHaveLength(5);
    expect(document.querySelectorAll('.pkop-back.flipped')).toHaveLength(0);
    for (let i = 0; i < 5; i++) {
      click(row);
      if (i === 2) expect(document.querySelector('.pkop-live')!.textContent).toBe('New reward, Common, duplicate, +5 Aether');
    }
    expect(document.querySelectorAll('[data-testid="pack-face"]')).toHaveLength(5);
    key('Enter');
    expect(document.querySelectorAll('.pkop-summary li')).toHaveLength(5);
    expect(fakes).toHaveLength(0);
  });

  it('the theatre portals into stageHost and has no title attribute anywhere', async () => {
    render();
    toZoom();
    await settle(ok(mk(5)));
    const dlg = document.querySelector('[role="dialog"][aria-label="Opening a pack"]')!;
    expect(stageHost().contains(dlg)).toBe(true);
    expect(dlg.parentElement).toBe(stageHost());
    expect(dlg.querySelectorAll('[title]')).toHaveLength(0);
    expect(dlg.querySelectorAll('title')).toHaveLength(0);
  });

  it('honours a new open passed before the pop', () => {
    const first = vi.fn(() => new Promise<PackOpenOutcome>(() => undefined));
    const second = vi.fn(() => new Promise<PackOpenOutcome>(() => undefined));
    render({ open: first });
    m!.render(<PackOpener queue={q} open={second} sceneFactory={sceneFactory} reducedMotion={false} />);
    act(() => { fake().events.onPop(); });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith('p1');
  });

  it('ignores key repeat and keys typed into an input', () => {
    render();
    const input = document.createElement('input');
    document.body.appendChild(input);
    act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true })); });
    input.remove();
    expect(fake().calls).not.toContain('quickOpen');
  });

  it('disposes the sounds after the scene is destroyed', () => {
    render();
    soundCalls.length = 0;
    const f = fake();
    const orig = f.scene.destroy;
    f.scene.destroy = () => { soundCalls.push('destroy'); orig(); };
    toZoom();
    soundCalls.length = 0;
    m!.unmount(); m = null;
    expect(soundCalls.indexOf('destroy')).toBeGreaterThanOrEqual(0);
    expect(soundCalls.indexOf('dispose')).toBeGreaterThan(soundCalls.indexOf('destroy'));
  });

  // owner 2026-12-05: "a dedicated animation with unique sound effects that really emphasize the moment" (holoPull.ts)
  describe('the holographic pull', () => {
    const tick = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };
    const moment = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-testid="pkop-holo"]');
    const holoAt0 = (): PackOpenResult => { const r = mk(5); return { ...r, cards: r.cards.map((c, i) => (i === 0 ? { ...c, holo: true as const } : c)) }; };
    const flips = (): number => fake().calls.filter((c) => c === 'flipTop').length;
    const face0 = (): HTMLElement => document.querySelector<HTMLElement>('[data-testid="pack-face"]')!;
    const TURN = 260; // an ordinary Common's turn: the flip gives nothing away

    // owner 2026-12-06: "start by it showing duplicate per normal but then the card immediately starts shaking as energy
    // pulls in, then it pulses and reveals the holographic card"
    it('lands as a duplicate, charges at once, then the pulse reveals the holographic card, holds, and fades', async () => {
      render();
      toZoom();
      await settle(ok(holoAt0()));
      vi.useFakeTimers();
      click(fx()); edge(0);
      // the flip is a duplicate's: its stamp and Aether, no holographic sound, no foil
      expect(soundCalls).toContain('stamp');
      expect(soundCalls.filter((c) => c.startsWith('holo'))).toEqual([]);
      expect(moment()).toBeNull();
      expect(face0().querySelector('.pkf-stamp')!.textContent).toBe('Duplicate');
      expect(face0().querySelector('.pkf-holo-medal')).toBeNull();
      tick(TURN); // it lands: the charge
      expect(soundCalls).toContain('holoCharge');
      expect(moment()!.dataset.stage).toBe('charge');
      expect(face0().className).toContain('pkf-holo-charge');
      expect(document.querySelectorAll('.pkop-holo-pull').length).toBe(5);
      expect(face0().querySelector('.pkf-stamp')).toBeTruthy();
      tick(HOLO_CHARGE_MS - 1);
      expect(moment()!.dataset.stage).toBe('charge');
      tick(1); // the pulse
      expect(soundCalls).toContain('holoBlast');
      expect(soundCalls).toContain('holoReveal');
      expect(moment()!.dataset.stage).toBe('blast');
      expect(document.querySelectorAll('.pkop-holo-ring').length).toBe(3);
      expect(document.querySelector('.pkop-holo-medal')).toBeTruthy();
      expect(document.querySelector('.pkop-holo-call')!.textContent).toBe('Holographic');
      expect(face0().className).not.toContain('pkf-holo-charge');
      expect(face0().querySelector('.pkf-stamp')).toBeNull();
      expect(face0().querySelector('.pkf-holo-medal')).toBeTruthy();
      // the hold: the next flip waits until HOLO_HOLD_MS after the pulse
      const before = flips();
      click(fx());
      expect(flips()).toBe(before);
      tick(HOLO_HOLD_MS);
      expect(moment()!.dataset.stage).toBe('out');
      click(fx());
      expect(flips()).toBe(before + 1);
      vi.useRealTimers();
    });

    it('an ordinary pull has none of it', async () => {
      render();
      toZoom();
      await settle(ok(mk(5)));
      vi.useFakeTimers();
      click(fx()); edge(0); tick(4000);
      expect(moment()).toBeNull();
      expect(soundCalls.filter((c) => c.startsWith('holo'))).toEqual([]);
      vi.useRealTimers();
    });
  });

  describe('the big pull (Legendary / Ancient)', () => {
    const flips = (): number => fake().calls.filter((c) => c === 'flipTop').length;
    const tick = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };
    const quakeEl = (): HTMLElement => document.querySelector<HTMLElement>('.pkop-quake')!;
    const shaking = (): boolean => /pkop-quake-[ab]/.test(quakeEl().className);

    it('a Legendary plays its sound, shakes once, and holds the next flip for its turn plus bigPullHoldMs (clicks ignored, not queued)', async () => {
      render();
      toZoom();
      await settle(ok(withRarity({ 0: 'legendary' })));
      vi.useFakeTimers();
      click(fx()); edge(0);
      expect(soundCalls).toContain('bigPull:legendary');
      // the boom waits for the face to land (owner 2026-11-29: "after it flips and when it lands"): a Legendary turns in 460ms
      expect(soundCalls.filter((c) => c.startsWith('bigLand'))).toEqual([]);
      tick(459);
      expect(soundCalls.filter((c) => c.startsWith('bigLand'))).toEqual([]);
      tick(1);
      expect(soundCalls.filter((c) => c.startsWith('bigLand'))).toEqual(['bigLand:legendary']);
      expect(shaking()).toBe(true);
      expect(quakeEl().style.getPropertyValue('--pk-quake')).toBe('6px');
      // The hold: the face's own turn (a Legendary turns in 460ms: cardFlip.ts FLIP_HALF_BY_RARITY) + the default 450ms.
      click(fx()); key('Enter');
      tick(430); // (890 from the edge, 460 of it spent above)
      click(fx());
      expect(flips()).toBe(1);
      tick(30);
      expect(flips()).toBe(1); // nothing was queued
      click(fx());
      expect(flips()).toBe(2);
    });

    it('a non-big-pull card has no hold, no shake and no big-pull sound', async () => {
      render();
      toZoom();
      await settle(ok(withRarity({ 0: 'epic' })));
      click(fx()); edge(0);
      click(fx());
      expect(flips()).toBe(2);
      expect(shaking()).toBe(false);
      expect(soundCalls.some((c) => c.startsWith('bigPull'))).toBe(false);
    });

    it('Reveal all waits out the hold before it flips on; an Ancient shakes 1.5x', async () => {
      render();
      toZoom();
      await settle(ok(withRarity({ 1: 'ancient' })));
      vi.useFakeTimers();
      click(btn('Reveal all'));
      expect(flips()).toBe(1);
      edge(0); // a common: the chain flips the next at once
      expect(flips()).toBe(2);
      edge(1); // the Ancient: the chain is held
      expect(soundCalls).toContain('bigPull:ancient');
      expect(quakeEl().style.getPropertyValue('--pk-quake')).toBe('9px');
      expect(flips()).toBe(2);
      tick(980); // an Ancient turns in 560ms, + the 450ms hold
      expect(flips()).toBe(2);
      tick(80);
      expect(flips()).toBe(3);
    });

    it('slow-mo stretches the hold the same way it stretches the flip', async () => {
      render({ speed: 0.5 });
      toZoom();
      await settle(ok(withRarity({ 0: 'legendary' })));
      vi.useFakeTimers();
      click(fx()); edge(0);
      tick(1800); // (460 + 450) x 2 = 1820
      click(fx());
      expect(flips()).toBe(1);
      tick(30);
      click(fx());
      expect(flips()).toBe(2);
    });

    it('a 0 shake knob shakes nothing; the hold still applies', async () => {
      setPackFeel({ bigPullShake: 0 });
      render();
      toZoom();
      await settle(ok(withRarity({ 0: 'ancient' })));
      vi.useFakeTimers();
      click(fx()); edge(0);
      expect(shaking()).toBe(false);
      click(fx());
      expect(flips()).toBe(1);
    });

    it('reduced motion: the sound and the hold, but no shake class or transform', async () => {
      render({ reducedMotion: true });
      click(btn('Open'));
      await settle(ok(withRarity({ 0: 'ancient' })));
      vi.useFakeTimers();
      const row = document.querySelector('.pkop-row')!;
      click(row);
      expect(soundCalls).toContain('bigPull:ancient');
      expect(shaking()).toBe(false);
      expect(quakeEl().getAttribute('style')).toBeNull();
      expect(document.querySelectorAll('.pkop-quake-a, .pkop-quake-b')).toHaveLength(0);
      click(row);
      expect(document.querySelectorAll('.pkop-back.flipped')).toHaveLength(1);
      tick(460);
      click(row);
      expect(document.querySelectorAll('.pkop-back.flipped')).toHaveLength(2);
    });
  });

  it('survives StrictMode and destroys the scene on unmount', () => {
    m = mount(<StrictMode><PackOpener queue={q} open={controllable()} sceneFactory={sceneFactory} reducedMotion={false} /></StrictMode>);
    const last = fake();
    m.unmount(); m = null;
    expect(last.calls).toContain('destroy');
  });
});

describe('PackOpener: Escape in a real app', () => {
  /**
   * The game's own Esc listener (Game.tsx, a window listener added at boot) opens Settings: a store update that
   * re-renders the opener's parent synchronously, mid-dispatch. A listener the opener removed and re-added in that
   * re-render is skipped by the DOM for this event: the opener must hear Esc before anything else does, and keep it.
   */
  it('Esc closes the opener even when an earlier window listener re-renders its parent mid-dispatch, and the app never sees it', () => {
    const onClose = vi.fn();
    let bump: (() => void) | null = null;
    function Parent() {
      const [, setN] = useState(0);
      bump = () => { flushSync(() => setN((n) => n + 1)); };
      // a fresh callback every render, as a parent passing an inline arrow does
      return <PackOpener queue={q} open={controllable()} sceneFactory={sceneFactory} reducedMotion={false} onOpened={() => undefined} onClose={onClose} />;
    }
    const appEsc = vi.fn();
    const game = (e: KeyboardEvent): void => { if (e.key === 'Escape') { appEsc(); bump?.(); } };
    window.addEventListener('keydown', game);
    try {
      m = mount(<Parent />);
      key('Escape');
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(appEsc).not.toHaveBeenCalled();
    } finally { window.removeEventListener('keydown', game); }
  });
});

describe('PackOpener: exitFadeMs (the way back to the shop)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  const dlg = (): HTMLElement | null => document.querySelector('.pkop');

  it('the ceremony has no Close button (owner 2026-12-04: "remove the \"close\" button from the pack opening ceremony"); Escape still skips to the end', () => {
    render();
    expect(btn('Close')).toBeUndefined();
    expect(document.querySelector('.pkop-corner')).toBeNull();
  });

  it('a close fades the dialog out: onClose at once, inert while closing, onClosed when the fade is done', () => {
    const onClose = vi.fn(), onClosed = vi.fn();
    render({ onClose, onClosed, exitFadeMs: 200 });
    key('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClosed).not.toHaveBeenCalled();
    expect(dlg()!.classList.contains('pkop-closing')).toBe(true);
    expect(dlg()!.hasAttribute('inert')).toBe(true);
    expect(dlg()!.style.getPropertyValue('--pk-exit-ms')).toBe('200ms');
    // closing: nothing more is asked of it, by key or by click
    key('Escape');
    key('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(199); });
    expect(onClosed).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it("the summary's Done fades out too, slow-mo scaled", async () => {
    const onClose = vi.fn(), onClosed = vi.fn();
    render({ onClose, onClosed, exitFadeMs: 200, speed: 0.5 });
    act(() => { fake().events.onPop(); });
    await settle(ok(mk(5)));
    key('Escape');
    click(btn('Done'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dlg()!.style.getPropertyValue('--pk-exit-ms')).toBe('400ms');
    act(() => { vi.advanceTimersByTime(399); });
    expect(onClosed).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it('omitted, or under reduced motion, a close is immediate: onClose then onClosed, no closing class', () => {
    for (const over of [{}, { exitFadeMs: 200, reducedMotion: true }]) {
      const calls: string[] = [];
      render({ onClose: () => calls.push('close'), onClosed: () => calls.push('closed'), ...over });
      key('Escape');
      expect(calls).toEqual(['close', 'closed']);
      expect(dlg()!.classList.contains('pkop-closing')).toBe(false);
      expect(dlg()!.hasAttribute('inert')).toBe(false);
      m?.unmount(); m = null;
    }
  });

  it('unmounted mid-fade, onClosed never fires', () => {
    const onClosed = vi.fn();
    render({ onClosed, exitFadeMs: 200 });
    key('Escape');
    m!.unmount(); m = null;
    act(() => { vi.advanceTimersByTime(500); });
    expect(onClosed).not.toHaveBeenCalled();
  });
});

describe('the showcase over the shop (R-PROG-PACK-28)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  const dlg = (): HTMLElement => document.querySelector<HTMLElement>('.pkop')!;
  const link = (over: Partial<PackShowcase> = {}): PackShowcase & { got: [number, boolean][]; starts: number; stows: number } => {
    const l = {
      got: [] as [number, boolean][], starts: 0, stows: 0, leave: false,
      start: () => { l.starts++; },
      aetherTo: () => ({ x: 7, y: 9 }),
      aether: (n: number, done: boolean) => { l.got.push([n, done]); },
      deckAt: () => ({ x: 1800, y: 900 }),
      stowing: () => { l.stows++; },
      ...(over as object),
    };
    return l;
  };
  const stowed = (): number => document.querySelectorAll('.pkf-stow').length;
  const STOW_ALL = 4 * STOW_STAGGER_MS + STOW_MS;
  const toSummary = async (r = mk(5, [1, 3])): Promise<void> => {
    act(() => { fake().events.onPop(); });
    await settle(ok(r));
    key('Escape'); // after the pop: straight to the summary
  };

  it('the summary stands over the shop: the shop is told once, the stage light goes out, the backdrop fades, and only the buttons take the pointer', async () => {
    const sc = link();
    render({ showcase: sc });
    expect(sc.starts).toBe(0);
    expect(dlg().classList.contains('pkop-showcase')).toBe(false);
    await toSummary();
    expect(sc.starts).toBe(1);
    // the reveal holds on its own backdrop for a moment, then the light goes out (owner 2026-12-04)
    expect(fake().calls).not.toContain('lit:false');
    act(() => { vi.advanceTimersByTime(SHOWCASE_FADE_DELAY_MS); });
    expect(fake().calls).toContain('lit:false');
    expect(dlg().classList.contains('pkop-showcase')).toBe(true);
    expect(dlg().getAttribute('aria-modal')).toBe('false');
    // the deck replaces Return to shop (and the cards' Equip moves to the deck's grid)
    expect(btn('Done')).toBeUndefined();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(sc.starts).toBe(1);
  });

  it('the duplicates\x27 Aether flows into the wallet (the shop counts it), with no medallion', async () => {
    const sc = link();
    render({ showcase: sc });
    await toSummary();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(document.querySelector('.pkop-aether')).toBeNull();
    expect(fake().calls.filter((c) => c.startsWith('flow:'))).toEqual(['flow:7,9', 'flow:7,9']);
    expect(sc.got).toEqual([[5, false], [10, true]]);
  });

  it('THE STOW (R-PROG-PACK-29): the new cards fly to the deck soon after the duplicates start coming apart; the duplicates stay, and the end screen closes once both are done', async () => {
    const onClose = vi.fn();
    const landed: boolean[] = [];
    const sc = link({ landed: (last: boolean) => { landed.push(last); } });
    render({ showcase: sc, onClose });
    // the Aether takes its time (as drawn, ~1 s a card): it lands only when the test says
    const flows: AetherProgress[] = [];
    fake().scene.aetherFlow = (_from, _to, progress) => { flows.push(progress); };
    await toSummary(); // duplicates at 1 and 3
    // the first duplicate starts to glow
    for (let i = 0; i < 1000 && !document.querySelector('.pkf-dissolve'); i++) act(() => { vi.advanceTimersByTime(10); });
    expect(document.querySelector('.pkf-dissolve')).not.toBeNull();
    act(() => { vi.advanceTimersByTime(STOW_DUP_HOLD_MS - 30); });
    expect(sc.stows).toBe(0);
    act(() => { vi.advanceTimersByTime(40); });
    // (owner 2026-12-04: "while the duplicate cards are fading and the aether is being added to the top nav, can we have
    // the session rewards head to the corner a bit earlier?"): the Aether is not all in yet, the three new cards go
    expect(sc.got.some(([, done]) => done)).toBe(false);
    expect(sc.stows).toBe(1);
    const faces = [...document.querySelectorAll<HTMLElement>('[data-testid="pack-face"]')];
    expect(faces.map((f) => f.classList.contains('pkf-stow'))).toEqual([true, false, true, false, true]);
    // the stagger counts the flying cards only, the rightmost first
    expect(faces[4]!.style.getPropertyValue('--pkf-stow-delay')).toBe('0ms');
    expect(faces[0]!.style.getPropertyValue('--pkf-stow-delay')).toBe(`${2 * STOW_STAGGER_MS}ms`);
    // the Aether is still on the canvas: the effects layer does not fade with a partial stow
    expect(document.querySelector('.pkop')!.classList.contains('pkop-stowing')).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(2 * STOW_STAGGER_MS + STOW_MS); });
    // each landing lights the deck, the last one the big one
    expect(landed).toEqual([false, false, true]);
    // the end screen waits for the Aether
    expect(onClose).not.toHaveBeenCalled();
    expect(flows).toHaveLength(2);
    act(() => { for (const f of flows) f(1, true); });
    expect(sc.got.at(-1)?.[1]).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(sc.stows).toBe(1);
  });

  it('THE STOW: a counter pick-up while the new cards are already flying lets them land, then the end screen goes without waiting for the Aether', async () => {
    // (owner 2026-12-04: "if you pull a card to open from the counter too early it gets buggy")
    const onClose = vi.fn();
    const sc = link();
    render({ showcase: sc, onClose });
    fake().scene.aetherFlow = () => undefined; // the Aether never lands here
    await toSummary();
    for (let i = 0; i < 1000 && !document.querySelector('.pkf-dissolve'); i++) act(() => { vi.advanceTimersByTime(10); });
    act(() => { vi.advanceTimersByTime(STOW_DUP_HOLD_MS + 10); });
    expect(stowed()).toBe(3);
    act(() => { m!.render(<PackOpener queue={q} open={controllable()} sceneFactory={sceneFactory} reducedMotion={false} showcase={{ ...sc, leave: true }} onClose={onClose} />); });
    // not cut off mid-flight
    expect(onClose).not.toHaveBeenCalled();
    expect(stowed()).toBe(3);
    act(() => { vi.advanceTimersByTime(2 * STOW_STAGGER_MS + STOW_MS); });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(sc.stows).toBe(1);
  });

  it('THE STOW: a row with no duplicates holds from the deal, and a pointer resting on a card never stops it', async () => {
    const sc = link();
    render({ showcase: sc });
    await toSummary(mk(5));
    const face = document.querySelector<HTMLElement>('[data-testid="pack-face"]')!;
    act(() => { face.dispatchEvent(new MouseEvent('pointerover', { bubbles: true })); });
    act(() => { vi.advanceTimersByTime(5_000); }); // (settles; the hold's timer starts as the act flushes)
    act(() => { vi.advanceTimersByTime(STOW_HOLD_MS); });
    expect(sc.stows).toBe(1);
  });

  it('a pack picked up off the counter sends the cards to the deck at once, then the end screen leaves with its exit fade', async () => {
    const onClose = vi.fn(), onClosed = vi.fn();
    const sc = link();
    render({ showcase: sc, onClose, onClosed, exitFadeMs: 200 });
    await toSummary();
    expect(onClose).not.toHaveBeenCalled();
    act(() => { m!.render(<PackOpener queue={q} open={controllable()} sceneFactory={sceneFactory} reducedMotion={false} showcase={{ ...sc, leave: true }} onClose={onClose} onClosed={onClosed} exitFadeMs={200} />); });
    expect(sc.stows).toBe(1);
    expect(stowed()).toBe(5);
    act(() => { vi.advanceTimersByTime(STOW_ALL); });
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(200); });
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(sc.stows).toBe(1);
  });

  it('without it (the Pack Lab), or under reduced motion, the end screen keeps its own dark backdrop and medallion', async () => {
    render();
    await toSummary();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(dlg().classList.contains('pkop-showcase')).toBe(false);
    expect(dlg().getAttribute('aria-modal')).toBe('true');
    expect(fake().calls).not.toContain('lit:false');
    expect(document.querySelector('.pkop-aether')).not.toBeNull();
    m?.unmount(); m = null;
    const sc = link();
    render({ showcase: sc, reducedMotion: true });
    click(btn('Open'));
    await settle(ok(mk(5)));
    key('Escape');
    expect(sc.starts).toBe(0);
    expect(dlg().classList.contains('pkop-showcase')).toBe(false);
  });
});

describe('end screen Equip buttons (R-PROG-PACK-18)', () => {
  // card 0 can be worn, card 1 is worn already, card 2 is a duplicate, card 3 has no button (an emote), card 4 can be worn
  const reach = async (equip: PackOpenerProps['equip']): Promise<void> => {
    render({ reducedMotion: true, equip });
    click(btn('Open'));
    await settle(ok(mk(5, [2])));
    const row = document.querySelector('.pkop-row')!;
    for (let i = 0; i < 5; i++) click(row);
    key('Enter');
  };
  const fakeEquip = (worn: Set<string>, result = true) => {
    const equipped: string[] = [];
    return {
      equipped,
      equip: {
        state: (c: { rewardId: string; duplicate: unknown }) => (c.duplicate || c.rewardId === 'unknown-3' ? null : worn.has(c.rewardId) ? 'equipped' as const : 'equip' as const),
        equip: (c: { rewardId: string }) => { equipped.push(c.rewardId); return Promise.resolve(result); },
      },
    };
  };
  const equips = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>('.pkop-equip')];

  it('one button under each wearable new card, none on a duplicate or a card the shop refuses', async () => {
    const f = fakeEquip(new Set(['unknown-1']));
    await reach(f.equip);
    expect(equips().map((b) => b.textContent)).toEqual(['Equip', 'Equipped', 'Equip']);
    expect(equips()[1]!.disabled).toBe(true);
    for (const b of equips()) expect(b.hasAttribute('title')).toBe(false);
  });

  it('Equip wears that card; a refusal reads Try again', async () => {
    const f = fakeEquip(new Set(), false);
    await reach(f.equip);
    await act(async () => { equips()[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true })); await Promise.resolve(); });
    expect(f.equipped).toEqual(['unknown-4']);
    expect(equips()[2]!.textContent).toBe('Try again');
  });

  it('no equip prop = no buttons (the Pack Lab)', async () => {
    await reach(undefined);
    expect(document.querySelectorAll('.pkop-summary li')).toHaveLength(5);
    expect(equips()).toHaveLength(0);
  });
});

describe('end screen Assign emote (R-PROG-PACK-19)', () => {
  it('a new emote reads Assign emote and its press calls the shop\x27s assignEmote', async () => {
    const assignEmote = vi.fn();
    const equip = {
      state: (c: { rewardId: string; duplicate: unknown }) => (c.rewardId === 'unknown-3' && !c.duplicate ? 'assign' as const : null),
      equip: () => Promise.resolve(true),
      assignEmote,
    };
    render({ reducedMotion: true, equip });
    click(btn('Open'));
    await settle(ok(mk(5, [2])));
    const row = document.querySelector('.pkop-row')!;
    for (let i = 0; i < 5; i++) click(row);
    key('Enter');
    const b = [...document.querySelectorAll<HTMLButtonElement>('.pkop-equip')];
    expect(b.map((x) => x.textContent)).toEqual(['Assign emote']);
    expect(b[0]!.disabled).toBe(false);
    click(b[0]);
    expect(assignEmote).toHaveBeenCalledTimes(1);
  });
});
