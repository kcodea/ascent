/** The Health a Defensive Ale gives goes up in one step, as its shield locks in (R-FX-DEFENSIVE-ALE-01). */
import { holdStat, releaseStat, type StatDelta, revealedForShown, revealStat } from '../fx/statHold';

export interface ShieldHit { /** ms from now */ at: number; gain: StatDelta }
interface Due { at: number; gain: StatDelta }
/** What each minion still has coming, so a cast that lands while another is on its way keeps both numbers on their own shield. */
const due = new Map<string, { list: Due[]; timers: ReturnType<typeof setTimeout>[] }>();
const of = (g: StatDelta): number => g.attack + g.health;

/** Withhold what each cast gave `uid` until its own shield lands. */
export function landWithShields(uid: string, hits: readonly ShieldHit[]): void {
  const now = performance.now(), old = due.get(uid);
  old?.timers.forEach(clearTimeout);
  const list = [...(old?.list ?? []).filter((d) => d.at > now), ...hits.map((h) => ({ at: now + h.at, gain: h.gain }))].filter((d) => of(d.gain) > 0).sort((a, b) => a.at - b.at);
  due.delete(uid);
  const last = list[list.length - 1];
  if (!last) return;
  const sum = (k: keyof StatDelta): number => list.reduce((n, d) => n + d.gain[k], 0), all = sum('attack') + sum('health');
  if (old) releaseStat(uid); // held again at once, whole
  holdStat(uid, { attack: sum('attack'), health: sum('health') }, { origin: 'effect', startAt: last.at - now, rollMs: 0 });
  let shown = 0;
  const timers = list.map((d) => {
    shown += of(d.gain);
    const to = d === last ? 1 : revealedForShown(shown / all);
    return setTimeout(() => { if (d === last) due.delete(uid); revealStat(uid, to); }, d.at - now);
  });
  due.set(uid, { list, timers });
}
