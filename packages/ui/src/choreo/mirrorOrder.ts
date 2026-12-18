import type { CombatEvent } from '@game/core';
import { RESULT_TYPES } from '../combatBeats';
import { runeOfHit } from './channels/runeHits';

/**
 * WARDS THAT BREAK TOGETHER THROW TOGETHER (R-MIRROR-TENDRIL-FX-01).
 *
 * Rune of Mirror Sheen answers inside the hit that broke the Ward, so a Cleave or a spray through three Wards logs
 * `break, pulse, hit, break, pulse, hit, ...`. Walked in that order, the second Ward could only break once the first
 * one's tendril had landed, and a spray (one moment, whatever it holds) printed the rune's hits before any tendril flew.
 *
 * So within one blow the replay plays every break first, then the rune's pulses, then the rune's hits. A hit that itself
 * broke a Ward is followed by that Ward's own pulse and hit, one round later.
 *
 * Presentation only (the log is never touched). A `dmg` carries its target's Health AFTER it, so when hits on one body
 * change places their printed Health is worked out again: the sum, and so the frame at the end of the blow, is the same.
 * Nothing crosses an event it does not commute with (a death, a Ward changing hands on the same body, a new step): the
 * round is closed there and a new one starts behind it.
 *
 * Runs on the log's own order, before the clash and wave passes move anything. Returns the SAME array when nothing moved. `carry(from, to)` is called for every event replaced by a copy.
 */
const RUNE = 'rune_mirror_sheen';
const FLAG = 'runeMirrorSheen';
/** What a blow may hold beside the rune's own events. Anything else closes the round. */
const IN_BLOW = new Set<CombatEvent['type']>([...RESULT_TYPES, 'buff', 'questTrigger', 'minionQuestProgress', 'bonusGold']);
/** Aimed at one body, these must keep their order, except that two `dmg` may trade places. */
const ORDERED = new Set<CombatEvent['type']>(['dmg', 'shield', 'wardDowngrade', 'shieldUp', 'poison', 'venomLost', 'keyword']);

const isPulse = (e: CombatEvent): e is Extract<CombatEvent, { type: 'questTrigger' }> => e.type === 'questTrigger' && e.flag === FLAG;
const targetOf = (e: CombatEvent): string | undefined => (e as { target?: string }).target;

interface Moved { e: CombatEvent; round: number }

export function groupMirrorHits(events: CombatEvent[], carry?: (from: CombatEvent, to: CombatEvent) => void): CombatEvent[] {
  if (!events.some(isPulse)) return events;
  const out: CombatEvent[] = [];
  let changed = false;
  let blow: CombatEvent[] = []; // this round's events in log order
  let stay: CombatEvent[] = [];
  let moved: Moved[] = [];
  let broke = new Map<string, number>(); // minion -> the round its Ward broke in
  let round = 0;
  /** The wave a round has already been taken out of: a death the rune's hits caused belongs to their beat, not to it. */
  let left: number | undefined;

  const close = (): void => {
    if (moved.length > 0) {
      const order = [...stay];
      const last = moved.reduce((n, m) => Math.max(n, m.round), 0);
      for (let r = 0; r <= last; r++) {
        order.push(...moved.filter((m) => m.round === r && isPulse(m.e)).map((m) => m.e));
        order.push(...moved.filter((m) => m.round === r && !isPulse(m.e)).map((m) => m.e));
      }
      const wave = blow[0]!.wave;
      if (wave !== undefined || order.some((e, i) => e !== blow[i])) {
        changed = true;
        const hp = healthAfter(blow, order);
        const gone = new Set(moved.map((m) => m.e));
        for (const e of order) {
          const was = hp.get(e);
          const off = wave !== undefined && gone.has(e);
          if (was === undefined && !off) { out.push(e); continue; }
          const copy = { ...e, ...(was === undefined ? {} : { remainingHp: was }), ...(off ? { wave: undefined } : {}) } as CombatEvent;
          carry?.(e, copy);
          out.push(copy);
        }
        left = wave;
      } else out.push(...blow);
    } else {
      for (const e of blow) {
        if (left === undefined || e.wave !== left || e.type !== 'death') { out.push(e); continue; }
        const copy = { ...e, wave: undefined } as CombatEvent;
        carry?.(e, copy);
        changed = true;
        out.push(copy);
      }
    }
    blow = [];
    stay = [];
    moved = [];
    broke = new Map();
    round = 0;
  };

  for (const e of events) {
    const before = blow[blow.length - 1];
    if (before && (before.wave !== e.wave || before.step !== e.step)) close();
    if (e.wave !== left) left = undefined;
    if (!IN_BLOW.has(e.type)) {
      close();
      blow.push(e);
      close();
      continue;
    }
    const pulse = isPulse(e);
    const hit = !pulse && runeOfHit(e) === RUNE;
    // A pulse opens its Ward's round; its hits follow it in the log.
    if (pulse) round = (e.from !== undefined ? broke.get(e.from) : undefined) ?? 0;
    const at = pulse || hit ? round : -1;
    const on = targetOf(e);
    if (on !== undefined && ORDERED.has(e.type)
      && moved.some((m) => m.round > at && targetOf(m.e) === on && ORDERED.has(m.e.type) && !(m.e.type === 'dmg' && e.type === 'dmg'))) {
      close();
    }
    blow.push(e);
    if (pulse || hit) moved.push({ e, round: Math.max(0, at) });
    else stay.push(e);
    if (e.type === 'shield') broke.set(e.target, hit ? round + 1 : 0);
  }
  close();
  return changed ? out : events;
}

/** The Health every `dmg` of `order` must print, for those it changes: the same blow, in another order. */
function healthAfter(blow: readonly CombatEvent[], order: readonly CombatEvent[]): Map<CombatEvent, number> {
  const out = new Map<CombatEvent, number>();
  const gain = (e: CombatEvent): number => (e.type === 'buff' ? e.health : 0);
  for (const uid of new Set(blow.flatMap((e) => (e.type === 'dmg' ? [e.target] : [])))) {
    const was = blow.filter((e) => (e.type === 'dmg' || e.type === 'buff') && e.target === uid);
    const now = order.filter((e) => (e.type === 'dmg' || e.type === 'buff') && e.target === uid);
    if (was.every((e, i) => e === now[i])) continue;
    const first = was.findIndex((e) => e.type === 'dmg');
    const opener = was[first] as Extract<CombatEvent, { type: 'dmg' }>;
    if (opener.remainingHp <= 0) continue; // already at 0: every later hit prints 0 too
    let hp = opener.remainingHp + opener.amount - was.slice(0, first).reduce((n, e) => n + gain(e), 0);
    const end = was.reduce((n, e) => (e.type === 'dmg' ? e.remainingHp : n + gain(e)), hp);
    const printed = now.map((e) => {
      hp = e.type === 'dmg' ? Math.max(0, hp - e.amount) : hp + gain(e);
      return hp;
    });
    // An overkill prints 0 whatever it dealt, so the sum can come out short: the last hit still ends where the log did.
    const tail = now.reduce((n, e, i) => (e.type === 'dmg' ? i : n), 0);
    printed[tail] = Math.max(0, printed[tail]! + end - hp);
    now.forEach((e, i) => { if (e.type === 'dmg' && e.remainingHp !== printed[i]) out.set(e, printed[i]!); });
  }
  return out;
}
