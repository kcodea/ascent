/**
 * DIRECT MESSAGES IN A GAME (owner 2026-12-03: "use our in game text bubbles for direct messages when players receive
 * them"; R-DM-INGAME-01). The rules, pure:
 *
 *   - "Do not disturb" (off by default): no toast and no bubble anywhere; the unread counts still count.
 *   - "Show direct messages in game" (on by default): in a game a message shows as the game's own speech bubble (white,
 *     inked, a tail toward the sender's portrait); off, nothing pops in a game (the Friends button still counts it).
 *   - A muted friend (this device) never pops anywhere; a blocked one never reaches the client at all (the hub refuses).
 *   - One at a time, the newest: more from the same friend read "+N" (the toast's own count).
 *
 * Saved on this device beside the other Social settings.
 */
import { create } from 'zustand';

const IN_GAME_KEY = 'ascent.dm.inGame';
const DND_KEY = 'ascent.dm.dnd';
const MUTED_KEY = 'ascent.dm.muted';

const flag = (k: string, dflt: boolean): boolean => { try { const v = localStorage.getItem(k); return v == null ? dflt : v === 'true'; } catch { return dflt; } };
const save = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* private mode: this session only */ } };
const readMuted = (): string[] => { try { const v = JSON.parse(localStorage.getItem(MUTED_KEY) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 500) : []; } catch { return []; } };

export interface DmPopPrefs { inGame: boolean; dnd: boolean; muted: readonly string[] }
export const useDmPopPrefs = create<DmPopPrefs>(() => (typeof localStorage === 'undefined'
  ? { inGame: true, dnd: false, muted: [] }
  : { inGame: flag(IN_GAME_KEY, true), dnd: flag(DND_KEY, false), muted: readMuted() }));

export function setDmInGame(on: boolean): void { save(IN_GAME_KEY, String(on)); useDmPopPrefs.setState({ inGame: on }); }
export function setDmDnd(on: boolean): void { save(DND_KEY, String(on)); useDmPopPrefs.setState({ dnd: on }); }
export function setDmFriendMuted(id: string, on: boolean): void {
  const low = id.toLowerCase();
  const cur = useDmPopPrefs.getState().muted.filter((x) => x !== low);
  const next = on ? [...cur, low] : cur;
  save(MUTED_KEY, JSON.stringify(next));
  useDmPopPrefs.setState({ muted: next });
}
export const isDmFriendMuted = (id: string): boolean => useDmPopPrefs.getState().muted.includes(id.toLowerCase());

/** How a new message pops: 'bubble' (in a game), 'toast' (the menus), or 'none'. Pure. */
export function dmPopKind(p: DmPopPrefs, from: string, inGame: boolean): 'bubble' | 'toast' | 'none' {
  if (p.dnd || p.muted.includes(from.toLowerCase())) return 'none';
  if (inGame) return p.inGame ? 'bubble' : 'none';
  return 'toast';
}
