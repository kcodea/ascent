/**
 * Player copy for Versus errors on the party home and its pages (the store's own strings stay as they are for the shipped
 * Versus screens). One helper, so the home and the Versus page builder say the same thing.
 */
import { useEffect, useState } from 'react';
import { versusWorkerUrl } from '../versus/versusRemote';
import { useVersus } from '../versus/versusStore';

const PLAYER_COPY: Record<string, string> = {
  "This build's game server isn't deployed yet. Run the pack or select a local server.": 'Versus is offline right now.',
  'You are already in a room. Leave it first.': 'You are already in a Versus room. Return to it or leave it first.',
};

/** The store's Versus error, in plain player words (unknown errors pass through unchanged). */
export function playerVersusError(text: string | null | undefined): string | null {
  if (!text) return null;
  return PLAYER_COPY[text] ?? text;
}

/** How often the home re-checks a Versus server that did not answer, while a Versus tab stays open. */
const DOWN_RECHECK_MS = 60_000;
const PROBE_TIMEOUT_MS = 4000;
/** The last answer: a home that opens again knows at once. */
let lastDown = false;

/**
 * IS THE VERSUS SERVER DOWN? One quiet `/health` read when the home opens (not when a Versus tab does, so the answer is
 * already there the moment you open one), remembered across visits. It says so BEFORE you press START. Paused while the tab is hidden; a failure re-reads once a minute at most, and the moment the browser says
 * it is back online. Recovery clears a stale error.
 */
export function useVersusDown(): boolean {
  const [down, setDown] = useState(() => lastDown || (typeof navigator !== 'undefined' && navigator.onLine === false));
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The probe in flight, aborted on unmount so it never resolves into a closed page (or a torn-down test: this was
    // the CI flake "window is not defined" in partyCardMenu.test.tsx, R-VERSUS-HEALTH-PROBE-01). The timers are the
    // global ones, never `window.*`, for the same reason.
    let inflight: AbortController | null = null;
    const check = async (): Promise<void> => {
      clearTimeout(timer);
      if (!live || document.hidden) return;
      let ok = false;
      if (navigator.onLine !== false) {
        const ctl = new AbortController();
        inflight?.abort();
        inflight = ctl;
        const t = setTimeout(() => ctl.abort(), PROBE_TIMEOUT_MS);
        try { ok = (await fetch(`${versusWorkerUrl().replace(/\/$/, '')}/health`, { signal: ctl.signal })).ok; } catch { ok = false; } finally { clearTimeout(t); if (inflight === ctl) inflight = null; }
      }
      if (!live) return;
      lastDown = !ok;
      setDown(!ok);
      if (ok) { if (useVersus.getState().error) useVersus.setState({ error: null }); return; }
      if (navigator.onLine !== false) timer = setTimeout(() => { void check(); }, DOWN_RECHECK_MS);
    };
    const again = (): void => { if (!document.hidden) void check(); };
    void check();
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    return () => { live = false; clearTimeout(timer); inflight?.abort(); inflight = null; window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again); };
  }, []);
  return down;
}
