import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import manifest from './manifest.json';
import { auraIsLive } from './kwfx';
import { FLURRY } from '../flurryConfig';
import { RISE_RAMPS } from '../riseReturn/riseDraw';
import { EXECUTE_RAMPS } from '../executeFx/executeDraw';
import { REBIRTH_FUEL } from '../rebirthReturn/rebirthDraw';

/**
 * THE BAKED KEYWORD AURAS (R-PERF-KEYWORD-AURA-01). Players see a capture of the authored Rise / Flurry / Execute /
 * Rebirth auras (`/kwfx/*.avif`, made by `scripts/kwfx/capture.mjs`). These tests keep the capture honest:
 *  - it was made from the aura sources as they are NOW (the signature), so a retune cannot ship a stale picture;
 *  - every picture the stylesheet asks for exists, with the size the manifest recorded;
 *  - the cost stays where it was put: the baked rules carry no animation and no blend mode.
 */
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../..');
const pub = join(root, 'apps/web/public/kwfx');
const css = readFileSync(join(here, '../styles.css'), 'utf8');
const auras = (manifest as unknown as { auras: Record<string, { w: number; h: number; bytes: number; stillBytes: number; frames: number; maxSpeedChangePct: number }>; signature: string }).auras;
const IDS = ['rise', 'rise-blue', 'rise-red', 'flurry', 'execute', 'rebirth', 'rebirth-shield'];

describe('baked keyword auras', () => {
  it('the capture matches the authored aura sources (re-run scripts/kwfx/capture.mjs after a retune)', async () => {
    const sigPath = join(root, 'scripts/kwfx/signature.mjs');
    const { auraSignature } = (await import(/* @vite-ignore */ `file://${sigPath.replace(/\\/g, '/')}`)) as { auraSignature: () => string };
    expect((manifest as unknown as { signature: string }).signature, 'packages/ui/src/kwfx/manifest.json is stale: the aura sources changed since the capture').toBe(auraSignature());
  });

  it('has every picture on disk, as the manifest recorded it', () => {
    expect(Object.keys(auras).sort()).toEqual([...IDS].sort());
    for (const id of IDS) {
      const a = auras[id]!;
      expect(existsSync(join(pub, `${id}.avif`)), `${id}.avif`).toBe(true);
      expect(statSync(join(pub, `${id}.avif`)).size, `${id}.avif bytes`).toBe(a.bytes);
      expect(statSync(join(pub, `${id}-still.webp`)).size, `${id}-still.webp bytes`).toBe(a.stillBytes);
      expect(a.w).toBeGreaterThan(0.5); expect(a.h).toBeGreaterThan(0.5); expect(a.frames).toBeGreaterThan(30);
      // A loop closes by rounding each animation to whole cycles: no period moves by more than a few percent.
      expect(a.maxSpeedChangePct, `${id}: a period changed by ${a.maxSpeedChangePct}%`).toBeLessThanOrEqual(8);
    }
  });

  it('keeps the whole shipped set small (the animated pictures are fetched by every desktop player)', () => {
    const total = IDS.reduce((n, id) => n + auras[id]!.bytes + auras[id]!.stillBytes, 0);
    expect(total, `kwfx assets are ${(total / 1024).toFixed(0)} KB`).toBeLessThan(3 * 1024 * 1024);
  });

  it('the stylesheet names every picture and its still, by class', () => {
    for (const id of IDS) {
      expect(css.includes(`url('/kwfx/${id}.avif')`), `${id}.avif in styles.css`).toBe(true);
      expect(css.includes(`url('/kwfx/${id}-still.webp')`), `${id}-still.webp in styles.css`).toBe(true);
    }
  });

  it('every aura has a rule that shows its still where the moving picture does not draw (R-FX-AURA-SEEN-01)', () => {
    const rules = css.split('\n').filter((l) => l.startsWith('html[data-aura-still~='));
    for (const id of IDS) expect(rules.some((r) => r.includes(`~='${id.split('-')[0]}']`) && r.includes(`url('/kwfx/${id}-still.webp')`)), id).toBe(true);
    expect(rules).toHaveLength(IDS.length);
    for (const id of IDS) expect(css, id).toContain(`var(--kwfx-${id}, url('/kwfx/${id}.avif'))`); // a picture fetched again can be shown
  });

  it('a baked aura is one static layer: no animation, no blend mode, no filter or mask in its rules', () => {
    const rules = css.split('}').filter((r) => /\.kwfx\b/.test(r.split('{')[0] ?? ''));
    expect(rules.length).toBeGreaterThan(10);
    for (const r of rules) {
      // One exception, and never a loop: a Rise just given fades in once (R-FX-RISE-SOULS-01), while its card is `riseborn`.
      if (r.includes('.riseborn .kwfx-rise')) { expect(r.split('{').slice(1).join('{')).toMatch(/^ animation: (none|riseborn calc\(1s \/ var\(--combat-speed, 1\)\) linear backwards); $|^\s*\.card\.compact\.riseborn/); continue; }
      // The other: the fade that keeps Rebirth's glow off a card's name, on cards with their text showing (R-REBIRTH-FX-01).
      if (r.includes('.card.compact.showtext :is(.rebirthlive, .kwfx-rebirth)')) { expect(r).not.toMatch(/animation|mix-blend-mode|filter/); continue; }
      const body = r.split('{').slice(1).join('{');
      expect(/animation|mix-blend-mode|filter|mask/.test(body), `a .kwfx rule animates or blends: ${r.trim().slice(0, 90)}`).toBe(false);
    }
  });

  it('Rise is drawn, not photographed: its loop closes exactly, and its death and return wear the same colours', async () => {
    const { RISE_RAMPS: STANDING, LOOP, risePainter } = (await import(/* @vite-ignore */ `file://${join(root, 'scripts/kwfx/riseLook.mjs').replace(/\\/g, '/')}`)) as { RISE_RAMPS: Record<string, string[]>; LOOP: number; risePainter: (ramp: string[], w: number, h: number, px: number, card: Float32Array) => (t: number) => Uint8Array };
    expect([STANDING.rise, STANDING['rise-blue'], STANDING['rise-red']]).toEqual([RISE_RAMPS.green, RISE_RAMPS.blue, RISE_RAMPS.red]);
    for (const id of ['rise', 'rise-blue', 'rise-red']) expect([auras[id]!.maxSpeedChangePct, auras[id]!.frames]).toEqual([0, (LOOP / 1000) * 60]);
    // Half a lap on, each soul stands where the other was: the painter gives the same picture, so the loop has no seam.
    const paint = risePainter(STANDING.rise!, 68, 80, 0.225, new Float32Array(68 * 80));
    expect(Buffer.compare(paint(LOOP), paint(0))).toBe(0);
    expect(Buffer.compare(paint(LOOP / 2), paint(0))).not.toBe(0);
  });

  it('Execute is drawn too: its loop closes exactly, and getting it and the kill wear the same reds', async () => {
    const look = (await import(/* @vite-ignore */ `file://${join(root, 'scripts/kwfx/executeLook.mjs').replace(/\\/g, '/')}`)) as { EXECUTE_RAMP: string[]; EXECUTE_LINE: string[]; executePainter: (ramp: string[], w: number, h: number, px: number, card: Float32Array) => (t: number) => Uint8Array };
    expect([look.EXECUTE_RAMP, look.EXECUTE_LINE]).toEqual([EXECUTE_RAMPS.aura, EXECUTE_RAMPS.line]);
    expect([auras.execute!.maxSpeedChangePct, auras.execute!.frames, auras.execute!.w, auras.execute!.h]).toEqual([0, 360, auras.rise!.w, auras.rise!.h]);
    const paint = look.executePainter(look.EXECUTE_RAMP, 68, 80, 0.225, new Float32Array(68 * 80));
    expect(Buffer.compare(paint(6000), paint(0))).toBe(0);
    expect(Buffer.compare(paint(3000), paint(0))).not.toBe(0);
  });

  it('Rebirth is drawn too, for the oval and the shield: its loop closes exactly, it wears the white of its death and return, and no edge cuts it', async () => {
    const look = (await import(/* @vite-ignore */ `file://${join(root, 'scripts/kwfx/rebirthLook.mjs').replace(/\\/g, '/')}`)) as { REBIRTH_RAMP: string[]; LOOP: number; rebirthPainter: (ramp: string[], w: number, h: number, px: number, card: Float32Array, shield?: boolean) => (t: number) => Uint8Array };
    expect(look.REBIRTH_RAMP).toEqual(REBIRTH_FUEL.ramp);
    const W = 72, H = 84;
    for (const shield of [false, true]) {
      const a = auras[shield ? 'rebirth-shield' : 'rebirth']!;
      expect([a.maxSpeedChangePct, a.frames]).toEqual([0, (look.LOOP / 1000) * 60]);
      const paint = look.rebirthPainter(look.REBIRTH_RAMP, W, H, 0.225, new Float32Array(W * H), shield), first = paint(0);
      expect(Buffer.compare(paint(look.LOOP), first)).toBe(0);
      expect(Buffer.compare(paint(look.LOOP / 2), first)).not.toBe(0);
      // R-REBIRTH-VEIL-EDGE-01: next to nothing is left where the picture ends (of 255).
      let edge = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!x || !y || x === W - 1 || y === H - 1) edge = Math.max(edge, first[(y * W + x) * 4 + 3]!);
      expect(edge, shield ? 'shield' : 'oval').toBeLessThanOrEqual(6);
    }
  });

  it('plays at 60 pictures a second, never above 90 (Chromium holds a frame of 10 ms or less for 100 ms)', () => {
    for (const id of IDS) {
      const a = auras[id]! as unknown as { fps: number };
      expect(a.fps, `${id} fps`).toBeGreaterThanOrEqual(60);
      expect(a.fps, `${id} fps`).toBeLessThanOrEqual(90);
    }
  });

  it('the live Flurry rings carry no blend mode, and are white (which is why none is needed)', () => {
    // `.flurry` is a stacking context, so a ring only ever blends with the other rings; screen of white over white is
    // plain alpha compositing. A coloured ring would make the removed `mix-blend-mode: screen` a visible change.
    expect(FLURRY.rings.every((r) => r.col.toLowerCase() === '#ffffff')).toBe(true);
    const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');
    const ring = css.split('}').find((r) => /^\s*\.card\.compact\.flurrycard \.fl-ring\s*\{/.test(strip(r)));
    expect(ring, 'the .fl-ring rule').toBeTruthy();
    expect(/mix-blend-mode\s*:/.test(strip(ring!))).toBe(false);
    // A steady aura (pulse 0) runs no breathe animation and holds no layer for one.
    expect(css).toContain('.card.compact.flurrycard .fl-breathe.steady { animation: none; will-change: auto; }');
  });

  it('renders the live aura until the pictures are in, on a device that opts out, and while retuning', () => {
    expect(auraIsLive(true, true, false)).toBe(false); // the baked picture
    expect(auraIsLive(true, false, false)).toBe(true); // not loaded (or no animated AVIF): never blank
    expect(auraIsLive(false, true, false)).toBe(true); // a phone, or the `ascent.kwfx = live` switch
    expect(auraIsLive(true, true, true)).toBe(true); // a tuner moved a value: the picture would be stale
  });
});
