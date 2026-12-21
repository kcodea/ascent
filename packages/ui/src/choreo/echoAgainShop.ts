import type { RunState } from '@game/sim';
import { ECHO_AGAIN, ECHO_AGAIN_AFTER_MS } from '../sylusEcho/echoTiming';
import { releaseSotGain, type SotHolds } from '../sotBeats';
import { chainLinkTimes, linkDeliveryMs, type ShoutLink } from './shoutChain';

/**
 * SYLUS'S ECHO AGAIN IN THE SHOP (R-SYLUS-ECHO-AGAIN-01). A Shop action commits everything at once, so the sim's `echoAgainFx`
 * records say which numbers and which new cards each repeat gave, and this plans them one repeat after another: the Echo itself
 * plays as ever, then for each repeat Sylus stirs, and what that repeat gave lands as its ring closes. Until then its gains are
 * held off the shown stats and its new cards out of their rows (the Start of Turn holds, `sotBeats.ts`).
 *
 * PURE: no DOM, no clock. Presentation only: the run has already committed.
 */
export type EchoRepeat = NonNullable<RunState['echoAgainFx']>[number];
type BuffFx = RunState['recruitBuffFx'][number];

/** An Echo's own skull has popped and burst. */
export const ECHO_SKULL_READ_MS = 480;

export type ShopEchoCue =
  | { at: number; kind: 'stir'; repeat: EchoRepeat }
  | { at: number; kind: 'pay'; repeat: EchoRepeat }
  | { at: number; kind: 'gain'; uid: string; attack: number; health: number; /** Its own effect withholds the number from here (`carried`). */ carried?: true }
  | { at: number; kind: 'arrive'; uid: string; zone: 'board' | 'hand' };

export interface ShopEchoPlan {
  cues: ShopEchoCue[];
  /** The buff records that wait for a repeat (or for the last one to end), and when each plays. */
  buffAt: Map<BuffFx, number>;
  /** When each Shout link of this action leaves, in or out of a repeat. */
  linkAt: Map<ShoutLink, number>;
  /** When each held new card lands. */
  arriveAt: Map<string, number>;
  endMs: number;
}

export interface ShopEchoInput {
  repeats: readonly EchoRepeat[];
  buffs: readonly BuffFx[];
  links: readonly ShoutLink[];
  /** Is this new card on the board or in hand (null = gone again, or it has an arrival of its own). */
  zoneOf: (uid: string) => 'board' | 'hand' | null;
  /** The destroy beat this action reserved. */
  leadMs?: number;
  /** A record whose number lands later than its cue (an Imp's grin, an Undead's blades). */
  landsAfter?: (b: BuffFx) => number;
  /** A record whose effect withholds the number itself and says when it lands (Warhorn Captain's horn): let go as the effect starts. */
  carried?: (b: BuffFx) => boolean;
  /** A minion whose numbers another effect already holds (a Ruby's cascade): never held twice. */
  ownedElsewhere?: (uid: string) => boolean;
  /** Records a Drakko repeat of the same action plays on its own beat (`drakkoBeatShop.ts`): not these repeats', nor what waits for them. */
  taken?: ReadonlySet<BuffFx>;
  /** How long the Echo itself takes to read, when it has an effect longer than its skull (a Grim's mask). */
  readMs?: number;
  /** A standing minion that takes a share of its own Echo, which lands this long after the ring with the rest of it (a Grim's shard).
   *  The record that sums up what a spell did to it says the same gain again, so that one holds nothing. */
  ownShareAfter?: (uid: string) => number | undefined;
  /** What a minion gave ITSELF in a repeat, with an effect that lands it later than the ring (Squatimus's own wave). */
  selfLandsAfter?: (uid: string) => number | undefined;
}

export function planShopEchoes({ repeats, buffs, links, zoneOf, leadMs = 0, landsAfter, carried, ownedElsewhere, taken, readMs = 0, ownShareAfter, selfLandsAfter }: ShopEchoInput): ShopEchoPlan {
  const land = (b: BuffFx, at: number): { at: number; carried?: true } => (carried?.(b) ? { at, carried: true } : { at: at + (landsAfter?.(b) ?? 0) });
  const cues: ShopEchoCue[] = [], buffAt = new Map<BuffFx, number>(), linkAt = new Map<ShoutLink, number>(), arriveAt = new Map<string, number>();
  /** The innermost repeat this slot of the action's buff log belongs to (a nested repeat is recorded after the one it sits in). */
  const ownerOf = (from: number, to = from + 1): number => {
    let at = -1;
    repeats.forEach((r, i) => { if (r.fxStart <= from && to <= r.fxEnd) at = i; });
    return at;
  };
  // An empty link sits on a boundary: it belongs to the repeat that ends there before the one that starts there.
  const linkOwner = new Map(links.map((l) => [l, ownerOf(l.fxStart, l.fxEnd)]));
  const first = repeats[0]?.fxStart ?? 0;
  const base = links.filter((l) => linkOwner.get(l) === -1 && l.fxStart <= first);
  const late = links.filter((l) => linkOwner.get(l) === -1 && l.fxStart > first);
  const runLinks = (list: readonly ShoutLink[], from: number): number => {
    const { at, end } = chainLinkTimes(list, from); // Dawnclaw's calls: both neighbours at once (R-DAWNCLAW-WRAP-01)
    for (const [l, ms] of at) linkAt.set(l, ms);
    return end;
  };
  let t = Math.max(ECHO_SKULL_READ_MS, readMs, leadMs + ECHO_AGAIN_AFTER_MS, base.length ? runLinks(base, leadMs) : 0);
  const linkOf = (index: number): ShoutLink | undefined => links.find((l) => l.fxStart <= index && index < l.fxEnd);
  const held = (b: BuffFx): boolean => !b.damage && !ownedElsewhere?.(b.targetUid);
  repeats.forEach((repeat, i) => {
    const pay = t + ECHO_AGAIN.payout;
    cues.push({ at: t, kind: 'stir', repeat });
    const mine = links.filter((l) => linkOwner.get(l) === i);
    const end = Math.max(pay + ECHO_AGAIN_AFTER_MS, mine.length ? runLinks(mine, pay) : 0);
    const left = new Map(repeat.gains.filter((g) => !ownedElsewhere?.(g.uid)).map((g) => [g.uid, { attack: g.attack, health: g.health }]));
    for (let k = repeat.fxStart; k < repeat.fxEnd; k++) {
      const b = buffs[k];
      if (!b || ownerOf(k) !== i || taken?.has(b)) continue;
      const link = linkOf(k), at = link ? linkAt.get(link)! + linkDeliveryMs(link) : pay;
      buffAt.set(b, at);
      const g = left.get(b.targetUid);
      if (!g || !held(b)) continue;
      const attack = Math.min(g.attack, Math.max(0, b.attack)), health = Math.min(g.health, Math.max(0, b.health));
      g.attack -= attack;
      g.health -= health;
      if (attack > 0 || health > 0) cues.push({ ...land(b, at), kind: 'gain', uid: b.targetUid, attack, health });
    }
    cues.push({ at: pay, kind: 'pay', repeat });
    // What it gave that no record names lands with the ring.
    for (const [uid, g] of left) if (g.attack > 0 || g.health > 0) cues.push({ at: pay + ((uid === repeat.targetUid ? ownShareAfter?.(uid) : undefined) ?? selfLandsAfter?.(uid) ?? 0), kind: 'gain', uid, ...g });
    for (const uid of repeat.arrivals) {
      const zone = zoneOf(uid);
      if (!zone || arriveAt.has(uid)) continue;
      arriveAt.set(uid, pay);
      cues.push({ at: pay, kind: 'arrive', uid, zone });
    }
    t = end;
  });
  // Whatever this action did after the repeats waits for the last of them.
  if (repeats.length) {
    if (late.length) runLinks(late, t);
    const done = Math.max(...repeats.map((r) => r.fxEnd));
    for (let k = done; k < buffs.length; k++) {
      const b = buffs[k]!;
      if (taken?.has(b)) continue;
      const link = linkOf(k), at = link ? linkAt.get(link)! + linkDeliveryMs(link) : t;
      buffAt.set(b, at);
      if (b.sourceUid === undefined && b.kind === 'spell' && ownShareAfter?.(b.targetUid) !== undefined) continue;
      if (held(b) && (b.attack > 0 || b.health > 0)) cues.push({ ...land(b, at), kind: 'gain', uid: b.targetUid, attack: Math.max(0, b.attack), health: Math.max(0, b.health) });
    }
  }
  cues.sort((a, b) => a.at - b.at);
  return { cues, buffAt, linkAt, arriveAt, endMs: Math.max(t, ...cues.map((c) => c.at)) };
}

/** Hold back everything a plan will land: its gains off the shown stats, its new cards out of their rows. */
export function holdShopEchoes(prev: SotHolds, plan: ShopEchoPlan): SotHolds {
  const stats: Record<string, { attack: number; health: number }> = { ...(prev.stats ?? {}) };
  const rows = { board: new Set(prev.board ?? []), hand: new Set(prev.hand ?? []) };
  for (const c of plan.cues) {
    if (c.kind === 'gain') stats[c.uid] = { attack: (stats[c.uid]?.attack ?? 0) + c.attack, health: (stats[c.uid]?.health ?? 0) + c.health };
    else if (c.kind === 'arrive') rows[c.zone].add(c.uid);
  }
  return { ...prev, stats: Object.keys(stats).length ? stats : null, board: rows.board.size ? rows.board : null, hand: rows.hand.size ? rows.hand : null };
}

/** Land one held cue (the same object back when it held nothing, so a render can bail out). */
export function releaseShopEcho(prev: SotHolds, c: ShopEchoCue): SotHolds {
  if (c.kind === 'gain') {
    const stats = releaseSotGain(prev.stats, c.uid, c.attack, c.health);
    return stats === prev.stats ? prev : { ...prev, stats };
  }
  if (c.kind !== 'arrive' || !prev[c.zone]?.has(c.uid)) return prev;
  const row = new Set(prev[c.zone]);
  row.delete(c.uid);
  return { ...prev, [c.zone]: row.size ? row : null };
}

/** The minions the Echo itself summoned: on the board now, not there before, and no repeat's. They stand where the body stood. */
export function shopSlotTakers(before: readonly { uid: string }[], now: readonly { uid: string }[], plan: ShopEchoPlan): string[] {
  const had = new Set(before.map((c) => c.uid));
  return now.flatMap((c) => (had.has(c.uid) || plan.arriveAt.has(c.uid) ? [] : [c.uid]));
}

/** How long a destroyed body's slot stays open for the repeats: until the first new card takes a place, or the last ring closes.
 *  Not at all once the Echo's own summon has `taken` it. */
export function shopSlotOpenMs(plan: ShopEchoPlan, slideMs: number, taken = false): number {
  if (taken) return 0;
  const arrive = plan.cues.find((c) => c.kind === 'arrive' && c.zone === 'board')?.at ?? Infinity;
  const pays = plan.cues.filter((c) => c.kind === 'pay');
  return Math.max(0, Math.min(arrive - slideMs, pays.length ? pays[pays.length - 1]!.at : 0));
}
