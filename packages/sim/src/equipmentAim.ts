import { CARD_INDEX, EQUIPMENT_INDEX, type EquipmentDefinition } from '@game/content';
import { isTribe } from './recruit';
import { selectedEquipment } from './equipment';
import { shopOfferIsMinion } from './cascadesDemonsDragons';
import { handCap, type BoardCard, type RunState, type ShopCard } from './state';

/**
 * ── THE ONE EQUIPMENT AIM RULE (Cascades, 2026-11-29) ────────────────────────────────────────────────────
 *
 * What an aimed Equipment may be pointed at, in ONE place. The reducer's `activateEquipment`, the Shop's aim picker,
 * the bots' view of the board and the out-of-slot random fire (`fireEquipmentFree`) all ask `equipmentAimStepLegal`,
 * so they cannot disagree: whatever the picker lights the reducer accepts, and nothing else.
 *
 * An aim is one or two STEPS:
 *  - step one (`firstUid` absent): `targetMode: 'shop'` takes a MINION offer standing in the Shop row (Napkin; never
 *    a spell or a Ruby). `targetMode: 'friendly'` takes a board minion, of the Equipment's `targetTribe` when it names
 *    one (Treat Bag, Leash: a Beast; Soul Jar: a Demon; All-types and added types count), and never of its
 *    `targetNotTribe` (Culling Knife: a non-Beast, so an All-types minion is refused).
 *  - step two (`firstUid` given, `secondTarget` Equipment only): a DIFFERENT friendly board minion, of any type. No
 *    Equipment uses it today; the general capability stays.
 *  - a RANDOM second body (`randomSecond`, Culling Knife's heir, owner 2026-11-30) is not an aim: the player aims the
 *    first target only and the reducer draws the heir from `equipmentRandomSecondPool` with the run's seeded RNG. A
 *    first aim whose pool is empty is not legal (a lone Beast cannot be culled), so nothing lights and nothing is paid.
 * The body that GRANTED the Equipment is a legal aim whenever it is a viable target like any other (R-EQUIP-AIM-03,
 * owner 2026-12-15: Fetch may Treat Bag itself), except for the Leash and Disperse (`neverItsGranter`; R-EQUIP-COPIES-01, R-EQUIP-DISPERSE-01). Only a RANDOM second pick still skips the granter (R-TARGET-03). A
 * hand-bound Equipment (`needsHandRoom`, Leash) has no legal aim while the hand is full. An untargeted Equipment has nothing to aim at.
 */
type AimRun = Pick<RunState, 'board' | 'shop' | 'hand' | 'runeforgeOffer' | 'questRecurringEndOfTurn' | 'runeFiveBanners' | 'runeStrangeCaravanEot' | 'runeLapidary' | 'runeCrucibleChoir'>;
type AimDef = Pick<EquipmentDefinition, 'targetMode' | 'targetTribe' | 'targetNotTribe' | 'targetNotGolden' | 'secondTarget' | 'randomSecond' | 'needsHandRoom' | 'needsShopMinion' | 'needsEndOfTurn' | 'mayTargetSelf' | 'neverItsGranter'>;

/** A hand-bound Equipment (`needsHandRoom`) cannot be used at all while the hand is full. */
function handBlocks(run: AimRun, def: AimDef): boolean {
  // Napkin (`needsShopMinion`): nothing in the Shop to eat, so no use (the same refusal, before anything is paid).
  if (def.needsShopMinion && !run.shop.some((o) => shopOfferIsMinion(o))) return true;
  // Shriek (`needsEndOfTurn`): no End of Turn effect to trigger, so no use.
  if (def.needsEndOfTurn && !run.board.some((c) => CARD_INDEX[c.cardId]?.effects.some((e) => e.on === 'endOfTurn'))
    && !run.questRecurringEndOfTurn?.length && !run.runeFiveBanners && !run.runeStrangeCaravanEot && !run.runeLapidary && !run.runeCrucibleChoir) return true;
  return !!def.needsHandRoom && run.hand.length >= handCap(run);
}

/** May `def`, granted by the bodies `sourceUids`, take `uid` as this step of its aim? See the header. */
export function equipmentAimStepLegal(run: AimRun, def: AimDef, sourceUids: readonly string[], uid: string, firstUid?: string | null): boolean {
  if (handBlocks(run, def)) return false;
  const second = firstUid !== undefined && firstUid !== null;
  if (def.targetMode === 'shop') return !second && shopOfferIsMinion(run.shop.find((o) => o.uid === uid));
  if (def.targetMode !== 'friendly') return false;
  const card = run.board.find((c) => c.uid === uid);
  if (!card) return false;
  // R-EQUIP-AIM-03 (owner 2026-12-15): the body that GRANTED the Equipment is a legal aim whenever it passes the same
  // checks as any other minion. The exceptions (`neverItsGranter`) are the Leash
  // (owner 2026-12-15: a returned Houndmaster replayed would pay the Leash its charge back, forever) and Disperse
  // (owner 2026-12-27: Everything giving itself its own stats doubled it every use).
  if (def.neverItsGranter && sourceUids.includes(uid)) return false;
  if (second) return !!def.secondTarget && uid !== firstUid; // the heir: any OTHER friendly minion
  if (def.targetTribe && !isTribe(card, def.targetTribe)) return false;
  if (def.targetNotTribe && isTribe(card, def.targetNotTribe)) return false; // Culling Knife: "a friendly non-Beast"
  if (def.targetNotGolden && card.golden) return false; // Leash: never a Gilded minion (owner 2026-12-15)
  return !def.randomSecond || equipmentRandomSecondPool(run, def, sourceUids, uid).length > 0;
}

/**
 * The bodies a `randomSecond` Equipment (Culling Knife) may hand its second half to once `firstUid` is aimed: every
 * friendly board minion except the aimed one and, unless `mayTargetSelf`, the granting body (R-TARGET-03: a random
 * pick never lands on the source). Board order; the caller draws one off the run cursor.
 */
export function equipmentRandomSecondPool(run: Pick<RunState, 'board'>, def: Pick<EquipmentDefinition, 'mayTargetSelf' | 'randomSecondTribe'>, sourceUids: readonly string[], firstUid: string): BoardCard[] {
  // `randomSecondTribe` (Culling Knife, owner 2026-12-15): only that type takes the second half.
  return run.board.filter((c) => c.uid !== firstUid && (def.mayTargetSelf || !sourceUids.includes(c.uid)) && (!def.randomSecondTribe || isTribe(c, def.randomSecondTribe)));
}

/** A whole aim, resolved: the bodies an activation will act on. */
export interface ResolvedEquipmentAim { target?: BoardCard; target2?: BoardCard; shopTarget?: ShopCard }

/**
 * Resolve a whole activation's aim (`targetUid`, and `targetUid2` for a two-aim Equipment) through the step rule.
 * `null` = the aim is not legal, so the activation never happened: no Gold, no charge. An untargeted Equipment
 * resolves to nothing (and is still refused by a full hand when it is hand-bound).
 */
export function resolveEquipmentAim(run: AimRun, def: AimDef, sourceUids: readonly string[], aim: { targetUid?: string; targetUid2?: string }): ResolvedEquipmentAim | null {
  if (handBlocks(run, def)) return null;
  if (def.targetMode === 'none') return {};
  if (!aim.targetUid || !equipmentAimStepLegal(run, def, sourceUids, aim.targetUid)) return null;
  if (def.targetMode === 'shop') return { shopTarget: run.shop.find((o) => o.uid === aim.targetUid) };
  const target = run.board.find((c) => c.uid === aim.targetUid);
  if (!def.secondTarget) return { target };
  if (!aim.targetUid2 || !equipmentAimStepLegal(run, def, sourceUids, aim.targetUid2, aim.targetUid)) return null;
  return { target, target2: run.board.find((c) => c.uid === aim.targetUid2) };
}

/**
 * Can the SELECTED Equipment be aimed at `uid` right now? The aim picker's question: it lights up exactly these.
 * `firstUid` is the held first pick of a two-aim Equipment (Culling Knife), which makes this the second step.
 */
export function equipmentAimLegal(run: AimRun & Pick<RunState, 'equipment'>, uid: string, firstUid?: string | null): boolean {
  const held = selectedEquipment(run);
  const def = held ? EQUIPMENT_INDEX[held.equipmentId] : undefined;
  return !!held && !!def && equipmentAimStepLegal(run, def, held.sourceUids, uid, firstUid);
}

/**
 * R-EQUIP-NO-AIM-01 (Mike's live report 2026-12-21: "the Culling Knife isn't doing anything"): does the SELECTED
 * Equipment have anything to aim at right now? An untargeted one always does. A targeted one needs at least one
 * legal first pick (and, for a two-aim one, a different legal second pick). The slot asks this before it reads as
 * ready, so a press never opens an aim that can light nothing (Umbra as the only Beast: no heir, so no legal aim).
 */
export function equipmentHasLegalAim(run: AimRun & Pick<RunState, 'equipment'>): boolean {
  const held = selectedEquipment(run);
  const def = held ? EQUIPMENT_INDEX[held.equipmentId] : undefined;
  if (!held || !def) return false;
  if (def.targetMode === 'none') return !handBlocks(run, def);
  const { first, second } = equipmentAimTargets(run, def, held.sourceUids);
  if (!def.secondTarget) return first.length > 0;
  return first.some((a) => second.some((b) => b !== a));
}

/**
 * Every legal aim of one Equipment, in board / Shop order: `first` are the step-one picks, `second` the bodies a
 * two-aim Equipment may take as its second pick (the caller pairs them, skipping a body with itself). The bots' view
 * carries these lists, so a bot proposes exactly what the reducer accepts.
 */
export function equipmentAimTargets(run: AimRun, def: AimDef, sourceUids: readonly string[]): { first: string[]; second: string[] } {
  const row: readonly { uid: string }[] = def.targetMode === 'shop' ? run.shop : run.board;
  const first = row.filter((c) => equipmentAimStepLegal(run, def, sourceUids, c.uid)).map((c) => c.uid);
  // The second step's own rule does not depend on WHICH body was picked first, only that it is a different one.
  const second = def.secondTarget ? run.board.filter((c) => equipmentAimStepLegal(run, def, sourceUids, c.uid, '')).map((c) => c.uid) : [];
  return { first, second };
}
