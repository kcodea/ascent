import { useEffect, useSyncExternalStore } from 'react';
import { isPhone } from './deviceClass';
import { sfx } from './sfx';
import { useSpectate } from './versus/spectate';

/**
 * AUTO ADVANCE (owner 2026-12-18, R-PHONE-AUTO-ADVANCE-01: "lets add an 'auto advance' button for mobile so players dont
 * have to click return to shop every time after a combat ends"). Phones only: a switch under the combat diamond. While it
 * is on, a finished fight presses End Combat by itself, through the diamond's own click, so nothing about leaving differs.
 *
 * It waits for the fight to be OVER on screen, not just for the gem: a win's gem is ready while your hero is still
 * swinging. Then a beat to read the result. Anything the player has open over the fight (the summary, a card, the menu)
 * holds it until they close it.
 */
export const AUTO_ADVANCE_KEY = 'ascent.autoadvance.v1';
/** The beat after the hero's strike has landed, and the longer one where none has been seen (a draw; a win's strike has yet to start). */
export const AUTO_ADVANCE_MS = 1300;
export const AUTO_ADVANCE_NO_STRIKE_MS = 2200;
const RECHECK_MS = 400;
/** What the player opens over a finished fight. */
const COVERS = '.fr-ov, .inspect-ov, .pgm, .lbpage, .escmenu, [role="dialog"]';

export interface AutoAdvanceFacts { on: boolean; ready: boolean; replayDone: boolean; strike: null | 'tally' | 'blast' | 'done' }
/** Pure: how long after these facts settle the diamond is pressed, or null for never (yet). */
export function autoAdvanceDelay(f: AutoAdvanceFacts): number | null {
  if (!f.on || !f.ready || !f.replayDone) return null;
  if (f.strike === 'tally' || f.strike === 'blast') return null;
  return f.strike === 'done' ? AUTO_ADVANCE_MS : AUTO_ADVANCE_NO_STRIKE_MS;
}

const read = (): boolean => { try { return localStorage.getItem(AUTO_ADVANCE_KEY) === '1'; } catch { return false; } };
let on: boolean | null = null;
const listeners = new Set<() => void>();
const get = (): boolean => (on ??= read());
export function setAutoAdvance(next: boolean): void {
  on = next;
  try { localStorage.setItem(AUTO_ADVANCE_KEY, next ? '1' : '0'); } catch { /* private mode: it holds for this page */ }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** `ready`: End Combat is live for this player (not a replay, not the tutorial, not already pressed). */
export function AutoAdvance({ ready, replayDone, strike }: { ready: boolean; replayDone: boolean; strike: AutoAdvanceFacts['strike'] }): JSX.Element | null {
  const enabled = useSyncExternalStore(subscribe, get, () => false);
  const watching = useSpectate((s) => s.active);
  const shown = isPhone() && !watching;
  const delay = autoAdvanceDelay({ on: enabled && shown, ready, replayDone, strike });
  useEffect(() => {
    if (delay === null) return undefined;
    let id = 0;
    const press = (): void => {
      if (document.querySelector(COVERS)) { id = window.setTimeout(press, RECHECK_MS); return; }
      document.querySelector<HTMLButtonElement>('.etbwrap.ready:not(:disabled)')?.click();
    };
    id = window.setTimeout(press, delay);
    return () => window.clearTimeout(id);
  }, [delay]);
  if (!shown) return null;
  return (
    <button type="button" className={`autoadv${enabled ? ' on' : ''}`} role="switch" aria-checked={enabled} aria-label="Auto advance to the Shop"
      onClick={() => { sfx.pulse(); setAutoAdvance(!enabled); }}>
      <span>Auto</span><b>{enabled ? 'On' : 'Off'}</b>
    </button>
  );
}
