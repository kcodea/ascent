import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GlProgram, Renderer } from 'pixi.js';
import { LINKS_IN_FLIGHT, LINKS_IN_FLIGHT_CACHED, linkInBackground, whenLinksDrained } from './backgroundLink';

/** R-PERF-FX-LINK-01: a warm-up never asks for a link's answer before the driver has it, and falls back to a plain link. */
const DONE = 0x91b1;
const LINK = 0x8b82;
function fake(over: { ext?: boolean; ok?: boolean } = {}) {
  const log: string[] = [];
  const ready = new Set<object>();
  let made = 0;
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, LINK_STATUS: LINK,
    getExtension: () => (over.ext === false ? null : { COMPLETION_STATUS_KHR: DONE }),
    isContextLost: () => false,
    createShader: (t: number) => ({ t }), shaderSource: () => {}, compileShader: () => { log.push('compile'); },
    createProgram: () => ({ n: ++made }), attachShader: () => {}, linkProgram: () => { log.push('link'); },
    deleteShader: () => {}, deleteProgram: () => { log.push('delete'); },
    getProgramParameter: (p: object, what: number) => {
      if (what === DONE) return ready.has(p);
      if (!ready.has(p)) log.push('BLOCKED');
      return over.ok !== false;
    },
  };
  // Pixi's own order: make everything, link, ask, read (`generateProgram`).
  const shader = {
    _gl: gl, _programDataHash: {} as Record<string, unknown>,
    _getProgramData(p: { _key: string }) {
      const g = this._gl;
      const vs = g.createShader(1); g.compileShader(); const prog = g.createProgram() as { n: number }; g.attachShader(); g.linkProgram(); void vs;
      g.getProgramParameter(prog, LINK);
      return (this._programDataHash[p._key] ??= { program: prog });
    },
  };
  const programs: { n: number }[] = [];
  const create = gl.createProgram;
  gl.createProgram = () => { const p = create(); programs.push(p); return p; };
  return { log, ready, programs, gl, shader, renderer: { shader } as unknown as Renderer };
}
const program = (key: string): GlProgram => ({ _key: key, vertex: 'v', fragment: 'f' } as unknown as GlProgram);

describe('background shader links', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('hands Pixi the finished program, without a second compile or a blocking question', async () => {
    const f = fake();
    expect(linkInBackground(f.renderer, program('a'))).toBe(true);
    let drained = false;
    void whenLinksDrained().then(() => { drained = true; });
    await vi.advanceTimersByTimeAsync(100);
    expect(f.shader._programDataHash.a).toBeUndefined(); // still compiling: nobody asked
    expect(drained).toBe(false);
    f.ready.add(f.programs[0]!);
    await vi.advanceTimersByTimeAsync(20);
    expect(f.shader._programDataHash.a).toEqual({ program: f.programs[0] });
    expect(f.log).toEqual(['compile', 'compile', 'link']);
    expect(f.shader._gl).toBe(f.gl); // Pixi has its real context back
    expect(drained).toBe(true);
  });

  it('starts a few at a time, one job per program', async () => {
    const f = fake();
    for (let i = 0; i < LINKS_IN_FLIGHT + 4; i++) { linkInBackground(f.renderer, program(`p${i}`)); linkInBackground(f.renderer, program(`p${i}`)); }
    await vi.advanceTimersByTimeAsync(50);
    expect(f.programs).toHaveLength(LINKS_IN_FLIGHT);
    for (let i = 0; i < 4; i++) { for (const p of f.programs) f.ready.add(p); await vi.advanceTimersByTimeAsync(20); }
    expect(f.programs).toHaveLength(LINKS_IN_FLIGHT + 4);
    expect(f.log).not.toContain('BLOCKED');
  });

  it('sends more at once while links come from the cache, and a few again once one really compiles', async () => {
    const f = fake();
    let cached = true;
    let last = 0;
    const seen: number[] = []; // how many were started per look
    const orig = f.gl.getProgramParameter;
    f.gl.getProgramParameter = (p: object, what: number) => { if (cached) f.ready.add(p); return orig(p, what); };
    for (let i = 0; i < 150; i++) linkInBackground(f.renderer, program(`c${i}`));
    for (let i = 0; i < 9; i++) { await vi.advanceTimersByTimeAsync(i ? 8 : 1); seen.push(f.programs.length - last); last = f.programs.length; }
    expect(seen[0]).toBe(LINKS_IN_FLIGHT);
    expect(Math.max(...seen)).toBe(LINKS_IN_FLIGHT_CACHED);
    expect(f.programs).toHaveLength(150); // nine looks, not the 25 that 6 at a time would need
    await vi.advanceTimersByTimeAsync(20);
    // Fresh programs that take a while: never more than a few at once.
    cached = false;
    for (let i = 0; i < 40; i++) linkInBackground(f.renderer, program(`n${i}`));
    await vi.advanceTimersByTimeAsync(200);
    expect(f.programs).toHaveLength(150 + LINKS_IN_FLIGHT);
    for (const p of f.programs) f.ready.add(p);
    await vi.advanceTimersByTimeAsync(9);
    expect(f.programs.length).toBeLessThanOrEqual(150 + LINKS_IN_FLIGHT * 2);
    cached = true;
    await vi.advanceTimersByTimeAsync(200);
    expect(f.programs).toHaveLength(190);
    expect(f.log).not.toContain('BLOCKED');
  });

  it('an effect that played first keeps its own program, and the spare is dropped', async () => {
    const f = fake();
    linkInBackground(f.renderer, program('a'));
    await vi.advanceTimersByTimeAsync(1);
    f.shader._programDataHash.a = { program: 'its own' };
    await vi.advanceTimersByTimeAsync(20);
    expect(f.shader._programDataHash.a).toEqual({ program: 'its own' });
    expect(f.log).toContain('delete');
  });

  it('a program that will not link is dropped and left for the first play', async () => {
    const f = fake({ ok: false });
    linkInBackground(f.renderer, program('a'));
    await vi.advanceTimersByTimeAsync(1);
    f.ready.add(f.programs[0]!);
    await vi.advanceTimersByTimeAsync(20);
    expect(f.shader._programDataHash.a).toBeUndefined();
    await expect(whenLinksDrained()).resolves.toBeUndefined();
  });

  it('without the browser extension the caller links as before', () => {
    expect(linkInBackground(fake({ ext: false }).renderer, program('a'))).toBe(false);
    expect(linkInBackground({} as Renderer, program('a'))).toBe(false);
  });
});
