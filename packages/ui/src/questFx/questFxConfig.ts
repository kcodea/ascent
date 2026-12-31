import { CARD_INDEX, STORY_ADVENTURES } from '@game/content';

/**
 * QUEST (minion keyword) PRESENTATION: the two moments and how they chain (owner direction 2026-11-29, polish pass 2).
 *
 *   Quest complete   sparks are drawn in, a gold exclamation point SLAMS in over the minion (a flash, the card
 *                    recoils), holds lit (a sheen, glints), then SHATTERS behind a bloom into shards, sparks, a
 *                    shockwave and pale dust
 *   Evolve           the card charges (a ramping shake, light leaking out behind it), squashes, rises by growing off
 *                    its shadow, turns; near edge-on it becomes its new form; the new face opens out behind a bloom
 *                    and a flash, with sparks off its rim and one ring; it drops, squashes, shakes and settles
 *
 * ONE table of times (ms at 1x) for BOTH phases and for everything that must agree: the scene (`questFxScene.ts`),
 * the card's own motion (`evolvePose`), the sounds (`QUEST_SFX_AT`), the combat clock (`choreo/clock.ts`) and the
 * Shop's sequence (`Recruit.tsx`). Combat divides every one by the live fight speed. Retune here only.
 */
export const QUEST_FX = {
  /** Combat: the gap between the beat a Quest filled in and its Quest-complete beat (the hit reads first). */
  leadMs: 140,
  // ── Quest complete ──
  /** Motes are drawn to a point above the minion; the card's rim picks up gold. */
  anticipateMs: 130,
  /** The slam: the mark falls from large to its place. Its last frame is the IMPACT (`arriveAtMs`). */
  slamMs: 110,
  arriveAtMs: 240,
  /** When the mark gathers itself (a short squeeze) before it breaks. */
  squeezeAtMs: 600,
  /** The burst: the mark shatters. */
  burstAtMs: 660,
  /** The Quest-complete BEAT: how long the clock holds it before the next beat (its evolve, or the fight). */
  completeMs: 1000,
  /**
   * How long the completion's picture lives. Round 6 (owner 2026-11-30, "the quest animation to go off first fully,
   * then a discover or whatever would happen after"): it is the beat itself, no longer 1320: every spark, shard, ember
   * and puff of the burst is gone by the time the reward (or the evolve) starts.
   */
  completeSceneMs: 1000,
  // ── Evolve (the segments sum to `evolveMs`) ──
  chargeMs: 400,
  squashMs: 80,
  /** 11 frames, ease-out-back: it rises by growing (see `LIFT_SCALE`), its shadow sliding out from under it. */
  liftMs: 183,
  /** Aloft before the turn: a small wobble, never a dead hold. */
  poiseMs: 50,
  /** The turn is flipOut + edgeHold + flipIn: 14 frames, every one of them a visible change of width. */
  flipOutMs: 112,
  /** One frame edge-on: the card becomes its new form here, behind its own edge. */
  edgeHoldMs: 17,
  flipInMs: 112,
  /** The new face, aloft and clean: this is where the player reads the new card. */
  aloftMs: 250,
  /** 6 frames, ease-in. */
  dropMs: 100,
  /** A 2-frame squash and a settle that rings once. */
  settleMs: 167,
  evolveMs: 1471,
  /** The ring and sparks leave the card this long after the flip back begins. */
  revealAfterEdgeMs: 40,
  evolveSceneMs: 1900,
  /**
   * The done tally (`.stepcounter.questdone`): it POPS on the tick itself (cause), the exclamation lands eight frames
   * later (effect), and at `tallyDelayMs` (the burst) it pops again and collapses with the mark. One-shot, 1100 ms.
   */
  tallyDelayMs: 640,
  tallyFlareMs: 1100,
  /**
   * End of Turn: how long after the tally ticks full the completion starts. 0 (round 6): the tally pops on the tick
   * and the emblem, which shows `slamMs` before it lands, arrives eight frames later. 150 left 17 dead frames.
   */
  eotTallyLeadMs: 0,
} as const;

/** The evolve's landmarks (ms at 1x), derived from the segments above. */
export const EVOLVE_AT = (() => {
  const q = QUEST_FX;
  const squash = q.chargeMs, lift = squash + q.squashMs, poise = lift + q.liftMs, flipOut = poise + q.poiseMs, edge = flipOut + q.flipOutMs;
  const flipIn = edge + q.edgeHoldMs, aloft = flipIn + q.flipInMs, drop = aloft + q.aloftMs, land = drop + q.dropMs;
  return { squash, lift, poise, flipOut, edge, swap: edge + q.edgeHoldMs / 2, flipIn, reveal: flipIn + q.revealAfterEdgeMs, aloft, drop, land, end: land + q.settleMs } as const;
})();

/**
 * THE SOUND CUES: which clip (`audio/fx/<clip>.mp3`), on which visual landmark (ms at 1x), at what level. Each starts on
 * its landmark's own frame (the scene fires it as its clock crosses the time). `evolve-whoosh` leads the lift a little:
 * the take's swell peaks 145 ms in, and that peak belongs on the spring up.
 */
export const QUEST_SFX_AT = {
  complete: [
    { cue: 'quest-shimmer', at: 0, gain: 0.5 },
    { cue: 'quest-arrive', at: QUEST_FX.arriveAtMs, gain: 0.7 },
    { cue: 'quest-burst', at: QUEST_FX.burstAtMs, gain: 0.65 },
  ],
  evolve: [
    { cue: 'evolve-charge', at: 0, gain: 0.55 },
    { cue: 'evolve-whoosh', at: EVOLVE_AT.lift - 70, gain: 0.6 },
    { cue: 'evolve-reveal', at: EVOLVE_AT.reveal, gain: 0.7 },
    { cue: 'evolve-land', at: EVOLVE_AT.land, gain: 0.7 },
  ],
} as const;
export type QuestSfxCue = (typeof QUEST_SFX_AT)['complete' | 'evolve'][number]['cue'];
export const QUEST_SFX_CUES: readonly QuestSfxCue[] = [...QUEST_SFX_AT.complete, ...QUEST_SFX_AT.evolve].map((c) => c.cue);

/** The mark: an exclamation point, painted as one gold emblem (`questFxTextures.ts`). No exclamation art exists. */
export const QUEST_MARK = '!';

let evolveFrom: Map<string, string[]> | null = null;
/**
 * Every Quest evolve in the content, as new form -> EVERY card that evolves into it. Built once, on first use. A list,
 * because a set's fork shares the shipped card's form: Set 5's Silverback and Season 1's both become Kong.
 */
function evolveIndex(): Map<string, string[]> {
  if (evolveFrom) return evolveFrom;
  evolveFrom = new Map();
  for (const def of Object.values(CARD_INDEX)) {
    const r = def.quest?.reward;
    if (r?.kind !== 'evolve') continue;
    const from = evolveFrom.get(r.into);
    if (from) from.push(def.id); else evolveFrom.set(r.into, [def.id]);
  }
  // Fable's Quests are rolled, not printed: his nine legends all come from him.
  for (const a of STORY_ADVENTURES) evolveFrom.set(a.legend, ['pip']);
  return evolveFrom;
}

/**
 * The card that evolved into `into` through its Quest, or undefined when `into` is not a Quest form. Pass `was`, the card
 * the minion is known to have been: several cards can share one form, and the answer is `was` whenever it is one of them
 * (R-EVOLVE-ART-01). Without it the answer is the first such card in the content.
 */
export function questEvolveSource(into: string, was?: string): string | undefined {
  const from = evolveIndex().get(into);
  return was !== undefined && from?.includes(was) ? was : from?.[0];
}

/** Is a transform into `into` a QUEST evolve (as opposed to Tara's ascension or Spirit Pup's transform)? */
export function isQuestEvolveForm(into: string): boolean {
  return evolveIndex().has(into);
}

/** Tests register cards after import: drop the cached index. */
export function resetQuestEvolveIndex(): void {
  evolveFrom = null;
}
