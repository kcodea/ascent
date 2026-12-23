/**
 * GRIM'S ECHO IN THE SHOP (R-GRIM-SKULL-01). A Shop action commits everything at once, so his gifts are read back out of the
 * action's buff records, one Echo at a time, and played one after another: each number waits for its own shard.
 */
import type { ShopBeatPlan } from '../choreo/drakkoBeatShop';
import type { ShopEchoPlan } from '../choreo/echoAgainShop';
import { steppedRevealPlan } from '../choreo/sourceCascade';
import { driveRollSegment } from '../fx/combatBuffRoll';
import { shopInputRapid } from '../fx/actionPressure';
import { holdStat } from '../fx/statHold';
import { holdSlides } from '../rowSlide';
import { breakSkull, clearGrimSkulls, echoBurstIn, shopRow, shopSlot, shopTarget, skullLater, takeEchoSkulls } from './skullFx';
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

/** An Echo of his that has its own moment later in the action: a Sylus's ring closing, or a Drakko's second beat. That plan holds its
 *  numbers and lets them go as the shards land (`SKULL.hit` after `at`), so here it is only the mask. */
export interface LaterSkull { uid: string; at: number; targets: string[] }
/** Split one action's gifts: `gifts` go off now, `later` is one mask for each planned moment, `held` is what those plans hold back of a
 *  minion's own numbers. `beatsLead` = how long Drakko's plan waits before it starts. */
export function splitShopGifts<G extends ShopGift>(all: readonly G[], echo: ShopEchoPlan | null, beats: ShopBeatPlan | null, beatsLead = 0): { gifts: G[]; later: LaterSkull[]; held: (uid: string) => { attack: number; health: number } } {
  const gains = [...(echo?.cues ?? []).flatMap((c) => (c.kind === 'gain' ? [c] : [])), ...(beats?.cues ?? []).flatMap((c) => (c.kind === 'gain' ? [{ ...c, at: c.at + beatsLead }] : []))];
  const later: LaterSkull[] = [];
  const at = (uid: string, ms: number): LaterSkull => {
    let l = later.find((x) => x.uid === uid && x.at === ms);
    if (!l) later.push(l = { uid, at: ms, targets: gains.some((g) => g.uid === uid && g.at === ms + SKULL.hit) ? [uid] : [] });
    return l;
  };
  for (const c of echo?.cues ?? []) if (c.kind === 'pay' && c.repeat.cardId === GRIM_ID) at(c.repeat.targetUid, c.at); // with or without a Beast to give to
  const gifts = all.filter((g) => {
    const beat = beats?.cues.find((c) => c.kind === 'buffs' && (c.buffs as readonly ShopGift[]).includes(g));
    const ms = beat ? beat.at + beatsLead : echo?.buffAt.get(g as never);
    if (ms === undefined) return true;
    const l = at(g.sourceUid!, ms);
    if (!l.targets.includes(g.targetUid)) l.targets.push(g.targetUid);
    return false;
  });
  later.sort((x, y) => x.at - y.at);
  return { gifts, later, held: (uid) => gains.reduce((n, g) => (g.uid === uid ? { attack: n.attack + g.attack, health: n.health + g.health } : n), { attack: 0, health: 0 }) };
}

const ROLL_MS = 320;
/** The shards bring the numbers themselves. If they never land (a hidden tab), the numbers are shown this long after they should have. */
const LATE_MS = 1500;
/** How long after that: the struck cards have settled, and the rings round them have gone. */
const CLOSE_MS = 380;
/** Play them: a layout effect's work, so no frame shows a number before its shard has landed. `fell` = where a Grim that has left
 *  the board last stood. */
export function playShopSkulls(gifts: readonly ShopGift[], fell: (uid: string) => { x: number; y: number; w: number } | undefined, own: (uid: string) => { attack: number; health: number } | null, later: readonly LaterSkull[] = []): void {
  const echoes = takeEchoSkulls();
  if (gifts.length === 0 && echoes.length === 0 && later.length === 0) return;
  const fires = planShopFires(gifts, echoes, echoBurstIn, own);
  const rapid = shopInputRapid();
  if (rapid) clearGrimSkulls(); // the newest action is the one on screen
  // Destroyed, he leaves a gap: the row waits to close until the last shards have landed, or the mask would rise over his neighbours.
  else {
    const all = [...fires.map((f) => ({ uid: f.uid, at: f.at, lands: f.gains.length > 0 })), ...later.map((l) => ({ uid: l.uid, at: l.at, lands: l.targets.length > 0 }))];
    if (all.some((f) => !shopSlot(f.uid))) holdSlides(shopRow(), Math.max(...all.map((f) => f.at + (f.lands ? SKULL.hit : SKULL.shatter))) + CLOSE_MS);
  }
  const lands = fires.map((): (() => void)[] => []);
  for (const uid of new Set(fires.flatMap((f) => f.gains.map((g) => g.uid)))) {
    const list = fires.flatMap((f, i) => f.gains.filter((g) => g.uid === uid).map((g) => ({ ...g, i, at: f.at + SKULL.hit })));
    holdStat(uid, { attack: list.reduce((n, g) => n + g.attack, 0), health: list.reduce((n, g) => n + g.health, 0) }, { origin: 'effect', ttlMs: list[list.length - 1]!.at + ROLL_MS + LATE_MS });
    steppedRevealPlan(list.map((g) => g.attack + g.health), list.map((g) => g.at)).forEach((s, k) => lands[list[k]!.i]!.push(() => { driveRollSegment(uid, s.from, s.to, ROLL_MS, () => 1); }));
  }
  fires.forEach((f, i) => breakSkull(f.uid, shopSlot(f.uid) ?? fell(f.uid) ?? { x: 0, y: 0, w: 0 }, f.gains.flatMap((g) => shopTarget(g.uid)), { delayMs: f.at, onHit: () => { for (const land of lands[i]!) land(); } }));
  for (const l of later) skullLater(() => { const slot = shopSlot(l.uid) ?? fell(l.uid); if (slot) breakSkull(l.uid, slot, l.targets.flatMap(shopTarget)); }, l.at);
}
