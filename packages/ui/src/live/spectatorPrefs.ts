/**
 * SPECTATOR SETTINGS (owner 2026-12-03: "I want the ability for players to turn on or off various settings in the
 * spectator settings so that they can choose to not have other games notifications pop up on their screen, or to have
 * other players' games pop up with notifications when something happens"; R-SPECTATE-PREFS-01). Saved on this device like
 * the other Social settings (localStorage, read in try/catch: a blocked storage keeps the defaults for this session).
 *
 *   events        Which moments pop up (R-SPECTATE-POPUPS-02, owner 2026-12-04: "Add some more notification options for
 *                 spectator notifications and these should probably all start off"): Final 2, Knockout, Triple, Big fight,
 *                 Rune picked, Ancient picked, Tier 6+, Win streak, a friend's game starting. ALL OFF by default.
 *   jumpFinal2    Jump to Final 2s: switch to a game the moment it reaches its final two (off).
 *   autoFollow    Auto-follow: watch the auto-director's game (off). The director's focuses are `director`
 *                 (R-SPECTATE-DIRECTOR-01); every focus off = the hottest game, as before.
 *   railOpen      The watch screen's Live Games rail is open (on). A convenience, toggled with Tab.
 *
 * The key moved to `.v2` on 2026-12-04 so the new all-off defaults reach every device (the first version, a day old,
 * had most pop-ups on). The old key is not read.
 */
import { create } from 'zustand';
import { DIRECTOR_DEFAULT, LIVE_EVENT_KINDS, type DirectorFocus, type LiveEventKind } from './liveRoom';

export interface SpectatorPrefs {
  events: Record<LiveEventKind, boolean>;
  jumpFinal2: boolean;
  autoFollow: boolean;
  director: DirectorFocus;
  railOpen: boolean;
}

const KEY = 'ascent.spectatorPrefs.v2';
const ALL_OFF = Object.fromEntries(LIVE_EVENT_KINDS.map((k) => [k, false])) as Record<LiveEventKind, boolean>;
export const SPECTATOR_PREFS_DEFAULT: SpectatorPrefs = {
  events: ALL_OFF,
  jumpFinal2: false,
  autoFollow: false,
  director: DIRECTOR_DEFAULT,
  railOpen: true,
};

/** A stored value, cleaned (unknown or wrong-typed fields fall back to the defaults). Pure. */
export function parseSpectatorPrefs(raw: unknown): SpectatorPrefs {
  const d = SPECTATOR_PREFS_DEFAULT;
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const b = (v: unknown, dflt: boolean): boolean => (typeof v === 'boolean' ? v : dflt);
  const ev = (r.events && typeof r.events === 'object' ? r.events : {}) as Record<string, unknown>;
  const dr = (r.director && typeof r.director === 'object' ? r.director : {}) as Record<string, unknown>;
  const dd = d.director;
  return {
    events: Object.fromEntries(LIVE_EVENT_KINDS.map((k) => [k, b(ev[k], d.events[k])])) as Record<LiveEventKind, boolean>,
    jumpFinal2: b(r.jumpFinal2, d.jumpFinal2),
    autoFollow: b(r.autoFollow, d.autoFollow),
    director: {
      phase: dr.phase === 'fight' || dr.phase === 'shop' ? dr.phase : 'any',
      final2: b(dr.final2, dd.final2), rank: b(dr.rank, dd.rank), watched: b(dr.watched, dd.watched), action: b(dr.action, dd.action),
      gold: b(dr.gold, dd.gold), power: b(dr.power, dd.power), close: b(dr.close, dd.close),
    },
    railOpen: b(r.railOpen, d.railOpen),
  };
}

const read = (): SpectatorPrefs => {
  try { const v = localStorage.getItem(KEY); return parseSpectatorPrefs(v ? JSON.parse(v) : null); } catch { return parseSpectatorPrefs(null); }
};

export const useSpectatorPrefs = create<SpectatorPrefs>(() => (typeof localStorage === 'undefined' ? parseSpectatorPrefs(null) : read()));

export function setSpectatorPrefs(patch: Partial<Omit<SpectatorPrefs, 'events' | 'director'>> & { events?: Partial<SpectatorPrefs['events']>; director?: Partial<DirectorFocus> }): void {
  const cur = useSpectatorPrefs.getState();
  const next: SpectatorPrefs = { ...cur, ...patch, events: { ...cur.events, ...(patch.events ?? {}) }, director: { ...cur.director, ...(patch.director ?? {}) } };
  useSpectatorPrefs.setState(next, true);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable: this session only */ }
}

/** Does this moment pop up for this spectator? Pure. */
export const popupWanted = (p: Pick<SpectatorPrefs, 'events'>, kind: LiveEventKind): boolean => p.events[kind] === true;
