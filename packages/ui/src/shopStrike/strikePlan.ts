/**
 * SHOP HITS, their times (R-FX-SHOP-STRIKE-01, owner 2026-12-26: "we need hit numbers and animations"). Your own minions can be hurt in
 * the Shop: a Fel Spikes that dies there sprays your non-Demons, a Gasket made to Rally there burns them. The run has already
 * committed when any of it is drawn, so this says when each part of it shows, in the order a fight shows it:
 *
 *   the source dies and its skull reads (`skull`), or its Rally is called (`forced`) → its volley leaves → the volley LANDS: every
 *   number, every loss of Health and every death it caused, in that moment → whatever answered it (a Theo Ruby, a Rad Rachel buff).
 *
 * A minion the volley kills stands until it is hit, and if its own Echo sprays too, that spray waits for that death.
 *
 * PURE: no DOM, no clock. One planner for a Shop action (`Recruit.tsx`) and for an End of Turn beat (`compileTimeline.ts`).
 */
import type { RunState } from '@game/sim';

type BuffFx = RunState['recruitBuffFx'][number];
/** A record of a hit that stays, as opposed to a buff or a self-damaging Beast's dip. */
export const isShopStrike = (e: Pick<BuffFx, 'strike' | 'damage'>): boolean => e.strike !== undefined && (e.damage ?? 0) > 0;

export const STRIKE = {
  /** From a body's death (or its Echo going off) to its volley: the skull reads first. Combat's `ECHO_LAUNCH_DELAY_MS`. */
  skull: 400,
  /** From a forced Rally to its volley. Combat's `ECHO_RALLY_LAUNCH_DELAY_MS`. */
  forced: 120,
  /** Between two volleys of one source (a Gilded Gasket). Combat's `ECHO_PASS_GAP_MS`. */
  passGap: 240,
  /** Between two bodies that die on their own in one action (`DESTROY_BEAT.staggerMs`). */
  stagger: 110,
  /** After the last hit, this long before anything answers it. */
  read: 60,
  /** After a hit that killed, the row stays open this long, and the dead minion's number is gone by the time it has closed over its slot. */
  fallen: 260,
} as const;

/** One hit, from whichever record carries it. */
export interface StrikeHit { volley: number; sourceUid?: string; cardId: string; uid: string; damage: number; /** It may not land before this (a repeat's own moment). */ notBefore?: number }
export interface StrikeVolley { volley: number; sourceUid?: string; cardId: string; launchAt: number; contactAt: number; hits: { uid: string; damage: number }[] }
export interface StrikePlan {
  volleys: StrikeVolley[];
  /** When each body that left the board dies: a struck one as its last hit lands. */
  deathAt: Map<string, number>;
  /** …and of those, the ones a hit killed: they stand until then. */
  struckAt: Map<string, number>;
  /** When the last volley lands. */
  landedAt: number;
}

export interface StrikeInput {
  hits: readonly StrikeHit[];
  /** The bodies that left the board, in order. */
  deaths: readonly string[];
  /** The minions whose Echo went off: their volley follows a skull. */
  echoed: ReadonlySet<string>;
  /** How long a card's volley takes from leaving to landing. */
  travelOf: (cardId: string) => number;
  /** Nothing starts before this (the fall of the minion whose play it is). */
  leadMs?: number;
  /** Rapid input: every wait is dropped, only the flight is left. */
  rapid?: boolean;
}

export function planShopStrikes({ hits, deaths, echoed, travelOf, leadMs = 0, rapid = false }: StrikeInput): StrikePlan | null {
  if (hits.length === 0) return null;
  const struck = new Set(hits.map((h) => h.uid)), deathAt = new Map<string, number>(), struckAt = new Map<string, number>();
  let k = 0;
  for (const uid of deaths) if (!struck.has(uid) && !deathAt.has(uid)) deathAt.set(uid, leadMs + k++ * STRIKE.stagger);
  const dying = new Set(deaths), volleys: StrikeVolley[] = [], last = new Map<string, number>();
  for (const n of [...new Set(hits.map((h) => h.volley))].sort((a, b) => a - b)) {
    const mine = hits.filter((h) => h.volley === n), { sourceUid, cardId } = mine[0]!, key = sourceUid ?? cardId;
    const died = sourceUid === undefined ? undefined : deathAt.get(sourceUid);
    const wait = rapid ? 0 : died !== undefined || (sourceUid !== undefined && echoed.has(sourceUid)) ? STRIKE.skull : STRIKE.forced;
    const before = last.get(key), travel = travelOf(cardId);
    let launchAt = (died ?? leadMs) + wait;
    if (before !== undefined && !rapid) launchAt = Math.max(launchAt, before + STRIKE.passGap);
    launchAt = Math.max(launchAt, Math.max(...mine.map((h) => h.notBefore ?? 0)) - travel);
    last.set(key, launchAt);
    const contactAt = launchAt + travel;
    volleys.push({ volley: n, ...(sourceUid !== undefined ? { sourceUid } : {}), cardId, launchAt, contactAt, hits: mine.map((h) => ({ uid: h.uid, damage: h.damage })) });
    for (const h of mine) if (dying.has(h.uid)) {
      const at = Math.max(struckAt.get(h.uid) ?? 0, contactAt);
      struckAt.set(h.uid, at);
      deathAt.set(h.uid, at);
    }
  }
  return { volleys, deathAt, struckAt, landedAt: Math.max(...volleys.map((v) => v.contactAt)) };
}

/** The hits among a Shop action's records. */
export const strikeHits = (records: readonly BuffFx[], notBefore?: (e: BuffFx) => number | undefined): StrikeHit[] =>
  records.filter(isShopStrike).map((e) => {
    const at = notBefore?.(e);
    return { volley: e.strike!, ...(e.sourceUid ? { sourceUid: e.sourceUid } : {}), cardId: e.sourceCardId, uid: e.targetUid, damage: e.damage!, ...(at !== undefined ? { notBefore: at } : {}) };
  });

/** One Shop action's hits. `skip`: records another moment plays (a Start of Turn beat's). */
export function planRunStrikes(run: Pick<RunState, 'recruitBuffFx' | 'shopDeathFx'>, opts: { travelOf: StrikeInput['travelOf']; leadMs?: number; rapid?: boolean; notBefore?: (e: BuffFx) => number | undefined; skip?: (e: BuffFx) => boolean }): StrikePlan | null {
  const mine = run.recruitBuffFx.filter((e) => isShopStrike(e) && !opts.skip?.(e));
  if (mine.length === 0) return null;
  const cues = run.shopDeathFx ?? [];
  return planShopStrikes({
    hits: strikeHits(mine, opts.notBefore), deaths: cues.filter((c) => c.kind === 'death').map((c) => c.uid),
    echoed: new Set(cues.filter((c) => c.kind === 'echo').map((c) => c.uid)), travelOf: opts.travelOf, leadMs: opts.leadMs, rapid: opts.rapid,
  });
}
