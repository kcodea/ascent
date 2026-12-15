// @vitest-environment jsdom
/**
 * R-PHONE-ZOOM-SETTLE-01 (owner 2026-12-14, an iPhone 17 in Chrome: "the screen constantly subtly warbling, like
 * slightly in and out, and its horribly laggy and choppy").
 *
 * Root cause, traced on the phone: the page scale is applied through the meta viewport, the browser answers with a
 * visualViewport `resize` whose size is rounded to whole layout px, and fitting that answer gave a layout one px off,
 * so a new meta viewport, so another answer. It bounced between `width=2234` and `width=2233` four times a second for
 * the whole run (1,247 resizes, 6,299 Pixi canvas rebuilds, fights at 10 fps against 58 with the zoom off).
 *
 * THE INVARIANT: the browser's rounded answer to the fit just applied changes nothing: no meta viewport write and no
 * stage listener call. A real change still fits.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('./phoneDiag', () => ({ PHONE_GPU: true, PHONE_DIAG: {}, setPixiPageScale: () => {} }));
vi.mock('./deviceClass', () => ({ isPhone: () => true }));

// The iPhone 17 in landscape, as traced: 743.95 x 340 screen px visible.
const SCREEN = { w: 743.95, h: 340 };
const vv = { width: SCREEN.w, height: SCREEN.h, scale: 1, offsetLeft: 0, offsetTop: 0, addEventListener: () => {} };
const meta = (): string => document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '';
const metaOf = (): { lw: number; k: number } => ({ lw: Number(/width=(\d+)/.exec(meta())?.[1]), k: Number(/initial-scale=([\d.]+)/.exec(meta())?.[1]) });
/** What the browser reports after a meta viewport `width=lw, initial-scale=k`: whole layout px, `drift` px off. */
const answer = (lw: number, k: number, drift: number): void => {
  vv.width = lw + drift; vv.height = Math.round(SCREEN.h / k) + drift; vv.scale = SCREEN.w / (lw + drift);
};

describe('the phone zoom settles (R-PHONE-ZOOM-SETTLE-01)', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: Math.round(SCREEN.w) });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: Math.round(SCREEN.h) });
  });

  it('the pure rule: the same screen within a rounding error, and the same switches', async () => {
    const { samePageFit, PAGE_FIT_SLACK_PX } = await import('./stage');
    const z = { top: 0, right: 0, bottom: 0, left: 0 };
    const a = { w: 743.95, h: 340.0, side: false, phoneLayout: false, phoneZoom: true, menus: false, zoom: 1.35, insets: z };
    expect(PAGE_FIT_SLACK_PX).toBeLessThan(4); // far under any real change (a browser bar is tens of px)
    expect(samePageFit(null, a)).toBe(false);
    expect(samePageFit(a, { ...a, w: 743.6, h: 339.83 })).toBe(true);
    expect(samePageFit(a, { ...a, h: 300 })).toBe(false);          // a browser bar
    expect(samePageFit(a, { ...a, phoneZoom: false })).toBe(false); // left the run
    expect(samePageFit(a, { ...a, side: true })).toBe(false);       // turned
    expect(samePageFit(a, { ...a, insets: { ...z, left: 59 } })).toBe(false); // the island moved sides
  });

  it("the browser's rounded answer, in either direction, writes nothing and tells no listener", async () => {
    const st = await import('./stage');
    st.setStageInRun(true);
    const first = st.applyStage();
    const applied = meta();
    const { lw, k } = metaOf();
    expect(document.documentElement.hasAttribute('data-phone-zoom')).toBe(true);
    const heard = vi.fn();
    const off = st.onStageChange(heard);
    // The traced bounce: the page asked for `lw`, the browser reports one px under, then one px over, and so on.
    for (let i = 0; i < 40; i++) {
      answer(lw, k, i % 2 === 0 ? -1 : 1);
      expect(st.applyStage()).toBe(first);
      expect(meta()).toBe(applied);
    }
    expect(heard).not.toHaveBeenCalled();
    off();
  });

  it('a real change still fits: a browser bar, then leaving the run', async () => {
    const st = await import('./stage');
    const before = meta();
    const heard = vi.fn();
    const off = st.onStageChange(heard);
    const { lw, k } = metaOf();
    vv.width = lw; vv.height = Math.round((SCREEN.h - 44) / k); vv.scale = k; // a 44 px bar took the bottom
    st.applyStage();
    expect(meta()).not.toBe(before);
    expect(heard).toHaveBeenCalledTimes(1);
    const inRun = meta();
    st.setStageInRun(false); // the zoom goes off on the menus: same screen, a different fit
    st.applyStage(); // (the installed stage re-fits by itself; this test never installs it)
    expect(document.documentElement.hasAttribute('data-phone-zoom')).toBe(false);
    expect(meta()).not.toBe(inRun);
    off();
  });
});
