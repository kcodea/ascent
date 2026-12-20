/**
 * CHRONOS, DRAWING IN TIME at End of Turn (R-CHRONOS-DRAW-01): which beats of the compiled End of Turn are his, gathered into
 * channels, and a player that starts each channel's play its lead-in BEFORE his first repeat starts. The engine names his
 * repeats (`chronosOfFire`, the `chronos` mark on each beat); nothing here guesses. Nothing is added to the timeline: a lead-in
 * plays over the end of whatever played before it, so End of Turn is exactly as long as it was.
 */
import type { CompiledBeat } from '../choreographer/timelineTypes';
import type { TimelinePlayer } from '../choreographer/livePlayer';
import { DRAW, type DrawPlan } from './drawTiming';

/** One channel: when its play starts on the End of Turn's clock, and the plan, in ms from that start. */
export interface EotChannel { startMs: number; plan: DrawPlan }

/**
 * The channels in a compiled End of Turn. One channel is a run of beats of the same Chronos with no other beat between them
 * (a Gilded Chronos's two repeats of one minion: he channels through both and lets go once). He rests while anything else
 * plays, so each minion's own first fire stays its own. A repeat's lead-in is 450 ms, or the time since the beat before it
 * started when that is shorter. He lets go 600 ms after his last repeat starts, or when what it set off is done, if later.
 */
export function planEotChannels(beats: readonly CompiledBeat[]): EotChannel[] {
  const byId = new Map(beats.map((b) => [b.id, b]));
  const kids = new Map<string, CompiledBeat[]>();
  for (const b of beats) if (b.parentBeatId) (kids.get(b.parentBeatId) ?? kids.set(b.parentBeatId, []).get(b.parentBeatId)!).push(b);
  const doneOf = (b: CompiledBeat): number => Math.max(b.completionMs, ...(kids.get(b.id) ?? []).map(doneOf));
  const markedAbove = (b: CompiledBeat): boolean => { for (let p = b.parentBeatId && byId.get(b.parentBeatId); p; p = p.parentBeatId && byId.get(p.parentBeatId)) if (p.chronos) return true; return false; };
  // His beats (the outermost marked one of each nest) and every other top-level beat, in the order they start.
  const line = beats.filter((b) => (b.chronos ? !markedAbove(b) : !b.parentBeatId && b.mode !== 'silent')).sort((a, b) => a.startMs - b.startMs);
  const groups: CompiledBeat[][] = [];
  let open: CompiledBeat[] | null = null;
  for (const b of line) {
    if (!b.chronos) { open = null; continue; }
    if (open && open[0]!.chronos!.uid === b.chronos.uid) open.push(b);
    else groups.push((open = [b]));
  }
  const out: EotChannel[] = [];
  for (const g of groups) {
    const starts = g.filter((b, i) => i === 0 || b.chronos!.tick === 0);
    const reps = starts.map((b) => {
      const before = line.filter((o) => o.startMs < b.startMs).reduce((m, o) => Math.max(m, o.startMs), -Infinity);
      const lead = Math.max(0, Math.min(-DRAW.in, b.startMs - (Number.isFinite(before) ? before : 0)));
      return { abs: b.startMs, lead, minion: b.source.kind === 'minion' ? b.source.uid ?? null : null };
    });
    const startMs = reps[0]!.abs - reps[0]!.lead, last = reps[reps.length - 1]!.abs;
    const release = Math.max(last + DRAW.out, ...g.map(doneOf)) - startMs;
    out.push({ startMs, plan: { chronos: g[0]!.chronos!.uid, release, repeats: reps.map((r) => ({ at: r.abs - startMs, lead: r.lead, minion: r.minion })) } });
  }
  return out.sort((a, b) => a.startMs - b.startMs);
}

/** `player`, starting each channel's play as the End of Turn's clock reaches it (`play` gets how late it already is, in ms). */
export function withDrawingInTime(player: TimelinePlayer, channels: readonly EotChannel[], play: (c: EotChannel, lateMs: number) => void): TimelinePlayer {
  if (channels.length === 0) return player;
  let next = 0;
  return {
    ...player,
    advanceTo: (ms) => {
      while (next < channels.length && channels[next]!.startMs <= ms) { const c = channels[next++]!; play(c, ms - c.startMs); }
      player.advanceTo(ms);
    },
    seek: (ms) => {
      next = channels.findIndex((c) => c.startMs > ms);
      if (next < 0) next = channels.length;
      player.seek(ms);
    },
  };
}
