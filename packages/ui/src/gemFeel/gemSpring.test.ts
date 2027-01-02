/** R-GEM-TACTILE-01: how a board gem moves, in the numbers Michael locked on the feel lab page (2027-01-02). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GEM_FEEL, type GemCue, type GemLook, GemSpring } from './gemSpring';

const make = (look: GemLook = 'shop'): { s: GemSpring; cues: GemCue[]; run: (ms: number, step?: number) => void } => {
  const cues: GemCue[] = [], s = new GemSpring((c) => cues.push(c), () => 0.5);
  s.setLook(look); s.rest();
  return { s, cues, run: (ms, step = 1000 / 60) => { for (let t = 0; t < ms; t += step) s.advance(step / 1000); } };
};

describe('R-GEM-TACTILE-01: the gem is a solid in a socket', () => {
  it('moves by the locked numbers', () => {
    expect(GEM_FEEL).toEqual({ lift: 0.1, riseMs: 170, springy: 0.4, depth: 0.12, sinkMs: 50, resistMs: 5, jolt: 0.05, dust: 0.15, staySunk: 0.08, gapLight: 0.5, lean: 0.55 });
  });
  it('slides out under the pointer and back in when it leaves, then comes to rest', () => {
    const { s, run, cues } = make();
    s.setHover(true); run(1500);
    expect(s.z).toBeCloseTo(GEM_FEEL.lift, 3);
    expect(cues).toEqual(['hover']);
    expect(s.advance(0.016), 'at rest: the frame loop can stop').toBe(false);
    s.setHover(false); run(1500);
    expect(s.z).toBeCloseTo(0, 3);
  });
  it('a press reaches the floor in about 55 ms and stays there until it is let go', () => {
    const { s, run, cues } = make();
    s.setHover(true); run(1500); s.press(); run(64, 4);
    expect(cues).toEqual(['hover', 'hit']);
    run(800);
    expect(s.z).toBeCloseTo(-GEM_FEEL.depth, 3);
    s.release(); run(1500);
    expect(cues).toEqual(['hover', 'hit', 'up']);
    expect(s.z).toBeCloseTo(GEM_FEEL.lift, 3);
  });
  it('a tap shorter than the stroke still knocks once, at any frame rate', () => {
    for (const hz of [30, 60, 240]) {
      const { s, run, cues } = make();
      s.press(); s.release(); run(900, 1000 / hz);
      expect(cues, `${hz} Hz`).toEqual(['hit', 'up']);
      expect(s.z).toBeCloseTo(0, 3);
    }
  });
  it('only a dark gem sits sunk; every lit one is level and rises the full way', () => {
    for (const look of ['shop', 'fast', 'back', 'ready'] as const) {
      const { s, run } = make(look);
      expect(s.z, look).toBe(0);
      s.setHover(true); run(1500);
      expect(s.z, look).toBeCloseTo(GEM_FEEL.lift, 3);
    }
    for (const look of ['off', 'wait'] as const) expect(make(look).s.z, look).toBeCloseTo(-GEM_FEEL.staySunk, 6);
  });
  it('it pops back up as a fight can be fast forwarded, or left', () => {
    const { s, run } = make('wait');
    s.setLook('back');
    let top = 0;
    for (let i = 0; i < 60; i++) { run(16); top = Math.max(top, s.z); }
    expect(top).toBeGreaterThan(0);
    run(1500);
    expect(s.z).toBeCloseTo(0, 3);
  });
  it('with reduced motion the gem keeps its place and only its light changes', () => {
    const { s, run } = make();
    s.still = true; s.setHover(true); s.press();
    for (let i = 0; i < 20; i++) { run(16); expect(s.z).toBe(0); expect(s.dust).toHaveLength(0); }
    expect(s.glow).toBeGreaterThan(0.9);
  });
  it('a press the game will refuse does not push the gem in (R-SHOP-REFUSED-FX-01), nor does a viewer\'s', () => {
    const src = (f: string): string => readFileSync(join(__dirname, f), 'utf8');
    expect(src('wirePiece.ts')).toMatch(/const down = [^\n]*viewerPress\(btn\) \|\| refused\(\)\) return;/);
    expect(src('useGemFeel.ts')).toContain('refused: () => refusedRef.current()');
    expect(src('../FreezeButton.tsx')).toContain('refused: shopWaits }');
    expect(src('../EndTurnButton.tsx')).toContain("refused: () => !pressedRef.current && shopWaits('endTurn') }");
  });
  it('reads layout only as a movement starts, never per frame', () => {
    const src = readFileSync(join(__dirname, 'wirePiece.ts'), 'utf8');
    const frame = src.slice(src.indexOf('const frame ='), src.indexOf('const wake ='));
    expect(frame).toContain('spring.advance(dt)');
    expect(frame).not.toMatch(/measure|getBoundingClientRect|offsetWidth/);
    for (const f of ['useGemFeel.ts', 'useGlass.ts']) { // and what each piece draws in a frame does not either
      const piece = readFileSync(join(__dirname, f), 'utf8'), draw = piece.slice(piece.indexOf('const draw ='), piece.indexOf('const piece ='));
      expect(draw, f).toContain('spring.z');
      expect(draw, f).not.toMatch(/measure|getBoundingClientRect|offsetWidth/);
    }
  });
});
