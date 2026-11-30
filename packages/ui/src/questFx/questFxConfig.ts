import { CARD_INDEX } from '@game/content';

/**
 * QUEST (minion keyword) PRESENTATION: the two moments and how they chain (owner direction 2026-11-29, polish pass 2).
 *
 *   Quest complete   motes gather, an exclamation point SLAMS in over the minion (flash, ring, recoil), holds lit
 *                    (rays, halo, a sheen, sparkles), then SHATTERS into sparks, embers and a low puff of dust
 *   Evolve           the card charges (a ramping shake, light leaking out behind it), squashes, springs up off its
 *                    shadow, flips; at the edge-on instant a seam of light flares and it becomes its new form; the
 *                    new face swings round big with sparks, two rings and a sheen; it drops, squashes and settles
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
  /** How long the last sparks and dust of the completion live (the scene outlives its beat a little). */
  completeSceneMs: 1320,
  // ── Evolve (the segments sum to `evolveMs`) ──
  chargeMs: 400,
  squashMs: 80,
  /** 12 frames, ease-out-back. */
  liftMs: 200,
  /** Aloft before the turn: a small wobble, never a dead hold. */
  poiseMs: 50,
  /** The turn is flipOut + edgeHold + flipIn: 16 frames, fastest through edge-on. */
  flipOutMs: 125,
  /** One frame edge-on: the card becomes its new form here, behind its own edge. */
  edgeHoldMs: 17,
  flipInMs: 125,
  /** The new face, aloft and clean: this is where the player reads the new card. */
  aloftMs: 280,
  /** 6 frames, ease-in. */
  dropMs: 100,
  /** A 2-frame squash and a 6-frame settle. */
  settleMs: 135,
  evolveMs: 1512,
  /** The ring and sparks leave the card this long after the flip back begins. */
  revealAfterEdgeMs: 40,
  evolveSceneMs: 1980,
  /** The done tally's pop and collapse (`.stepcounter.questdone`): it waits `tallyDelayMs` (the burst), then plays. */
  tallyDelayMs: 640,
  tallyFlareMs: 1100,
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

/** The mark: the "!" glyph of the card-name font, painted in layers (`questFxTextures.ts`). No exclamation art exists. */
export const QUEST_MARK = '!';

let evolveFrom: Map<string, string> | null = null;
/** Every Quest evolve in the content, as new form -> the card that evolves into it. Built once, on first use. */
function evolveIndex(): Map<string, string> {
  if (evolveFrom) return evolveFrom;
  evolveFrom = new Map();
  for (const def of Object.values(CARD_INDEX)) {
    const r = def.quest?.reward;
    if (r?.kind === 'evolve' && !evolveFrom.has(r.into)) evolveFrom.set(r.into, def.id);
  }
  return evolveFrom;
}

/** The card that evolves into `into` through its Quest, or undefined when `into` is not a Quest form. */
export function questEvolveSource(into: string): string | undefined {
  return evolveIndex().get(into);
}

/** Is a transform into `into` a QUEST evolve (as opposed to Tara's ascension or Spirit Pup's transform)? */
export function isQuestEvolveForm(into: string): boolean {
  return evolveIndex().has(into);
}

/** Tests register cards after import: drop the cached index. */
export function resetQuestEvolveIndex(): void {
  evolveFrom = null;
}
