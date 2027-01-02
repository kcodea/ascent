/** R-GLASS-TACTILE-01: how Refresh and a hero power move, in the numbers Michael locked on the feel lab page (2027-01-02). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GemCue } from './gemSpring';
import { GLASS_FEEL, GLASS_PITCH, type GlassKind, GlassSpring } from './glassSpring';

const make = (kind: GlassKind): { s: GlassSpring; cues: GemCue[]; run: (ms: number, step?: number) => void } => {
  const cues: GemCue[] = [], s = new GlassSpring(kind, (c) => cues.push(c), () => 0.5);
  s.rest();
  return { s, cues, run: (ms, step = 1000 / 60) => { for (let t = 0; t < ms; t += step) s.advance(step / 1000); } };
};

describe('R-GLASS-TACTILE-01: Refresh and the hero powers are glass pieces in a socket', () => {
  it('each moves by its own locked numbers', () => {
    expect(GLASS_FEEL.refresh).toEqual({ lift: 0.06, riseMs: 140, springy: 0.8, depth: 0.07, sinkMs: 50, resistMs: 5, jolt: 0.05, dust: 0, staySunk: 0.08, gapLight: 0.5, lean: 0.55, shine: 1.05, follow: 1, deep: 0.35, glow: 1.05, turnBy: 360 });
    expect(GLASS_FEEL.hero).toEqual({ lift: 0.07, riseMs: 170, springy: 0.4, depth: 0.04, sinkMs: 50, resistMs: 5, jolt: 0.04, dust: 0.05, staySunk: 0, gapLight: 0, lean: 0.7, shine: 0.45, follow: 0.2, deep: 0.35, glow: 0.9, turnBy: 0 });
    expect(GLASS_PITCH).toEqual({ refresh: 1.1, hero: 0.7 });
  });
  it.each(['refresh', 'hero'] as const)('%s slides out, sinks in on a press, and comes to rest', (kind) => {
    const { s, run, cues } = make(kind), F = GLASS_FEEL[kind];
    s.setHover(true); run(2500);
    expect(s.z).toBeCloseTo(F.lift, 3);
    s.press(); run(90, 4);
    expect(cues).toEqual(['hover', 'hit']);
    run(600);
    expect(s.z, 'held down').toBeCloseTo(-F.depth, 3);
    s.release(); s.setHover(false); run(2500);
    expect(s.z).toBeCloseTo(0, 3);
    expect(s.advance(0.016), 'at rest: the frame loop can stop').toBe(false);
    expect(s.dust).toHaveLength(0);
  });
  it('a power being aimed stays pushed in until the aim is over, whatever the pointer does', () => {
    const { s, run, cues } = make('hero');
    s.press(); s.latch(true); s.release(); s.setHover(false); run(1500);
    expect(s.z).toBeCloseTo(-GLASS_FEEL.hero.depth, 3);
    s.press(); run(200);
    expect(cues.filter((c) => c === 'hit'), 'one press, one knock').toHaveLength(1);
    s.latch(false); run(2500);
    expect(s.z).toBeCloseTo(0, 3);
  });
  it('the Refresh arrows make one full turn a press and stop where they began', () => {
    const { s, run } = make('refresh');
    s.turnArrows(); run(100);
    expect(s.spin).toBeGreaterThan(20);
    run(2500);
    expect(s.spin).toBe(0);
    expect(s.advance(0.016)).toBe(false);
  });
  it('a piece with no light of its own yet (the Refresh cooldown) stays dark under the pointer', () => {
    const { s, run } = make('refresh');
    s.quiet = true; s.setHover(true); run(1500);
    expect(s.glow).toBe(0);
    s.quiet = false; run(1500);
    expect(s.glow).toBe(1);
  });
  it('the art turns down and back up, and only ever eases', () => {
    const { s, run } = make('hero');
    s.dullTo = 0.62; s.advance(0.016);
    expect(s.dull).toBeGreaterThan(0); expect(s.dull).toBeLessThan(0.3);
    run(1500); expect(s.dull).toBe(0.62);
  });
  it('reduced motion: it only changes its light', () => {
    const { s, run } = make('refresh');
    s.still = true; s.setHover(true); run(1000); s.press(); run(60); s.turnArrows(); run(60);
    expect(s.z).toBeCloseTo(0, 6); expect(s.spin).toBe(0);
  });
});

describe('the buttons wear it', () => {
  const read = (f: string): string => readFileSync(join(__dirname, '..', f), 'utf8');
  const css = read('styles.css');
  it('the plain art steps aside only once the glass is drawn, and stays in the page for the effects that read it', () => {
    expect(css).toContain('.rfbwrap[data-glass] .rfb-art { visibility: hidden; }');
    expect(css).toContain('.heropowerbtn[data-glass] .hpb-art { visibility: hidden; }');
    expect(read('RefreshButton.tsx')).toContain('className="rfb-art"');
  });
  it('a refused Refresh does not push it in, and a passive power has no glass', () => {
    expect(read('RefreshButton.tsx')).toContain('refused: () => shopWaits() || !refreshReady(');
    expect(read('StatusBar.tsx')).toMatch(/\{powerArt && !isPassive && \(\s*<GlassPower/);
    expect(read('StatusBar.tsx')).toMatch(/\{art2 && !passive2 && \(\s*<GlassPower/);
  });
  it('in a fight neither power rises, and a press on it does nothing', () => {
    const bar = read('StatusBar.tsx');
    expect(bar).toContain("enabled={(canHero || heroArmed) && run.phase === 'recruit'}");
    expect(bar).toContain("enabled={(ready2 || armed2) && run.phase === 'recruit'}");
    expect(bar).toContain("if (isPassive || !canHero || heroArmed || run.phase !== 'recruit') return;");
    expect(bar).toContain("if (passive2 || !ready2 || armed2 || run.phase !== 'recruit') return;");
  });
  it('the turning light is painted once and only turns', () => {
    expect(css).toMatch(/\.hpb-arc \{[^}]*will-change: transform; animation: hpbcallspin/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.hpb-arc \{ animation: none; \} \}/);
  });
});
