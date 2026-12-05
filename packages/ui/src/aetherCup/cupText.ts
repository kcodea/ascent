/**
 * THE AETHER CUP's words and numbers (pure, tested). Player text: short plain sentences, no em dashes.
 */
import { UNRANKED_OPEN } from '@game/sim';
import { bandLabel, type CupBandView, type CupStandings } from '@game/progression';

let rangeFmt: Intl.DateTimeFormat | null = null;
let dayTimeFmt: Intl.DateTimeFormat | null = null;

/** "Dec 1 to Dec 7": the week's first and last day on the Cup's own clock (Eastern, the zone the week is defined in), so
 *  a player in another zone never sees the Monday close as "Dec 8". */
export function weekRangeText(startsAt: number, endsAt: number): string {
  rangeFmt ??= new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'America/New_York' });
  // The close is the midnight after the last day: the last day is one minute earlier.
  return `${rangeFmt.format(new Date(startsAt))} to ${rangeFmt.format(new Date(endsAt - 60_000))}`;
}

/** "Tue 10:00 AM": when the next week opens, in the player's own clock. */
export function opensText(at: number): string {
  dayTimeFmt ??= new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return dayTimeFmt.format(new Date(at));
}

/** "3d 4h", "5h 12m", "12m", "Under a minute". Never negative. */
export function timeLeftText(ms: number): string {
  if (!(ms > 60_000)) return 'Under a minute';
  const m = Math.floor(ms / 60_000);
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${mm}m`;
  return `${mm}m`;
}

export const pointsText = (n: number): string => `${n} ${n === 1 ? 'point' : 'points'}`;
export const aetherText = (n: number): string => n.toLocaleString();

/** The band a standings answer names by id, with its label. */
export function bandById(s: Pick<CupStandings, 'bands'>, id: string | null | undefined): (CupBandView & { label: string }) | null {
  const b = id ? s.bands.find((x) => x.id === id) : undefined;
  return b ? { ...b, label: bandLabel(b) } : null;
}

/** The ranks a band covers on this board ("Ranks 1 to 3", "Rank 1"), from the band before it. */
export function bandRanksText(bands: readonly CupBandView[], i: number, players: number): string {
  const from = i === 0 ? 1 : (bands[i - 1]?.cutoff ?? 0) + 1;
  const to = Math.min(bands[i]!.cutoff, Math.max(players, 1));
  if (players === 0) return 'No players yet';
  if (from > to) return 'No ranks this week';
  return from === to ? `Rank ${from}` : `Ranks ${from} to ${to}`;
}

/** The panel's line when you have not played this week. */
export function nudgeText(s: CupStandings): string {
  return s.me ? '' : 'Play a game to join';
}

/** The scoring rule, behind the banner's one info mark (owner round 2: no explainer text on the page itself). */
export const CUP_RULE_TIP = `${UNRANKED_OPEN ? 'Ranked and Unranked games count' : 'Ranked games count'}. 1st scores 3 points, 2nd to 4th score 1. Ties share the higher rank.`;

const pad2 = (n: number): string => String(n).padStart(2, '0');
/** The banner's live countdown: "5d 10:12:05", or "10:12:05" in the last day. Never negative. */
export function clockText(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(t / 86_400), h = Math.floor((t % 86_400) / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  const hms = `${pad2(h)}:${pad2(m)}:${pad2(sec)}`;
  return d > 0 ? `${d}d ${hms}` : hms;
}
