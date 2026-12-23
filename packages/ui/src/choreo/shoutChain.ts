import { PRESENTATION_POLICIES } from '@game/core';
import { CARD_INDEX } from '@game/content';
import type { RunState } from '@game/sim';
import { CHAIN_LINK_PACING } from '../choreographer/compileTimeline';
import { hornReadMs } from '../captainHorn/hornTiming';
import { isHornFx } from './captainHorn';
import { DAWNCLAW_ID, WRAP } from '../dawnclawWrap/wrapTiming';
import { ECHO_BURST_MS } from '../grimSkull/skullTiming';

/**
 * SHOUT CHAIN IN THE SHOP (R-SHRIEKER-BEATS-01, owner 2026-10-10: "dawnclaw and mykel should also do one at a time").
 *
 * A mid-turn Shop action does not play the beat batch (only End of Turn does), so the Shop presents the same chain
 * from the sim's `shoutLinkFx` records: link k starts at `k × slot`, the trigger-er's tribe tendril flies to the
 * Shout's owner, and that fire's own buff records (`recruitBuffFx[fxStart, fxEnd)`) play at the link's delivery.
 * The slot and delivery are the compiler's `CHAIN_LINK_PACING`, so a Shop chain and an End-of-Turn chain read alike.
 *
 * Warhorn Captain's link lasts as long as its horn (once per fire, R-CAPTAIN-HORN-01): the next link waits for it.
 *
 * Dawnclaw calls BOTH neighbours at once (R-DAWNCLAW-WRAP-01, owner 2026-12-20: "the effect needs to happen at the same time for
 * both. Both sides need to happen."): the k-th fire on its left and the k-th on its right are one call, so their links share one
 * time, a Gilded one's second call starts `WRAP.again` after the first, and each fire's buffs land at the call's hit.
 *
 * PURE: no DOM, no clock. The caller schedules the times and draws.
 */
export type ShoutLink = NonNullable<RunState['shoutLinkFx']>[number];
type BuffFx = RunState['recruitBuffFx'][number];

export const SHOP_CHAIN_SLOT_MS = CHAIN_LINK_PACING.completionMs + CHAIN_LINK_PACING.recoveryMs;

export interface PlannedShoutLink {
  link: ShoutLink;
  /** When the tendril leaves the trigger-er, ms from now. */
  linkAtMs: number;
  /** When this fire's buffs play, ms from now (after the tendril has landed). */
  buffAtMs: number;
  /** This fire's buff records (the caller's filters already applied). */
  buffs: BuffFx[];
  /** One of Dawnclaw's calls (R-DAWNCLAW-WRAP-01): its times are from the action, any lead for its destroy already in them. */
  wrap?: true;
}

/** Dawnclaw's fires, paired into calls: for each link of a run of one Dawnclaw's fires, which call it belongs to (0, 1, …), and
 *  how many calls the run makes. A link that is not one of Dawnclaw's is not in the map. */
export function dawnclawCallsOf(links: readonly ShoutLink[]): Map<ShoutLink, { call: number; calls: number; run: number }> {
  const out = new Map<ShoutLink, { call: number; calls: number; run: number }>();
  for (let i = 0; i < links.length;) {
    const first = links[i]!;
    if (first.fromCardId !== DAWNCLAW_ID) { i++; continue; }
    // The run: one neighbour's fires, then the other's, until anything else.
    let j = i, other: string | null = null;
    const seen = { [first.toUid]: 0 } as Record<string, number>;
    const run: { link: ShoutLink; k: number }[] = [];
    for (; j < links.length; j++) {
      const l = links[j]!;
      if (l.fromCardId !== DAWNCLAW_ID || l.fromUid !== first.fromUid) break;
      if (l.toUid !== first.toUid) { if (other === null) other = l.toUid; else if (l.toUid !== other) break; }
      else if (other !== null) break; // the first neighbour again: the Echo went off again
      const k = seen[l.toUid] ?? 0;
      seen[l.toUid] = k + 1;
      run.push({ link: l, k });
    }
    const calls = Math.max(...Object.values(seen));
    for (const r of run) out.set(r.link, { call: r.k, calls, run: i });
    i = j;
  }
  return out;
}
/** `planShoutChain`'s `wrapLead` for a Shop action: a Dawnclaw this action destroyed calls once its Echo skull has burst. */
export const wrapLeadOn = (board: readonly { uid: string }[]) => (fromUid: string): number => (board.some((c) => c.uid === fromUid) ? 0 : ECHO_BURST_MS);
/** When a link's Shout lands after its link leaves: a Dawnclaw call's at its hit, everyone else's when its tendril lands. */
export const linkDeliveryMs = (link: ShoutLink): number => (link.fromCardId === DAWNCLAW_ID ? WRAP.hit : CHAIN_LINK_PACING.deliveryMs);
/** The times of a run of links from `from` (Sylus's repeats lay their links out with it): each link's start, and the end. */
export function chainLinkTimes(links: readonly ShoutLink[], from: number): { at: Map<ShoutLink, number>; end: number } {
  const calls = dawnclawCallsOf(links), at = new Map<ShoutLink, number>();
  let t = from, callFrom = from, inRun = -1;
  links.forEach((l) => {
    const c = calls.get(l);
    if (!c) { at.set(l, t); t += SHOP_CHAIN_SLOT_MS; return; }
    if (c.run !== inRun) { inRun = c.run; callFrom = t; }
    at.set(l, callFrom + c.call * WRAP.again);
    t = Math.max(t, callFrom + (c.calls - 1) * WRAP.again + SHOP_CHAIN_SLOT_MS);
  });
  return { at, end: t };
}

/** `beats`: the plan of the repeats a Drakko added this action (`drakkoBeatShop.ts`): the links leave room for them, and what
 *  a repeat gave is left to its own beat. `wrapLead`: when a Dawnclaw's first call may start, ms from the action (after its Echo
 *  skull bursts, when it was destroyed). */
export function planShoutChain(links: readonly ShoutLink[], recruitBuffFx: readonly BuffFx[], beats?: { linkAt: ReadonlyMap<ShoutLink, number>; owned: ReadonlySet<BuffFx> } | null, wrapLead?: (fromUid: string) => number): { links: PlannedShoutLink[]; claimed: Set<BuffFx> } {
  const claimed = new Set<BuffFx>();
  const calls = dawnclawCallsOf(links);
  let at = 0, callFrom = 0, inRun = -1;
  const out = links.map((link): PlannedShoutLink => {
    const buffs = recruitBuffFx.slice(link.fxStart, link.fxEnd).filter((b) => !beats?.owned.has(b));
    for (const b of buffs) claimed.add(b);
    const horn = hornReadMs(buffs.reduce((n, b) => (isHornFx(b) ? Math.max(n, b.shoutFires!) : n), 0));
    const c = beats?.linkAt.has(link) ? undefined : calls.get(link);
    if (c) {
      // One of Dawnclaw's calls: both neighbours at the same time.
      if (c.run !== inRun) { inRun = c.run; callFrom = Math.max(at, wrapLead?.(link.fromUid) ?? 0); }
      const linkAtMs = callFrom + c.call * WRAP.again;
      at = Math.max(at, linkAtMs + Math.max(SHOP_CHAIN_SLOT_MS, horn > 0 ? WRAP.hit + horn : 0), callFrom + (c.calls - 1) * WRAP.again + SHOP_CHAIN_SLOT_MS);
      return { link, linkAtMs, buffAtMs: linkAtMs + WRAP.hit, buffs, wrap: true };
    }
    const linkAtMs = beats?.linkAt.get(link) ?? at;
    at = linkAtMs + Math.max(SHOP_CHAIN_SLOT_MS, horn > 0 ? CHAIN_LINK_PACING.deliveryMs + horn : 0);
    return { link, linkAtMs, buffAtMs: linkAtMs + CHAIN_LINK_PACING.deliveryMs, buffs };
  });
  return { links: out, claimed };
}

/**
 * Does this card trigger Shouts as a CHAIN (an effect whose registry entry is `children: 'sequential'` — Dawnclaw and
 * Ryme's Echo, High King Mykel, Shrieker, Moira)? Read off the registry by `factory:<do>:<on>`, the same key gameplay
 * stamps, so a future card on one of those factories inherits the tendril and nothing is keyed by card id. Combat
 * reads it to draw the trigger-er's tendril on each `shout` re-fire moment.
 */
export function isShoutChainTrigger(cardId: string | null | undefined): boolean {
  const def = cardId ? CARD_INDEX[cardId] : undefined;
  return !!def?.effects.some((e) => PRESENTATION_POLICIES[`factory:${e.do}:${e.on}`]?.children === 'sequential');
}
