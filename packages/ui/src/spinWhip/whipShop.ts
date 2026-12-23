/**
 * SPINETAIL'S SPIN WHIP OUTSIDE A FIGHT (R-SPINETAIL-WHIP-01): a Shop action, and an End or Start of Turn beat. Everything his Shout
 * did is committed at once there, so it is read back out of the action's buff records (or the beat's gains) and played as one whip per
 * fire: every minion's Health goes down as its first needle lands, and its +1/+1 goes up as its spines burst (R-REALTIME-STATS-01).
 */
import { CARD_INDEX } from '@game/content';
import type { BuffFxEvent } from '@game/sim';
import { onShopAction } from '../fx/actionPressure';
import { cancelShopFx, shopFxLater } from '../fx/shopFxQueue';
import { holdOrigin, holdStat, releaseStat, replaceHold } from '../fx/statHold';
import { playWhip, type WhipEnd, type WhipPlan } from './whipFx';
import { isWhipGiver, WHIP } from './whipTiming';

type Gain = { attack: number; health: number };
type Rec = Pick<BuffFxEvent, 'sourceCardId' | 'sourceUid' | 'targetUid' | 'attack' | 'health' | 'damage' | 'fxWave' | 'kind' | 'spellId'>;
/** A record of his Shout: one of its hits, or one of its gains. */
export const isWhipRecord = (e: Pick<Rec, 'sourceCardId' | 'sourceUid' | 'kind' | 'spellId'>): boolean => e.kind === 'minion' && e.sourceUid !== undefined && e.spellId === undefined && isWhipGiver(e.sourceCardId);

/** What one fire does to one minion. */
export interface WhipShare { damage: number; attack: number; health: number }
export interface WhipFire { /** Everyone it reaches, by uid. */ shares: Map<string, WhipShare> }
/** What his Shout gives per fire, off his card: no record names what he gave himself (`captureBuffFx`). */
function printed(cardId: string): Gain {
  const p = CARD_INDEX[cardId]?.effects?.find((e) => e.do === 'shoutWoundBuffAll')?.params as { attack?: number; health?: number } | undefined;
  return { attack: p?.attack ?? 1, health: p?.health ?? 1 };
}
/**
 * One giver's records, fire by fire. A fire is one wave of hits; the gains that follow are shared out evenly between the fires. He is in
 * every fire himself, with what an ally got (or what his card prints when he stands alone).
 */
export function whipFires(giver: string, cardId: string, records: readonly Rec[]): WhipFire[] {
  const his = records.filter((e) => e.sourceUid === giver), hits = his.filter((e) => e.damage), gains = his.filter((e) => !e.damage && e.targetUid !== giver);
  const waves = [...new Set(hits.map((e) => e.fxWave ?? 0))].sort((a, b) => a - b), n = Math.max(1, waves.length);
  const total = new Map<string, Gain>();
  for (const e of gains) { const g = total.get(e.targetUid) ?? { attack: 0, health: 0 }; total.set(e.targetUid, { attack: g.attack + Math.max(0, e.attack), health: g.health + Math.max(0, e.health) }); }
  const any = [...total.values()][0], own = any ? { attack: any.attack / n, health: any.health / n } : printed(cardId);
  return Array.from({ length: n }, (_, k) => {
    const shares = new Map<string, WhipShare>();
    for (const e of hits) if ((e.fxWave ?? 0) === (waves[k] ?? 0)) shares.set(e.targetUid, { damage: (shares.get(e.targetUid)?.damage ?? 0) + (e.damage ?? 0), attack: 0, health: 0 });
    for (const [uid, g] of total) shares.set(uid, { damage: shares.get(uid)?.damage ?? 0, attack: g.attack / n, health: g.health / n });
    shares.set(giver, { damage: shares.get(giver)?.damage ?? 0, ...own });
    return { shares };
  });
}

/** A number this effect is still holding back, and the timers that let it go. */
interface Owed { held: Gain; until: number; timers: number[] }
const owed = new Map<string, Owed>();
const SLACK = 700;
function show(uid: string): void {
  const o = owed.get(uid);
  if (!o) return;
  const left = o.until - performance.now();
  if (left <= 0 || (Math.abs(o.held.attack) < 0.5 && Math.abs(o.held.health) < 0.5)) { releaseStat(uid); return; }
  replaceHold(uid, { attack: Math.round(o.held.attack), health: Math.round(o.held.health) }, { origin: 'effect', ttlMs: left + SLACK });
}
/** Withhold `g` of this minion's number, and change what is withheld at each step (ms from now). */
function owe(uid: string, g: Gain, steps: readonly { at: number; attack: number; health: number }[]): void {
  const now = performance.now(), last = Math.max(0, ...steps.map((s) => s.at));
  let o = owed.get(uid);
  if (!o || o.until <= now) { o = { held: { attack: 0, health: 0 }, until: 0, timers: [] }; owed.set(uid, o); }
  const mine = o;
  mine.held.attack += g.attack; mine.held.health += g.health;
  mine.until = Math.max(mine.until, now + last);
  show(uid);
  for (const s of steps) mine.timers.push(shopFxLater(() => { if (owed.get(uid) !== mine) return; mine.held.attack += s.attack; mine.held.health += s.health; show(uid); }, s.at));
}
function forget(): void {
  for (const [uid, o] of owed) { for (const t of o.timers) cancelShopFx(t); if (holdOrigin(uid) === 'effect') releaseStat(uid); }
  owed.clear();
  beat = lashed = null;
}
// Rapid Shop input (R-PERF-APM-01): every number is shown as it is.
onShopAction((rapid) => { if (rapid) forget(); });
/** A new fight, a reset: nothing of the Shop's is owed any more. */
export const clearShopWhips = forget;

const boardCard = (uid: string): Element | null => (typeof document === 'undefined' ? null : document.querySelector(`[data-zone="warband"] [data-uid="${uid}"]`));
/** Play one fire and hold its numbers: Health down at the needle, +1/+1 at the burst. `speed`: of the phase playing it. */
function lash(giver: string, board: readonly string[], fire: WhipFire, delay: number): WhipPlan {
  if (delay === 0) { const had = beat && beat.giver === giver && performance.now() - beat.at < JOIN_MS ? beat.plan : null; if (had) return had; } // the beat's own gains already set it off
  const row = board.filter((uid) => fire.shares.has(uid)).map((uid): WhipEnd => ({ uid, el: boardCard(uid) }));
  const plan = playWhip({ giver, row, shop: true, delay });
  if (delay === 0) lashed = { at: performance.now(), giver, plan };
  for (const { uid } of row) {
    const s = fire.shares.get(uid)!, hit = plan.hit.get(uid)!, burst = plan.burst.get(uid)!;
    owe(uid, { attack: s.attack, health: s.health - s.damage }, [{ at: hit, attack: 0, health: s.damage }, { at: burst, attack: -s.attack, health: -s.health }]);
  }
  return plan;
}

/**
 * A SHOP ACTION's records of his Shout, played: one whip per fire, a second fire as the first one stops. `board`: your minions' uids,
 * left to right. `lead`: ms before the first (a destroy beat going first). Returns when the last number lands (ms from now), 0 when
 * there was nothing of his.
 */
export function playShopWhips(records: readonly Rec[], board: readonly string[], cardOf: (uid: string) => string | undefined, lead = 0): number {
  let end = 0;
  for (const giver of new Set(records.filter(isWhipRecord).map((e) => e.sourceUid!))) {
    const cardId = cardOf(giver);
    if (!cardId || !board.includes(giver)) continue;
    whipFires(giver, cardId, records.filter(isWhipRecord)).forEach((fire, k) => { end = Math.max(end, lash(giver, board, fire, lead + k * WHIP.fireGap).end); });
  }
  return end;
}

interface Beat { at: number; giver: string; given: Set<string>; plan: WhipPlan }
let beat: Beat | null = null;
/** The last fire a set of records played. */
let lashed: { at: number; giver: string; plan: WhipPlan } | null = null;
/** What his Shout does to each minion over all its fires, net: what to withhold from the commit until the whip is on screen. */
export function whipNet(records: readonly Rec[], board: readonly string[], cardOf: (uid: string) => string | undefined): Map<string, Gain> {
  const net = new Map<string, Gain>(), his = records.filter(isWhipRecord);
  for (const giver of new Set(his.map((e) => e.sourceUid!))) {
    const cardId = cardOf(giver);
    if (!cardId || !board.includes(giver)) continue;
    for (const fire of whipFires(giver, cardId, his)) for (const [uid, s] of fire.shares) {
      if (!board.includes(uid)) continue;
      const g = net.get(uid) ?? { attack: 0, health: 0 };
      net.set(uid, { attack: g.attack + s.attack, health: g.health + s.health - s.damage });
    }
  }
  return net;
}
/** In the commit that raised them: every number of his Shout is withheld until its whip starts (`within` ms at most), then `playShopWhips` takes each over. */
export function holdShopWhips(records: readonly Rec[], board: readonly string[], cardOf: (uid: string) => string | undefined, within: number): void {
  for (const [uid, g] of whipNet(records, board, cardOf)) {
    const o = holdOrigin(uid);
    if (o === 'effect') continue;
    replaceHold(uid, { attack: Math.round(g.attack), health: Math.round(g.health) }, { origin: 'cue', startAt: within, rollMs: 1 });
  }
}
/** The gains of one beat arrive one at a time, in the same moment. */
const JOIN_MS = 500;
/**
 * END OR START OF TURN: his Shout fired there, and this is one minion's gain from it. The first of a beat starts the whip at everyone
 * on the board, the rest join it; the number waits for that minion's burst. False when he is not on your board.
 */
export function whipGain(giver: string, board: readonly string[], uid: string, attack: number, health: number): boolean {
  if (!board.includes(giver) || !board.includes(uid)) return false;
  const now = performance.now();
  if (lashed && lashed.giver === giver && now - lashed.at < JOIN_MS) return true; // this beat's records are already playing it, numbers and all
  if (!beat || beat.giver !== giver || now - beat.at > JOIN_MS || beat.given.has(uid)) {
    beat = { at: now, giver, given: new Set(), plan: playWhip({ giver, row: board.map((u): WhipEnd => ({ uid: u, el: boardCard(u) })), shop: true }) };
  }
  beat.given.add(uid);
  const a = Math.max(0, attack), h = Math.max(0, health), at = Math.max(1, (beat.plan.burst.get(uid) ?? 0) - (now - beat.at));
  if (a + h > 0) holdStat(uid, { attack: a, health: h }, { origin: 'cue', startAt: at, rollMs: 1 });
  return true;
}
