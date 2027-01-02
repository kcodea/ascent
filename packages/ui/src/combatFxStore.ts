import { useEffect, useLayoutEffect, useState } from 'react';
import type { DeathFloat, Float } from './choreo/channels/float';

/**
 * WHAT A FIGHT DRAWS WITHOUT THE SCREEN (R-PERF-COMBAT-RENDERS-01): the damage numbers, the board shake, and the beat's
 * own "the effects run now" mark, kept in a small store beside the replay INSTEAD of `Recruit` state.
 *
 * Each of these used to be a `useState` in `useCombatReplay`, so a number appearing, a number leaving 1.5 s later and a
 * shake starting and ending each re-rendered the whole game screen. Only `CombatFloats` and `CombatShake` listen here.
 *
 * ONE STORE PER REPLAY (made by the hook), never a module singleton: a second replay must not draw the first one's numbers.
 *
 * It re-renders through `setState` and not `useSyncExternalStore`, on purpose. `useSyncExternalStore` forces its own
 * urgent pass, apart from the render the rest of the beat is in; `setState` joins whatever update the caller is in, so a
 * number still appears in the very commit it always did, with the pulses set beside it.
 */
export interface CombatFxState {
  /** The live combat numbers, each with the anchor box read as it spawned (`choreo/channels/float.ts`). */
  floats: Float[];
  /** The killing-blow numbers of units that died (their unit collapses, so the number stands on its own). */
  deathFloats: DeathFloat[];
  /** Bumped per shake asked for; `CombatShake` turns each into a 300 ms mark. 0 = none this fight. */
  shake: number;
  critShake: number;
  /** The shake marks standing now. */
  shaking: boolean;
  critShaking: boolean;
  /** Bumped as each beat commits (`beat()` below). */
  beats: number;
}

export interface CombatFxStore {
  get(): CombatFxState;
  /** Shallow-merge. A patch that changes nothing notifies nobody. */
  set(patch: Partial<CombatFxState>): void;
  /**
   * Called from the beat's layout effect. A state update made there makes React finish the commit's passive effects (the
   * beat's sounds, numbers and pulses) BEFORE the browser paints; with none, they may wait until after it. The replay
   * used to get this from a whole second `Recruit` render per beat. Now `CombatShake`, which draws nothing, is it.
   */
  beat(): void;
  subscribe(l: () => void): () => void;
}

export function createCombatFxStore(): CombatFxStore {
  let state: CombatFxState = { floats: [], deathFloats: [], shake: 0, critShake: 0, shaking: false, critShaking: false, beats: 0 };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<CombatFxState>): void => {
    if (!(Object.keys(patch) as (keyof CombatFxState)[]).some((k) => !Object.is(state[k], patch[k]))) return;
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };
  return {
    get: () => state,
    set,
    beat: () => set({ beats: state.beats + 1 }),
    subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}

/** One field of the store. The component re-renders only when that field changes. */
export function useCombatFx<K extends keyof CombatFxState>(store: CombatFxStore, key: K): CombatFxState[K] {
  const [value, setValue] = useState<CombatFxState[K]>(() => store.get()[key]);
  useLayoutEffect(() => {
    const read = (): void => { const now = store.get()[key]; setValue(() => now); };
    read(); // whatever changed between the render and this
    return store.subscribe(read);
  }, [store, key]);
  return value;
}

/** How long a board shake stands (ms, real time: the keyframes are 0.3 s at every speed). */
export const SHAKE_MS = 300;

/**
 * Put or drop a shake on `.app` as a `data-shake` token (`kill` / `crit`, styles.css). An ATTRIBUTE, not a class: React
 * writes the whole `className` of `.app` whenever a phase class moves, and would wipe a class put there by hand.
 */
export function markShake(app: Element | null | undefined, kind: 'kill' | 'crit', on: boolean): void {
  if (!app) return;
  const tokens = new Set((app.getAttribute('data-shake') ?? '').split(' ').filter(Boolean));
  if (tokens.has(kind) === on) return;
  if (on) tokens.add(kind); else tokens.delete(kind);
  if (tokens.size) app.setAttribute('data-shake', [...tokens].join(' ')); else app.removeAttribute('data-shake');
}

/** One kind of shake: a new request stands for `SHAKE_MS`; another inside it runs the time again without a restart. */
export function useShake(store: CombatFxStore, kind: 'kill' | 'crit', app: { readonly current: Element | null }): void {
  const asked = useCombatFx(store, kind === 'kill' ? 'shake' : 'critShake');
  const on = useCombatFx(store, kind === 'kill' ? 'shaking' : 'critShaking');
  useEffect(() => {
    if (!asked) return;
    const flag = (v: boolean): void => store.set(kind === 'kill' ? { shaking: v } : { critShaking: v });
    flag(true);
    const t = window.setTimeout(() => flag(false), SHAKE_MS);
    return () => window.clearTimeout(t);
  }, [store, kind, asked]);
  useLayoutEffect(() => { markShake(app.current, kind, on); }, [app, kind, on]);
}
