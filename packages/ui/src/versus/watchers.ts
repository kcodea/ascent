/**
 * WHO IS WATCHING ME (owner 2026-10-15: "can we add something in the ui for a player in the top left if a spectator
 * joins? it can show their portrait and name and say spectating?"; R-SPECTATE-WATCHERS-01).
 *
 * The PLAYER's list of the people spectating their game, for the top-left indicator (`WatchersBadge`). Fed from the
 * server's own stands, never from anything a spectator broadcasts: Versus from the room's members (role 'spectator'), a
 * live lobby game from the stands its Cloudflare object pushes (display name and profile). Set only when the list
 * CHANGES (join / leave), so the indicator re-renders on that alone.
 */
import { create } from 'zustand';
import { currentRunCosmetics, useGame } from '../store';

export interface Watcher {
  id: string;
  /** Their display name ('' when they have none: the indicator says "Spectator"). */
  name: string;
  /** Their profile (`avatar`, `cosmetics`), as a Versus room member's. */
  profile: Record<string, unknown> | null;
}

export const useWatchers = create<{ list: Watcher[] }>(() => ({ list: [] }));

const keyOf = (list: readonly Watcher[]): string => list.map((w) => `${w.id}\u0001${w.name}\u0001${JSON.stringify(w.profile ?? null)}`).join('\u0002');

/** `next` in a STABLE order: people already shown keep their place, newcomers join at the end (a read that comes back
 *  in another order never reshuffles the plates). Pure. */
export function stableOrder(prev: readonly Watcher[], next: readonly Watcher[]): Watcher[] {
  const at = new Map(prev.map((w, i) => [w.id, i]));
  return next.map((w, i) => ({ w, k: at.has(w.id) ? at.get(w.id)! : prev.length + i })).sort((a, b) => a.k - b.k).map((x) => x.w);
}

/** One entry per account (owner 2026-10-16: "shows 2 of me for some reason"; R-SPECTATE-HUD-02): the same user id twice
 *  (two tabs, two sessions, a read racing a re-read) is one chip; the first one wins. Pure. */
export function uniqueWatchers(list: readonly Watcher[]): Watcher[] {
  const seen = new Set<string>();
  return list.filter((w) => (seen.has(w.id) ? false : (seen.add(w.id), true)));
}

/** The stands WITHOUT me: a spectator's own row already draws me first, so I never appear again among the others.
 *  `me` is every id that is me on this client (the identity, and the auth session's id). Pure. */
export function othersInStands(list: readonly Watcher[], me: Iterable<string | null | undefined>): Watcher[] {
  const mine = new Set([...me].filter((x): x is string => !!x));
  return uniqueWatchers(list).filter((w) => !mine.has(w.id));
}

/** Replace the list (a no-op when nothing about it changed: no re-render). */
export function setWatchers(list: readonly Watcher[]): void {
  const cur = useWatchers.getState().list;
  const next = stableOrder(cur, uniqueWatchers(list));
  if (keyOf(next) === keyOf(cur)) return;
  useWatchers.setState({ list: next });
}

/** The name the indicator shows for a watcher. */
export const watcherName = (w: Pick<Watcher, 'name'>): string => w.name.trim() || 'Spectator';

/** `n` watchers whose rows carry no identity (an older server): a plain "Spectator" each, never a guess. */
export const anonymousWatchers = (n: number): Watcher[] => Array.from({ length: Math.max(0, n) }, (_, i) => ({ id: `anon:${i}`, name: '', profile: null }));

/**
 * The most a watcher's profile may weigh, as JSON. The live game's object (workers/versus/src/core/liveCore.ts `watch`)
 * DROPS a bigger profile whole, avatar and all, so every other spectator saw this one with no art (owner report
 * 2026-12-04, R-SPECTATE-PLATE-ART-01). Keep it at or under the worker's cap.
 */
export const WATCHER_PROFILE_MAX = 2048;

/**
 * The watcher's own identity, sent when they start watching a live game: their name (or '' with none) and the profile
 * a Versus room member carries (avatar, equipped cosmetics for the frame). The AVATAR always goes; the cosmetics ride
 * along only while the whole profile stays under `WATCHER_PROFILE_MAX`: the per-minion skins go first, then the whole
 * snapshot, so a big cosmetics set can never cost the portrait.
 */
export function myWatcherIdentity(): { name: string; profile: Record<string, unknown> } {
  const g = useGame.getState();
  const profile: Record<string, unknown> = g.playerAvatar ? { avatar: g.playerAvatar } : {};
  const cos = currentRunCosmetics();
  if (cos) {
    const fits = (c: unknown): boolean => JSON.stringify({ ...profile, cosmetics: c }).length <= WATCHER_PROFILE_MAX;
    const lean = { ...cos, minionSkinByCardId: undefined };
    if (fits(cos)) profile.cosmetics = cos;
    else if (fits(lean)) profile.cosmetics = lean;
  }
  return { name: (g.playerName ?? '').trim(), profile };
}
