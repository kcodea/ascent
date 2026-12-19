/**
 * GRIM'S ECHO IN THE SHOP (R-GRIM-SKULL-01). A Shop action commits everything at once, so his gifts are read back out of the
 * action's buff records, one Echo at a time, and played one after another: each number waits for its own shard.
 */
import { steppedRevealPlan } from '../choreo/sourceCascade';
import { driveRollSegment } from '../fx/combatBuffRoll';
import { shopInputRapid } from '../fx/actionPressure';
import { holdStat } from '../fx/statHold';
import { holdSlides } from '../rowSlide';
import { breakSkull, clearGrimSkulls, echoBurstIn, shopRow, shopSlot, shopTarget, takeEchoSkulls } from './skullFx';
import { GRIM_ID, SKULL } from './skullTiming';

/** The part of a Shop buff record this needs (`BuffFxEvent`). */
export interface ShopGift { sourceUid?: string; targetUid: string; attack: number; health: number; sourceCardId: string; kind: string; spellId?: string; damage?: number; ancient?: string }
/** Is this record a Beast taking its share of a Grim's Echo? */
export const isGrimGift = (e: ShopGift): boolean =>
  e.kind === 'deathrattle' && e.sourceCardId === GRIM_ID && e.sourceUid !== undefined && e.spellId === undefined && !e.damage && !e.ancient;

export interface ShopFire { uid: string; at: number; gains: { uid: string; attack: number; health: number }[] }
/**
 * One action's Echoes, in the order they went off. A Beast given to twice means the Echo went off again. `echoes` are the Grims whose
 * purple skull went up: one that gave to nobody still raises its mask. `burstIn` is how long each skull has left; `own` is what a
 * Grim that still stands gained himself (the records leave the giver out).
 */
export function planShopFires(gifts: readonly ShopGift[], echoes: readonly string[], burstIn: (uid: string) => number, own: (uid: string) => { attack: number; health: number } | null = () => null): ShopFire[] {
  const fires: ShopFire[] = [];
  let cur: ShopFire | null = null;
  const start = (uid: string): ShopFire => {
    const last = fires[fires.length - 1], f = { uid, at: Math.max(burstIn(uid), last ? last.at + SKULL.gap : 0), gains: [] };
    fires.push(f);
    return f;
  };
  for (const g of gifts) {
    if (!cur || cur.uid !== g.sourceUid || cur.gains.some((x) => x.uid === g.targetUid)) cur = start(g.sourceUid!);
    cur.gains.push({ uid: g.targetUid, attack: Math.max(0, g.attack), health: Math.max(0, g.health) });
  }
  for (const uid of echoes) if (!fires.some((f) => f.uid === uid)) start(uid);
  for (const uid of new Set(fires.map((f) => f.uid))) {
    const all = own(uid), mine = fires.filter((f) => f.uid === uid);
    if (!all || (all.attack <= 0 && all.health <= 0)) continue;
    let { attack, health } = all;
    mine.forEach((f, k) => { // his own share, spread over his Echoes
      const a = Math.round(attack / (mine.length - k)), h = Math.round(health / (mine.length - k));
      attack -= a; health -= h;
      f.gains.push({ uid, attack: Math.max(0, a), health: Math.max(0, h) });
    });
  }
  return fires;
}

const ROLL_MS = 320;
/** The shards bring the numbers themselves. If they never land (a hidden tab), the numbers are shown this long after they should have. */
const LATE_MS = 1500;
/** How long after that: the struck cards have settled, and the rings round them have gone. */
const CLOSE_MS = 380;
/** Play them: a layout effect's work, so no frame shows a number before its shard has landed. `fell` = where a Grim that has left
 *  the board last stood. */
export function playShopSkulls(gifts: readonly ShopGift[], fell: (uid: string) => { x: number; y: number; w: number } | undefined, own: (uid: string) => { attack: number; health: number } | null): void {
  const echoes = takeEchoSkulls();
  if (gifts.length === 0 && echoes.length === 0) return;
  const fires = planShopFires(gifts, echoes, echoBurstIn, own);
  const rapid = shopInputRapid();
  if (rapid) clearGrimSkulls(); // the newest action is the one on screen
  // Destroyed, he leaves a gap: the row waits to close until the last shards have landed, or the mask would rise over his neighbours.
  else if (fires.length && fires.some((f) => !shopSlot(f.uid))) holdSlides(shopRow(), fires[fires.length - 1]!.at + (fires.some((f) => f.gains.length) ? SKULL.hit : SKULL.shatter) + CLOSE_MS);
  const lands = fires.map((): (() => void)[] => []);
  for (const uid of new Set(fires.flatMap((f) => f.gains.map((g) => g.uid)))) {
    const list = fires.flatMap((f, i) => f.gains.filter((g) => g.uid === uid).map((g) => ({ ...g, i, at: f.at + SKULL.hit })));
    holdStat(uid, { attack: list.reduce((n, g) => n + g.attack, 0), health: list.reduce((n, g) => n + g.health, 0) }, { origin: 'effect', ttlMs: list[list.length - 1]!.at + ROLL_MS + LATE_MS });
    steppedRevealPlan(list.map((g) => g.attack + g.health), list.map((g) => g.at)).forEach((s, k) => lands[list[k]!.i]!.push(() => { driveRollSegment(uid, s.from, s.to, ROLL_MS, () => 1); }));
  }
  fires.forEach((f, i) => breakSkull(f.uid, shopSlot(f.uid) ?? fell(f.uid) ?? { x: 0, y: 0, w: 0 }, f.gains.flatMap((g) => shopTarget(g.uid)), { delayMs: f.at, onHit: () => { for (const land of lands[i]!) land(); } }));
}
