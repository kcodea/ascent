import type { shopTimeout } from './shopHurry';
import { anchorsForUnits, combatAnchorsFromRects, unitSelector } from './combatAnchors';
import { trackSettledSlot } from './settledSlot';
import { CRIT_HIT, FLURRY_HIT } from '../moveFx/combatLooks';
import { isLook } from '../moveFx/looks';
import { defArrivalMs } from './defArrival';
import { getDef } from './fxDefs';
import { canPlayDefs, playDef } from './playDef';
import { holdRise } from './riseHold';
import { holdExecute } from './executeHold';
import { holdWard } from './wardHold';
import { wardLands, wardLeaves } from './wardSnapLive';
import { WARD_GATHER_MS } from './wardSnapClock';
import { fxSpeed, playWardGained } from './wardGivenLaunch';
import { holdFlurry } from './flurryHold';
import { holdTaunt } from './tauntHold';
import { giveExecute } from '../executeFx/executeFx';
import { sfx } from '../sfx';
import { launchRise } from './riseGivenLaunch';
import type { Point } from './keywordOrigin';

/**
 * A KEYWORD'S BEAM FROM A POINT (R-FX-KEYWORD-ORIGIN-01, owner 2026-11-13): Rise, Execute or Ward given by something
 * that is not a minion (a spell, a hero power, a rune) sends that keyword's beam from a screen point to the receiver,
 * and the keyword's look appears when it lands. The same hold, sounds and follow-the-receiver behaviour as the
 * minion-given paths (`riseGivenLaunch.ts`, `executeGivenLaunch.ts`, `wardGivenLaunch.ts`).
 */
export type BeamKeyword = 'R' | 'V' | 'DS' | 'RW' | 'W' | 'CR' | 'T';

/** Each keyword's beam, launch sound and landing sound (null = none / played another way). */
export const KEYWORD_BEAMS = {
  // R has no beam: two souls bring it (`riseGivenLaunch.ts` `launchRise`).
  V: { def: null, launchSfx: null, landSfx: null }, // drawn, with its own sound, by `executeFx/` (R-FX-EXECUTE-THROUGH-01)
  DS: { def: 'ward-twin-shot', launchSfx: null, landSfx: null }, // its whoosh and its landing are `sfx.wardWhoosh` / the Ward-gained effect's own
  RW: { def: 'ward-twin-shot', launchSfx: null, landSfx: null }, // a Ward made Resilient: the Ward's own beam and landing, in orange
  W: { def: 'flurry-beam', launchSfx: 'sfx-flurry-whoosh', landSfx: 'sfx-flurry-swings' },
  CR: { def: 'crit-beam', launchSfx: 'sfx-crit-sting', landSfx: 'sfx-crit-shing' },
  T: { def: 'taunt-beam', launchSfx: 'sfx-taunt-whoosh', landSfx: null }, // the Taunt sound is `sfx.taunt()` at the landing
} as const satisfies Readonly<Record<Exclude<BeamKeyword, 'R'>, { def: string | null; launchSfx: string | null; landSfx: string | null }>>;

/**
 * WHEN a keyword's look appears, in ms after its beam LEAVES (at 1x), for a keyword whose moment the owner set by hand.
 * Absent = the moment the beam's tip arrives. Taunt's shield frame is a whole-card change the owner tuned by eye
 * (2026-11-13: "have the frame switch (appear) at 160 ms", then "delay the frame another 30ms"); a fixed moment, so re-saving the beam does not move it.
 * Flurry lands with its first gust and Critical Strike with the cut that ends it (R-FX-COMBAT-LOOKS-01).
 */
export const KEYWORD_LAND_AT_MS: Readonly<Partial<Record<BeamKeyword, number>>> = { T: 240, W: FLURRY_HIT, CR: CRIT_HIT };

/** When `kw`'s look lands, in ms after launch (at 1x), for a beam whose tip arrives at `arrive`. */
export const keywordLandAtMs = (kw: BeamKeyword, arrive: number): number => Math.max(0, KEYWORD_LAND_AT_MS[kw] ?? arrive);

/**
 * When the Taunt sound rings, in ms after the beam leaves (at 1x). A fixed moment the owner tuned by ear (2026-11-13),
 * so moving the frame does not move the sound; never later than the frame itself.
 */
export const TAUNT_SOUND_AT_MS = 55;

/** The gap (ms at 1x) between beams when one cause gives several keywords at once. */
export const KEYWORD_BEAM_GAP_MS = 180;
/** A cascade rings its sounds on its first few beams only. */
export const KEYWORD_BEAM_SOUND_MAX = 3;

/**
 * A screen point as a rect the anchor builder accepts. It rejects a zero-size rect as an unmounted element (the first
 * version passed one, so every point-origin beam fell through to its landing: sound and keyword, no beam; owner
 * report 2026-11-13, Lord of the Risen), so the point is a 2 px box centred on itself.
 */
export const pointRect = (p: Point): { left: number; top: number; width: number; height: number } => ({ left: p.x - 1, top: p.y - 1, width: 2, height: 2 });

/** Is this keyword one that travels on a beam? */
export const isBeamKeyword = (k: string): k is BeamKeyword => k === 'R' || k in KEYWORD_BEAMS;

/** Hide `kw`'s look on `uid` for `ms` (each hold expires on its own; 0 releases it). */
export const holdKeywordLook = (kw: BeamKeyword, uid: string, ms: number): void => hold(kw, uid, ms);

const hold = (kw: BeamKeyword, uid: string, ms: number): void => {
  if (kw === 'R') holdRise(uid, ms); else if (kw === 'V') holdExecute(uid, ms); else if (kw === 'W') holdFlurry(uid, ms); else if (kw === 'DS') holdWard(uid, ms); else if (kw === 'RW') holdWard(uid, ms, true); else if (kw === 'T') holdTaunt(uid, ms);
  // Critical Strike has no look on the card to hold back: it is a line in the card's keywords.
};

/**
 * Launch `kw`'s beam from `from` to `targetUid` after `launchAt` ms (at 1x). False when nothing can play (defs off,
 * the beam is not in the library, or the receiver is not on screen): the caller keeps its old cue. `from` may be a
 * function, read as the beam leaves (a giver that is still landing on the board); `def` / `gain` play a card's own
 * bound beam in place of the keyword's default.
 */
export function launchKeywordBeam(
  kw: BeamKeyword,
  from: Point | (() => Point | null),
  targetUid: string,
  opts: { launchAt?: number; /** Which of several at once (Rise: the later ones are quieter). */ index?: number; speed?: number; sound?: boolean; onLand?: () => void; register?: (id: number) => void; def?: string; /** The Shop's timers (`shopTimeout`). */ later?: typeof shopTimeout; gain?: number } = {},
): boolean {
  if (kw === 'R') {
    if (!document.querySelector(unitSelector(targetUid))) return false;
    const at = (): ReturnType<typeof pointRect> | null => { const p = typeof from === 'function' ? from() : from; return p && pointRect(p); };
    const launchAt = Math.max(0, opts.launchAt ?? 0);
    launchRise(targetUid, at, { speed: opts.speed ?? 1, launchAt, sound: opts.sound !== false, index: opts.index ?? Math.round(launchAt / KEYWORD_BEAM_GAP_MS), register: opts.register ?? (() => {}), onLand: opts.onLand });
    return true;
  }
  if (!canPlayDefs()) return false;
  const beam = KEYWORD_BEAMS[kw];
  const defId = opts.def ?? beam.def;
  if (defId === null) {
    if (!document.querySelector(unitSelector(targetUid))) return false;
    giveExecute(targetUid, typeof from === 'function' ? from : () => from, opts);
    return true;
  }
  const def = getDef(defId);
  if (!def || !document.querySelector(unitSelector(targetUid))) return false;
  const s = opts.speed && opts.speed > 0 ? opts.speed : 1;
  const launchAt = Math.max(0, opts.launchAt ?? 0);
  const sound = opts.sound !== false;
  const register = opts.register ?? (() => {});
  const arrive = defArrivalMs(def);
  const landAt = keywordLandAtMs(kw, arrive);
  hold(kw, targetUid, (launchAt + landAt) / s + 50); // safety net; `land` releases it on time
  const flight = kw === 'DS' || kw === 'RW' ? wardLeaves(targetUid, (launchAt + landAt) / s) : null;
  // The game's own Taunt sound (owner 2026-11-13): it leads the shield frame, and rings once whichever path gets there.
  let tauntRang = false;
  const ringTaunt = (): void => { if (sound && kw === 'T' && !tauntRang) { tauntRang = true; sfx.taunt(); } };
  const land = (): void => {
    // A WARD lands as the Ward-gained effect, which builds the shell and hands over to the card's own (R-FX-WARD-SNAP-01).
    if (flight) {
      if (!wardLands(targetUid, flight)) return; // broken on the way
      playWardGained(targetUid, null, { given: true, speed: s, sound });
      opts.onLand?.();
      return;
    }
    hold(kw, targetUid, 0);
    ringTaunt();
    if (sound) {
      const at = beam.landSfx ? anchorsForUnits(targetUid, targetUid) : null;
      if (at && beam.landSfx) playDef(beam.landSfx, at, { uids: { source: targetUid, target: targetUid } });
    }
    opts.onLand?.();
  };
  const launch = (): void => {
    const tEl = document.querySelector(unitSelector(targetUid));
    const origin = typeof from === 'function' ? from() : from;
    const anchors = tEl && origin
      ? combatAnchorsFromRects({ source: pointRect(origin), target: tEl.getBoundingClientRect(), row: null, viewport: { w: window.innerWidth, h: window.innerHeight } })
      : null;
    if (!anchors) { land(); return; }
    const settle = trackSettledSlot(() => document.querySelector(unitSelector(targetUid)));
    const stop = playDef(defId, settle ? { ...anchors, target: settle.start } : anchors,
      { uids: { source: null, target: targetUid }, index: 0, gain: opts.gain, target: settle?.get, onDone: settle?.stop, ...(flight || isLook(defId) ? { speed: fxSpeed(s) } : {}) });
    if (!stop) settle?.stop();
    if (sound && flight) sfx.wardWhoosh(s, WARD_GATHER_MS);
    if (sound && beam.launchSfx) playDef(beam.launchSfx, anchors, { uids: { source: null, target: targetUid } });
    const ringAt = Math.min(TAUNT_SOUND_AT_MS, landAt);
    if (kw === 'T' && ringAt < landAt) { if (ringAt <= 0) ringTaunt(); else register(window.setTimeout(ringTaunt, ringAt / s)); }
    if (landAt <= 0) land(); else register(window.setTimeout(land, landAt / s));
  };
  if (launchAt <= 0) launch(); else register((opts.later ?? window.setTimeout)(launch, launchAt / s));
  return true;
}
