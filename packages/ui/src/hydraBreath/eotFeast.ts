/**
 * HYDRASKUS, DEEP BREATHS at End of Turn (R-FX-HYDRA-BREATH-01): which bites of the compiled End of Turn are his feast's, gathered
 * into one play per feast, and a player that starts each play as the End of Turn's clock reaches its first bite. The engine names
 * the beats (every bite is its own beat sourced on Hydraskus, `factory:endOfTurnDemonsConsumeShop:endOfTurn`); nothing here
 * guesses. Nothing is added to the timeline: End of Turn is exactly as long as it was.
 */
import type { TimelinePlayer } from '../choreographer/livePlayer';
import type { CompiledBeat, CompiledTimeline } from '../choreographer/timelineTypes';

export const HYDRASKUS_ID = 'dm_hydraskus';
/** The engine's identity of one of his bites. */
const FEAST_POLICY = 'factory:endOfTurnDemonsConsumeShop:endOfTurn';

/** One feast: whose it is, when its first bite starts on the End of Turn's clock, and each bite's start from there (ms at 1x). */
export interface Feast { uid: string; startMs: number; bites: number[] }

const isFeastBeat = (b: CompiledBeat): boolean =>
  b.source.kind === 'minion' && b.source.id === HYDRASKUS_ID && !!b.source.uid && (b.policyKey === undefined || b.policyKey === FEAST_POLICY);

/** The feast beat a beat belongs to (itself, or the bite it nests under: a meal can be delivered under a reaction the bite set off). */
function feastOfBeat(beats: readonly CompiledBeat[]): (id: string) => string | null {
  const byId = new Map(beats.map((b) => [b.id, b]));
  return (id) => {
    for (let b = byId.get(id); b; b = b.parentBeatId ? byId.get(b.parentBeatId) : undefined) if (isFeastBeat(b)) return b.id;
    return null;
  };
}

/** Each of his beats' eaters: who gains on that beat because his End of Turn fed them. Their gain is the meal's (Consume's Shard
 *  Stream delivers it), never a gift from him, so they get no buff effect of his (the Demon tribe effect used to play here). */
export function feastEaters(t: Pick<CompiledTimeline, 'beats' | 'consequenceDeliveries'>): Map<string, Set<string>> {
  const feastOf = feastOfBeat(t.beats), out = new Map<string, Set<string>>();
  for (const d of t.consequenceDeliveries) {
    const feast = d.consequence.kind === 'fodderEaten' ? feastOf(d.beatId) : null;
    const uid = (d.consequence.payload as { eaterUid?: string } | null)?.eaterUid;
    if (!feast || !uid) continue;
    // The gain itself may land on the bite or on whatever beat the meal was delivered under: both are told.
    for (const id of new Set([feast, d.beatId])) (out.get(id) ?? out.set(id, new Set()).get(id)!).add(uid);
  }
  return out;
}

/**
 * The feasts in a compiled End of Turn. A feast is a run of his bites (beats of the same Hydraskus) with no other top-level beat
 * between them: a second Hydraskus is a feast of his own, and a Chronos repeat of the same one straight after keeps the aura up.
 * A bite is the moment its Consume starts (its meal's delivery). A beat where the Shop had run dry has no bite: the aura lets go
 * after the last actual one.
 */
export function planFeasts(t: Pick<CompiledTimeline, 'beats' | 'consequenceDeliveries'>): Feast[] {
  const feastOf = feastOfBeat(t.beats), biteAt = new Map<string, number>();
  for (const d of t.consequenceDeliveries) {
    const feast = d.consequence.kind === 'fodderEaten' ? feastOf(d.beatId) : null;
    if (feast) biteAt.set(feast, Math.min(biteAt.get(feast) ?? Infinity, d.atMs));
  }
  const line = t.beats.filter((b) => !b.parentBeatId && b.mode !== 'silent').sort((a, b) => a.startMs - b.startMs);
  // Runs of beats of one Hydraskus, broken by any other beat.
  const runs: Array<{ uid: string; at: number[] }> = [];
  let prev: string | null = null;
  for (const b of line) {
    const uid = isFeastBeat(b) ? b.source.uid! : null;
    if (uid && uid !== prev) runs.push({ uid, at: [] });
    prev = uid;
    const at = uid ? biteAt.get(b.id) : undefined;
    if (at !== undefined) runs[runs.length - 1]!.at.push(at);
  }
  return runs.filter((r) => r.at.length > 0)
    .map((r) => ({ uid: r.uid, startMs: r.at[0]!, bites: r.at.map((a) => a - r.at[0]!) }))
    .sort((a, b) => a.startMs - b.startMs);
}

/** `player`, starting each feast's play as the End of Turn's clock reaches it (`play` gets how late it already is, in ms). */
export function withDeepBreaths(player: TimelinePlayer, feasts: readonly Feast[], play: (f: Feast, lateMs: number) => void): TimelinePlayer {
  if (feasts.length === 0) return player;
  let next = 0;
  return {
    ...player,
    advanceTo: (ms) => {
      while (next < feasts.length && feasts[next]!.startMs <= ms) { const f = feasts[next++]!; play(f, ms - f.startMs); }
      player.advanceTo(ms);
    },
    seek: (ms) => {
      next = feasts.findIndex((f) => f.startMs > ms);
      if (next < 0) next = feasts.length;
      player.seek(ms);
    },
  };
}
