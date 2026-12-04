/**
 * SPECTATOR SETTINGS (owner 2026-12-03: "I want the ability for players to turn on or off various settings in the
 * spectator settings so that they can choose to not have other games notifications pop up on their screen, or to have
 * other players' games pop up with notifications when something happens"; R-SPECTATE-PREFS-01). Saved on this device like
 * the other Social settings (localStorage, read in try/catch: a blocked storage keeps the defaults for this session).
 *
 *   popups        Show other games' event pop-ups while watching (on).
 *   events        Which moments pop up: Final Two, Knockout, Triple, Big fight (all on but Big fight, which is frequent).
 *   jumpFinal2    Jump to Final 2s: switch to a game the moment it reaches its final two (off).
 *   autoFollow    Auto-follow the hottest game: follow the featured game when it changes, held 30 s like the banner (off).
 *   railOpen      The watch screen's Live Games rail is open (on). A convenience, toggled with Tab.
 */
import { create } from 'zustand';
import type { LiveEventKind } from './liveRoom';

export interface SpectatorPrefs {
  popups: boolean;
  events: Record<LiveEventKind, boolean>;
  jumpFinal2: boolean;
  autoFollow: boolean;
  railOpen: boolean;
}

const KEY = 'ascent.spectatorPrefs';
export const SPECTATOR_PREFS_DEFAULT: SpectatorPrefs = {
  popups: true,
  events: { final2: true, knockout: true, triple: true, fight: false },
  jumpFinal2: false,
  autoFollow: false,
  railOpen: true,
};

/** A stored value, cleaned (unknown or wrong-typed fields fall back to the defaults). Pure. */
export function parseSpectatorPrefs(raw: unknown): SpectatorPrefs {
  const d = SPECTATOR_PREFS_DEFAULT;
  if (!raw || typeof raw !== 'object') return { ...d, events: { ...d.events } };
  const r = raw as Record<string, unknown>;
  const b = (v: unknown, dflt: boolean): boolean => (typeof v === 'boolean' ? v : dflt);
  const ev = (r.events && typeof r.events === 'object' ? r.events : {}) as Record<string, unknown>;
  return {
    popups: b(r.popups, d.popups),
    events: { final2: b(ev.final2, d.events.final2), knockout: b(ev.knockout, d.events.knockout), triple: b(ev.triple, d.events.triple), fight: b(ev.fight, d.events.fight) },
    jumpFinal2: b(r.jumpFinal2, d.jumpFinal2),
    autoFollow: b(r.autoFollow, d.autoFollow),
    railOpen: b(r.railOpen, d.railOpen),
  };
}

const read = (): SpectatorPrefs => {
  try { const v = localStorage.getItem(KEY); return parseSpectatorPrefs(v ? JSON.parse(v) : null); } catch { return parseSpectatorPrefs(null); }
};

export const useSpectatorPrefs = create<SpectatorPrefs>(() => (typeof localStorage === 'undefined' ? parseSpectatorPrefs(null) : read()));

export function setSpectatorPrefs(patch: Partial<Omit<SpectatorPrefs, 'events'>> & { events?: Partial<SpectatorPrefs['events']> }): void {
  const cur = useSpectatorPrefs.getState();
  const next: SpectatorPrefs = { ...cur, ...patch, events: { ...cur.events, ...(patch.events ?? {}) } };
  useSpectatorPrefs.setState(next, true);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable: this session only */ }
}

/** Does this moment pop up for this spectator? Pure. */
export const popupWanted = (p: Pick<SpectatorPrefs, 'popups' | 'events'>, kind: LiveEventKind): boolean => p.popups && p.events[kind];
