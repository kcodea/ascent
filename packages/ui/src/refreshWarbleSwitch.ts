/** Which look a helpful Refresh plays: the warble (`refreshWarble.ts`, the approved one since 2026-12-22) or, with the DEV switch
 *  off, the flash with sparks it replaced. */
import type { HelpfulRefreshState } from '@game/sim';

const KEY = 'ascent.refreshWarble';
export const refreshWarbleOn = (): boolean => {
  if (!import.meta.env.DEV) return true;
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
};
export const setRefreshWarble = (on: boolean): void => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ } };

/** This helpful Refresh is shown by the warble (with no changed offers on record, the flash plays instead). */
export const warbles = (s: HelpfulRefreshState | undefined): boolean => !!s?.shown && s.misses === 0 && !!s.was?.length && refreshWarbleOn();
