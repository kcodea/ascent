/**
 * WARD TENDRILS (R-MIRROR-TENDRIL-FX-01, owner 2026-12-17: "m6 long is perfect"): a Ward that breaks under Mirror Sheen
 * charges the rune, and the rune's tendril carries the broken glass into the enemy it picked.
 *
 * Unlike the rune's fel-spike siblings, this starts on the break itself. The log puts the break, the rune's pulse and
 * the hit on separate beats (`mirrorOrder.ts` sees to it), so this module plans each tendril from the log once per
 * fight; `useCombatReplay` launches it on the break's beat and holds the hit's beat until it lands.
 *
 * Wards that break together, or while the rune is still charging, ride one charge and land together. Right after a burst
 * the rune is still hot, and the next Ward skips the charge (`HOT_RUNE_MS`).
 *
 * The planner and the timing are pure; `WardLauncher` touches the page.
 */
import type { CombatEvent } from '@game/core';
import type { Moment } from '../compile';
import { runeOfHit } from './runeHits';
import { anchorsFromRectToUnit, anchorsForUnits } from '../../fx/combatAnchors';
import { heroPortraitPoint } from '../../fx/keywordOrigin';
import { playDef } from '../../fx/playDef';
import { stageWardShot } from '../../fx/wardShots';
import { HOT_BURST_MS, HOT_RUNE_MS, WARD_BURST_MS, wardHitMs } from '../../fx/wardClock';
import { runeNodeEl } from '../../heroSlotRune';
import { pixiFx } from '../../pixiFx';

/** The one rune whose hits leave the Ward that broke. */
export const WARD_FLIGHT_RUNE = 'rune_mirror_sheen';
const FLAG = 'runeMirrorSheen';

export interface WardFlight {
  /** Unique in the fight: the index of the hit's event. */
  id: number;
  /** The minion that lost its Ward, and the enemy struck. */
  from: string;
  target: string;
  /** The side that holds the rune. */
  side: 'player' | 'enemy';
  amount: number;
  /** The log index of the Ward break, or -1. */
  breakIdx: number;
  /** The beat it starts on (the Ward's break) and the beat its hit lands on. */
  launchBeat: number;
  hitBeat: number;
  /** One Ward hitting several enemies (two copies of the rune) deals its glass out between them. `parts` 0: no glass
   *  left, a later hit off a Ward that already threw. */
  part: number;
  parts: number;
  /** Another tendril lands on the same enemy on the same beat. */
  shared: boolean;
}

/**
 * PURE: every Mirror Sheen tendril in a fight, read off the rune's HITS. A damage hit names the minion whose Ward broke;
 * a hit that a Ward takes logs no source, so it is the minion the rune's last pulse named. Empty without the rune.
 */
export function planWardFlights(beats: readonly Moment[], events: readonly CombatEvent[]): WardFlight[] {
  const out: WardFlight[] = [];
  if (!events.some((e) => e.type === 'questTrigger' && e.flag === FLAG)) return out;
  const broke = new Map<string, { idx: number; beat: number }>(); // minion -> its latest Ward break
  const pulses = new Map<string, 'player' | 'enemy'>(); // minion -> the side whose rune it set off
  const thrown = new Map<number, number>(); // break -> the beat its glass landed on
  let beat = 0;
  let pulsed: string | undefined;
  events.forEach((e, i) => {
    while (beat < beats.length && i >= beats[beat]!.end) beat++;
    if (beat >= beats.length) return;
    if (e.type === 'questTrigger' && e.flag === FLAG && e.from !== undefined) { pulsed = e.from; pulses.set(e.from, e.side); }
    if ((e.type === 'dmg' || e.type === 'shield' || e.type === 'wardDowngrade') && runeOfHit(e) === WARD_FLIGHT_RUNE) {
      const from = (e.type === 'dmg' ? e.source : undefined) ?? pulsed;
      const amount = e.type === 'dmg' ? e.amount : 0;
      const b = from === undefined ? undefined : broke.get(from);
      const twin = out.find((f) => f.hitBeat === beat && f.from === from && f.target === e.target && f.breakIdx === (b?.idx ?? -1));
      if (twin) twin.amount += amount; // two copies that picked the same enemy land as one
      else if (from !== undefined) {
        const landed = b ? thrown.get(b.idx) : undefined;
        const bare = !b || (landed !== undefined && landed !== beat);
        if (b && !bare) thrown.set(b.idx, beat);
        out.push({
          id: i, from, target: e.target, side: pulses.get(from) ?? 'player', amount, breakIdx: b?.idx ?? -1,
          launchBeat: Math.min(beat, landed !== undefined && landed !== beat ? landed : b?.beat ?? beat),
          hitBeat: beat, part: 0, parts: bare ? 0 : 1, shared: false,
        });
      }
    }
    if (e.type === 'shield') broke.set(e.target, { idx: i, beat });
  });
  for (const f of out) {
    f.shared = out.some((x) => x !== f && x.hitBeat === f.hitBeat && x.target === f.target);
    if (f.parts === 0) continue;
    const same = out.filter((x) => x.breakIdx === f.breakIdx && x.parts > 0);
    f.part = same.indexOf(f);
    f.parts = same.length;
  }
  return out;
}

/** True when beat `m` is nothing but Mirror Sheen pulses: part of the tendril, so it takes no time of its own. */
export function isWardPulse(m: Moment, events: readonly CombatEvent[]): boolean {
  for (let i = m.start; i < m.end; i++) {
    const e = events[i];
    if (e?.type !== 'questTrigger' || e.flag !== FLAG) return false;
  }
  return true;
}

/**
 * PURE: how long (ms at 1x) the clock holds before showing beat `next`, or null when no tendril has a say. `natural` is
 * the hold it would have had, `left(id)` the ms until that tendril lands (null: it never launched).
 *   - the hit's beat is due exactly when it lands;
 *   - the rune's pulse shows at once;
 *   - anything else between the break and the hit (Shatterproof's buff, Bastion's new Ward) plays inside the charge.
 */
export function wardFlightHold(flights: readonly WardFlight[], next: number, pulse: boolean, natural: number, left: (id: number) => number | null): number | null {
  let lands: number | null = null;
  let between: number | null = null;
  for (const f of flights) {
    if (next <= f.launchBeat || next > f.hitBeat) continue;
    const ms = left(f.id);
    if (ms === null) continue;
    if (next === f.hitBeat) lands = Math.max(lands ?? 1, ms);
    else between = Math.max(1, Math.min(between ?? natural, pulse ? 1 : ms));
  }
  return lands ?? between;
}

/**
 * PURE: when the next tendril bursts, ms from its Ward's break. `toBurst` is how long until the side's last tendril
 * burst (negative: how long ago), null if it has thrown none.
 */
export function wardBurst(toBurst: number | null, hotMs: number = HOT_RUNE_MS): { burst: number; lead: boolean } {
  if (toBurst !== null && toBurst >= HOT_BURST_MS) return { burst: toBurst, lead: false }; // joins the charge under way
  if (toBurst !== null && hotMs > 0 && toBurst > -hotMs) return { burst: HOT_BURST_MS, lead: true }; // the rune is hot
  return { burst: WARD_BURST_MS, lead: true };
}

/** How hard a hit looks: 0.9 at 3 damage or less, up to 1.22 at 24 or more. */
export const wardFlightPower = (amount: number): number => 0.9 + 0.32 * Math.min(1, Math.max(0, (amount - 3) / 21));

interface Box { cx: number; cy: number; w: number; h: number }
interface Launch { clock: { t: number }; burst: number; speed: number; at: number }

/** The tendrils in the air, one per fight replay: when each lands, and how hot each side's rune is. */
export class WardLauncher {
  private readonly up = new Map<number, Launch>();
  private readonly last = new Map<WardFlight['side'], Launch>();

  clear(): void { this.up.clear(); this.last.clear(); }
  has(id: number): boolean { return this.up.has(id); }

  /** Ms at 1x until tendril `id` hits, on its own effect's clock. Null: not launched. */
  left(id: number): number | null {
    const l = this.up.get(id);
    return l ? wardHitMs(l.burst) - l.clock.t : null;
  }

  /** Real ms per ms of a launched tendril's clock, now. */
  pace(id: number): number {
    const l = this.up.get(id);
    return l ? 1 / Math.max(0.05, l.speed * pixiFx.getTimeScale()) : 1;
  }

  /** Throw one. `live` is where the minion is right now (it may be mid-swing), `slotOf` a minion's place in its row. */
  launch(f: WardFlight, def: string, speed: number, live: Box | null, slotOf: (uid: string) => Box | null): void {
    const prev = this.last.get(f.side);
    // Past its burst the old tendril's own clock may have ended, so how long ago is told by the wall.
    const toBurst = !prev ? null : prev.clock.t < prev.burst ? prev.burst - prev.clock.t
      : prev.burst - Math.max(prev.clock.t, (performance.now() - prev.at) * prev.speed * pixiFx.getTimeScale());
    const { burst, lead } = wardBurst(toBurst);
    const l: Launch = { clock: { t: 0 }, burst, speed, at: performance.now() };
    this.up.set(f.id, l);
    if (lead) this.last.set(f.side, l);
    const home = slotOf(f.from) ?? live;
    const badge = f.side === 'player' ? runeNodeEl(WARD_FLIGHT_RUNE)
      : document.querySelector<HTMLElement>(`.combatopp-runes .runebadge[data-source-id="${WARD_FLIGHT_RUNE}"]`);
    const r = badge?.getBoundingClientRect();
    // A rune with no badge on screen (a phone's closed rack): the hero it belongs to.
    const hero = r ? null : f.side === 'player' ? heroPortraitPoint() : centre(document.querySelector('.combatopp'));
    stageWardShot(f.from, f.target, {
      clock: l.clock, burst, lead, part: f.part, parts: f.parts, shared: f.shared, seed: f.id % 5,
      ...(home ? { sx: home.cx, sy: home.cy } : {}),
      ...(r && r.width > 0 ? { qx: r.left + r.width / 2, qy: r.top + r.height / 2, rune: r.width, badge } : hero ? { qx: hero.x, qy: hero.y } : {}),
      slots: () => ({ s: slotOf(f.from), t: slotOf(f.target) }),
    });
    const a = (live ? anchorsFromRectToUnit({ left: live.cx - live.w / 2, top: live.cy - live.h / 2, width: live.w, height: live.h }, f.target) : null)
      ?? anchorsForUnits(f.target, f.target);
    // `onDone` marks it as a play the beat clock waits on, so it is never sped up or merged with another.
    if (a) playDef(def, a, { uids: { source: f.from, target: f.target }, speed, scale: wardFlightPower(f.amount), onDone: () => {} });
  }
}

function centre(el: Element | null): { x: number; y: number } | null {
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}
