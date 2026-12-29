/**
 * SHADER LINKS OFF THE MAIN THREAD (performance pass 2026-12-29, R-PERF-FX-LINK-01).
 *
 * Pixi compiles a program and asks for its link status in the same breath, so the page stands still until the driver is
 * done: 20 to 150 ms a program, and the effects now bring about a hundred programs to boot (33 in v0.2.38). The browser can
 * do that work in parallel (`KHR_parallel_shader_compile`) as long as nobody asks for the answer early. So a warm-up:
 *
 *   1. starts the compile and link, and asks nothing;
 *   2. polls the one status that never blocks (`COMPLETION_STATUS_KHR`);
 *   3. once it is finished, lets Pixi build its own program data around the finished program (`adopt`).
 *
 * An effect that plays before its program is ready is linked by Pixi on the spot, exactly as before, and the spare one is
 * thrown away. Where the extension is missing, or anything here fails, `false` tells the caller to link the old way.
 */
import type { GlProgram, Renderer } from 'pixi.js';

/** The part of Pixi's `GlShaderSystem` used here. Guarded at run time: a Pixi that moved it falls back to a plain link. */
interface ShaderSystem {
  _gl: WebGL2RenderingContext;
  _programDataHash: Record<string, unknown> | null;
  _getProgramData(program: GlProgram): unknown;
}
interface Job { sys: ShaderSystem; gl: WebGL2RenderingContext; done: number; program: GlProgram; key: string; looks: number; live: { p: WebGLProgram; vs: WebGLShader; fs: WebGLShader } | null }

/** Programs compiling at once. Enough to keep the driver's threads busy, few enough that a live effect is not queued behind all of them. */
export const LINKS_IN_FLIGHT = 6;
/** A program from the browser's shader cache is finished by the first look or two, so with only 6 at once the queue would
 *  spend its time waiting between looks (about a second on every launch after the first, measured on an RTX 4080). While
 *  links come back that fast more are sent at once, up to this; the first one that really compiles brings it back to 6. */
export const LINKS_IN_FLIGHT_CACHED = 24;
const POLL_MS = 8;
const QUICK_LOOKS = 2;
const SLOW_LOOKS = 5;

const jobs: Job[] = [];
let width = LINKS_IN_FLIGHT;
let timer: ReturnType<typeof setTimeout> | null = null;
let waiters: Array<() => void> = [];
const extensions = new WeakMap<object, number | null>();

const keyOf = (program: GlProgram): string => (program as unknown as { _key: string })._key;

function completionStatus(gl: WebGL2RenderingContext): number | null {
  let v = extensions.get(gl);
  if (v === undefined) {
    const ext = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    v = ext ? ext.COMPLETION_STATUS_KHR : null;
    extensions.set(gl, v);
  }
  return v;
}

/** Queue this program's link. False: it cannot be done in the background here, link it now. */
export function linkInBackground(renderer: Renderer, program: GlProgram | null | undefined): boolean {
  const sys = (renderer as unknown as { shader?: ShaderSystem }).shader;
  const gl = sys?._gl;
  if (!program || !sys || !gl || !sys._programDataHash || typeof sys._getProgramData !== 'function') return false;
  if ((program as unknown as { transformFeedbackVaryings?: unknown }).transformFeedbackVaryings) return false;
  const key = keyOf(program);
  if (sys._programDataHash[key]) return true; // this context has it already
  const done = completionStatus(gl);
  if (done === null) return false;
  if (!jobs.some((j) => j.gl === gl && j.key === key)) jobs.push({ sys, gl, done, program, key, looks: 0, live: null });
  timer ??= setTimeout(pump, 0);
  return true;
}

/** Resolves once no link is waiting or running. */
export function whenLinksDrained(): Promise<void> {
  return jobs.length === 0 ? Promise.resolve() : new Promise((r) => { waiters.push(r); });
}

function start(job: Job): void {
  const { gl, program } = job;
  const shader = (type: number, src: string): WebGLShader => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const vs = shader(gl.VERTEX_SHADER, program.vertex!);
  const fs = shader(gl.FRAGMENT_SHADER, program.fragment!);
  const p = gl.createProgram()!;
  gl.attachShader(p, vs); gl.attachShader(p, fs);
  gl.linkProgram(p);
  job.live = { p, vs, fs };
}

function discard(job: Job): void {
  const l = job.live;
  if (!l) return;
  job.gl.deleteShader(l.vs); job.gl.deleteShader(l.fs); job.gl.deleteProgram(l.p);
}

/** Pixi builds its program data (attributes, uniforms) with its own code, handed the finished program wherever it would
 *  have made one. Every call it makes here is a plain read of a linked program. */
function adopt(job: Job): void {
  const { sys, gl } = job;
  const live = job.live!;
  const skip = (): void => {};
  const swap: Record<string, unknown> = {
    createShader: (type: number) => (type === gl.VERTEX_SHADER ? live.vs : live.fs),
    createProgram: () => live.p,
    shaderSource: skip, compileShader: skip, attachShader: skip, linkProgram: skip,
  };
  const handed = new Proxy(gl, {
    get(target, name) {
      if (typeof name === 'string' && name in swap) return swap[name];
      const v = Reflect.get(target, name, target) as unknown;
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
  });
  sys._gl = handed;
  try { sys._getProgramData(job.program); } finally { sys._gl = gl; }
}

function pump(): void {
  timer = null;
  let running = 0;
  let quick = false;
  let slow = false;
  for (const job of [...jobs]) {
    let finished = false;
    try {
      const { sys, gl, key } = job;
      if (!sys._programDataHash || gl.isContextLost()) finished = true; // the canvas is gone, and its programs with it
      else if (sys._programDataHash[key]) { discard(job); finished = true; } // an effect played first and linked its own
      else if (job.live) {
        job.looks += 1;
        if (gl.getProgramParameter(job.live.p, job.done)) {
          finished = true;
          if (job.looks <= QUICK_LOOKS) quick = true;
          // A program that failed to link is left for Pixi to link and report when the effect first plays.
          if (gl.getProgramParameter(job.live.p, gl.LINK_STATUS)) adopt(job); else discard(job);
        } else if (job.looks >= SLOW_LOOKS) slow = true;
      } else if (running < width) start(job);
    } catch (e) {
      finished = true; // the first real fire links instead
      if (import.meta.env.DEV) console.warn('[fx] background shader link failed, the first fire will pay for it:', e);
    }
    if (finished) jobs.splice(jobs.indexOf(job), 1);
    else if (job.live) running++;
  }
  if (slow) width = LINKS_IN_FLIGHT;
  else if (quick) width = Math.min(LINKS_IN_FLIGHT_CACHED, width * 2);
  if (jobs.length > 0) { timer ??= setTimeout(pump, POLL_MS); return; }
  width = LINKS_IN_FLIGHT;
  const w = waiters;
  waiters = [];
  for (const fn of w) fn();
}
