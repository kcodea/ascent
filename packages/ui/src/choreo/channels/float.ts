import type { CombatEvent } from '@game/core';
import type { Moment } from '../compile';
import { tierOf } from '../statMilestones';

/**
 * A floating number/glyph shown over a unit for a few seconds (damage/poison/shield/buff/keyword/gold).
 *
 * Rendered in a BOARD-LEVEL overlay (`.floatanchor` in Recruit.tsx), not inside the `.unit`. It used to be a
 * sibling of the unit's `<Card>`, which made it unreadable under the Pixi FX canvas: `.unit` becomes its own
 * stacking context in combat (`.attacking` z8, `.struck` z12, `.reborn` z14), so the float's `z-index: 25`
 * only ordered it against its OWN card — globally it painted at 8/12/14, under `.pixifx` (z110). No canvas
 * z-index can fix that (pick 20 and it covers the number on a struck unit; pick 7 and every effect drops under
 * the whole unit). Lifting the float out of the unit makes its z-index globally comparable, so the number wins
 * over every effect in every unit state, with no per-effect decision.
 *
 * `x`/`y` are the unit's LAYOUT-frame centre and `w`/`h` its footprint, both SNAPSHOT at spawn (see
 * `spawnFloats`). The overlay reproduces that box so every per-kind rule (`bottom: 15%`, `.float.sym`'s
 * `top: 38%`, the centred `.float.dmg`) and both keyframes (`floatup`/`floatupc`, `floatsym`) keep working
 * verbatim — they are still positioned against a card-sized box, it just lives at board level now.
 */
export interface Float {
  id: number;
  uid: string;
  text: string;
  kind: string;
  /** Viewport centre of the unit's SLOT at spawn. */
  x: number;
  y: number;
  /** The unit's footprint at spawn — the anchor box the per-kind percentage rules resolve against. */
  w: number;
  h: number;
  /** A CLIMBING Fel Spikes number that still has MORE volleys coming to this victim. It renders with a HOLD
   *  animation (pop once, then stay at full opacity) so the running total sits on-screen and climbs smoothly in
   *  place — instead of re-popping each volley or fading out mid-spray. The LAST volley to a victim clears this
   *  (normal `floatupc`, fades out), and a victim's death removes the float, so a dead unit shows no number. */
  climb?: boolean;
  /** The ATTACKER's attack-milestone tier (1..6) for a MELEE-hit damage float — the burst art hue-shifts to
   *  this tier's colour (owner ask 2026-09-22). Set only when the hit is the moment's attacker striking its
   *  target (a real "card attacks card"); a spell/AoE `dmg`, a self-hit or a sourceless hit leaves it
   *  undefined and the burst stays gold. */
  atkTier?: number;
  /** The speed-scaled animation vars at spawn (`speedVars`, floatConfig.ts), stamped on the anchor so the ramp
   *  never has to write :root. Set by useCombatReplay when it adds the float; absent = inherit :root's. */
  sv?: Record<string, string>;
  /** A damage number's amount (the running total for a climbing one): sizes its pop (R-HIT-OOMPH-01). */
  amount?: number;
  /** Screen px from this damage number's centre to the nearest OTHER damage number spawned in the same beat on the same
   *  row (a Cleave, a spray). Set only when one is near enough to collide: the number is then fitted to it. */
  room?: number;
}

/** Keyword-proc floats (shield/reborn/rally) that bloom big in the card centre, staggered after the damage
 *  number so the two never collide. Damage/gold numbers stay in the stat corner. (`poison`/Execute was dropped
 *  2026-07-22 — its red ☠ was a third signifier on a beat that already carries the crescent strike and the
 *  victim's red flash.) Lived in `Unit.tsx` until the floats moved to the board overlay. */
export const SYM_KINDS = new Set(['shield', 'reborn', 'rally']);

/** A damage float for a minion that DIES this moment. Its unit collapses (`.unit.dying`, width→0) and is
 *  removed next moment, which would clip an in-unit float — so the killing-blow number is rendered in a
 *  board-level overlay at the unit's captured screen position instead, where it survives + lingers. */
export interface DeathFloat {
  id: number;
  x: number;
  y: number;
  text: string;
  kind: string;
  /** The killing attacker's attack-milestone tier (1..6), for the melee-hit burst recolour — see `Float.atkTier`. */
  atkTier?: number;
  /** See `Float.sv`. */
  sv?: Record<string, string>;
  /** See `Float.amount`. */
  amount?: number;
  /** See `Float.room`. */
  room?: number;
  /** The dying unit's footprint at spawn (screen px), so a crowded killing blow can be fitted (`markCrowding`). */
  w?: number;
  h?: number;
}

/** Player-facing labels for granted keywords (the renamed terms — Reborn → Rise, etc.). Shared with
 *  `useCombatReplay.ts`'s narration (`narrate`/`narrateLog`), which imports this back. */
export const KW_FLOAT: Partial<Record<string, string>> = {
  R: 'Rise', RB: 'Rebirth', DS: 'Ward', T: 'Taunt', V: 'Execute', W: 'Flurry', C: 'Cleave', RC: 'Ricochet', ST: 'Stealth', IMM: 'Immune',
};

/** A floating number/glyph for the unit the active event acts on. Verbatim extraction of the former
 *  `floatFor` in `useCombatReplay.ts`. */
function floatFor(e: CombatEvent | undefined): { uid: string; text: string; kind: string } | null {
  if (!e) return null;
  switch (e.type) {
    case 'dmg': return { uid: e.target, text: `${e.amount}`, kind: 'dmg' };
    // NO float for `poison`. It used to bloom a big red ☠ in the card centre; removed 2026-07-22 (owner) now
    // that the Execution Strike reads the kill on its own — the skull was a third signifier on the same beat,
    // stacked on top of the crescent and the victim's red flash. (`rally` keeps its own ☠, in purple.)
    // CUT (owner, 2026-09-09): ward GAIN no longer blooms its big gold ◇. The owner-authored `ward-gain-blast`
    // pixi effect now fires on EVERY Ward gain (combat AND shop, PR #1369/#1370), so the diamond had become a
    // second signifier on the same beat. The Ward-gain SOUND is unchanged (the `shieldgain` frame-class cue,
    // not this float), and the combat LOG still narrates "gains a Ward" — this drops only the redundant glyph.
    case 'shieldUp': return null;
    // CUT (owner, 2026-08-04): the stat badge now carries its own change — it withholds the new number and
    // rolls to it on the effect's clock (`fx/statHold.ts`). A `+2/+2` float rising off the card at the same
    // moment competes with that: two things asking for the eye, in the same place, saying the same thing.
    //
    // Only the STAT float goes. `improve` and `keyword` below stay: an effect improving or a minion gaining
    // Taunt is information no badge shows, so cutting those would remove a channel rather than de-duplicate
    // one. The combat LOG still narrates every buff in full (`useCombatReplay`), so the history is intact —
    // this removes a redundant on-card readout, not the record of what happened.
    case 'buff': return null;
    // Cut with the stat float (owner, 2026-08-04). The card's medallion already pulses on an improve and the
    // combat log narrates it; a bare ✦ rising off the card added a third telling of the same beat.
    case 'improve': return null;
    // Cut likewise. A gained keyword SHOWS on the card — the dome, the badge chrome, the keyword row — so
    // the float was announcing a change the card itself already makes visible and keeps visible.
    case 'keyword': return null;
    case 'maxGold': return { uid: e.target, text: `+${e.amount} max gold`, kind: 'gold' };
    case 'rally': return { uid: e.target, text: '☠', kind: 'rally' };
    default: return null;
  }
}

/**
 * Float channel (choreographer phase 3b) — the damage/poison/shield/buff/keyword/gold floats for one
 * moment's events, all at once. Verbatim extraction of the former per-beat float effect in
 * `useCombatReplay.ts`. Buff events are summed per target so a multi-proc effect (e.g. a re-procced
 * Deathrattle) shows one correct total, not several partials. `attackerUid` suppresses the attacker's own
 * retaliation number (only the struck unit shows a number) — pass `attackerOfImpact(beats, beatIdx - 1)`.
 * A unit dying THIS moment gets a `DeathFloat` (a shorter-lived, card-centred variant) instead of a normal
 * float, because its slot collapses next moment.
 *
 * ── the position snapshot ────────────────────────────────────────────────────────────────────────────
 * EVERY float is now placed from a `rectOf` reading taken ONCE, here, at spawn — never re-read while it
 * lives. That matches the house rule for anchored FX (`fx/playDef.ts`, "when are anchors sampled"): a combat
 * moment is an event at a point in time, and re-resolving its geometry would mean a `getBoundingClientRect()`
 * per frame, which this repo bans (CLAUDE.md). A float lives ~1.5s and fires on an event, so ONE read per
 * spawned float is not a hot path — it is the same one-per-event read `deathFloats` have always done.
 *
 * The consequence, stated plainly: a unit that moves after the float spawns does NOT drag its number along.
 * That is what we want. `rectOf` is the caller's `layoutRectOf`-based SLOT reading, so a float on a lunging
 * attacker is placed where the card lives and returns to, not out in mid-board where it happens to be at the
 * instant of firing — the exact failure `layoutRectOf` was written for (the "phantom mid-board ring",
 * 2026-07-21). And when the board reflows around a death, the number stays where the hit landed instead of
 * sliding sideways with a card that is only re-seating itself.
 *
 * A float whose unit can't be measured (`rectOf` → null) is dropped: with no anchor there is nowhere
 * board-level to put it, and a number pinned at the viewport origin is worse than no number.
 */
export function spawnFloats(
  moment: Moment,
  events: CombatEvent[],
  rectOf: (uid: string) => { cx: number; cy: number; w: number; h: number } | null,
  attackerUid: string | null,
): { floats: Float[]; deathFloats: DeathFloat[] } {
  const dying = new Set<string>();
  for (let i = moment.start; i < moment.end; i++) { const e = events[i]; if (e?.type === 'death') dying.add(e.target); }
  const spawned: Float[] = [];
  const deaths: DeathFloat[] = [];
  for (let i = moment.start; i < moment.end; i++) {
    const e = events[i];
    // Every combat buff is now a directed FX, not a float: buff-OTHER (source !== target) → tendril,
    // self-buff (source === target) → pulse. Both flash the badge to the new value. So suppress ALL buff floats.
    if (e?.type === 'buff') continue;
    const f = floatFor(e);
    if (!f) continue;
    if (f.kind === 'dmg' && f.uid === attackerUid) continue;
    const r = rectOf(f.uid);
    if (!r) continue;
    // CLIMBING Fel Spikes volley number: a wave-tagged AoE `dmg` with a source is one spike of a multi-volley
    // spray. Show the RUNNING TOTAL to this victim (4, then 8, …) under a STABLE id — the FIRST volley's event
    // index — so each spike UPDATES the SAME number in place (the caller upserts on id) instead of stacking a
    // fresh pop per volley (owner ask 2026-08-20: "the number to aggregate for each fire … until it reaches its
    // final sum"). Wave ids are monotonic per fire, so `wave <= e.wave` sums every earlier volley of this same
    // source; the earliest is always the smallest index, giving one id that's constant across the whole spray.
    let id = i;
    let text = f.text;
    let climb: boolean | undefined;
    if (e.type === 'dmg' && e.wave !== undefined && typeof e.source === 'string') {
      let sum = 0;
      let first = i;
      let hasLater = false;
      for (let j = 0; j < events.length; j++) {
        const d = events[j];
        if (d?.type !== 'dmg' || d.target !== e.target || d.source !== e.source || d.wave === undefined) continue;
        if (d.wave <= e.wave) { sum += d.amount; if (j < first) first = j; }
        else hasLater = true; // another volley to this victim from this source still lands after this one
      }
      id = first;
      text = `${sum}`;
      climb = hasLater; // HOLD (stay on, climb in place) while more volleys are coming; the LAST volley fades out
    }
    // Colour the burst by the milestone of a card-attacks-card hit (owner ask 2026-09-22). BOTH sides of a clash
    // qualify — the attacker's swing AND the defender's retaliation — so we key on the pair, not on who initiated
    // (the retaliation carries no `attack` event of its own and `attackerUid` names only the initiator). A dmg is
    // a melee clash hit iff SOME `attack` event names its two units in EITHER direction; a spell/AoE dmg (no such
    // event, or a `wave` spray) has none and stays gold. Tier off the damage AMOUNT — what the number shows, and
    // ≈ the striking card's attack — so both directions and the visible digits stay consistent. compile.ts splits
    // a swing's impact into its own beat, so scan the WHOLE log, not just this moment.
    let atkTier: number | undefined;
    if (e.type === 'dmg' && typeof e.source === 'string' && e.wave === undefined) {
      const src = e.source;
      const tgt = e.target;
      for (let j = 0; j < events.length; j++) {
        const a = events[j];
        if (a?.type === 'attack' && ((a.attacker === src && a.defender === tgt) || (a.attacker === tgt && a.defender === src))) {
          atkTier = tierOf('attack', e.amount);
          break;
        }
      }
    }
    const amount = f.kind === 'dmg' ? Number(text) || 0 : undefined;
    if (f.kind === 'dmg' && dying.has(f.uid)) {
      deaths.push({ id, x: r.cx, y: r.cy, w: r.w, h: r.h, text, kind: f.kind, atkTier, ...(amount !== undefined ? { amount } : {}) });
      continue;
    }
    spawned.push({ id, uid: f.uid, text, kind: f.kind, x: r.cx, y: r.cy, w: r.w, h: r.h, climb, atkTier, ...(amount !== undefined ? { amount } : {}) });
  }
  markCrowding(spawned, deaths);
  return { floats: spawned, deathFloats: deaths };
}

/**
 * NEVER OVERLAP (owner 2026-12-02): every damage number of one beat that sits on the same row as another, closer than
 * two card widths, gets the distance to its nearest such neighbour as `room` (the float is fitted to it at spawn).
 */
export function markCrowding(floats: Float[], deaths: DeathFloat[]): void {
  const all: { f: Float | DeathFloat; x: number; y: number; w: number; h: number }[] = [];
  for (const f of floats) if (f.kind === 'dmg' && !f.climb) all.push({ f, x: f.x, y: f.y, w: f.w, h: f.h });
  for (const f of deaths) if (f.kind === 'dmg') all.push({ f, x: f.x, y: f.y, w: f.w ?? 0, h: f.h ?? 0 });
  for (const a of all) {
    let room = Infinity;
    for (const b of all) {
      if (a === b) continue;
      const h = Math.max(a.h, b.h, 1);
      if (Math.abs(a.y - b.y) > h * 0.5) continue; // another row
      room = Math.min(room, Math.abs(a.x - b.x));
    }
    const reach = Math.max(a.w, 1) * 2;
    if (room < reach) a.f.room = room;
  }
}
