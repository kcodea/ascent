/**
 * DEV ONLY: a fake live directory for reviewing the Live Games hub and the watch screen's rail with no backend and no
 * second account (`?fakeLiveRoom=1`). Thirteen games that move on every read: rounds tick, phases flip, players drop out,
 * one reaches its final two, triples land, watchers come and go. Deterministic from the read count (no Math.random), so a
 * screenshot run is repeatable. Loaded through a dynamic import behind `import.meta.env.DEV`, or a bench build's
 * `__bench.liveRoom()` (`VITE_PERF_BENCH=1`, perfBench.ts): never in a player's bundle.
 */
import { HEROES } from '@game/sim';
import { RUNES } from '@game/content';
import type { LiveGameRow } from './liveRemote';
import { refreshLiveRoom, setLiveRoomSource } from './liveRoomStore';

const NAMES = ['Quillfeather', 'Thornwick', 'MossyKnight', 'Kestrel', 'Saltmarsh', 'Brindle', 'Hollowmere', 'Lumen', 'Driftwood', 'Valewyn', 'Rookery', 'Pebblewise', 'Ashgrove'];
const FOES = ['NovaPike', 'Gorun', 'Re-Pete', 'Kindness', 'Rascal', 'Tradesman', 'Merrin', 'Brackus'];

export function fakeLiveRows(tick: number): LiveGameRow[] {
  const heroes = HEROES.map((h) => h.id);
  return NAMES.map((name, i) => {
    const round = Math.min(18, 3 + ((i * 2 + tick) % 11) + (i === 0 ? 9 : 0));
    const fighting = (i + tick) % 3 === 0;
    const left = i === 0 ? 2 : Math.max(3, 8 - Math.floor((round + (tick > 2 && i === 4 ? 2 : 0)) / 3));
    const rank = 1 + ((i + tick) % left);
    const health = Math.max(4, 30 - round - (i % 4) * 3);
    return {
      game_id: `fake-${i}`, display_name: name, hero_id: heroes[(i * 3) % heroes.length]!, cosmetics: null,
      division_index: 18 - i, rank_points: 50 - i, rating: 2780 - i * 37, round, phase: fighting ? 'combat' : 'shop', placement: null,
      spectators: [16, 14, 19, 3, 6, 1, 9, 7, 2, 4, 5, 0, 1][i]!, started_at: '', mode: i === 9 ? 'casual' : null, live_host: 'cf:fake',
      status: {
        v: 1, mode: i === 9 ? 'casual' : 'ranked', hero: null, round, phase: fighting ? 'combat' : 'shop', health, armor: Math.max(0, 21 - round - i), tier: Math.min(6, 2 + Math.floor(round / 3)),
        place: { rank, left }, vs: null,
        ...(fighting ? { step: 'fight', foe: FOES[(i + tick) % FOES.length], foeHero: heroes[(i * 5 + 7) % heroes.length] } : {}),
        ...(i === 3 && tick > 1 ? { triples: tick } : {}),
        // The auto-director's fields and the new moments (R-SPECTATE-DIRECTOR-01, R-SPECTATE-POPUPS-02): a rune every
        // few reads, an Ancient, streaks, and APM / Gold / board power that differ by game.
        apm: 5 * ((i * 7 + tick * 3) % 9), gold: 9 * round + i * 3, power: round * 20 + ((i * 37) % 90),
        runes: 1 + Math.floor((tick + i) / 3), rune: RUNES[(Math.floor((tick + i) / 3) + i) % RUNES.length]!.id,
        ...(i === 5 && tick > 2 ? { ancient: 'war' } : {}),
        ...((tick + i) % 6 ? { streak: (tick + i) % 6 } : {}),
      },
    } satisfies LiveGameRow;
  });
}

export function installFakeLiveRoom(): void {
  let tick = 0;
  setLiveRoomSource({ list: async () => fakeLiveRows(tick++), count: async () => NAMES.length });
  // The capture scripts step the fake directory on demand (one read per call).
  (window as unknown as { __liveRoomStep?: () => Promise<void> }).__liveRoomStep = refreshLiveRoom;
  // The theater on any game on screen (a Practice game stands in for the watched one): the rail, the strip, the keys.
  (window as unknown as { __liveTheaterDemo?: (on: boolean, i?: number) => Promise<void> }).__liveTheaterDemo = async (on, i = 1) => {
    const [{ useLiveWatch }, { useSpectate }, { useLiveRoom }] = await Promise.all([import('./liveWatch'), import('../versus/spectate'), import('./liveRoomStore')]);
    if (!on) { useLiveWatch.setState({ game: null }); useSpectate.setState({ active: false }); return; }
    const rows = useLiveRoom.getState().rows ?? fakeLiveRows(0);
    useLiveWatch.setState({ game: rows[i] ?? rows[0]! });
    useSpectate.setState({ active: true });
  };
  // A switch to the game at `i` whose "first frame" lands after `loadMs` (the theater's cut between two games); a negative
  // `loadMs` waits for `__liveSwitchLand()` instead (frame-by-frame captures).
  type W = { __liveSwitchDemo?: (i?: number, loadMs?: number) => Promise<boolean>; __liveSwitchLand?: () => void };
  (window as unknown as W).__liveSwitchDemo = async (i = 2, loadMs = 1200) => {
    const [{ useLiveWatch }, { useLiveRoom }, sw] = await Promise.all([import('./liveWatch'), import('./liveRoomStore'), import('./liveSwitch')]);
    const rows = useLiveRoom.getState().rows ?? fakeLiveRows(0);
    if (loadMs < 0) sw.setLiveSwitchTimeoutForTests(600_000);
    sw.setLiveSwitchWatchForTests(async (r) => {
      const land = (): void => { useLiveWatch.setState({ game: r }); sw.setLiveSwitchTimeoutForTests(null); };
      if (loadMs < 0) (window as unknown as W).__liveSwitchLand = land; else setTimeout(land, loadMs);
      return true;
    });
    try { return await sw.switchLiveGame(rows[i] ?? rows[0]!); } finally { sw.setLiveSwitchWatchForTests(null); }
  };
  // Every switch (rail clicks, keys, Auto) "loads" in `loadMs` with no backend; null restores the real watch path.
  (window as unknown as { __liveFakeWatch?: (loadMs: number | null) => Promise<void> }).__liveFakeWatch = async (loadMs) => {
    const [{ useLiveWatch }, sw] = await Promise.all([import('./liveWatch'), import('./liveSwitch')]);
    sw.setLiveSwitchWatchForTests(loadMs == null ? null : async (r) => {
      setTimeout(() => useLiveWatch.setState({ game: r, ended: null }), loadMs);
      return true;
    });
  };
  // The watched game ends now with `placement`, through the real end path (R-SPECTATE-END-04): Auto on goes on to
  // another game, Auto off shuts the end gate and opens it on Live Games. The demo's "session" is the theater demo.
  (window as unknown as { __liveGameOverDemo?: (placement?: number) => Promise<void> }).__liveGameOverDemo = async (placement = 3) => {
    const [{ useLiveWatch, liveGameOver }, { useSpectate }] = await Promise.all([import('./liveWatch'), import('../versus/spectate')]);
    const g = useLiveWatch.getState().game;
    if (!g) return;
    liveGameOver(g.game_id, { ...g, phase: 'end', placement }, () => {
      useLiveWatch.setState({ game: null, ended: null });
      useSpectate.setState({ active: false });
    });
  };
  // The spectator's end notice (with Watch next) for the game at `i`, as if it had just ended.
  (window as unknown as { __liveEndDemo?: (i?: number) => Promise<void> }).__liveEndDemo = async (i = 1) => {
    const [{ useSpectatorEnd }, { useLiveRoom }] = await Promise.all([import('./spectatorEnd'), import('./liveRoomStore')]);
    const rows = useLiveRoom.getState().rows ?? fakeLiveRows(0);
    const r = rows[i] ?? rows[0]!;
    useSpectatorEnd.setState({ notice: { name: r.display_name, placement: 3, xpKey: null, target: r.game_id } });
  };
}
