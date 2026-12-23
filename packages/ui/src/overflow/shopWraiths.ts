/**
 * AN OVERFLOW OUTSIDE A FIGHT (R-SQUATIMUS-WRAITHS-01): a Shop action, a Start of Turn beat, an End of Turn beat. Everything its cards
 * gave is committed at once there, so it is read back out of the action's buff records (or the beat's gains) and played as one Overflow:
 * every number is withheld until its wave or its ribbon reaches that minion.
 */
import type { BuffFxEvent } from '@game/sim';
import { heldFor, holdOrigin, holdStat, replaceHold } from '../fx/statHold';
import { echoBurstIn } from '../grimSkull/skullFx';
import { ECHO_BURST_MS } from '../grimSkull/skullTiming';
import { runeNodeEl } from '../heroSlotRune';
import { playWraiths, type NoRoomBody, type RowCard } from './overflowFx';
import { isRuneGiver, type PayKind, type Payer, payersOf, payKind, runeGiver, runeOfGiver } from './overflowKind';
import { PITCH } from './overflowPlan';
import { type Gift, TOGETHER } from './payoff';
import { OVERFLOW } from './overflowTiming';

const ROLL_MS = 320;
type Gain = { attack: number; health: number };
type Rec = Pick<BuffFxEvent, 'overflow' | 'sourceCardId' | 'sourceUid' | 'targetUid' | 'damage'>;
const kindOf = (e: Rec): PayKind | null => (e.overflow === undefined || e.damage ? null : e.overflow.rune ? 'all' : e.sourceUid !== undefined ? payKind(e.sourceCardId, e.sourceUid === e.targetUid) : null);
const giverOf = (e: Rec): string => (e.overflow?.rune ? runeGiver(e.overflow.rune) : e.sourceUid!);
export const isWraithGift = (e: Rec): boolean => kindOf(e) !== null;
/** About when a wave gets `places` along the row from Squatimus. */
export const wraithLandMs = (places: number): number => OVERFLOW.slam + (Math.abs(places) * PITCH) / OVERFLOW.wave;
/** About when this gift lands, `places` along the row from its giver: for a number withheld before the effect is on screen. */
export const giftLandMs = (e: Rec, places: number): number => { const k = kindOf(e); return k === 'pick' ? OVERFLOW.slam + OVERFLOW.send : k === 'self' ? OVERFLOW.slam : wraithLandMs(places); };

/** How long the first Overflow of an action takes before Sylus may stir: its last number is about to land. `lead` = the destroy beat. */
export function wraithReadMs(base: readonly BuffFxEvent[], lead: number, places: (e: BuffFxEvent) => number): number {
  const his = base.filter(isWraithGift);
  if (his.length === 0) return 0;
  const payers = new Set(his.map(giverOf)).size, second = new Set(his.map((e) => e.overflow!.n)).size > 1 || payers > 1 ? OVERFLOW.step : 0;
  const mixed = new Set(his.map((e) => e.overflow?.rune ?? e.sourceCardId)).size > 1 ? Math.min(TOGETHER.spread, TOGETHER.apart * (payers - 1)) : 0;
  return Math.max(lead, ECHO_BURST_MS) + second + mixed + Math.max(...his.map((e) => giftLandMs(e, places(e)))) + OVERFLOW.readAgain;
}

export interface ShopPayout { bodies: (NoRoomBody & { n: number })[]; payers: Payer[]; gifts: Gift[] }
/** One Overflow out of its records. `n` tells the bodies apart; what a Squatimus gave himself rides on his first gift for each. */
export function shopPayout(gifts: readonly BuffFxEvent[]): ShopPayout {
  const p: ShopPayout = { bodies: [], payers: payersOf(gifts.map((e) => ({ giver: giverOf(e), cardId: e.sourceCardId, to: e.targetUid }))), gifts: [] };
  for (const e of gifts) {
    const o = e.overflow!, giver = giverOf(e);
    let body = p.bodies.findIndex((b) => b.n === o.n);
    if (body < 0) body = p.bodies.push({ n: o.n, cardId: o.cardId, golden: !!o.golden }) - 1;
    p.gifts.push({ body, giver, to: e.targetUid });
    if (o.own && !p.gifts.some((g) => g.body === body && g.giver === giver && g.to === giver)) p.gifts.push({ body, giver, to: giver });
  }
  return p;
}
/** What each Squatimus gave himself in these records: they only name the others (`captureBuffFx`). */
export function ownGains(gifts: readonly BuffFxEvent[]): Map<string, Gain> {
  const out = new Map<string, Gain>(), seen = new Set<string>();
  for (const e of gifts) {
    const o = e.overflow, key = `${e.sourceUid}|${o?.n}`;
    if (!o?.own || !e.sourceUid || e.sourceUid === e.targetUid || seen.has(key)) continue;
    seen.add(key);
    const g = out.get(e.sourceUid) ?? { attack: 0, health: 0 };
    out.set(e.sourceUid, { attack: g.attack + o.own.attack, health: g.health + o.own.health });
  }
  return out;
}

/** Your board's minions, left to right. */
const boardRow = (): (RowCard & { x: number })[] => (typeof document === 'undefined' ? [] : [...document.querySelectorAll('[data-zone="warband"] .row .card[data-uid]')])
  .map((el) => ({ uid: el.getAttribute('data-uid') ?? '', el, x: el.getBoundingClientRect().left })).filter((c) => c.uid !== '').sort((a, b) => a.x - b.x);
type Fell = (uid: string) => { x: number } | undefined;
/** Where the bodies come from: the minion whose effect tried to summon them, where it stands or last stood. Else the middle of the row. */
function springsFrom(row: readonly (RowCard & { x: number })[], uid: string | undefined, fell?: Fell): number | null {
  if (uid === undefined) return null;
  const r = row.find((c) => c.uid === uid)?.el?.getBoundingClientRect();
  return r ? r.left + r.width / 2 : fell?.(uid)?.x ?? null;
}
/** The badge of a rune among them (R-RUNE-OVERFLOW-FX-01). */
const badgeOf = (payers: readonly Payer[]): RowCard | undefined => { const p = payers.find((x) => isRuneGiver(x.uid)); return p && { uid: p.uid, el: runeNodeEl(runeOfGiver(p.uid)) }; };
/** An Echo's own skull goes first. */
const afterSkull = (uid: string | undefined): number => (uid === undefined ? 0 : echoBurstIn(uid));

/** Play one, and let every number it owns go as its buff gets there. */
export function playShopWraiths(gifts: readonly BuffFxEvent[], fell?: Fell): void {
  const p = shopPayout(gifts), row = boardRow(), from = gifts.find((e) => e.overflow?.from)?.overflow?.from;
  if (p.gifts.length === 0) return;
  const plan = playWraiths({ payers: p.payers, gifts: p.gifts, bodies: p.bodies, row, badge: badgeOf(p.payers), enemy: false, shop: true, from: springsFrom(row, from, fell), delayMs: afterSkull(from) });
  for (const uid of new Set(p.gifts.map((g) => g.to))) {
    const held = heldFor(uid), at = p.gifts.filter((g) => g.to === uid).map((g) => plan.at(g.body, g.giver, uid)), first = Math.min(...at);
    if (held && holdOrigin(uid) !== 'effect') replaceHold(uid, held, { origin: 'cue', startAt: first, rollMs: Math.max(...at) - first + ROLL_MS });
  }
}

interface Beat { at: number; key: string; given: Set<string>; hit: (uid: string) => { startAt: number; rollMs: number } }
let beat: Beat | null = null;
/** The gains of one beat arrive one at a time, in the same moment; on a slow machine drawing the first can take a while. The same Overflow
 *  reaching a minion a second time is Sylus making it happen again. */
const JOIN_MS = 500;
/** END OF TURN: a gain with Overflow gifts in it (`overflows` is everything the beat's Overflow gave, whoever got it). The first of a
 *  beat starts the effect, the rest join it. False when none of this minion's has a payoff here. */
export function wraithGain(overflows: readonly { uid: string; cardId: string; n: number; body: string; to: string; golden?: true; from?: string }[], uid: string, gain: Gain, fell?: Fell): boolean {
  const payers = payersOf(overflows.map((o) => ({ giver: o.uid, cardId: o.cardId, to: o.to }))), mine = overflows.filter((o) => payers.some((p) => p.uid === o.uid));
  if (!mine.some((o) => o.to === uid)) return false;
  let now = performance.now();
  const key = mine.map((o) => `${o.uid}|${o.n}|${o.to}`).sort().join();
  if (!beat || beat.key !== key || now - beat.at > JOIN_MS || beat.given.has(uid)) {
    const ns = [...new Set(mine.map((o) => o.n))], gifts = mine.map((o): Gift => ({ body: ns.indexOf(o.n), giver: o.uid, to: o.to }));
    const bodies = ns.map((n) => { const o = mine.find((x) => x.n === n)!; return { cardId: o.body, golden: !!o.golden }; });
    const row = boardRow(), from = mine.find((o) => o.from)?.from;
    const plan = playWraiths({ payers, gifts, bodies, row, badge: badgeOf(payers), enemy: false, shop: true, from: springsFrom(row, from, fell), delayMs: afterSkull(from) });
    now = performance.now();
    beat = { at: now, key, given: new Set(), hit: (u) => {
      const at = gifts.filter((g) => g.to === u).map((g) => plan.at(g.body, g.giver, u)), first = Math.min(...at);
      return { startAt: first, rollMs: Math.max(...at) - first + ROLL_MS };
    } };
  }
  beat.given.add(uid);
  const hit = beat.hit(uid);
  holdStat(uid, { attack: Math.max(0, gain.attack), health: Math.max(0, gain.health) }, { origin: 'cue', startAt: Math.max(1, hit.startAt - (now - beat.at)), rollMs: hit.rollMs });
  return true;
}
