import { forkBaseId, type Tribe } from '@game/core';
import { playDef } from './fx/playDef';
import runeBuffTrail from './fx/defs/rune-buff-trail.json';
import tendrilTrailSpirit from './fx/defs/tendril-trail-spirit.json';
import { DESCEND_PRESETS, descendPreset } from './descendPresets';
import { getBuffFxConfig, tunedDescend } from './buffFxConfig';
import { sfx } from './sfx';
import type { AncientId } from '@game/sim';
import { ancientTendrilDef, ancientTendrilLandingMs } from './fx/ancientTendrils';
import { shopSourceBuffDefFor } from './choreo/bindings';
import { getDef } from './fx/fxDefs';
import { heldFor, holdOrigin, replaceHold } from './fx/statHold';
import { askClang } from './thaneClang/clangFx';
import { THANE_ID } from './thaneClang/clangTiming';
import { askSkull } from './grimSkull/skullFx';
import { GRIM_ID, isGrim } from './grimSkull/skullTiming';
import { askHorn } from './captainHorn/hornFx';
import { hornNumber } from './captainHorn/hornNumber';
import { CAPTAIN_ID } from './captainHorn/hornTiming';
import { askStorm } from './rachelHorns/hornsFx';
import { RACHEL_ID } from './rachelHorns/hornsTiming';
import { askTribe, askTribeShop, type TribeEnd } from './tribeBuff/tribeFx';
import { buffLookOf } from './tribeBuff/buffLook';
import type { TribeLook } from './tribeBuff/tribeTiming';
import { isLook, type Look, LOOKS } from './moveFx/looks';
import { runeColour } from './moveFx/runeColour';
import { TENDRIL_HIT, TRAIL_HIT } from './moveFx/runeLooks';

/**
 * The flight time of `rune-buff-trail`'s ribbon, read from the def itself rather than pinned here — the stat-badge
 * roll is scheduled to land when the ribbon ARRIVES, so retuning the ribbon's `travelMs` in the workbench moves
 * the roll with it and nothing has to be kept in sync by hand. The burst layer has its own (tiny) `travelMs`,
 * hence the primitive check. 210 is the authored value at the time of writing, kept only as a safety net.
 */
export const TENDRIL_TRAIL_TRAVEL_MS: number =
  runeBuffTrail.layers.find((l) => l.primitive === 'ribbon')?.travelMs ?? 210;

/**
 * THE one generic buff trail (owner 2026-11-13: *"i want to replace both with a single workbench effect"*). The gold
 * `rune-buff-trail` def replaced both the green generic `tendril-trail` and the procedural gold quest tendril
 * (`pixiFx.buffTendril` + its tuner), so a rune or quest reward, a rune's cast and a tribeless buffer all draw this.
 * Every play of it goes through here, so there is one literal call site.
 */
export function playRuneBuffTrail(
  source: { x: number; y: number },
  target: { x: number; y: number },
  opts: { uids?: { source?: string | null; target?: string | null }; intensity?: number; /** The rune that sends it: the trail is its colour. */ rune?: string | null } = {},
): void {
  // THE SOUND DOES NOT STACK (owner 2026-11-13: "the sound shouldnt stack"): a board-wide buff fires one trail per
  // unit in the same moment, and only the first of that burst carries the def's Sound layers. Same rule and same
  // dial as a spell's cast sound (`spellCastSfxGapMs`): a muted play does not move the clock, so trails slower than
  // the gap each ring.
  const sound = runeBuffTrailSoundAllowed();
  playDef('rune-buff-trail', { source, target }, {
    uids: opts.uids, colour: runeColour(opts.rune),
    ...(opts.intensity !== undefined && opts.intensity < 1 ? { intensity: opts.intensity } : {}),
    ...(sound ? {} : { muteSound: true }),
  });
}

/** A minion a rune buffed shines in that rune's colour (R-FX-RUNE-LOOKS-01), `wait` ms from now: with a trail on its way, as that lands. */
export function playRuneBuffUnit(uid: string, at: { x: number; y: number }, rune: string | null | undefined, wait = 0): void {
  playDef('rune-buff-unit', { target: at, camera: { x: window.innerWidth / 2, y: window.innerHeight / 2 } }, { uids: { target: uid }, colour: runeColour(rune), wait, ...(wait > 0 ? { intensity: 0.5 } : {}) }); // the trail brings its own light
}

let runeBuffTrailSoundAt = -Infinity;
/** May this trail sound? False inside `spellCastSfxGapMs` of the last trail that did. `now` is injectable for tests. */
export function runeBuffTrailSoundAllowed(now: number = performance.now()): boolean {
  if (now - runeBuffTrailSoundAt < getBuffFxConfig().spellCastSfxGapMs) return false;
  runeBuffTrailSoundAt = now;
  return true;
}

/** Tribes with a per-tribe `tendril-trail-<tribe>` variant (a palette-swap of the generic). `neutral` alone keeps
 *  the generic ribbon. `celestial` joined 2026-09-14 (owner report: Wishing Star drew the default) with a
 *  moonlit-periwinkle palette swap of the generic — a PLACEHOLDER for the owner to retune in the workbench. */
/**
 * When the SPIRIT ribbon's landing burst goes off, read from its own def: the first TARGET-anchored layer's `at`
 * (the burst + shockwave at 210 ms), NOT the ribbon's `travelMs` (170 — the ribbon arrives before the burst) and
 * not the generic def's timing. The landing cue and the stat roll are timed to THIS (owner 2026-09-17: "it should
 * play when the burst effect goes off"). Retuning the def in the workbench moves both with it.
 */
const SPIRIT_LANDING_MS: number = (() => {
  const target = tendrilTrailSpirit.layers.find((l) => l.anchor === 'target' && typeof l.at === 'number');
  return target?.at ?? tendrilTrailSpirit.layers.find((l) => l.primitive === 'ribbon')?.travelMs ?? TENDRIL_TRAIL_TRAVEL_MS;
})();

/** Spirit hits fired within this many ms of each other count as ONE burst for the stagger. */
const SPIRIT_BURST_WINDOW_MS = 120;
let spiritBurstAt = -Infinity;
let spiritBurstIdx = 0;

/** An Ancient's tendrils fired within this many ms of each other count as ONE burst for its workbench Stagger, kept per
 *  Ancient (the same window as the Spirit burst: a board-wide grant fires every tendril in one frame). */
const ANCIENT_BURST_WINDOW_MS = 120;
const ancientBurst = new Map<AncientId, { at: number; idx: number }>();
/** The recipient index of this Ancient's next tendril: 0 for a new burst, else one more than the last. */
export function ancientBurstIndex(ancient: AncientId, now: number = performance.now()): number {
  const last = ancientBurst.get(ancient);
  const idx = last && now - last.at <= ANCIENT_BURST_WINDOW_MS ? last.idx + 1 : 0;
  ancientBurst.set(ancient, { at: now, idx });
  return idx;
}

const TENDRIL_TRIBES =new Set<Tribe>(['beast', 'celestial', 'demon', 'dragon', 'dwarf', 'kobold', 'mech', 'undead', 'spirit']);

/**
 * Fire ONE generic buff-other effect and return the strike/landing time (ms) so the caller can schedule the
 * target's stat-badge roll. The single path shared by the combat replay (`useCombatReplay.fireBuffCasts`) and
 * the shop (`Recruit`'s recruitFxSeq effect / End-of-Turn beats).
 *
 * A LIVING source plays the owner-authored `rune-buff-trail` def (2026-11-13) — a ribbon streaming source→target
 * with a flick of shards at the source — and returns the ribbon's flight time. It replaced the stripped
 * procedural tendril on the same moment, and it is GENERIC by design: a card's own authored def (Dragonflame,
 * Broodfire, a label-sourced hero power) is resolved UPSTREAM of this function and never reaches it,
 * so binding a card never draws two effects for one buff.
 *
 * `sourceless` (a spell, a fallen Echo, or a missing source rect) has no replacement authored yet: it draws
 * nothing and returns the descend preset's drop time, so the roll stays on the clock the old rain-down used.
 */
/** The ms into `defId` at which it reaches its TARGET: the largest `at` among its target-anchored layers (the same
 *  reading combat's `projectileImpactMs` takes). 0 when the def is unknown or has no target layer. */
export function defImpactMs(defId: string): number {
  let at = 0;
  for (const l of getDef(defId)?.layers ?? []) if (l.anchor === 'target') at = Math.max(at, l.at ?? 0);
  return at;
}

/** The minions whose buffs have an effect of their own in code; the rest of the bespoke ones are bindings, resolved before this. */
const OWN_EFFECT: ReadonlySet<string> = new Set([THANE_ID, GRIM_ID, RACHEL_ID]);
/** The tribe effect this giver's buff plays (R-TRIBE-BUFF-01), or null: it has one of its own, it is an Ancient's grant, its tribe
 *  keeps the ribbon, or it is not a minion. `fight`: a card's own effect may be the Shop's only (Broodfire). */
export function tribeLookFor(cardId: string, o: { ancient?: AncientId; shout?: unknown; fight?: unknown; arrived?: boolean } = {}): TribeLook | null {
  if (o.ancient || OWN_EFFECT.has(forkBaseId(cardId)) || (o.shout && cardId === CAPTAIN_ID) || shopSourceBuffDefFor(cardId)) return null;
  const look = buffLookOf(cardId, !o.fight);
  return look === 'greenLights' && o.arrived ? null : look; // a Beast summoned after Armadiyo's Echo: his lights are long gone, it keeps the ribbon
}

export function fireBuffFx(o: {
  source?: { x: number; y: number };
  target: { x: number; y: number };
  cardId: string;
  tribe: Tribe;
  sourceless: boolean;
  /** The buffer and the buffed unit, handed to `playDef` so a `react` layer knows which cards this is about
   *  (see `playDefUids.test.ts` — an effect that forgets them plays on nobody). */
  uids?: { source?: string | null; target?: string | null };
  /** Particle QUANTITY scale (`playDef`'s `intensity`, 0..1): a per-fire chain thins its tendrils' bursts so a long
   *  chain keeps about the particle load one summed beat had (R-DEMON-DMG-BEATS-02). Omitted = as authored. */
  intensity?: number;
  /** The ANCIENT whose grant this is (R-FX-ANCIENT-TENDRIL-02): its own `ancient-tendril-<id>` def plays in place of
   *  the stock trail once one is saved (`fx/ancientTendrils.ts`). Unsaved, or absent, the stock path runs as before. */
  ancient?: AncientId;
  /** The rune whose cast this is: its trail is that rune's colour (R-FX-RUNE-LOOKS-01). */
  rune?: string;
  /** The source's Shout gave it, this many times (`BuffFxEvent.shoutFires`), `gain` Attack and Health in all (R-CAPTAIN-HORN-01). */
  shout?: { fires: number; gain: number };
  /** What this buff gives (Attack and Health together), in the Shop: its part of a number that several buffs bring waits for its own. */
  gain?: number;
  /** One minion setting ANOTHER'S trigger off (a Shout chain), not a buff: always the ribbon. */
  link?: true;
  /** In a fight: the playback speed, whose side it is, and the two minions at their slots (R-TRIBE-BUFF-01). */
  fight?: { speed: number; enemy: boolean; from: TribeEnd; to: TribeEnd };
  /** The target had only just been summoned (`BuffCast.arrived`). */
  arrived?: boolean;
}): number {
  if (o.sourceless || !o.source) {
    return tunedDescend(DESCEND_PRESETS[descendPreset(o.cardId, o.tribe)]!).dropMs;
  }
  // AN ANCIENT'S OWN TENDRIL, wherever it starts (the power button or the minion that set it off). Ahead of the tribe
  // variants on purpose: a `trigger`-origin grant leaves a tribe minion but is still the Ancient's (owner 2026-11-21).
  // Same no-stacking sound rule as the stock trail: a board-wide grant rings once.
  // STAGGER (owner 2026-11-21): the k-th tendril of one burst is recipient `k`, so each layer's workbench Stagger delays
  // it by Stagger × k, and its stat roll waits for its own landing. Stagger 0 on every layer = all at once, as before.
  const ancientDef = ancientTendrilDef(o.ancient);
  if (ancientDef && o.ancient) {
    const sound = runeBuffTrailSoundAllowed();
    const index = ancientBurstIndex(o.ancient);
    playDef(ancientDef.id, { source: o.source, target: o.target }, {
      uids: o.uids,
      ...(index > 0 ? { index } : {}),
      ...(o.intensity !== undefined && o.intensity < 1 ? { intensity: o.intensity } : {}),
      ...(sound ? {} : { muteSound: true }),
    });
    // The tendril drawn is the Ancient's own look (R-FX-RUNE-LOOKS-01), so the number waits for that one.
    return isLook(ancientDef.id) ? TENDRIL_HIT + ((LOOKS[ancientDef.id] as Look).stagger ?? 0) * index : ancientTendrilLandingMs(ancientDef, TENDRIL_TRAIL_TRAVEL_MS, index);
  }
  // THE BUFFER'S OWN EFFECT, OUTSIDE COMBAT (R-GANGPLANK-LANDHO-01). Combat plays a source card's `buffWave` def in
  // place of the tendril before it ever gets here (`fireBuffCasts`); every Shop path (a Shop action, Start of Turn,
  // End of Turn) comes through this function, so a binding that opted in (`inShop`) is swapped here, once, for all of
  // them. The number waits for the def's hit: whatever is withholding it now is re-placed to land then, unless an
  // effect already owns that number.
  const own = shopSourceBuffDefFor(o.cardId);
  if (own) {
    const landMs = defImpactMs(own);
    // One sound per burst, the stock trail's rule: Walk the Plank buffs three Dwarves at once and rings once.
    const sound = runeBuffTrailSoundAllowed();
    playDef(own, { source: o.source, target: o.target, cursor: o.target }, {
      uids: o.uids,
      ...(sound ? {} : { muteSound: true }),
      ...(o.intensity !== undefined && o.intensity < 1 ? { intensity: o.intensity } : {}),
    });
    const uid = o.uids?.target;
    if (uid && landMs > 0 && holdOrigin(uid) !== 'effect') {
      const held = heldFor(uid);
      if (held) replaceHold(uid, held, { origin: 'cue', startAt: landMs });
    }
    return landMs;
  }
  // LIEUTENANT THANE SWINGS HIS SWORD instead of throwing a ribbon (R-THANE-CLANG-01), in every Shop phase, and the number waits
  // for his wave.
  if (o.cardId === THANE_ID && !o.ancient && o.uids?.source && o.uids.target) {
    const uid = o.uids.target, landMs = askClang(o.uids.source, uid);
    if (landMs !== null) {
      const held = heldFor(uid);
      if (held && holdOrigin(uid) !== 'effect') replaceHold(uid, held, { origin: 'cue', startAt: landMs });
      return landMs;
    }
  }
  // GRIM'S SKULL BREAKS instead of throwing a ribbon (R-GRIM-SKULL-01), and the number waits for its shard.
  if (isGrim(o.cardId) && !o.ancient && o.uids?.source && o.uids.target) {
    const uid = o.uids.target, landMs = askSkull(o.uids.source, o.source ?? null, uid);
    if (landMs !== null) {
      const held = heldFor(uid);
      if (held && holdOrigin(uid) !== 'effect') replaceHold(uid, held, { origin: 'cue', startAt: landMs });
      return landMs;
    }
  }
  // RAD RACHEL'S LIGHTNING HORNS instead of a ribbon (R-RACHEL-HORNS-01): one run of lightning down her row, and each number waits
  // for it to reach that minion. Her only Shop gift is her Demon-damage reaction; a spell or an Ancient's grant leaving her keeps its own.
  if (o.cardId === RACHEL_ID && !o.ancient && !o.shout && o.uids?.source && o.uids.target) {
    const uid = o.uids.target, landMs = askStorm(o.uids.source, uid);
    if (landMs !== null) {
      const held = heldFor(uid);
      if (held && holdOrigin(uid) !== 'effect') replaceHold(uid, held, { origin: 'cue', startAt: landMs });
      return landMs;
    }
  }
  // WARHORN CAPTAIN SOUNDS THE HORN instead of throwing a ribbon (R-CAPTAIN-HORN-01), once for every time its Shout fired, and
  // each part of the number waits for its own Shout.
  if (o.cardId === CAPTAIN_ID && o.shout && !o.ancient && o.uids?.source && o.uids.target) {
    const hits = askHorn(o.uids.source, o.uids.target, o.shout.fires);
    if (hits !== null) { hornNumber(o.uids.target, hits, o.shout.gain / hits.length); return hits[0]!; }
  }
  // THE GIVER'S TRIBE EFFECT (R-TRIBE-BUFF-01, owner 2026-12-20 and 2026-12-21): a minion with no effect of its own whose tribe has a
  // look (`tribeTiming.ts` says which). One play for the giver's whole row; each number waits until the effect reaches that ally.
  // Undead, Kobold and Celestial, and a giver that is not in the row (its ally is elsewhere), keep the ribbon.
  const look = o.link ? null : tribeLookFor(o.cardId, o);
  if (look) {
    const uid = o.uids?.target, landMs = o.fight ? askTribe({ look, ...o.fight }) : askTribeShop(look, o.source, o.target, o.uids ?? {});
    if (landMs !== null) {
      if (!o.fight && uid) {
        const held = heldFor(uid);
        if (o.gain) hornNumber(uid, [landMs], o.gain);
        else if (held && holdOrigin(uid) !== 'effect') replaceHold(uid, held, { origin: 'cue', startAt: landMs });
      }
      return landMs;
    }
  }
  // PER-TRIBE RIBBON: the BUFFER's tribe picks its variant (Warhorn Captain = dwarf → `tendril-trail-dwarf`).
  // Each variant is a palette-swap of the generic, so its ribbon travelMs is unchanged and the roll still lands
  // on `TENDRIL_TRAIL_TRAVEL_MS` for all of them. A listed tribe fires a DATA-RESOLVED id (a dynamic playDef —
  // see `fx/directCalls.ts`); neutral / an unlisted tribe keeps the literal generic.
  if (o.tribe === 'spirit') {
    // SPIRIT HITS ARE STAGGERED (owner 2026-09-17: "each buff that goes out slightly offset"): the k-th ribbon of one
    // burst launches k × `spiritHitStaggerMs` after the first, and its landing cue and stat roll follow ITS ribbon.
    // A burst is the run of Spirit hits fired within `SPIRIT_BURST_WINDOW_MS` of each other (a board-wide buff
    // fires them in one frame; two separate casts a second apart are two bursts). Buff tuner → Sound.
    const cfg = getBuffFxConfig();
    const now = performance.now();
    spiritBurstIdx = now - spiritBurstAt <= SPIRIT_BURST_WINDOW_MS ? spiritBurstIdx + 1 : 0;
    spiritBurstAt = now;
    const stagger = spiritBurstIdx * Math.max(0, cfg.spiritHitStaggerMs);
    const fire = (): void => { playDef('tendril-trail-spirit', { source: o.source!, target: o.target }, { uids: o.uids, ...(o.intensity !== undefined && o.intensity < 1 ? { intensity: o.intensity } : {}) }); };
    if (stagger > 0) window.setTimeout(fire, stagger); else fire();
    sfx.spiritTendril(stagger + SPIRIT_LANDING_MS + cfg.spiritSfxOffsetMs);
    return stagger + SPIRIT_LANDING_MS;
  }
  if (TENDRIL_TRIBES.has(o.tribe)) {
    playDef(`tendril-trail-${o.tribe}`, { source: o.source, target: o.target }, { uids: o.uids, ...(o.intensity !== undefined && o.intensity < 1 ? { intensity: o.intensity } : {}) });
  } else {
    playRuneBuffTrail(o.source, o.target, { uids: o.uids, intensity: o.intensity, rune: o.rune });
    return TRAIL_HIT;
  }
  return TENDRIL_TRAIL_TRAVEL_MS;
}
