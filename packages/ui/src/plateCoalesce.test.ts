// @vitest-environment jsdom
/**
 * R-FX-COALESCE-01 (owner 2026-12-22: "build the today's lighter animation but make it at the quicker pace") and
 * R-PERF-COALESCE-DUST-01 (owner 2026-10-27: "draw dust at 120 and cap it ... the remaining should still get the coalesce
 * effect"). Above all: however the effect ends, its card ends visible.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DUST_FPS, MAX_SPECKS, PC_DEFAULTS, frameLines, plateCoalesceMs, plateCoalesceSpecksLive, playPlateCoalesce, primePlateCoalesceForTests,
} from './plateCoalesce';

const here = dirname(fileURLToPath(import.meta.url));
let frames: { id: number; cb: FrameRequestCallback }[] = [];
let ids = 0;
let clock = 0;
let clears = 0;
interface Fake { el: Element; cancelled: boolean; frames: Keyframe[]; ms: number }
let anims: Fake[] = [];
let wasAnimate: unknown;

beforeEach(() => {
  frames = []; anims = []; clears = 0; clock = 1000; ids = 0;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frames.push({ id: ++ids, cb }); return ids; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames = frames.filter((f) => f.id !== id); });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({
    globalCompositeOperation: '', globalAlpha: 1, clearRect: () => { clears++; }, drawImage: () => {},
  })) as never);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 100, width: 120, height: 170, right: 220, bottom: 270, x: 100, y: 100 } as DOMRect);
  wasAnimate = (Element.prototype as { animate?: unknown }).animate;
  (Element.prototype as { animate: unknown }).animate = function (this: Element, k: Keyframe[], o: { duration: number; delay: number }) {
    const a: Fake & { cancel: () => void } = { el: this, cancelled: false, frames: k, ms: o.duration + o.delay, cancel() { this.cancelled = true; } };
    anims.push(a);
    return a;
  };
  primePlateCoalesceForTests();
});
afterEach(() => {
  run(5000);
  vi.runAllTimers();
  expect(plateCoalesceSpecksLive()).toBe(0);
  (Element.prototype as { animate: unknown }).animate = wasAnimate;
  vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks();
  document.body.innerHTML = '';
});

/** One display frame, `ms` later. */
function run(ms: number): void {
  clock += ms;
  const now = frames; frames = [];
  for (const f of now) f.cb(clock);
}
const card = (inner = '<div class="cardplate"></div>', cls = 'card'): HTMLElement => {
  const el = document.createElement('div'); el.className = cls; el.innerHTML = inner;
  document.body.appendChild(el);
  return el;
};
const opacity = (el: HTMLElement): string => el.style.getPropertyValue('opacity');
const holds = (el: Element): boolean => anims.some((a) => a.el === el && !a.cancelled);
const overlays = (): NodeListOf<Element> => document.querySelectorAll('.platecoalesce');
const seen = (el: HTMLElement): boolean => opacity(el) === '' && !holds(el);

describe('the lighter coalesce (R-FX-COALESCE-01)', () => {
  it('takes 282 ms from the call to the card, and hides the card at once', () => {
    expect(Math.round(plateCoalesceMs(PC_DEFAULTS))).toBe(282);
    const el = card();
    playPlateCoalesce(el);
    expect(opacity(el)).toBe('0');
    expect(el.style.getPropertyPriority('opacity')).toBe('important'); // over the new card's own pop
    run(4);
    expect(opacity(el)).toBe(''); // the animation holds it now; an important style would outrank the fade
    const fade = anims.find((a) => a.el === el)!;
    expect(Math.round(fade.ms)).toBe(282);
    expect(fade.frames.map((k) => k.opacity)).toEqual([0, 0, 1]);
    run(275);
    expect(holds(el)).toBe(true);
    run(10);
    expect(seen(el)).toBe(true);
    expect(overlays()).toHaveLength(0);
    expect(document.querySelectorAll('canvas')).toHaveLength(0);
  });

  it('cards that arrive together start together, on the next frame, on one shared canvas', () => {
    const cards = Array.from({ length: 4 }, () => card());
    for (const c of cards) playPlateCoalesce(c);
    expect(overlays()).toHaveLength(0); // nothing is added in the frame that mounts them
    run(4);
    expect(overlays()).toHaveLength(4);
    expect(document.querySelectorAll('canvas')).toHaveLength(1);
    expect(plateCoalesceSpecksLive()).toBe(4 * PC_DEFAULTS.count);
  });

  it('forms on the card\'s own outline, and in gold for a Gilded card or a Triple Reward', () => {
    const frame = (src: string, k = 'cframe cframe-img'): string => `<img class="${k} cshadow" src="/x.webp"><img class="${k}" src="${src}">`;
    const want: [HTMLElement, string][] = [
      [card(), 'plate-blue'],
      [card('<div class="cardplate"></div>', 'card golden'), 'plate-gold'],
      [card(frame('/frames/minion/silver-beast.webp')), 'ring-blue'],
      [card(frame('/frames/minion/gilded-beast.webp'), 'card golden'), 'ring-gold'],
      [card(frame('/frames/minion-classic/silver-beast.webp')), 'classic-blue'],
      [card(frame('/frames/taunt/silver-beast.webp', 'tframe tframe-img')), 'taunt-blue'],
      [card(frame('/frames/spell/silver.webp')), 'spell-blue'],
      [card(frame('/frames/whisper-spell-frame.webp')), 'whisper-blue'],
      [card(''), 'plate-blue'], // the foe's face-down card is a plate
    ];
    const triple = card(); triple.setAttribute('data-triple-reward', ''); want.push([triple, 'plate-gold']);
    for (const [el] of want) playPlateCoalesce(el);
    run(4);
    expect([...overlays()].map((o) => o.querySelector('img')!.getAttribute('src'))).toEqual(want.map(([, k]) => `wire-${k}`));
  });

  it('draws a frame\'s lines inside its own edge, right round it, and nothing in the empty corners', () => {
    // a 200 x 240 diamond ring: its window is open, as a frame's is
    const W = 200, H = 240, d = new Uint8ClampedArray(W * H * 4);
    const in_ = (x: number, y: number): number => Math.abs(x - 100) / 90 + Math.abs(y - 120) / 110;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = in_(x, y); if (q < 1 && q > 0.85) d[(y * W + x) * 4 + 3] = 255; }
    const out = frameLines(d, W, H);
    let lit = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = out[(y * W + x) * 4 + 3]!; if (a > 0) { lit++; expect(in_(x, y)).toBeLessThan(1); } }
    expect(lit).toBeGreaterThan(1000);
    expect(out[(120 * W + 100) * 4 + 3]).toBe(0); // the middle of the window stays clear
    const near = (x: number, y: number): number => { let m = 0; for (let j = y - 5; j <= y + 5; j++) for (let i = x - 5; i <= x + 5; i++) m = Math.max(m, out[(j * W + i) * 4 + 3]!); return m; };
    for (const [x, y] of [[100, 16], [100, 223], [16, 120], [183, 120], [57, 67], [143, 173]] as const) expect(near(x, y)).toBe(255); // all four points of it, and its sides
  });
});

describe('a card never stays hidden', () => {
  it('when frames stop before it starts, or half way', () => {
    const a = card(); playPlateCoalesce(a);
    vi.advanceTimersByTime(260); // no frame ever came: it starts from the timer
    vi.advanceTimersByTime(500);
    expect(seen(a)).toBe(true);
    const b = card(); playPlateCoalesce(b);
    run(4); run(50);
    expect(seen(b)).toBe(false);
    vi.advanceTimersByTime(500);
    expect(seen(b)).toBe(true);
    expect(overlays()).toHaveLength(0);
  });

  it('when the tab is hidden, motion is reduced, or the browser has no Web Animations', () => {
    const go = (): void => { const el = card(); el.style.setProperty('opacity', '0', 'important'); playPlateCoalesce(el); expect(seen(el)).toBe(true); expect(frames).toHaveLength(0); };
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true); go(); hidden.mockRestore();
    vi.stubGlobal('matchMedia', () => ({ matches: true })); go(); vi.stubGlobal('matchMedia', undefined);
    const el = card(); (el as unknown as { animate: unknown }).animate = undefined;
    playPlateCoalesce(el); expect(seen(el)).toBe(true);
  });

  it('when it has no size, or left before the effect began', () => {
    const el = card(), gone = card();
    playPlateCoalesce(gone); gone.remove();
    vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue({ left: 0, top: 0, width: 0, height: 0 } as DOMRect);
    playPlateCoalesce(el); run(4);
    expect(seen(el)).toBe(true); expect(seen(gone)).toBe(true);
    expect(overlays()).toHaveLength(0);
  });

  it('when it is taken away or picked up half way: its light goes with it, the others play on', () => {
    const [sold, held, stays] = [card(), card(), card()];
    for (const c of [sold, held, stays]) playPlateCoalesce(c);
    run(4); run(60);
    sold.remove(); held.classList.add('dragsrc');
    run(4);
    expect(overlays()).toHaveLength(1);
    expect(seen(sold)).toBe(true); expect(seen(held)).toBe(true); expect(seen(stays)).toBe(false);
    run(300);
    expect(seen(stays)).toBe(true);
  });

  it('when it is asked for twice', () => {
    const el = card(); playPlateCoalesce(el); run(4); run(60);
    playPlateCoalesce(el);
    expect(opacity(el)).toBe('0');
    run(4);
    expect(overlays()).toHaveLength(1);
    run(300);
    expect(seen(el)).toBe(true);
  });
});

describe('the dust budget (R-PERF-COALESCE-DUST-01)', () => {
  it('a big batch shares the specks, and every card still gathers dust', () => {
    const cards = Array.from({ length: 10 }, () => card());
    for (const c of cards) playPlateCoalesce(c);
    run(4);
    expect(plateCoalesceSpecksLive()).toBe(MAX_SPECKS);
    expect(overlays()).toHaveLength(10);
    const late = card(); playPlateCoalesce(late); run(4); // the budget is spent: it still forms
    expect(overlays()).toHaveLength(11);
    expect(plateCoalesceSpecksLive()).toBe(MAX_SPECKS);
  });

  it('draws at most DUST_FPS times a second however fast the display runs', () => {
    playPlateCoalesce(card()); run(0);
    for (let i = 0; i < 54; i++) run(1000 / 360); // 150 ms on a 360 Hz panel
    expect(DUST_FPS).toBe(120);
    expect(clears).toBeGreaterThanOrEqual(16);
    expect(clears).toBeLessThanOrEqual(20); // never once per 360 Hz frame
  });
});

describe('what waits for an arrival', () => {
  it('a fight holds its result for the whole of this effect, not the old one\'s length', () => {
    const replay = readFileSync(join(here, 'useCombatReplay.ts'), 'utf8');
    expect(replay).toContain("ledger.note(now, isPickAt(events, i) ? PICK.land / combatSpeedRef.current : plateCoalesceMs())");
  });
});
