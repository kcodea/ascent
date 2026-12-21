/**
 * START OF TURN BEATS (R-SOT-BEAT-01). Owner 2026-09-26: "this also does not have a start of turn beat, please wire one
 * in and make sure we bake time for the screen wipe transition." Owner 2026-09-27 (every source): "yes they all need
 * their own beat, and the timer/turn shouldnt start until after they complete. also, they need to wait until the
 * transition back from combat finishes."
 *
 * Every Start-of-Turn effect resolves inside `resolveCombat`, which the Shop dispatches while the return-to-shop curtain
 * fully covers the scene (`coveredOut`). Anything played at that moment plays UNDER the blue. So the sim records each
 * Start-of-Turn SOURCE as its own beat (`RunState.sotBeatFx`, gated by `sotBeatFxSeq`; the recorder is
 * `packages/sim/src/sotBeat.ts`) and this module plans how the Shop presents the batch, DOM-free so the timing rules are
 * testable:
 *
 *   · nothing plays until the wipe is fully at rest on a revealed Shop (`sotBeatsMayPlay`), plus a short pad so the
 *     first beat does not land on the reveal's last frame;
 *   · each source gets its OWN beat, in the order the sim applied them: the source pulses first (the hero-power
 *     button, the minion's medallion, the rune / quest badge, the Equipment slot + its body), then every recipient's
 *     gain lands one after another, then every new card arrives (hand, board, shop), then a tail before the next beat;
 *   · everything a beat produced is HELD until its cue: the recipients' shown stats stay at their pre-grant values
 *     (`holdSotGains`, a DELTA off the real stats, so a Shop action taken mid-beat still reads right) and the new cards
 *     stay out of their rows (`holdSotBeats`), each released by the cue that lands it;
 *   · the TURN TIMER does not tick until the whole batch has played (`turnClockMayTick`'s `startOfTurnPlaying`), and
 *     the Shop's offers (a Discover a Start-of-Turn rune raised) open after it too.
 *
 * Presentation only — the run state committed at `resolveCombat`; skipping or missing a beat changes nothing.
 */
import type { SotBeatFx } from '@game/sim';
import { BEAT, BEAT_AFTER_MS } from './drakkoBeat/beatTiming';
import { ECHO_AGAIN, ECHO_AGAIN_AFTER_MS } from './sylusEcho/echoTiming';
import type { WipeState } from './wipeMachine';
import { hornReadMs } from './captainHorn/hornTiming';
import { isHornFx } from './choreo/captainHorn';

/** Breath between the return wipe coming fully to rest and the first Start-of-Turn beat. */
export const SOT_POST_WIPE_PAD_MS = 300;
/** From a beat's source pulse to its first gain landing (the pulse reads first, then the payoff). */
export const SOT_PULSE_LEAD_MS = 260;
/** Between two recipients' gains inside one beat. */
export const SOT_GAIN_STAGGER_MS = 70;
/** After a beat's last gain, before the next beat's pulse. */
export const SOT_BEAT_TAIL_MS = 420;

/** A Start-of-Turn beat may play only on a REVEALED Shop: the recruit phase with the wipe fully idle. */
export function sotBeatsMayPlay(phase: string, wipe: WipeState): boolean {
  return phase === 'recruit' && wipe === 'idle';
}

/** Between two keyword beams inside one beat (the keyword cascade gap, `fx/keywordBeam.ts`). */
export const SOT_KEYWORD_STAGGER_MS = 180;
/** Between two new cards' arrivals inside one beat. */
export const SOT_ARRIVE_STAGGER_MS = 120;
/** A beat with NO consequence on screen (a re-equip, a Discover queued, a charge armed) is its pulse alone, so it gets
 *  a shorter tail: the next source's pulse follows once this one has read. */
export const SOT_QUIET_TAIL_MS = 380;

export type SotArrivalZone = 'hand' | 'board' | 'shop';

type Source = SotBeatFx['source'];
type SotRepeat = NonNullable<SotBeatFx['shoutAgain']>[number] | NonNullable<SotBeatFx['echoAgain']>[number];
export type SotCue =
  | { at: number; kind: 'pulse'; beat: number; source: Source; procs?: SotBeatFx['procs']; equipFx?: SotBeatFx['equipFx'] }
  | { at: number; kind: 'gain'; beat: number; source: Source; uid: string; attack: number; health: number; /** The repeat of Drakko's or Sylus's that gave it. */ repeat?: SotRepeat }
  | { at: number; kind: 'keyword'; beat: number; source: Source; uid: string; keyword: string; index: number }
  | { at: number; kind: 'shopStir'; beat: number; source: Source; /** What this beat gave the Shop's minions (R-SHOP-STIR-01). */ stirs: NonNullable<SotBeatFx['stir']> }
  | { at: number; kind: 'arrive'; beat: number; source: Source; zone: SotArrivalZone; uid: string }
  | { at: number; kind: 'shoutAgain'; beat: number; source: Source; repeat: NonNullable<SotBeatFx['shoutAgain']>[number] }
  | { at: number; kind: 'echoAgain'; beat: number; source: Source; repeat: NonNullable<SotBeatFx['echoAgain']>[number] };

/** A beat's new cards, in the order they land: board first (next to the gains), then the hand, then the shop. */
export function sotArrivals(b: SotBeatFx): { zone: SotArrivalZone; uid: string }[] {
  return [
    ...(b.summons ?? []).map((uid) => ({ zone: 'board' as const, uid })),
    ...(b.handGrants ?? []).map((uid) => ({ zone: 'hand' as const, uid })),
    ...(b.shopAdds ?? []).map((uid) => ({ zone: 'shop' as const, uid })),
  ];
}

/** Warhorn Captain's Shouts behind this gain, one entry per Captain (R-CAPTAIN-HORN-01: an Ancient can set his Shout off here).
 *  With `repeat`, the ones that repeat made go off; without, the ones no repeat did. */
export function sotHornsOn(b: SotBeatFx, uid: string, repeat?: SotRepeat): { uid: string; fires: number }[] {
  const by = new Map<string, number>(), spans = [...(b.shoutAgain ?? []), ...(b.echoAgain ?? [])].flatMap((r) => ('fx' in r ? r.fx : [[r.fxStart, r.fxEnd] as const]).map(([from, to]) => ({ r, from, to })));
  (b.buffFx ?? []).forEach((e, i) => {
    if (e.targetUid !== uid || !isHornFx(e)) return;
    const k = (b.buffFxAt ?? 0) + i, owner = spans.filter((s) => s.from <= k && k < s.to).sort((x, y) => x.to - x.from - (y.to - y.from))[0]?.r;
    if (owner === repeat) by.set(e.sourceUid!, (by.get(e.sourceUid!) ?? 0) + e.shoutFires!);
  });
  return [...by].map(([source, fires]) => ({ uid: source, fires }));
}

/** The cue list for a batch of Start-of-Turn beats, in ms from the moment the wipe came to rest. Every cue sits at or
 *  after `SOT_POST_WIPE_PAD_MS`; beats never overlap (each waits for the previous one's tail), and they play in the
 *  batch's order, which is the order the sim applied them. `durationMs` is when the last beat's tail ends: the moment
 *  the turn (and its timer) may start. An empty batch is 0 — no added delay. */
export function planSotBeats(beats: readonly SotBeatFx[], leadOf?: (b: SotBeatFx) => number | undefined): { cues: SotCue[]; durationMs: number } {
  const cues: SotCue[] = [];
  let t = SOT_POST_WIPE_PAD_MS;
  beats.forEach((b, i) => {
    cues.push({ at: t, kind: 'pulse', beat: i, source: b.source, ...(b.procs ? { procs: b.procs } : {}), ...(b.equipFx?.length ? { equipFx: b.equipFx } : {}) });
    // A beat may need longer between its pulse and its payoff: a Quest paid on this beat plays its whole Quest complete
    // (and evolve) from the pulse, and its reward lands only after that (owner 2026-11-30, `questRewardHold.ts`).
    const lead = Math.max(SOT_PULSE_LEAD_MS, leadOf?.(b) ?? 0);
    const first = t + lead;
    let last = -1;
    // What each repeat a Drakko (R-DRAKKO-BEAT-01) or a Sylus (R-SYLUS-ECHO-AGAIN-01) added gave is that repeat's own: it lands after
    // his beat or his smoke, below. No two repeats claim the same gain (the sim credits the innermost one).
    const repeats = [...(b.shoutAgain ?? []).map((repeat) => ({ kind: 'shoutAgain' as const, repeat })), ...(b.echoAgain ?? []).map((repeat) => ({ kind: 'echoAgain' as const, repeat }))];
    const theirs = new Set(repeats.flatMap((r) => r.repeat.arrivals));
    const gains = repeats.length === 0 ? b.gains : b.gains.map((g) => {
      const mine = repeats.flatMap((r) => r.repeat.gains).filter((x) => x.uid === g.uid);
      return { ...g, attack: Math.max(0, g.attack - mine.reduce((n, x) => n + x.attack, 0)), health: Math.max(0, g.health - mine.reduce((n, x) => n + x.health, 0)) };
    }).filter((g) => g.attack > 0 || g.health > 0);
    const arrivals = sotArrivals(b);
    // What it gave the Shop's minions leaves with its first gain; what a repeat gave leaves with that repeat.
    const stirOf = (r: SotRepeat): NonNullable<SotBeatFx['stir']> => (r.stir ? (b.stir ?? []).slice(r.stir[0] - (b.stirAt ?? 0), r.stir[1] - (b.stirAt ?? 0)) : []);
    const repeated = new Set(repeats.flatMap((r) => stirOf(r.repeat))), stirs = (b.stir ?? []).filter((x) => !repeated.has(x));
    if (stirs.length) { last = first; cues.push({ at: first, kind: 'shopStir', beat: i, source: b.source, stirs }); }
    gains.forEach((g, j) => {
      last = first + j * SOT_GAIN_STAGGER_MS;
      cues.push({ at: last, kind: 'gain', beat: i, source: b.source, uid: g.uid, attack: g.attack, health: g.health });
    });
    // Each keyword the source gave: its beam leaves the source, one after another, after the stat gains.
    const keywordFrom = last < 0 ? first : last + SOT_GAIN_STAGGER_MS;
    (b.keywords ?? []).forEach((k, j) => {
      last = keywordFrom + j * SOT_KEYWORD_STAGGER_MS;
      cues.push({ at: last, kind: 'keyword', beat: i, source: b.source, uid: k.uid, keyword: k.keyword, index: j });
    });
    const arriveFrom = last < 0 ? first : last + SOT_GAIN_STAGGER_MS;
    arrivals.filter((a) => !theirs.has(a.uid)).forEach((a, k) => {
      last = arriveFrom + k * SOT_ARRIVE_STAGGER_MS;
      cues.push({ at: last, kind: 'arrive', beat: i, source: b.source, zone: a.zone, uid: a.uid });
    });
    for (const r of repeats) {
      const { repeat } = r, shout = r.kind === 'shoutAgain';
      const stir = last < 0 ? first : last + (shout ? BEAT_AFTER_MS : ECHO_AGAIN_AFTER_MS), pay = stir + (shout ? BEAT : ECHO_AGAIN).payout;
      last = pay;
      const theirs = stirOf(repeat).filter((x) => repeated.delete(x)); // a repeat inside another: each buff leaves once
      if (theirs.length) cues.push({ at: pay, kind: 'shopStir', beat: i, source: b.source, stirs: theirs });
      cues.push({ at: stir, beat: i, source: b.source, ...r });
      repeat.gains.forEach((g, j) => { last = pay + j * SOT_GAIN_STAGGER_MS; cues.push({ at: last, kind: 'gain', beat: i, source: b.source, ...g, repeat }); });
      const from = last;
      arrivals.filter((a) => repeat.arrivals.includes(a.uid)).forEach((a, k) => { last = from + k * SOT_ARRIVE_STAGGER_MS; cues.push({ at: last, kind: 'arrive', beat: i, source: b.source, zone: a.zone, uid: a.uid }); });
    }
    t = last < 0 ? t + Math.max(SOT_QUIET_TAIL_MS, lead + (lead > SOT_PULSE_LEAD_MS ? SOT_GAIN_STAGGER_MS : 0)) : last + SOT_BEAT_TAIL_MS;
    // …and the beat stays up until every horn in it has sounded.
    for (const c of cues) if (c.beat === i && c.kind === 'gain') t = Math.max(t, c.at + hornReadMs(Math.max(0, ...sotHornsOn(b, c.uid, c.repeat).map((h) => h.fires))));
  });
  return { cues, durationMs: beats.length ? t : 0 };
}

export type SotHeld = Readonly<Record<string, { attack: number; health: number }>>;

/** Add a batch's gains to the held deltas (what the Shop subtracts from the real stats until each gain's cue). */
export function holdSotGains(prev: SotHeld | null, beats: readonly SotBeatFx[]): SotHeld | null {
  const out: Record<string, { attack: number; health: number }> = { ...(prev ?? {}) };
  for (const b of beats) {
    for (const g of b.gains) {
      const cur = out[g.uid] ?? { attack: 0, health: 0 };
      out[g.uid] = { attack: cur.attack + g.attack, health: cur.health + g.health };
    }
    for (const h of (b.stir ?? []).flatMap((x) => x.hits)) {
      const cur = out[h.uid] ?? { attack: 0, health: 0 };
      out[h.uid] = { attack: cur.attack + h.attack, health: cur.health + h.health };
    }
  }
  return Object.keys(out).length ? out : null;
}

/** Release one landed gain from the hold (null once nothing is held). */
export function releaseSotGain(prev: SotHeld | null, uid: string, attack: number, health: number): SotHeld | null {
  const cur = prev?.[uid];
  if (!prev || !cur) return prev;
  const out: Record<string, { attack: number; health: number }> = { ...prev };
  const left = { attack: cur.attack - attack, health: cur.health - health };
  if (left.attack <= 0 && left.health <= 0) delete out[uid];
  else out[uid] = left;
  return Object.keys(out).length ? out : null;
}

/** The stats to SHOW for a board card while a Start-of-Turn gain is held off it (undefined = show the real stats). */
export function sotShownStats(held: SotHeld | null, uid: string, attack: number, health: number): { attack: number; health: number } | undefined {
  const d = held?.[uid];
  return d ? { attack: attack - d.attack, health: health - d.health } : undefined;
}

/** Everything a Start-of-Turn batch holds back until its cue: the stat deltas and the new cards per row. */
export interface SotHolds {
  stats: SotHeld | null;
  hand: ReadonlySet<string> | null;
  board: ReadonlySet<string> | null;
  shop: ReadonlySet<string> | null;
}
export const NO_SOT_HOLDS: SotHolds = { stats: null, hand: null, board: null, shop: null };

const addAll = (prev: ReadonlySet<string> | null, uids: readonly string[]): ReadonlySet<string> | null =>
  uids.length === 0 ? prev : new Set([...(prev ?? []), ...uids]);

/** Hold a whole batch: its gains off the shown stats, its new cards out of their rows. */
export function holdSotBeats(prev: SotHolds, beats: readonly SotBeatFx[]): SotHolds {
  const arrivals = beats.flatMap(sotArrivals);
  return {
    stats: holdSotGains(prev.stats, beats),
    hand: addAll(prev.hand, arrivals.filter((a) => a.zone === 'hand').map((a) => a.uid)),
    board: addAll(prev.board, arrivals.filter((a) => a.zone === 'board').map((a) => a.uid)),
    shop: addAll(prev.shop, arrivals.filter((a) => a.zone === 'shop').map((a) => a.uid)),
  };
}

/** Release one landed cue from the holds (the same object back when it held nothing, so a render can bail out). */
export function releaseSotCue(prev: SotHolds, cue: SotCue): SotHolds {
  if (cue.kind === 'gain') {
    const stats = releaseSotGain(prev.stats, cue.uid, cue.attack, cue.health);
    return stats === prev.stats ? prev : { ...prev, stats };
  }
  if (cue.kind === 'shopStir') {
    const stats = cue.stirs.flatMap((x) => x.hits).reduce((h, x) => releaseSotGain(h, x.uid, x.attack, x.health), prev.stats);
    return stats === prev.stats ? prev : { ...prev, stats };
  }
  if (cue.kind !== 'arrive') return prev;
  const row = prev[cue.zone];
  if (!row?.has(cue.uid)) return prev;
  const next = new Set(row);
  next.delete(cue.uid);
  return { ...prev, [cue.zone]: next.size ? next : null };
}

/** Whether anything is still held (the batch has not fully landed). */
export function sotHolding(h: SotHolds): boolean {
  return !!(h.stats || h.hand?.size || h.board?.size || h.shop?.size);
}
