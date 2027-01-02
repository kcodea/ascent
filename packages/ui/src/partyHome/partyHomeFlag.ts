/**
 * DEV PREVIEW SWITCHES for the party home, the game's one menu UI (owner 2026-11-05, R-PH-PRODUCTION-01). The older menus and
 * the switch back to them were removed 2027-01-02.
 *
 * The SAMPLE PARTY (`ascent.partyHome.demo`) fills the screen with sample teammates and friends, and the SAMPLE ROOM
 * (`ascent.partyHome.room`) opens a Versus room, so the layout can be reviewed without a live backend or a second account.
 * Clearly labelled on screen; DEV only.
 */
import { useSyncExternalStore } from 'react';

const DEMO_KEY = 'ascent.partyHome.demo';
const ROOM_KEY = 'ascent.partyHome.room';
const listeners = new Set<() => void>();
let demo: boolean | null = null;
let sampleRoom: boolean | null = null;

const readKey = (k: string): boolean => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const writeKey = (k: string, v: boolean): void => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* a convenience only */ } };

function fromUrl(): void {
  try {
    const q = new URLSearchParams(window.location.search);
    const d = q.get('partydemo');
    if (d === '1' || d === '0') writeKey(DEMO_KEY, d === '1');
    const r = q.get('partyroom');
    if (r === '1' || r === '0') writeKey(ROOM_KEY, r === '1');
  } catch { /* no window (tests) */ }
}

/** The sample party (DEV only). */
export function partyDemoOn(): boolean {
  if (!import.meta.env.DEV) return false;
  if (demo === null) { fromUrl(); demo = readKey(DEMO_KEY); }
  return demo;
}
export function setPartyDemo(v: boolean): void {
  demo = v; writeKey(DEMO_KEY, v);
  for (const l of listeners) l();
}
/** The sample Versus room (DEV only; sampleRoom.ts). `?partyroom=1` sets it too. */
export function partyRoomOn(): boolean {
  if (!import.meta.env.DEV) return false;
  if (sampleRoom === null) { fromUrl(); sampleRoom = readKey(ROOM_KEY); }
  return sampleRoom;
}
export function setPartyRoom(v: boolean): void {
  sampleRoom = v; writeKey(ROOM_KEY, v);
  for (const l of listeners) l();
}
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const usePartyDemo = (): boolean => useSyncExternalStore(subscribe, partyDemoOn, partyDemoOn);
export const usePartyRoom = (): boolean => useSyncExternalStore(subscribe, partyRoomOn, partyRoomOn);
