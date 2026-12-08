import { useSyncExternalStore } from 'react';
import { crumb } from './crashLog';
import { behindLauncher } from './desktop';

/**
 * THE "ENTERED" SIGNAL (desktop launcher design, "The game is not 'in' until Enter").
 *
 * Behind the desktop launcher the title screen is mounted long before the player clicks Enter Ascent. Anything a player
 * (or another player) could notice waits for this signal: it turns true when the launcher's light STARTS to recede
 * (`launcherBoot.ts`). Without a launcher (browser, phone, smoke, an older shell, tests) it is true from the start, so
 * nothing changes there.
 *
 * The bridge is read lazily, on the first question asked, never at import.
 */
let entered: boolean | null = null;
const waiting = new Set<() => void>();
const listeners = new Set<() => void>();

function current(): boolean {
  if (entered === null) entered = !behindLauncher();
  return entered;
}

/** True once the player is in (always true without a launcher). */
export function isEntered(): boolean {
  return current();
}

/** Call one consumer; a throw is logged and never stops the others (or strands the player under the light). */
function safely(kind: string, fn: () => void): void {
  try { fn(); } catch (e) {
    try { crumb('entered: consumer threw', { kind, error: String(e instanceof Error ? e.message : e).slice(0, 200) }); } catch { /* logging must not throw */ }
  }
}

/** The player is in. Idempotent: the second call does nothing. Never throws. */
export function markEntered(): void {
  if (current()) return;
  entered = true;
  const starts = [...waiting];
  waiting.clear();
  for (const run of starts) safely('start', run);
  for (const l of [...listeners]) safely('listener', l);
}

/**
 * Run `start` once the player is in: now when already in, else once on `markEntered`. The returned function cancels a
 * start still waiting, or runs the cleanup `start` returned (once).
 */
export function whenEntered(start: () => void | (() => void)): () => void {
  let cancelled = false;
  let cleanup: (() => void) | null = null;
  const run = (): void => {
    if (cancelled) return;
    const c = start();
    if (typeof c === 'function') cleanup = c;
  };
  if (current()) run();
  else waiting.add(run);
  return () => {
    if (cancelled) return;
    cancelled = true;
    waiting.delete(run);
    const c = cleanup;
    cleanup = null;
    c?.();
  };
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** React view of `isEntered()`: re-renders once when the player enters. */
export function useEntered(): boolean {
  return useSyncExternalStore(subscribe, isEntered, isEntered);
}
