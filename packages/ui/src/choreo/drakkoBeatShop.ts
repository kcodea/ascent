import type { RunState } from '@game/sim';
import { CHAIN_LINK_PACING } from '../choreographer/compileTimeline';
import { BEAT, BEAT_AFTER_MS, beatSqueeze } from '../drakkoBeat/beatTiming';
import { releaseSotGain, type SotHolds } from '../sotBeats';
import { SHOP_CHAIN_SLOT_MS, type ShoutLink } from './shoutChain';

/**
 * DRAKKO'S SECOND BEAT IN THE SHOP (R-DRAKKO-BEAT-01). A Shop action commits everything at once, so the sim's `shoutAgainFx`
 * records say which numbers and which new cards each repeat gave, and this plans them one after another: the Shout itself
 * plays as ever, and for each repeat his heart beats WHILE the fire before still plays, so the repeat goes off as that one's
 * numbers land (they overlap, they never queue). What the repeat gave lands as the ring closes. Until then its gains
 * are held off the shown stats and its new cards out of their rows (the Start of Turn holds, `sotBeats.ts`).
 *
 * PURE: no DOM, no clock. Presentation only: the run has already committed.
 */
export type ShoutRepeat = NonNullable<RunState['shoutAgainFx']>[number];
type BuffFx = RunState['recruitBuffFx'][number];

export type ShopBeatCue =
  | { at: number; kind: 'stir'; repeat: ShoutRepeat }
  | { at: number; kind: 'pay'; repeat: ShoutRepeat }
  | { at: number; kind: 'gain'; uid: string; attack: number; health: number; /** Its own effect withholds the number from here (`carried`). */ carried?: true }
  | { at: number; kind: 'arrive'; uid: string; zone: 'board' | 'hand' }
  | { at: number; kind: 'buffs'; buffs: BuffFx[] };

export interface ShopBeatPlan {
  /** In the order they play. */
  cues: ShopBeatCue[];
  /** The buff records that wait for a repeat (the `buffs` cues play them). */
  owned: Set<BuffFx>;
  /** When each Shout link of this action leaves, now that the repeats stand between them. */
  linkAt: Map<ShoutLink, number>;
  /** When each held new card lands. */
  arriveAt: Map<string, number>;
  /** How fast each beat plays (1 unless there are too many for `BEATS_MAX_MS`). */
  speed: number;
}

export interface ShopBeatInput {
  /** In the order they went off. A repeat that only opened an offer is not here (it beats as that offer comes up). */
  repeats: readonly ShoutRepeat[];
  buffs: readonly BuffFx[];
  links: readonly ShoutLink[];
  /** Is this new card on the board or in hand (null = gone again, or it has an arrival of its own). */
  zoneOf: (uid: string) => 'board' | 'hand' | null;
  /** A record whose number lands later than its cue (an Imp's grin, an Undead's blades). */
  landsAfter?: (b: BuffFx) => number;
  /** A record whose effect withholds the number itself and says when it lands (Warhorn Captain's horn): let go as the effect starts. */
  carried?: (b: BuffFx) => boolean;
  /** A minion whose numbers another effect already holds (a Ruby's cascade): never held twice. */
  ownedElsewhere?: (uid: string) => boolean;
  /** The soonest a link may leave: one of Sylus's repeats sets it off, so his beat for that Shout comes after it (`echoAgainShop.ts`). */
  linkFrom?: (l: ShoutLink) => number;
}

/** The buff records these repeats play on their own beats. */
export const ownedByBeats = (repeats: readonly ShoutRepeat[], buffs: readonly BuffFx[]): Set<BuffFx> => new Set(repeats.flatMap((r) => r.fx.flatMap(([a, b]) => buffs.slice(a, b))));

export function planShopBeats({ repeats, buffs, links, zoneOf, landsAfter, carried, ownedElsewhere, linkFrom }: ShopBeatInput): ShopBeatPlan {
  const after = (b: BuffFx | undefined): number => (b ? landsAfter?.(b) ?? 0 : 0);
  /** The innermost repeat a record belongs to (one nested in another is listed after it), -1 = the Shout's own fire. */
  const ownerOf = (k: number): number => {
    let at = -1;
    repeats.forEach((r, i) => { if (r.fx.some(([a, b]) => a <= k && k < b)) at = i; });
    return at;
  };
  const owner = buffs.map((_, k) => ownerOf(k));
  const linkOf = buffs.map((_, k) => links.find((l) => l.fxStart <= k && k < l.fxEnd));
  /** How long after a fire goes off its last number lands: a repeat's, or (-1) a Shout's own, set off by `link` or just played. */
  const landOf = (i: number, link?: ShoutLink): number => Math.max(0, ...buffs.map((b, k) => (owner[k] === i && (i >= 0 || linkOf[k] === link) ? after(b) : 0)));

  // THE ORDER: each repeat after the link whose Shout it repeats; every other link where it went off.
  const order: ({ link: ShoutLink } | { repeat: number })[] = [], placed = new Set<ShoutLink>();
  const place = (l: ShoutLink | undefined): void => { if (l && !placed.has(l)) { placed.add(l); order.push({ link: l }); } };
  repeats.forEach((r, i) => {
    links.slice(0, r.link).forEach(place);
    place(links.find((l, k) => k >= r.link && l.toUid === r.targetUid));
    order.push({ repeat: i });
  });
  links.forEach(place);

  // THE TIMES. `k` squeezes the repeats alone; a link keeps its own pace.
  const lay = (k: number): { stir: number[]; linkAt: Map<ShoutLink, number>; spent: number } => {
    const stir: number[] = [], linkAt = new Map<ShoutLink, number>();
    // `fired`: when the fire before goes off. `landed`: when its last number has gone up, which the next one never beats.
    let fired = 0, landed = landOf(-1), link = -Infinity, prev = -1, spent = 0;
    for (const step of order) {
      if ('link' in step) {
        const at = Math.max(link + SHOP_CHAIN_SLOT_MS, prev >= 0 ? Math.max(fired + BEAT_AFTER_MS * k, landed - CHAIN_LINK_PACING.deliveryMs) : 0, linkFrom?.(step.link) ?? 0, 0);
        linkAt.set(step.link, at);
        link = at;
        fired = at + CHAIN_LINK_PACING.deliveryMs;
        landed = fired + landOf(-1, step.link);
        prev = -1;
        continue;
      }
      const i = step.repeat, at = Math.max(fired + BEAT_AFTER_MS * k, landed - BEAT.payout * k);
      stir[i] = at;
      spent += at + BEAT.payout * k - fired;
      fired = at + BEAT.payout * k;
      landed = fired + landOf(i);
      prev = i;
    }
    return { stir, linkAt, spent };
  };
  const natural = lay(1), k = beatSqueeze(natural.spent);
  const { stir, linkAt } = k < 1 ? lay(k) : natural;

  const cues: ShopBeatCue[] = [], owned = new Set<BuffFx>(), arriveAt = new Map<string, number>();
  repeats.forEach((repeat, i) => {
    const at = stir[i]!, pay = at + BEAT.payout * k;
    cues.push({ at, kind: 'stir', repeat }, { at: pay, kind: 'pay', repeat });
    const left = new Map(repeat.gains.filter((g) => !ownedElsewhere?.(g.uid)).map((g) => [g.uid, { attack: g.attack, health: g.health }]));
    const mine = buffs.filter((_, n) => owner[n] === i);
    for (const b of mine) {
      owned.add(b);
      const g = left.get(b.targetUid);
      if (!g || b.damage) continue;
      const attack = Math.min(g.attack, Math.max(0, b.attack)), health = Math.min(g.health, Math.max(0, b.health));
      g.attack -= attack;
      g.health -= health;
      if (attack > 0 || health > 0) cues.push({ at: carried?.(b) ? pay : pay + after(b), kind: 'gain', uid: b.targetUid, attack, health, ...(carried?.(b) ? { carried: true as const } : {}) });
    }
    // What it gave that no record names lands with the ring; a giver's own share (the records leave it out) with what it gave.
    for (const [uid, g] of left) if (g.attack > 0 || g.health > 0) cues.push({ at: pay + Math.max(0, ...mine.map((b) => (b.sourceUid === uid ? after(b) : 0))), kind: 'gain', uid, ...g });
    for (const uid of repeat.arrivals) {
      const zone = zoneOf(uid);
      if (!zone || arriveAt.has(uid)) continue;
      arriveAt.set(uid, pay);
      cues.push({ at: pay, kind: 'arrive', uid, zone });
    }
    if (mine.length) cues.push({ at: pay, kind: 'buffs', buffs: mine });
  });
  cues.sort((a, b) => a.at - b.at);
  return { cues, owned, linkAt, arriveAt, speed: 1 / k };
}

/** Hold back everything a plan will land: its gains off the shown stats, its new cards out of their rows. */
export function holdShopBeats(prev: SotHolds, cues: readonly ShopBeatCue[]): SotHolds {
  const stats: Record<string, { attack: number; health: number }> = { ...(prev.stats ?? {}) };
  const rows = { board: new Set(prev.board ?? []), hand: new Set(prev.hand ?? []) };
  for (const c of cues) {
    if (c.kind === 'gain') stats[c.uid] = { attack: (stats[c.uid]?.attack ?? 0) + c.attack, health: (stats[c.uid]?.health ?? 0) + c.health };
    else if (c.kind === 'arrive') rows[c.zone].add(c.uid);
  }
  return { ...prev, stats: Object.keys(stats).length ? stats : null, board: rows.board.size ? rows.board : null, hand: rows.hand.size ? rows.hand : null };
}

/** Land what one cue held (the same object back when it held nothing, so a render can bail out). */
export function releaseShopBeat(prev: SotHolds, c: ShopBeatCue): SotHolds {
  if (c.kind === 'gain') {
    const stats = releaseSotGain(prev.stats, c.uid, c.attack, c.health);
    return stats === prev.stats ? prev : { ...prev, stats };
  }
  if (c.kind !== 'arrive' || !prev[c.zone]?.has(c.uid)) return prev;
  const row = new Set(prev[c.zone]);
  row.delete(c.uid);
  return { ...prev, [c.zone]: row.size ? row : null };
}

/**
 * A DISCOVER SHOUT'S repeats each queue an offer. `offers` = those repeats, in order. Once a pick brings the queue from `was` to
 * `now`, the repeat whose offer is the one coming up (his heart beats as it opens), or null when that offer is not Drakko's.
 */
export function offerBeat(offers: readonly ShoutRepeat[], was: number, now: number): ShoutRepeat | null {
  return now === was - 1 ? offers[offers.length - 1 - now] ?? null : null;
}
