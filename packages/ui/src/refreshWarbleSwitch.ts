/** The DEV switch between the approved helpful Refresh (default) and the warble trial (`refreshWarble.ts`). */
import type { HelpfulRefreshState } from '@game/sim';

const KEY = 'ascent.refreshWarble';
export const refreshWarbleOn = (): boolean => {
  if (!import.meta.env.DEV) return false;
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
};
export const setRefreshWarble = (on: boolean): void => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ } };

/** This helpful Refresh is shown by the warble (a save from before `was` falls back to the approved look). */
export const warbles = (s: HelpfulRefreshState | undefined): boolean => !!s?.shown && s.misses === 0 && !!s.was?.length && refreshWarbleOn();
