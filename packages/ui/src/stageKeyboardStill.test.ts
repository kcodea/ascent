// @vitest-environment jsdom
/**
 * R-TOUCH-KEYBOARD-STILL-01 and R-PHONE-DIM-EDGE-01 (owner 2026-12-18: "text boxes when typing things are very buggy, they
 * are causing the screen to bounce around and adjust constantly"; "theres a very thin line at the bottom of the screen that
 * is missing this effect").
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('./phoneDiag', () => ({ PHONE_GPU: true, PHONE_DIAG: {}, setPixiPageScale: () => {} }));
vi.mock('./deviceClass', () => ({ isPhone: () => true }));

const vv = { width: 874, height: 402, scale: 1, offsetLeft: 0, offsetTop: 0, addEventListener: () => {} };
const meta = (): string => document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '';
const z = { top: 0, right: 0, bottom: 0, left: 0 };

describe('the keyboard never moves the game (R-TOUCH-KEYBOARD-STILL-01)', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 874 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 402 });
  });

  it('the pure rule: only a same-width, shorter window while a keyboard may be up keeps the old size', async () => {
    const { steadyScreen } = await import('./stage');
    const calm = { w: 874, h: 402, insets: { ...z, bottom: 20 } }, squeezed = { w: 874, h: 150, insets: z };
    expect(steadyScreen(squeezed, calm, true)).toBe(calm);
    expect(steadyScreen(squeezed, calm, false)).toBe(squeezed);
    expect(steadyScreen({ w: 402, h: 874, insets: z }, calm, true)).toMatchObject({ w: 402 }); // a rotation
    expect(steadyScreen(squeezed, null, true)).toBe(squeezed);
  });

  it('opening, sliding and closing the keyboard writes no new page scale', async () => {
    const st = await import('./stage');
    document.body.appendChild(document.createElement('div')).id = 'stage';
    st.applyStage();
    const applied = meta(), k = vv.scale;
    const lw = Number(/width=(\d+)/.exec(applied)?.[1]), scale = Number(/initial-scale=([\d.]+)/.exec(applied)?.[1]);
    expect(k).toBe(1); expect(lw).toBeGreaterThan(874);
    const input = document.body.appendChild(document.createElement('input'));
    const at = (h: number): void => { vv.width = lw; vv.height = h / scale; vv.scale = scale; st.applyStage(); };
    at(402); input.focus();
    for (const h of [380, 300, 220, 160]) { at(h); expect(meta()).toBe(applied); }
    input.blur(); // gone from the field, still sliding away
    for (const h of [200, 300, 402]) { at(h); expect(meta()).toBe(applied); }
  });

  it("the stage runs past the bottom of the screen and is every overlay's box, so a dim leaves no bright line", async () => {
    const st = await import('./stage');
    const fit = st.applyStage();
    expect(parseFloat(document.getElementById('stage')!.style.height)).toBeGreaterThanOrEqual(fit.lh + 1);
    const css = readFileSync(join(__dirname, 'styles.css'), 'utf8');
    expect(css).toContain(':root[data-page-scale] #stage { contain: layout; }');
    expect(css).toContain(':root[data-page-scale] #stage > #root { height: var(--lvh); }');
  });
});
