/**
 * THE LAG LOG (R-LAG-LOG-01, owner 2026-12-12: a desktop player said the game "has been lagging and crashing a lot"
 * and asked how to send diagnostics. The crash side existed; nothing on desktop recorded lag).
 *
 * Every session, on every client that supports it, remembers its SLOW FRAMES so a bug report (Ctrl+B) can carry them:
 * how many frames took 50 ms or longer, how bad, when, what the game was doing (the step name the crash trail already
 * keeps) and which script took the longest.
 *
 * COST: NOTHING PER FRAME. There is no rAF loop and no timer. The browser already times every frame; a
 * `long-animation-frame` PerformanceObserver is told only about a frame of 50 ms or more, which is the moment the game
 * has already dropped frames. A smooth session never runs a line of this after install. Each slow frame costs a few
 * number updates and one small ring write. Where the browser has no such entry type (Safari, so every iPhone, which has
 * the phone perf log instead) nothing is installed and the snapshot says `supported: false`.
 *
 * WHAT IT CANNOT SEE: a steady low frame rate made of frames UNDER 50 ms (a constant 30 fps is 33 ms frames). The perf
 * HUD (`?perf=1`) measures that; this log is for hitches and stalls.
 *
 * Memory only: nothing is stored and nothing is sent on its own. `lagSnapshot()` is read when a bug report is built.
 */
import { lastStepName } from './crashLog';
import { redact } from './errorReport';
import { loafScriptLabel, type LoafEntry, type LoafScript } from './perfMonitor';

/** The newest slow frames kept, oldest first. */
export const LAG_RING = 24;
/** Steps (what the game was doing) the per-step totals keep; later new steps go under `other`. */
export const LAG_STEPS_MAX = 16;

/** One slow frame: `t` ms since the page loaded, `ms` its length, `step` what the game was doing, `top` its longest script. */
export interface LagFrame { t: number; ms: number; step: string; top?: string }

export interface LagSnapshot {
  /** False where the browser cannot report long frames: every other number is then zero and means nothing. */
  supported: boolean;
  /** How long the page has been open, ms. */
  openMs: number;
  /** Frames of 50 ms or longer, and their summed length. */
  frames: number;
  totalMs: number;
  worstMs: number;
  /** Of those: frames of at least 100 ms / 250 ms / 1 s. */
  over100: number;
  over250: number;
  over1000: number;
  /** Slow frames and their summed ms per step, e.g. `{ 'combat start': { n: 3, ms: 410 } }`. */
  bySteps: Record<string, { n: number; ms: number }>;
  recent: LagFrame[];
  /** The JS heap in MB, where the browser reports it (Chromium). */
  heapMB?: number;
  cores?: number;
  deviceMemoryGB?: number;
}

export interface LagLog {
  note: (e: LoafEntry) => void;
  snapshot: (openMs: number) => Omit<LagSnapshot, 'supported' | 'heapMB' | 'cores' | 'deviceMemoryGB'>;
}

/** Pure: the counters + ring. `step` names what the game is doing now. */
export function createLagLog(step: () => string): LagLog {
  let frames = 0; let totalMs = 0; let worstMs = 0; let over100 = 0; let over250 = 0; let over1000 = 0;
  const ring: LagFrame[] = [];
  const bySteps = new Map<string, { n: number; ms: number }>();
  return {
    note: (e) => {
      const ms = Math.round(e.duration);
      if (!(ms >= 50)) return;
      frames++; totalMs += ms;
      if (ms > worstMs) worstMs = ms;
      if (ms >= 100) over100++;
      if (ms >= 250) over250++;
      if (ms >= 1000) over1000++;
      let name = step().slice(0, 40) || 'no step';
      if (!bySteps.has(name) && bySteps.size >= LAG_STEPS_MAX) name = 'other';
      const agg = bySteps.get(name) ?? { n: 0, ms: 0 };
      agg.n++; agg.ms += ms;
      bySteps.set(name, agg);
      let top: LoafScript | undefined;
      for (const sc of e.scripts ?? []) if (!top || sc.duration > top.duration) top = sc;
      const frame: LagFrame = { t: Math.round(e.startTime), ms, step: name };
      if (top && top.duration >= 4) frame.top = `${redact(loafScriptLabel(top), 70)} ${Math.round(top.duration)}ms`;
      ring.push(frame);
      if (ring.length > LAG_RING) ring.shift();
    },
    snapshot: (openMs) => ({
      openMs: Math.round(openMs), frames, totalMs, worstMs, over100, over250, over1000,
      bySteps: Object.fromEntries([...bySteps].map(([k, v]) => [k, { ...v }])),
      recent: ring.map((f) => ({ ...f })),
    }),
  };
}

let log: LagLog | null = null;
let installed = false;

/** Install the observer (main.tsx, once). Idempotent; never throws; a no-op where long frames are not reported. */
export function installLagLog(): void {
  if (installed) return;
  installed = true;
  try {
    if (typeof PerformanceObserver === 'undefined') return;
    const types = (PerformanceObserver as unknown as { supportedEntryTypes?: readonly string[] }).supportedEntryTypes ?? [];
    if (!types.includes('long-animation-frame')) return;
    const mine = createLagLog(lastStepName);
    const po = new PerformanceObserver((list) => {
      try { for (const e of list.getEntries()) mine.note(e as unknown as LoafEntry); } catch { /* best-effort */ }
    });
    po.observe({ type: 'long-animation-frame', buffered: true });
    log = mine;
  } catch { log = null; }
}

/** What the bug report carries. Never throws. */
export function lagSnapshot(): LagSnapshot {
  const empty: LagSnapshot = { supported: false, openMs: 0, frames: 0, totalMs: 0, worstMs: 0, over100: 0, over250: 0, over1000: 0, bySteps: {}, recent: [] };
  try {
    const openMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const out: LagSnapshot = log ? { supported: true, ...log.snapshot(openMs) } : { ...empty, openMs: Math.round(openMs) };
    const heap = (performance as Performance & { memory?: { usedJSHeapSize?: number } }).memory?.usedJSHeapSize;
    if (typeof heap === 'number' && heap > 0) out.heapMB = Math.round(heap / 1048576);
    const nav = navigator as Navigator & { deviceMemory?: number };
    if (typeof nav.hardwareConcurrency === 'number') out.cores = nav.hardwareConcurrency;
    if (typeof nav.deviceMemory === 'number') out.deviceMemoryGB = nav.deviceMemory;
    return out;
  } catch { return empty; }
}
