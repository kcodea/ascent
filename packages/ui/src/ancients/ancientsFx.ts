import { useSyncExternalStore } from 'react';
import { ANCIENT_IDS, type AncientId } from '@game/sim';

/**
 * The Ancients' PRESENTATION bus (proof of concept 2026-09-25). Three pieces of UI take part in one orchestrated
 * beat and live in different trees (the meter in the status bar, the offer in Recruit's overlays, the split inside
 * the hero-power button), so they meet here instead of through props:
 *
 *  · `ringSettled` — the meter has finished its drain and its completion flash for offer #N. The offer overlay
 *    waits for it (with a safety timeout), so the Discover never rises over a ring that is still draining.
 *  · `pickRelease` — when the chosen card's slam into the hero power releases (after its hit-stop). The split
 *    reads it once, so the crack opens on that frame.
 *  · `demo` — the tuner's ▶: play the whole pick beat for an Ancient without touching run state.
 *
 * Pure presentation: nothing here reads or writes the run.
 */
type Listener = () => void;
const listeners = new Set<Listener>();
let ringSettledSeq = 0;
let demo: { id: AncientId; seq: number } | null = null;

function emit(): void { for (const fn of listeners) fn(); }
function subscribe(fn: Listener): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

export function markRingSettled(offerSeq: number): void {
  if (offerSeq <= ringSettledSeq) return;
  ringSettledSeq = offerSeq;
  emit();
}
export function useRingSettledSeq(): number {
  return useSyncExternalStore(subscribe, () => ringSettledSeq, () => ringSettledSeq);
}

/** THE AWAKENING SEQUENCE (see `AncientGate`): which beat it is on, for which offer (a demo is a negative seq); the
 *  offer overlay mounts on `reveal`, runs its own emergence and reports `settled`. A click steps it forward
 *  (`requestSkip`): omen / eruption / title → reveal, reveal → settled. */
export type AwakenStage = 'idle' | 'omen' | 'eruption' | 'title' | 'reveal' | 'settled' | 'closing';
let stage: { stage: AwakenStage; seq: number } = { stage: 'idle', seq: 0 };
let skipSeq = 0;
/** A tuner demo of the awakening. `hero` plays it in that hero's colours instead of the run hero's. */
export interface GateDemo { seq: number; mode: 'full' | 'reveal'; hero?: string; offer: AncientId[] }
/** A tuner demo's offer: a fresh random three each time (owner 2026-11-19: "the preview only ever shows the same three
 *  ancients being selected. can we randomize the three"), kept in the Ancients' own left-to-right order. Presentation
 *  only: a demo never touches run state, so `Math.random` is fine here. */
export function randomDemoOffer(count = 3): AncientId[] {
  const pool = [...ANCIENT_IDS];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
  const picked = new Set(pool.slice(0, count));
  return ANCIENT_IDS.filter((id) => picked.has(id));
}
let gateDemo: GateDemo | null = null;
let gateDemoSeq = 0;
export function setAwakenStage(next: AwakenStage, seq: number): void {
  if (stage.stage === next && stage.seq === seq) return;
  stage = { stage: next, seq };
  emit();
}
export function getAwakenStage(): { stage: AwakenStage; seq: number } { return stage; }
export function useAwakenStage(): { stage: AwakenStage; seq: number } {
  return useSyncExternalStore(subscribe, () => stage, () => stage);
}
export function requestSkip(): void { skipSeq++; emit(); }
export function useSkipSeq(): number { return useSyncExternalStore(subscribe, () => skipSeq, () => skipSeq); }
export function playGateDemo(mode: 'full' | 'reveal' = 'full', hero?: string): void {
  gateDemo = { seq: ++gateDemoSeq, mode, ...(hero ? { hero } : {}), offer: randomDemoOffer() };
  emit();
}
export function useGateDemo(): GateDemo | null {
  return useSyncExternalStore(subscribe, () => gateDemo, () => gateDemo);
}

/** THE PICK'S RELEASE: when (a `performance.now()` time) the chosen card's slam releases on the hero power, noted by
 *  the flight (`ancientPickSlam.ts`) at the click. The split reads it once, so its crack opens on the release frame;
 *  with none noted (the tuner's ▶ Awaken) the split plays the impact itself. */
let pickReleaseAt: number | null = null;
export function notePickRelease(at: number): void { pickReleaseAt = at; }
/** The same moment, read without taking it: the plate's pour starts with the crack (AncientPlate.tsx). */
export function peekPickRelease(): number | null { return pickReleaseAt; }
export function takePickRelease(): number | null {
  const at = pickReleaseAt;
  pickReleaseAt = null;
  return at;
}

let demoSeq = 0;
/** DEV (✦ tuner ▶): play the awakening pick beat for `id` on the hero power, run state untouched. */
let demoTimer = 0;
export function playAwakenDemo(id: AncientId, holdMs = 3600): void {
  const mine = { id, seq: ++demoSeq };
  demo = mine;
  emit();
  window.clearTimeout(demoTimer);
  demoTimer = window.setTimeout(() => { if (demo === mine) { demo = null; emit(); } }, holdMs);
}
export function useAwakenDemo(): { id: AncientId; seq: number } | null {
  return useSyncExternalStore(subscribe, () => demo, () => demo);
}

/** Gap-gate for the drain tick, so a multi-point drain never stacks clips into a buzz. */
let lastTickAt = 0;
export function tickAllowed(minGapMs = 70): boolean {
  const now = performance.now();
  if (now - lastTickAt < minGapMs) return false;
  lastTickAt = now;
  return true;
}

export function prefersReducedMotion(): boolean {
  try { return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

// DEV only: a console / headless-capture handle to replay the awakening without refilling the meter.
if (import.meta.env?.DEV && typeof window !== 'undefined') {
  (window as unknown as { __ancients?: unknown }).__ancients = { playGateDemo };
}

/** Which awakening is playing on the awakening canvas (`awakening/`); null: none, so the choice stands on cards. */
let canvasSeq: number | null = null;
export function setAwakenCanvas(seq: number | null): void { if (canvasSeq !== seq) { canvasSeq = seq; emit(); } }
export function useAwakenCanvas(): number | null { return useSyncExternalStore(subscribe, () => canvasSeq, () => canvasSeq); }

/** A WATCH SCREEN's run: `spectatorRunOf` (versus/spectate.ts) names it `spectate:<game>:<seat>`, live lobby and Versus. */
export function isWatchScreenRun(run: { runId?: string }): boolean {
  return typeof run.runId === 'string' && run.runId.startsWith('spectate:');
}

/**
 * HOW THE AWAKENING OPENS ON THIS SCREEN (R-SPECTATE-ANCIENT-01, owner report 2026-12-02: "hopping into spectate during
 * an ancient selection got caught here until the player picked an ancient"). The player's awakening is a chain of
 * LOCAL beats (the meter sweeps to full, the ring flashes, `markRingSettled`, then the omen, the eruption and the
 * panels, and only then the choice), and the Shop row steps back the moment it starts. A spectator who joins while the
 * choice is already open saw none of it, so their screen goes straight to the choice, as every other open decision
 * (a Discover, a Quest pick, a hero-power pick) shows to the stands at once.
 *  · `reveal`: open at the choice now. A watch screen whose first look at this offer found it already open.
 *  · `full`:   the whole awakening, once the ring has settled (the player, and a spectator who watched it awaken).
 *  · `wait`:   not yet (the ring is still filling).
 * Pure; `joinedOpenSeq` is the offer that was already open when this screen first showed the run (null: none was).
 */
export function awakeningEntry(a: { watching: boolean; offerSeq: number; joinedOpenSeq: number | null; ringSettled: number }): 'reveal' | 'full' | 'wait' {
  if (a.watching && a.joinedOpenSeq === a.offerSeq) return 'reveal';
  return a.ringSettled >= a.offerSeq ? 'full' : 'wait';
}
