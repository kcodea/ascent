/**
 * THE LIVE ROOM, the shared listing (owner 2026-12-03; R-LIVE-ROOM-POLL-01). One poll of the live directory for every
 * surface that shows live games at once: the Live Games page (the featured banner, Hot right now, every game) and, while
 * a game is being watched, the watch screen's rail and its event pop-ups. Each surface holds a lease (`useLiveRoomLease`);
 * the poll runs while at least one lease is held and the tab is visible.
 *
 * THE TRAFFIC RULE: rail tiles and pop-ups read THIS listing only (one small HTTP GET of the hub's in-memory directory
 * every `LIVE_ROOM_POLL_MS`), never a spectate stream: only the watched game streams, exactly as before, so watching
 * never loads another player's client.
 *
 * Every answer is folded in once (`applyListing`, pure apart from the store write): the moments since the last answer
 * (`detectEvents`), the featured game with its hold (`pickFeatured`), and the rows by id for the next comparison.
 * A failing read backs off (20, 40, 60 s) like the old page did (R-NET-BACKOFF-01).
 */
import { useEffect } from 'react';
import { create } from 'zustand';
import { pageHidden } from '../net/backoff';
import { remoteEnabled } from '../remoteBoards';
import { liveRemote, type LiveGameRow } from './liveRemote';
import { detectEvents, EVENT_TTL_MS, pickFeatured, type Featured, type LiveEvent } from './liveRoom';

export const LIVE_ROOM_POLL_MS = 10_000;

export interface LiveRoomState {
  /** The first page of live games (directory order: best rank first), or null before the first answer. */
  rows: LiveGameRow[] | null;
  /** How many games are live in all (the directory's count; at least the rows held). */
  total: number;
  /** The last read failed (rows keep the last good answer). */
  failed: boolean;
  featured: Featured | null;
  /** Fresh moments, oldest first (pruned past `EVENT_TTL_MS`). */
  events: LiveEvent[];
  /** When the rows last changed (ms). */
  at: number;
}

export const useLiveRoom = create<LiveRoomState>(() => ({ rows: null, total: 0, failed: false, featured: null, events: [], at: 0 }));

let prevById = new Map<string, LiveGameRow>();

/** Fold one listing in. Exported for the tests and the DEV harness. */
export function applyListing(rows: LiveGameRow[], total: number, now: number): void {
  const s = useLiveRoom.getState();
  const fresh = detectEvents(prevById, rows, now);
  prevById = new Map(rows.map((r) => [r.game_id, r]));
  const events = [...s.events, ...fresh].filter((e) => now - e.at < EVENT_TTL_MS);
  useLiveRoom.setState({
    rows, total: Math.max(total, rows.length), failed: false, featured: pickFeatured(rows, s.featured, now), events, at: now,
  });
  for (const fn of eventListeners) for (const e of fresh) fn(e);
}

/** Tests: forget everything. */
export function resetLiveRoomForTests(): void {
  prevById = new Map();
  eventListeners.clear();
  useLiveRoom.setState({ rows: null, total: 0, failed: false, featured: null, events: [], at: 0 });
}

const eventListeners = new Set<(e: LiveEvent) => void>();
/** Hear each new moment as it is detected (the watch screen's pop-ups). */
export function onLiveRoomEvent(fn: (e: LiveEvent) => void): () => void {
  eventListeners.add(fn);
  return () => { eventListeners.delete(fn); };
}

/** The reads (tests and the DEV harness swap them). */
export interface LiveRoomSource { list: () => Promise<LiveGameRow[]>; count: () => Promise<number> }
const remoteSource: LiveRoomSource = { list: () => liveRemote.list(0), count: () => liveRemote.count() };
let source: LiveRoomSource | null = null;
const src = (): LiveRoomSource | null => source ?? (remoteEnabled() ? remoteSource : null);
/** Tests / the DEV harness: a fake directory (null: the real one). */
export function setLiveRoomSource(s: LiveRoomSource | null): void { source = s; }

let leases = 0;
let timer: number | null = null;
let fails = 0;
let nextAt = 0;
let inFlight = false;

/** One read now (unless one is already on its way). */
export async function refreshLiveRoom(): Promise<void> {
  const s = src();
  if (!s || inFlight) return;
  inFlight = true;
  nextAt = Date.now() + LIVE_ROOM_POLL_MS;
  try {
    const [rows, total] = await Promise.all([s.list(), s.count().catch(() => 0)]);
    fails = 0;
    applyListing(rows, total, Date.now());
  } catch {
    fails++;
    nextAt = Date.now() + Math.min(60_000, LIVE_ROOM_POLL_MS * 2 ** fails);
    useLiveRoom.setState({ failed: true });
  } finally {
    inFlight = false;
  }
}

const tick = (): void => { if (!pageHidden() && Date.now() >= nextAt) void refreshLiveRoom(); };
const onVis = (): void => tick();

function acquire(): void {
  leases++;
  if (leases > 1 || typeof window === 'undefined') return;
  nextAt = 0;
  tick();
  timer = window.setInterval(tick, 1000);
  document.addEventListener('visibilitychange', onVis);
}
function release(): void {
  leases = Math.max(0, leases - 1);
  if (leases > 0 || timer == null) return;
  window.clearInterval(timer);
  timer = null;
  document.removeEventListener('visibilitychange', onVis);
}

/** DEV: `?fakeLiveRoom=1` serves a fake, moving directory (liveRoomDev.ts), for review with no backend. */
const FAKE = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('fakeLiveRoom');
if (FAKE) void import('./liveRoomDev').then((m) => m.installFakeLiveRoom());
/** The listing can be read here (a backend, or the DEV fake). */
export const liveRoomReachable = (): boolean => FAKE || remoteEnabled();

/** Keep the listing fresh while `on` (the page is open, the watch screen is up). */
export function useLiveRoomLease(on: boolean): void {
  useEffect(() => {
    if (!on) return undefined;
    acquire();
    return release;
  }, [on]);
}
