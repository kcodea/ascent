import { pixiFx } from './pixiFx';
import { ASCEND_PRESETS } from './ascendPresets';
import { canPlayDefs, playDef } from './fx/playDef';
import { QUEST_COMPLETE_WORD, QUEST_FX } from './questFxConfig';
import { combatHeld } from './combatHold';
import { pointToStage, stageHost } from './stage';
import { onCombatHardStop } from './combatHardStop';

/**
 * QUEST (minion keyword): the two authored moments, played the SAME way in the Shop and in combat (both sides).
 *
 * Each function fires one committed def (`fx/defs/minion-*.json`) on a card the caller has already measured. They are
 * fire-and-forget one-shots: `playDef` owns the ticker, the containers and the teardown, honours the fight's speed
 * and a Skip, and draws nothing once combat is hard-stopped. Nothing here keeps a timer or reads layout per frame.
 *
 * The caller measures ONCE and passes the box, so this module never touches the DOM for geometry. `box` is the card's
 * resting rect in screen px (centre + size).
 */
export interface QuestFxBox { cx: number; cy: number; w: number; h: number }

/**
 * The defs are authored against a BOARD TILE this wide (screen px): the compact arched minion at a 1080p-class stage.
 * Not `cardFxScale` (222, the plated card): these effects wrap the board tile, so they size from the tile they are on.
 */
const QUEST_REF_TILE_W = 128;
const cardFxScale = (w: number): number => (Number.isFinite(w) && w > 0 ? Math.max(0.5, Math.min(2.5, w / QUEST_REF_TILE_W)) : 1);

/** Where the tally sits under a card: the step counter's place (`.stepcounter`, `bottom: -53px` at stage scale). */
const tallyPoint = (b: QuestFxBox): { x: number; y: number } => ({ x: b.cx, y: b.cy + b.h / 2 + b.h * 0.2 });

/**
 * QUEST COMPLETE. The tally under the card draws its light in, pours it up into the minion, and the minion answers
 * with a gold crown of sparks and two rings. Anchors: `source` = the tally, `target` = the card's centre, so the def's
 * travel layer runs tally -> minion. Returns false when nothing could play (headless, defs not ready).
 */
export function playQuestComplete(uid: string, box: QuestFxBox, opts: { word?: boolean } = {}): boolean {
  if (opts.word !== false) spawnQuestWord(box);
  if (!canPlayDefs()) return false;
  const target = { x: box.cx, y: box.cy };
  return playDef('minion-quest-complete', { source: tallyPoint(box), target, cursor: target }, { scale: cardFxScale(box.w), uids: { source: uid, target: uid } }) !== null;
}

/** The point above a card an evolve's light climbs to. */
const risePoint = (b: QuestFxBox): { x: number; y: number } => ({ x: b.cx, y: b.cy - b.h * 1.15 });

/**
 * EVOLVE, part one: THE GATHER. Light is drawn in from around the card and the card tightens. It ends on the swap:
 * the caller shows the new form `QUEST_FX.gatherMs` after this starts (combat: the `ascend` beat's frame commit; the
 * Shop: releasing its identity hold) and calls `playEvolve` at that instant.
 */
export function playEvolveGather(uid: string, box: QuestFxBox): boolean {
  if (!canPlayDefs()) return false;
  const source = { x: box.cx, y: box.cy };
  return playDef('minion-evolve-gather', { source, target: source, cursor: source }, { scale: cardFxScale(box.w), uids: { source: uid, target: uid } }) !== null;
}

/**
 * EVOLVE, part two: THE NEW FORM. Called on the frame the card swaps. Tara's ascension bloom (the same
 * `pixiFx.flashBloom` her transform uses, here white and larger) masks the swap; over it the authored def throws a
 * column of light up through the card, a burst and two rings, and the new card lands with a pop.
 */
export function playEvolve(uid: string, box: QuestFxBox): boolean {
  const k = cardFxScale(box.w);
  const tara = ASCEND_PRESETS.default!;
  if (combatHeld()) return false;
  pixiFx.flashBloom(box.cx, box.cy, { flashSize: tara.flashSize * 1.25 * k, flashMs: 520, flashAlpha: 1, colorGlow: '#f4fbff', blend: 'screen' });
  if (!canPlayDefs()) return false;
  const source = { x: box.cx, y: box.cy };
  return playDef('minion-evolve', { source, target: risePoint(box), cursor: source }, { scale: k, uids: { source: uid, target: uid } }) !== null;
}

/**
 * The "Quest complete" label: one short line that floats up off the card and fades (`.questword`, styles.css; a
 * one-shot transform / opacity animation). A plain fixed element in the stage, removed when its animation ends or
 * after `QUEST_FX.wordMs` whichever comes first, so a hidden tab or a Skip can never leave it behind. Does nothing
 * when `QUEST_COMPLETE_WORD` is empty.
 */
export function spawnQuestWord(box: QuestFxBox): void {
  if (!QUEST_COMPLETE_WORD || typeof document === 'undefined' || combatHeld()) return;
  const el = document.createElement('div');
  el.className = 'questword';
  el.textContent = QUEST_COMPLETE_WORD;
  el.setAttribute('aria-hidden', 'true');
  // Mounted in the stage (it scales and z-orders with the game), so its place is in stage px.
  const at = pointToStage(box.cx, box.cy - box.h * 0.62);
  el.style.left = `${Math.round(at.x)}px`;
  el.style.top = `${Math.round(at.y)}px`;
  let gone = false;
  const remove = (): void => { if (gone) return; gone = true; clearTimeout(timer); el.remove(); live.delete(remove); };
  const timer = setTimeout(remove, QUEST_FX.wordMs + 120);
  el.addEventListener('animationend', remove, { once: true });
  live.add(remove);
  stageHost().appendChild(el);
}

const live = new Set<() => void>();
/** Remove every "Quest complete" label still on screen (a fight ending or being skipped past). */
export function clearQuestWords(): void {
  for (const remove of [...live]) remove();
}
// End Combat / Return to Shop: nothing from the fight may stay on screen (R-COMBAT-HARDSTOP-01).
onCombatHardStop(clearQuestWords);
