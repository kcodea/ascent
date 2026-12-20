import { isWardHeld, subscribeWardHolds } from './fx/wardHold';
import { CadenceGem } from './TurnPips';
import { AvengeTally } from './AvengeTally';
import { GoldPlate } from './GoldPlate';
import { HitMarks, QuestPlate, StepDiamonds } from './StepCounters';
import { isExecuteHeld, subscribeExecuteHolds } from './fx/executeHold';
import { isRiseHeld, subscribeRiseHolds } from './fx/riseHold';
import { isFlurryHeld, subscribeFlurryHolds } from './fx/flurryHold';
import { isTauntHeld, subscribeTauntHolds } from './fx/tauntHold';
import { openCardPingMenu } from './pings/PingLayer';
import { memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { QUEST_FX } from './questFx/questFxConfig';
import type { CSSProperties, DragEvent, PointerEvent as ReactPointerEvent, ReactElement, ReactNode } from 'react';
import { damageMeterOf, type Keyword, type RiseTint, type Tribe } from '@game/core';
import { CARD_INDEX, SET3_HAND_SPELLS } from '@game/content';
import { bindingFor } from './choreo/bindings';
import type { StepProgress } from './cardText';
import { formatStat, statFit } from './formatStat';
import {
  beginEditCardArt, cardArtVars, cardArtVersion, editingCardArt, isPickingCardArt, subscribeCardArt,
} from './cardArtConfig';
import { CardArtEditor } from './CardArtEditor';
import { perfMonitor } from './perfMonitor';
import { heldFor, holdStat, settledQuietly, subscribeStatHolds } from './fx/statHold';
import { resolveMech } from './mechIcon';
import type { GrantedTrigger } from './grantedTriggers';
import { mechMedallionArtId, mechMedallionArtRotate, mechMedallionArtScale, mechMedallionArtTint, mechMedallionSrc } from './mechMedallion';
import { epicMedallionSrc, isEpicUnit } from './epicMedallion';
import { tierOf, wornTier } from './choreo/statMilestones';
import { fireStatMilestone } from './fx/statMilestone';
import { useMilestoneBadgeFx } from './fx/milestoneBadgeFx';
import { claimPopSlot, popsOn, type PopSlot } from './fx/popStack';
import { publicArt } from './phoneArt';
import { startGlassPlate } from './glassPlate';
import { minionFrameFile, tauntFrameFile, tierBadgeFile } from './minionFrame/minionFrame';
import { useBoardTierBadgesOn } from './boardTierBadges';
import { useTierBadgeStyle } from './tierBadgeStyle';
import { useMinionFrameStyle } from './minionFrameStyle';

/** The badge's scale-pop: how far it swells and over how long. See `useBadgePop`. */
const BADGE_POP_SCALE = 1.35;
const BADGE_POP_MS = 180;

/**
 * A scale-POP on the whole stat badge — plate and number together — every time the printed value changes.
 *
 * This is what gives a **+1 its motion**. The roll is an honest odometer, printing only values between the
 * old number and the new one, so a one-point change has nothing in between and lands in a single step
 * however long the roll runs. Popping the badge solves that without the counter ever inventing a value it
 * never had, which is the trade the reel made and the owner turned down.
 *
 * THE BADGE, not the digit alone. Scaling `.value` on its own was too quiet next to the card's own green
 * burst, so this targets the same element (plate + number together). One pop path covers both surfaces now:
 * combat used to run its own hand-set CSS flash cue for this, driven by a per-badge boolean prop `Unit` set
 * by hand; that cue is retired (Task 3 of the combat/shop stat-hold unification) now that combat's `Card`
 * carries a `uid` and reads the same shared hold store the shop does — its badge's printed value moves for
 * the same reason a shop badge's does, so this ONE hook pops it, with nothing combat-specific to author. The
 * badges are positioned by absolute left/right/bottom with no base transform, so a scale composes cleanly
 * without shifting them.
 *
 * It pops on EVERY change, not just the last one, so there is no special case — and because a restart
 * cancels the one in flight, a fast multi-step roll doesn't read as N separate pops. Each step re-launches
 * a swell that only gets partway before the next digit lands, so the badge rides slightly enlarged for the
 * length of the roll and then completes one full pop as it settles.
 */
function useBadgePop(ref: RefObject<HTMLSpanElement>, value: number, screen: string, uid?: string): void {
  /** The value as of the last frame that actually reached the screen — see the rAF below. */
  const painted = useRef(value);
  const anim = useRef<Animation | null>(null);
  const slot = useRef<PopSlot | null>(null);
  const raf = useRef(0);
  // A Duos teammate swap (R-DUOS-VIEW-NOREMOUNT-01) is not a change of this badge: the other screen's card with the same
  // uid just took over the component. Its number is adopted silently.
  const paintedScreen = useRef(screen);
  useLayoutEffect(() => {
    if (paintedScreen.current !== screen) {
      paintedScreen.current = screen;
      cancelAnimationFrame(raf.current);
      anim.current?.cancel();
      painted.current = value;
      return;
    }
    /*
     * Compare at the PAINT boundary, not per commit.
     *
     * Placing a hold re-renders synchronously inside the same frame, so on a +1 the digit's value goes
     * 1 → 2 → 1 before the browser paints anything: the 2 is the raw store value, and the hold takes it
     * straight back. Popping per commit therefore fired on a number nobody ever saw, and a single +1 got
     * TWO bounces ~230ms apart (browser-measured). One rAF collapses every intermediate commit in a frame
     * down to the one value that actually reached the screen, so the digit pops once per visible change.
     */
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      if (painted.current === value) return;   // the frame settled back to where it started
      painted.current = value;
      // A QUIET SETTLE (R-COMBAT-END-STATS-01): the fight is over and this number was just set to its true value. It
      // is adopted with no pop, so nothing bounces on a finished board (`settleAllStats`, fx/statHold.ts).
      if (uid !== undefined && settledQuietly(uid)) return;
      const el = ref.current;
      if (el === null) return;
      // Cancel before re-launching. WAAPI animations under `composite: 'add'` ACCUMULATE, and a roll
      // changes the number every few frames — a dozen live pops on one badge would scale it off the card.
      slot.current?.release(); // free it now: the cancel event lands a frame later, after the claim below
      anim.current?.cancel();
      try {
        // ON THE COMPOSITOR WHEN IT IS THE ONLY POP (R-PERF-BADGE-POP-01, 2026-11-19). An additive animation
        // (`composite: 'add'`) cannot run on the compositor: Chrome ticked every badge pop on the main thread, and
        // each frame of it was a style recalculation, a rebuild of the page's layer list and a re-raster of the whole
        // card under the badge. An engine board pops fourteen badges on every play. A badge has no base `transform`
        // (its phone / Versus sizing is the `scale` and `translate` PROPERTIES, which sit outside `transform`), so on
        // a badge nothing else is popping, the same keyframes in the default replace mode draw the identical pop and
        // run on the compositor: no main-thread frame, and the card is painted twice (badge lifted out, badge back).
        // While an authored `react` pop is live on this badge, or built and waiting to land (a Ruby gem), it stays
        // additive so the two scales still multiply exactly as before; a `react` pop built later adds onto this one
        // either way (`popsOn`, fx/popStack.ts).
        const alone = !popsOn(el);
        const a = el.animate([
          { transform: 'scale(1)' },
          { transform: `scale(${BADGE_POP_SCALE})`, offset: 0.35 },
          { transform: 'scale(1)' },
        ], alone ? { duration: BADGE_POP_MS, easing: 'ease-out' } : { duration: BADGE_POP_MS, easing: 'ease-out', composite: 'add' });
        anim.current = a;
        // Shared with the `react` layer's badge pops (a Ruby gem): at most two scales stack on this badge.
        const claimed = claimPopSlot(el, a);
        slot.current = claimed;
        a.addEventListener('finish', claimed.release);
        a.addEventListener('cancel', claimed.release);
      } catch { /* WAAPI composite unsupported: skip the pop rather than clobber the badge's transform */ }
    });
    return () => cancelAnimationFrame(raf.current);
  }, [value, screen, ref, uid]);
}
// Side-effect import: `cardPillsConfig` applies the pill layout vars (`--cpl-*-t`) to :root at module
// load. Imported HERE rather than only from the dev tuner because the tuner is stripped from production —
// without this, any non-identity default baked into that file would silently never apply to players.
import './cardPillsConfig';
import { GIFT_MEDALLION_SRC, POWER_MEDALLION_SRC, RUBY_MEDALLION_SRC, SPELL_MEDALLION_SRC, WHISPER_MEDALLION_SRC } from './spellMedallion';
import { artFor, artVariantKey } from './art';
import { requestArt, useArtFade } from './artPreload';
import { GLASS_EDGE_ON, glassEdgeFilter } from './glassEdge';
import { FadeImg } from './FadeImg';
import { useMinionSkinMap } from './skins/skinArt';
import { SkinFinishFor } from './skinFinish/SkinFinish';
import { absoluteCssUrl } from './floatConfig';
import { useCardPlateLook } from './cardPlate/cardPlateLook';
import { renameTerms } from './terms';
import { getRebirthConfig } from './rebirthConfig';
import { CROWN_FRAMES } from './rebirthCrown';
import { colourTerms } from './termColour';
import { KeywordDefs } from './KeywordDefs';
import { refPopupLeft } from './refPreviewPlacement';
import { useFitRefPopup, type RefPopupPos } from './useFitRefPopup';
import { detectCardKeywords } from './detectCardKeywords';
import { Icon } from './Icon';
import { MenuMedal } from './menuIcons';
import { Sprite } from './Sprite';
import { spriteForTribe } from './sprites';
import { useGame } from './store';
import { ScreenContext } from './screenSwap';
import { lastPointerWasTouch, tapInspectAllowed } from './touchInput';
import { FLURRY, FLURRY_RINGS, flurryBoxStyle, flurryWrapStyle, flurryRingStyle, flurryRingPaintStyle } from './flurryConfig';
import { pixiFx } from './pixiFx';
import { getStepProcFxConfig, isStepProcTick } from './stepProcFxConfig';
import { getExecuteSnapshot, subscribeExecute } from './executeConfig';
import { KWFX_BOX, useAuraLive } from './kwfx/kwfx';
import { getCardPlateConfig, plateTextBucket } from './cardPlateConfig';
import { rectToStage, stageHost, stageViewport } from './stage';
import { trackCardName } from './cardNameFilter';
import { SunArc } from './sunWave/SunArc';

/** Card-minted hand spells (Tower Shield, Clue): they read as a Shop Spell with the Shop spell medallion, never a Gift
 *  (owner 2026-12-02: "keep it as a shop spell but give it the shop spell name and icon"). */
const HAND_SPELL_IDS: ReadonlySet<string> = new Set(SET3_HAND_SPELLS.map((c) => c.id));

/** The card NAME on the full card: always ONE line, gilded by an SVG filter sized to it. `trackCardName`
 *  (cardNameFilter.ts) fits an over-long name by shrinking its font and hands the matching filter to CSS as
 *  `--cn-filter`, so only the `.drawer .cn` rule decides whether it applies. The gradient lives on the inline
 *  span. */
function CardName({ name }: { name: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    return el === null ? undefined : trackCardName(el);
  }, [name]);
  return <div ref={ref} className="cn"><span className="cn-t">{name}</span></div>;
}

// TAUNT frame — the built heater shield (owner 2026-12-01): silver or gilded, with the minion's tribe gems on its side
// blocks (`tauntFrameFile`, minionFrame.ts; `npm run frames:build`). `tauntFrameAvailable` flips false after the
// first failed load this session, so a missing shield is not re-requested on every Taunt card; the card then shows
// its art with no frame, as the oval does.
// NB: BASE_URL-relative, NOT root-absolute: itch serves the game from a CDN sub-path, where '/frames/…' 404s. Vite
// rewrites CSS url(/…) to relative at build, but it can't rewrite JS string literals, so these carry the base
// themselves through `publicArt` (BASE_URL is '/' in dev, './' in the build).
/** A HAND card's own compositor layer (R-PERF-HAND-LAYER-01, styles.css "A SHARP LAYER PER HAND CARD"): two wrappers
 *  around the card's body. The outer one is the layer and is drawn at 1 / --hand-ss; the inner one scales the body
 *  back up, so the layer's texture holds the card at --hand-ss times its size and the fan tilt and the hover pop are
 *  drawn from it without going soft. Only in the hand (the one caller that passes `fanRot`); anywhere else, and in a
 *  cloned ghost outside the hand row, the wrappers are `display: contents` and change nothing. */
function HandLayer({ on, children }: { on: boolean; children: ReactNode }): ReactElement {
  return on ? <div className="card-ssl"><div className="card-ss">{children}</div></div> : <>{children}</>;
}
let tauntFrameAvailable = true;
// STANDARD frame (every non-Taunt MINION) — the authored gold OVAL, and SPELL frame — the authored purple SQUARE.
// Same pipeline as Taunt (portrait clipped to the frame's window → PNG over it → per-tribe tint → DOM data). Each
// class is applied ONLY when its PNG loads; on a 404 the availability flag flips false (so we stop re-requesting)
// and the card falls back to the original arched / spell look. See styles.css "AUTHORED FRAMES" for the geometry.
// THE OVAL IS BUILT FROM LAYERS (owner 2026-11-30): a polished ring (silver, or gold when Gilded) with a gem in the
// minion's tribe colour on each side, one pre-built image per look (`minionFrame/minionFrame.ts` picks it;
// `npm run frames:build` makes them). A two-tribe minion shows both tribes as a pair of gems on each side.
// The frames are painted in their final colours, so every oval carries `.tribeframe`, which switches off the old
// silver tone filter and brown overlay. Taunt minions keep their heater shield, spells their square.
let stdFrameAvailable = true;
// THE SPELL ARCH (owner 2026-12-01): a bare silver arch, built by `npm run frames:build` from
// assets-src/card-frames/spell/silver.png and measured like the oval (styles.css "SPELL ARCH", --sf* numbers).
const SPELL_FRAME_SRC = publicArt(`frames/spell/silver.webp`);
// SET 4 WHISPER arch (owner 2026-10-14: "add this to the whisper spell frames"): the owner's painted blue-violet
// version of the OLD spell arch (705x862 master, window and gems measured identical to spell-frame-arch.webp). It
// keeps the old arch's numbers through the `whisperframe` class. Shipped at 768 px tall. Named outside `spell-*` so
// the preload plan keeps it off the chrome lane while Set 4 is disabled.
const WHISPER_SPELL_FRAME_SRC = publicArt(`frames/whisper-spell-frame.webp`);
let spellFrameAvailable = true;
// HAND CARD BACKPLATE — the ornate stone/gold card body behind a card in hand (and on the dragged copy).
// Same load pattern as the frames above: BASE_URL-relative (root-absolute 404s on itch's CDN sub-path) with a
// module-level availability flag flipped on the first 404, so a missing asset degrades to today's look.
/* TIER BADGE — the tier is one numbered shield (owner art, 2026-12-01), silver or gold when Gilded, in place of the
   steel plaque, its stars and the Tier 7 halo. `tierBadgeFile` names it (minionFrame/minionFrame.ts) and
   `npm run frames:build` makes it. It carries the `tierbadge` class, so it inherits each frame family's seat (oval /
   heater / spell); only the pill chrome is overridden in CSS. Falls back to the text pill if the image fails to
   load, and remembers that for the session so a missing image is not re-requested by every card. */
let tierArtAvailable = true;
/** The gilded (tripled) corner badge — authored art replacing the old CSS gold-circle + crown glyph (owner ask
 *  2026-09-22). Shown top-left on a golden card. */
const GILDED_BADGE_SRC = publicArt(`frames/gilded-flat.webp`); // the flat-based crown (owner 2026-12-02); menus keep frames/gilded.webp
/** The dark shape seated behind the rules-text panel (see `.descbox`). Owner art, a full card-body silhouette. */
const DESC_BOX_SRC = publicArt(`frames/desc-backbox.webp`);
/** The darkening for the NEW standard plate (owner 2026-10-15: "the standard card needs the new darkening section, as
 *  the old one cuts out space for the socket at the bottom that has been removed"): the card-plate shape, no socket.
 *  The old `desc-backbox` stays for the Whisper plate, which still has its socket. */
const STANDARD_DESC_BOX_SRC = publicArt(`frames/desc-backbox-standard.webp`);
/** The gold diamond divider between the card NAME and its rules text (owner art, 2026-10-09). */
const NAME_DIVIDER_SRC = publicArt(`frames/name-divider.webp`);
// NEW STANDARD + GILDED PLATES (owner 2026-10-15: "i want to replace the standard card plate with this", "this can also
// be the replaced for the gilded card backplate", "the gilded backplate i provided will always be the gilded backplate,
// even if the standard card has a skin on"). Same 800x1244 body as every plate. The standard one replaces every
// tribe plate (the tribe name still prints on the bottom); the gilded one is painted gold, so it is NOT hue-filtered.
const STANDARD_PLATE_SRC = publicArt(`frames/cardplate-standard.webp`);
const GILDED_PLATE_SRC = publicArt(`frames/cardplate-gilded.webp`);
// Milestone frame art — the disc a stat badge sits in once it crosses a value tier (see choreo/statMilestones.ts).
// One per stat (`atk` sword motif / `hp` heart motif) per tier 1..5; tier 0 (below the first threshold) has no
// frame and keeps the flat plate. BASE_URL-relative like every other public/frames asset (itch serves from a CDN
// sub-path where a root-absolute '/frames/…' 404s — see the note on the Taunt frame).
const msFrameSrc = (stat: 'atk' | 'hp', tier: number): string =>
  publicArt(`frames/milestone-${stat}-${tier}.webp`);
// The tribes whose name prints on the plate's bottom edge (`.plate-tribe`, no icon) instead of in the text drawer:
// all ten. Keyed on the PRIMARY tribe (owner 2026-07-25). They used to have their own tribe-gem plates; since
// 2026-10-15 every tribe wears the one STANDARD plate, and only the label placement stays.
const TRIBE_PLATED: ReadonlySet<Tribe> = new Set<Tribe>(['beast', 'dragon', 'mech', 'demon', 'undead', 'neutral', 'kobold', 'dwarf', 'celestial', 'spirit']);
// SET 4 WHISPER plate (owner 2026-10-14: "use this as the whisper frame instead"): the owner's painted blue-violet
// plate, the same body geometry as every cardplate (951x1478 master, aspect matches 800x1244, overlay-checked), so
// the art window, name, text and spell crystal sit exactly where they do on a Shop spell. Shipped at 768 px tall.
const WHISPER_PLATE_SRC = publicArt(`frames/cardplate-whisper.webp`);
// The GILDED Whisper plate (owner 2026-10-14: "add the whispergilded frame for gilded whispers"): the gold version of
// the same painted plate (951x1478 master, overlay-checked identical to whisperFrame.png). `cardplate-whisper-*` keeps
// it off the preload chrome lane ("whisper" is not a live tribe) while Set 4 is disabled.
const WHISPER_GILDED_PLATE_SRC = publicArt(`frames/cardplate-whisper-gilded.webp`);
const NO_BAD_PLATES: readonly string[] = [];
const isTribePlated = (tribe: Tribe | undefined): boolean => !!(tribe && TRIBE_PLATED.has(tribe));

const TRIBE_LABEL: Record<Tribe, string> = {
  beast: 'Beast', dragon: 'Dragon', mech: 'Mech', undead: 'Undead', demon: 'Demon', neutral: 'Neutral', kobold: 'Kobold', dwarf: 'Dwarf',
  celestial: 'Celestial',
  spirit: 'Spirit',
};
/** Each tribe's own footer glyph (handoff: the symbol matches the type — paw = Beast, etc.). */
const TRIBE_ICON: Record<Tribe, string> = {
  beast: 'paw', dragon: 'flame', mech: 'gear', undead: 'skull', demon: 'eye', neutral: 'star', kobold: 'crown', dwarf: 'anvil',
  // PLACEHOLDER glyph: `star` already belongs to neutral, so Celestial borrows `clock` — it at least reads as
  // the Dawn/Dusk cycle. A proper emblem (and the cardplate + tribe colour the other tribes got) is
  // presentation work, not content work.
  celestial: 'clock',
  // PLACEHOLDER glyph for the set-3 Spirit tribe (owner 2026-09-09) — same caveat as Celestial above.
  spirit: 'clock',
};

/** Render rules text to HTML: fold the player-facing keyword rename (Battlecry→Shout, …) in FIRST, then bold
 *  `**…**`. Every rich rules-text surface (card body, rune text, Choose One options) goes through this, so the
 *  vocabulary is consistent everywhere — not just on card bodies (`renameTerms` is idempotent, so a caller that
 *  already renamed is harmless). */
const mdBoldRaw = (s: string): string => renameTerms(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
/** …then colour every remaining tribe / mechanic term (`colourTerms`, owner ask 2026-09-18) so a term the author
 *  left un-bolded still takes the tribe colour. Surfaces that also process the `{{…}}`/`((…))`/`[[…]]`/`<<…>>`
 *  markers (the card body) use `rulesHtml` instead, which runs the term pass LAST — after the markers — so a
 *  term inside a marker keeps the marker's own colour. `colourTerms` is depth-aware and idempotent. */
export const mdBold = (s: string): string => colourTerms(mdBoldRaw(s));
/** A {{…}} marker → a green "modified" span (e.g. Kennelmaster's Avenge-boosted buff). */
const descUp = (s: string): string => s.replace(/\{\{(.+?)\}\}/g, '<span class="descup">$1</span>');
/** A ((…)) marker → a gold "temporary" span, parentheses kept visible (next-combat spell grants). */
const descTemp = (s: string): string => s.replace(/\(\((.+?)\)\)/g, '<span class="desctemp">($1)</span>');
/** A [[…]] marker → a BLUE "rune-granted" span (Rune of Rebirth's "Rebirth" on every minion, owner ask
 *  2026-08-20). Blue, not green: green means "a modified value of this card's own rule"; blue is a rule a
 *  held rune ADDS to the card. */
const descRune = (s: string): string => s.replace(/\[\[(.+?)\]\]/g, '<span class="descrune">$1</span>');
/** A <<…>> marker — the (Both) label on a Choose One whose branches are all enabled. Coloured by the card's
 *  own TRIBE (owner ask 2026-08-28: "make the (Both) text logic follow the tribe color logic — kobolds should
 *  be that orangey/red color"), which the card root already exposes as `--c`; a Kobold reads #e8553a, a Beast
 *  green, and so on. Its own marker rather than reusing `descup` because that green means "a modified value of
 *  this card's own rule", which (Both) is not. */
const descBoth = (s: string): string => s.replace(/<<(.+?)>>/g, '<span class="descboth">$1</span>');
/** A bolded STAT BUFF (`+3/+4`, `+2 Attack`, `+1 Health`, a minus too) → `<b class="buffnum">`, so a SPELL card can
 *  paint its buff numbers in the Shop Spell blue (owner ask 2026-11-05; the CSS is scoped to `.spellcard`, so a
 *  minion's bold numbers keep its tribe colour). Gold, damage, Rubies and other bold numbers are not buffs. */
const STAT_BUFF = String.raw`[+\-−]\d+(?:\/[+\-−]\d+)?(?: (?:Attack|Health))?`;
const descBuff = (s: string): string =>
  s.replace(new RegExp(`<b>(${STAT_BUFF})<\\/b>`, 'g'), '<b class="buffnum">$1</b>');
/** …and a stat buff inside a green LIVE value (`{{+1/+1}}` → `.descup`, e.g. Lantern Light's per-Tier total, which
 *  arrives un-bolded) gets the same tag, so a spell's live buff is blue too (owner 2026-11-05: "didnt i say all shop
 *  spell numbers should be light blue with glow?"). Only the stat token is tagged; the rest of the span stays green.
 *  A token already tagged by `descBuff` (right after a `>`) is skipped. */
const STAT_IN_TEXT = new RegExp(`(?<![>\\w/])${STAT_BUFF}(?![\\w/])`, 'g');
const descUpBuff = (s: string): string =>
  s.replace(/<span class="descup">([\s\S]*?)<\/span>/g, (_, inner: string) =>
    `<span class="descup">${inner.replace(STAT_IN_TEXT, '<b class="buffnum">$&</b>')}</span>`);
/** The FULL rules-text pipeline for a card body: rename + bold, the stat-buff tags, the four markers, then the term
 *  colouring. */
export const rulesHtml = (s: string): string => colourTerms(descBoth(descRune(descTemp(descUpBuff(descUp(descBuff(mdBoldRaw(s))))))));
/**
 * Golden (tripled) cards show their numbers doubled to match the doubled effect:
 * "+1/+1" → "+2/+2", "deal 3" / "deal **3**" → "deal 6", "3 to every" → "6 to
 * every", "3 more" → "6 more". A consume multiplier "Nx" instead grows by one
 * (Voracious Imp "2x" → "3x"), matching the golden fodder rule. (Bare "N/N" token
 * stats are left alone.) Text inside a {{…}} marker is left untouched — it's already a
 * final, computed value (e.g. Kennelmaster's combined summon buff). */
const doubleNumsRaw = (s: string): string =>
  s
    .replace(/(\*{0,2})(\d+)x\b/g, (_m, b: string, n: string) => b + String(Number(n) + 1) + 'x')
    .replace(/\+(\d+)/g, (_m, n: string) => '+' + String(Number(n) * 2))
    .replace(/(\bdeal\s+\*{0,2})(\d+)/gi, (_m, p: string, n: string) => p + String(Number(n) * 2))
    .replace(/(\*{0,2})(\d+)(\s+to\s+every)/gi, (_m, b: string, n: string, t: string) => b + String(Number(n) * 2) + t)
    .replace(/(\d+)(\s+more\b)/gi, (_m, n: string, t: string) => String(Number(n) * 2) + t);
const doubleNums = (s: string): string =>
  s.split(/(\{\{.*?\}\})/).map((seg) => (seg.startsWith('{{') ? seg : doubleNumsRaw(seg))).join('');

export interface CardView {
  /** ANCIENTS × Lord of the Risen: this card's Rise wears a tinted look (War's RED Undying Rise, Death's regained
   *  BLUE Rise). Only read while the card has Rise (`R`); absent = the ordinary aqua-green Rise. */
  riseTint?: RiseTint;
  name: string;
  /** Card id — used to look up illustrated art (falls back to the tribe sprite). */
  cardId: string;
  /** Choose One: the branch this instance picked. Drives ART only here — the per-branch TEXT is already
   *  resolved upstream (`instView` / `Unit`). Option N renders `<cardId><N+1>` when that art exists. */
  chosenOption?: number;
  /** An EXPLICIT illustration, overriding the `cardId` lookup. The one caller is the Choose One picker when
   *  the prompt belongs to an EQUIPMENT (Prismatic Pick): there is no card behind that decision, so its two
   *  options are drawn as the Equipment wearing each branch's own art. Everything else leaves it unset and
   *  resolves art the usual way. */
  artUrl?: string;
  /** The SKIN the card was wearing where it was right-clicked, carried into the Inspect overlay (owner report
   *  2026-10-15: a skinned minion showed default art off the board). Inspect renders under YOUR skin scope, so a
   *  foe's card would otherwise wear your skin, or lose its own. A url = that skin; '' = explicitly unskinned
   *  (default art even if you own a skin for it); absent = resolve from the scope as usual. Set ONLY by `Card`'s
   *  inspect open (`inspectViewOf`); never recorded into a replay (store.ts strips it). R-PROG-SKINS-17. */
  skinArt?: string;
  /** (BOTH) MARKER: a stable key stamped on the card root as `data-choose-both` when this card's Choose One
   *  will resolve as BOTH branches (see `chooseBothActive`). Present = the card renders its (Both) silhouette
   *  glow (`.bothglow`, see styles.css "(BOTH) MARKER"). Absent = the card does not qualify. */
  chooseBothKey?: string;
  tribe: Tribe;
  /** Second tribe for dual-type minions — splits the card into both hues. */
  tribe2?: Tribe;
  /** FUNERAL ON LOAN: this hand card is BORROWED (played this turn it is destroyed and its Echo triggers), so it
   *  is told apart from a card that would stay. A stable key, stamped on the card root as `data-on-loan`: the
   *  ONLY contract the looping smoke binds to (`useOnLoanFx` follows it), and what makes the card print its
   *  "On Loan" text (`OnLoanMark`). The sim clears the loan at the next turn. Never set on a board body. */
  onLoanKey?: string;
  /** SET 4 WHISPER (owner 2026-10-13): this hand card is a Whisper, a TEMPORARY spell that fades at End of Turn if it
   *  is not cast (and comes back next turn while its granter stays). A stable key (the card uid), stamped on the card
   *  root as `data-whisper`; it makes the card wear the ethereal Whisper look (`whispercard`, styles.css). Never set
   *  on anything but a Whisper (in hand, or its drag copy). */
  whisperKey?: string;
  /** SET 4: a GILDED Whisper (its granter was Gilded, so it is worth double). Swaps the hand plate to the gold Whisper
   *  plate; everything else (arch, medallion, labels, ripple) stays the Whisper look. */
  whisperGilded?: boolean;
  /** "All" types — Lab Experiment (printed `universalTribe`) or an Anomaly-Reactor'd instance (`allTribes`).
   *  The footer prints ALL instead of the primary tribe, since every tribal effect counts it. */
  universalTribe?: boolean;
  attack: number;
  health: number;
  keywords: Keyword[];
  text: string;
  /** Explicit golden text (overrides the numeric doubler when shown golden). */
  goldenText?: string;
  /** "X/N toward next step" pill for step-based scalers (Guel, Monk, Spirit Pup, …). Absent = no counter. */
  stepProgress?: StepProgress;
  /** Combat only: fade the counter in on each tick, hold ~3s, then fade out (`.ephemeral`). Shop/recruit
   *  leaves it undefined so the counter stays persistently visible for planning. */
  stepEphemeral?: boolean;
  cost?: number;
  /** The cost was changed off the flat minion price (Moe's discounted Attachment) — renders the coin green. */
  costChanged?: boolean;
  /** The Starform shop token (set 3 Celestials) — adds the `starform` class so it can be styled apart. */
  starform?: boolean;
  /** Spell cast multiplier (Nimbus's doubling / Yazzus) — shows a "×N" badge top-right when > 1. */
  castMult?: number;
  golden?: boolean;
  tier?: number;
  /** A non-minion spell card (e.g. the triple Discover) — hides the stat footer. */
  spell?: boolean;
  /** A HERO POWER drawn as a spell-like card: the name of the hero it belongs to. The one caller is the hero-power
   *  Discover (see `discoverEntrance/powerOffer.ts`). It is its own KIND, beside Shop Spell / Ruby / Gift: the card
   *  wears the hero-power medallion (the emerald helm) and its kind line prints this name, in green. */
  heroPowerOf?: string;
  /** A **Ruby** (set 2): a spell-LIKE token — plays from hand by dragging onto a minion (same targeted-aim as
   *  a spell) to buff it, but it is NOT a Shop Spell. Renders with a stat footer (it carries Attack/Health). */
  ruby?: boolean;
  /** Requires a target when cast (drives the cast-by-drag targeting) — `'friendly'` = a board minion only,
   *  `'any'` = a board OR shop minion. Mirrors `CardDef.target`. */
  target?: 'friendly' | 'any';
  /** Hover-popup pool member: of all `refCards` flagged this way, ONE is shown per popup open, drawn at random
   *  (a card that says 'get a Dwarven Ale' previews one Ale, not all five — owner 2026-09-18). */
  refPick?: boolean;
  /** Base (printed) stats — stats above base render green, below base render red. */
  baseAttack?: number;
  baseHealth?: number;
  /** Combat-only floor: the stats the minion *entered the fight* with. A stat below its floor reads
   *  red (damaged / debuffed) even while still above the printed base; a stat above the printed base
   *  but at/above its floor stays green (a recruit-buffed 5/5 reads green until it's chipped below 5).
   *  Left undefined outside combat — the shop colours against the printed base alone. */
  floorAttack?: number;
  floorHealth?: number;
  /** Per-source recruit buffs (for the inspect-panel breakdown). */
  buffs?: { source: string; attack: number; health: number; count: number }[];
  /** GRANTED TRIGGERS (owner 2026-10-15, R-MEDAL-GRANTED-01): the triggers this INSTANCE carries beyond its printed
   *  card (a Seed's Drake Pup Echo, a Gravetwin copy, a Shop / rune graft, the Auctioneer's Rally). The medallion
   *  resolves from printed + these (`resolveMech`), under the same precedence. Build it with `grantedTriggersOfBoard`
   *  / `grantedTriggersOfSnapshot` (grantedTriggers.ts), which keep the array referentially stable. */
  grantedTriggers?: readonly GrantedTrigger[];
}

/**
 * Stat colour. Shop/recruit (no `floor`): green above the printed base, red below, neutral at base.
 * Combat (`floor` = the value the minion entered the fight with): red once it drops below that floor
 * (damaged HP / debuffed attack); green while buffed above the printed base and still at/above the
 * floor; neutral otherwise — so a recruit-buffed 5/5 reads green until it's chipped below 5, not the
 * instant combat starts.
 */
const statCls = (cur: number, base?: number, floor?: number): string => {
  if (floor !== undefined) return cur < floor ? ' down' : base !== undefined && cur > base ? ' up' : '';
  return base === undefined || cur === base ? '' : cur > base ? ' up' : ' down';
};

/** The one standardized card — identical size/shape in shop, warband, and hand.
 *  Memoized: during a drag the parent re-renders on every pointermove, but a card whose
 *  props are unchanged skips re-render (the recruit screen stabilises the view objects +
 *  the pointer-down handler so this actually fires). Only the floating drag-card updates. */
/** The view Inspect opens for a card: the card as it is, plus the skin its OWN scope paints it with (or '' for none),
 *  so the overlay shows the art the card was wearing whoever's card it is. Built on the click, never per render. */
export const inspectViewOf = (card: CardView, scopeSkin: string | undefined): CardView =>
  card.artUrl !== undefined || card.skinArt !== undefined ? card : { ...card, skinArt: scopeSkin ?? '' };

/**
 * The milestone frame a badge WEARS, and the medallion's flight when it reaches a new one (R-MILESTONE-LOCKIN-01).
 *
 * The frame follows the number the player can SEE, not the settled stat: while a roll or an effect still withholds a
 * buff, the badge keeps its old frame, and it reaches the milestone on the same beat as the number, in every phase. A
 * jump over several milestones flies once, straight to the last. Each milestone flies once per badge on screen: a stat
 * that is knocked down and buffed back over the same line mid-fight only swaps its frame.
 *
 * A minion on OFFER in the Shop never flies (owner 2026-12-19): its frame swaps at once, with the number.
 *
 * It decides in a MICROTASK, after React has settled the commit: a Shop buff first commits its final number and only
 * then is the hold placed (`Card`'s own layout effect runs after this child's), so deciding in the layout effect would
 * fly on a number nobody has seen. A microtask still runs before the browser paints.
 */
function useWornMilestone({ popRef, stat, uid, cardId, shown, settled, text, screen, fight, offer }: {
  popRef: RefObject<HTMLSpanElement>;
  stat: 'attack' | 'health';
  uid?: string;
  cardId: string | null;
  shown: number;
  settled: number;
  text: string;
  screen: string;
  fight: boolean;
  offer: boolean;
}): number {
  const key = `${uid ?? ''}|${screen}`;
  const was = useRef({ key, tier: settled, best: settled, text });
  // A component taken over by another unit (or another screen's card) wears that unit's frame with no ceremony.
  const worn = uid === undefined || was.current.key !== key ? settled : wornTier(stat, shown, settled, was.current.tier);
  const now = useRef({ key, worn, text });
  useLayoutEffect(() => {
    now.current = { key, worn, text };
    queueMicrotask(() => {
      const w = was.current;
      const n = now.current;
      if (w.key !== n.key) { was.current = { key: n.key, tier: n.worn, best: n.worn, text: n.text }; return; }
      const from = { tier: w.tier, text: w.text };
      const up = n.worn > w.best;
      was.current = { key: n.key, tier: n.worn, best: Math.max(w.best, n.worn), text: n.text };
      const badge = popRef.current;
      if (!up || offer || uid === undefined || !badge || settledQuietly(uid)) return;
      fireStatMilestone({ cardId, stat, badge, tier: n.worn, from: from.tier, fromText: from.text, speed: fight ? useGame.getState().combatSpeed : 1 });
    });
  }, [key, worn, text, popRef, stat, uid, cardId, fight, offer]);
  return worn;
}

/**
 * ONE STAT BADGE (plate + number), and the only thing that re-renders while a number rolls (R-PERF-STAT-ROLL-01).
 *
 * A stat change can be WITHHELD from the badge until an effect delivers it (see `fx/statHold.ts`): the cue holds the
 * delta, the roll reveals it, so the digits change on the effect's clock instead of the reducer's. `Card` used to own
 * that subscription, so every step of a roll re-rendered the whole 1,700-line card (art, frame, keyword auras, text):
 * a big buff shows a new value every frame for 650 ms, per buffed unit. The badge owns it now. Its snapshot is this
 * stat's own withheld remainder (a primitive), so a card with nothing held, or with only its other stat rolling,
 * never re-renders.
 *
 * What it prints: the live value MINUS whatever has not been shown yet, so the number stays correct under anything
 * else that touches the unit mid-hold (see statHold.ts on why it is a delta). Floored at 0 as a last line of defence:
 * an AUTHORED `react` layer sets `reel` by hand in a def, and a mid-roll frame may overshoot, but it may not print a
 * negative stat.
 */
const StatBadge = memo(function StatBadge({ stat, uid, cardId, value, base, floor, ms, screen, fight, offer, popRef }: {
  stat: 'attack' | 'health';
  uid?: string;
  cardId: string | null;
  /** The unit's TRUE current value (`card.attack` / `card.health`). */
  value: number;
  base?: number;
  floor?: number;
  /** Milestone tier of the SETTLED stat (0 = no frame disc). */
  ms: number;
  screen: string;
  /** In a fight: a milestone plays at the fight's speed. */
  fight: boolean;
  /** On offer in the Shop: a milestone only swaps the frame. */
  offer: boolean;
  /** Owned by `Card`: the milestone FX measures this element. */
  popRef: RefObject<HTMLSpanElement>;
}) {
  const heldNow = useSyncExternalStore(subscribeStatHolds, () => (uid ? heldFor(uid)?.[stat] ?? 0 : 0), () => 0);
  const shown = heldNow !== 0 ? Math.max(0, value - heldNow) : value;
  // The printed number (abbreviated from 100k) and its shrink-to-fit bucket (`statFit`): a 4+ glyph value steps its
  // font down so it stays inside the badge's disc instead of spilling over it (owner report 2026-10-16).
  const text = formatStat(shown);
  // Each badge pops independently, so a buff that only moves attack leaves the health badge alone.
  useBadgePop(popRef, shown, screen, uid);
  const worn = useWornMilestone({ popRef, stat, uid, cardId, shown, settled: ms, text, screen, fight, offer });
  const short = stat === 'attack' ? 'atk' : 'hp';
  return (
    <span ref={popRef} data-milestone={worn} data-ms-wait={worn < ms ? '' : undefined} className={`badge ${short}${statCls(shown, base, floor)}`}>
      {worn >= 1 && <span className="msglow" aria-hidden="true" />}
      {worn >= 1 && <span className="mstint" aria-hidden="true" />}
      {worn >= 1 && <FadeImg className="msframe" src={msFrameSrc(short, worn)} alt="" aria-hidden="true" />}
      <span className="plate" aria-hidden="true" />
      <span className="value" data-fit={statFit(text)}>{text}</span>
    </span>
  );
});

/**
 * THE TIER AURA (owner 2026-12-02, R-TIER-AURA-01): light behind the tier shield from Tier 5 up, after the pack
 * opening's rip glow. Tier 5 is faint, Tier 6 stronger, Tier 7 brighter with a prismatic ring in the Ancient colours.
 * STATIC since 2026-12-16 (owner: "Go to static"): no breathing, no spin, no motes. The moving version cost about a
 * third of the Shop's late frames. Never give it an animation or its own layer back (docs/performance.md 3t).
 */
const TierAura = memo(function TierAura({ tier, golden, tstyle }: { tier: number; golden: boolean; tstyle: string }) {
  return (
    <span className={`tierbadge tieraura${golden ? ' gilded' : ''}`} data-tier={tier} data-tstyle={tstyle} aria-hidden="true">
      <i className="ta-glow" />
      {/* the same glow again, ADDED on top: twice the light (owner 2026-12-02: "amplify the glow effects by 100%") */}
      <i className="ta-boost" />
      {tier >= 7 && <i className="ta-prism" />}
    </span>
  );
});

export const Card = memo(function Card({
  card,
  uid,
  onClick,
  highlight,
  targeted,
  dimmed,
  spent,
  battlecry,
  electrify,
  karwind,
  pulseFrame,
  popDelay,
  refCards,
  dragging,
  onPointerDown,
  draggable,
  onDragStart,
  onDragOver,
  onDrop,
  suppressPop,
  dealIndex,
  noReveal,
  tripleReady,
  mateTriple,
  contraband,
  enchanted,
  soulbound,
  forceFull,
  forceCompact,
  slideDir,
  handSlidePx,
  fanRot,
  dissipate,
  locked,
  lockLabel,
  plated,
  onBoard,
  shopWarband,
  offer,
  autoRoll = true,
  own = true,
  align,
}: {
  card: CardView;
  /** CELESTIAL alignment — draws the luminous crescent beneath this minion (Dawn / Dusk / Eclipse). A CHILD
   *  of the card on purpose (owner report 2026-08-06: the canvas version "hated being moved"): drags, row
   *  slides and pop-ins are all inherited for free, and only the COLOUR is derived from board position.
   *  Absent on every non-Celestial board, so an ordinary board renders nothing extra at all. */
  align?: 'dawn' | 'dusk' | 'eclipse';
  /** Instance id, exposed as data-uid so layout (FLIP) animations can track the card. */
  uid?: string;
  /** Is this YOUR unit? Default true (shop / hand / your board). Combat passes `false` for the foe's board, so
   *  its milestone badge FX reads the live tier instead of the persistent latch (foe uids repeat across fights). */
  own?: boolean;
  onClick?: () => void;
  highlight?: boolean;
  /** The current aim target of a hero power / single-target ability — strong highlight. */
  targeted?: boolean;
  /** Dim this card while a copy of it is being dragged. */
  dimmed?: boolean;
  /** Set 3 Spirits — a COPY of this hand card was summoned this fight; it stays in hand, greyed, and cannot be
   *  summoned again until the next combat (owner design 2026-09-09). Presentation only. */
  spent?: boolean;
  /** Play the one-shot SPELL-buff cue — an in-place grow/shrink plus an outward spark blast. Fired
   *  when a hand spell's (or Ruby's) printed value just went UP, so the player sees which cards were affected. */
  /** One-shot flourish beneath a just-played minion whose Battlecry fired. */
  battlecry?: boolean;
  /** Electric flash — a Mech being magnetized onto by Combinator's End-of-Turn. */
  electrify?: boolean;
  /** Battlecry-trigger proc flash: `'flame'` = a Dragon just buffed by Karwind (orange); `'haze'` = Bane
   *  just enchanted Fodder (purple). On top of the normal buff flash. */
  karwind?: 'flame' | 'haze' | false;
  /** Bloom the CARD FRAME light blue — the watcher's frame surface (CSS fallback when the Pixi `watcher-pulse`
   *  def can't play). A per-fire nonce keyed onto the `.framepulsering` overlay so each fire replays. */
  pulseFrame?: number;
  /** Hold this card's mount pop for ~0.2s before it appears — a battlecry-summoned token waits a beat
   *  after the trigger pulse fires, so you see the pulse THEN the token (e.g. Alleycat → Stray). */
  popDelay?: boolean;
  /** Cards this card references (the token it summons / Fodder it buffs) — shown as a hover popup. */
  refCards?: CardView[];
  /** A drag is in progress somewhere — suppress the referenced-card hover popup (you're holding a card). */
  dragging?: boolean;
  onPointerDown?: (e: ReactPointerEvent) => void;
  draggable?: boolean;
  onDragStart?: (e: DragEvent) => void;
  onDragOver?: (e: DragEvent) => void;
  onDrop?: (e: DragEvent) => void;
  /** Suppress the one-shot mount pop (used when the warband re-mounts on return from combat). Read
   *  once at mount and frozen, so toggling it later can't re-trigger the animation. */
  suppressPop?: boolean;
  /** Shop REFRESH deal: this card drops in with a `--deal-i` stagger (rightmost = 0). A number suppresses the mount
   *  pop. Deliberately NOT frozen at mount: Recruit clears it to finish a deal early. */
  dealIndex?: number;
  /** No hover reveal (the floating full card): a board shown only to look at, where it floated behind the page
   *  (owner 2026-11-06, the party home's game view: "we dont need that at all"). Right-click Inspect still works. */
  noReveal?: boolean;
  /** A tavern offer that would complete a triple if bought (you already hold 2 copies) — gets a
   *  gold glow + floating up-arrows to flag it. */
  tripleReady?: boolean;
  /** DUOS (R-DUOS-MATE-TRIPLE-01): my teammate is one copy short of a Gild on this card, so buying (or holding) it and
   *  passing it completes their triple: the same hint as `tripleReady`, tinted teal (the pass colour). */
  mateTriple?: boolean;
  /** Pete (Contrabanana): a smuggled tier-above Shop offer — one-shot flash as the row lands. */
  contraband?: boolean;
  /** Croupier Cia's Lucky Seat: this offer wears the Enchanted treatment — a purple chained wisp. Purely
   *  cosmetic; it changes nothing about the card you buy. */
  enchanted?: boolean;
  /** Sable's Soulbind: this minion is one of the two bound ends this turn — draws the ring above it. */
  soulbound?: boolean;
  /** Render the full-text card regardless of the global compact setting — used by the hover reveal. */
  forceFull?: boolean;
  /** Render the compact arched tile regardless of the global compact setting (a stored board inside a fixed-size
   *  panel: the text drawer would hang out of the tile, and the hover reveal already shows the full card). */
  forceCompact?: boolean;
  /** Pre-emptive reorder slide: -1 shifts the card half a slot LEFT, +1 half a slot RIGHT, 0/undefined none.
   *  A CSS `transition: transform` (active while dragging) glides it as the drop gap moves — the neighbour
   *  "make room" animation. Half-slot each side keeps the row centred and matches the final drop position. */
  slideDir?: number;
  /** Hand reorder slide, in PIXELS (the hand's cards overlap, so the slot width is measured, not derived).
   *  Composes with the hand's translateY tuck so the fan keeps its tuck while parting to make room. */
  handSlidePx?: number;
  /** Hand-fan tilt in DEGREES for this card's position (negative = left of centre, positive = right). Fed to
   *  the `--fan-rot` CSS var; the `.row.hand .card` rule rotates the card by it (flattened while dragging). */
  fanRot?: number;
  /** SET 3 WHISPER DISSIPATE (`whisperDissipate.ts`): an unused Whisper leaving at End of Turn. The delay (ms) before its
   *  one-shot drift-and-fade starts (`.whisperdissipate`); absent = not leaving. */
  dissipate?: number;
  /** Disco Dan's Setlist: this hand card is locked (unplayable) until you reach its shop tier — greyed with
   *  a lock badge; the parent also refuses to start a play-drag on it. */
  locked?: boolean;
  /** Short lock caption for the badge (e.g. "Tier 4"). */
  lockLabel?: string;
  /** Render the ornate card BACKPLATE behind this card — the full card body used in hand and on the card
   *  dragged out of hand. Board / shop / combat cards are never plated. */
  plated?: boolean;
  /** This card is a minion shown as part of a BOARD (the live board in the Shop or in combat, or any other view
   *  of a board: scouting, a saved team, the ladder, an end screen). It never shows its tier badge
   *  (R-TIER-BADGE-BOARD-01, owner 2026-12-01); an unpainted seat of the same size stays in its place so the FX
   *  that anchor to the tier (the damage formation, the quest emblem) stand where the badge would be. */
  onBoard?: boolean;
  /** This board card is the player's own warband in the SHOP (Recruit's warband row, and a warband card being dragged):
   *  the only board card the "Board tier medallions" setting dresses (R-TIER-BADGE-BOARD-02, owner 2026-12-02: "just in
   *  shop on the players warband when they play them"). Combat, the foe and the end screens keep the bare seat. */
  shopWarband?: boolean;
  /** This card is a minion on offer in the Shop: a stat milestone swaps its medallion at once, with no flight
   *  (R-MILESTONE-LOCKIN-01, owner 2026-12-19). The same card in your warband or hand still flies. */
  offer?: boolean;
  /** Off switch for the intrinsic roll below (default on, so every existing `<Card>` is unaffected). Combat
   *  passes `false`: a combat badge's changes are either damage (instant by decision) or buffs (driven by the
   *  replay's own `effect` holds), so an intrinsic roll on top would double-drive damage. */
  autoRoll?: boolean;
}) {
  const boardTiersOn = useBoardTierBadgesOn(); // Settings: tier medallions on board minions (R-TIER-BADGE-BOARD-02)
  const tierStyle = useTierBadgeStyle(); // Settings: which medallion art draws the tier (R-TIER-BADGE-STYLE-01)
  const frameStyle = useMinionFrameStyle(); // Settings: the thin ring or the Classic oval (R-MINION-FRAME-STYLE-01)
  // How many whole Cards rendered this second (perf HUD). `unit renders` counts the combat wrapper only, and a render
  // that starts inside the card (a hold, a keyword wait) never showed there. One branch when the monitor is off.
  perfMonitor.count('card renders');
  const inspectCard = useGame((s) => s.inspectCard);
  // A hand card getting stronger plays the owner-authored `hand-buff` def ON the card (`handBuffFx.ts`, 2026-09-15)
  // — a `react` layer pops this element through `unitSelector`, so the card itself carries no cue state.
  // A Ward given by an "On Ward given" effect waits for that effect to arrive (fx/wardHold).
  const wardHeld = useSyncExternalStore(subscribeWardHolds, () => (uid ? isWardHeld(uid) : false), () => false);
  // …and an Execute given by an "On Execute given" effect waits the same way (fx/executeHold).
  const executeHeld = useSyncExternalStore(subscribeExecuteHolds, () => (uid ? isExecuteHeld(uid) : false), () => false);
  // …and a Rise given by an "On Rise given" effect (fx/riseHold).
  const riseHeld = useSyncExternalStore(subscribeRiseHolds, () => (uid ? isRiseHeld(uid) : false), () => false);
  // …and a Flurry whose beam is still travelling (fx/flurryHold).
  const flurryHeld = useSyncExternalStore(subscribeFlurryHolds, () => (uid ? isFlurryHeld(uid) : false), () => false);
  // ...and a Taunt whose beam is still travelling keeps the ordinary frame until it lands (fx/tauntHold).
  const tauntHeld = useSyncExternalStore(subscribeTauntHolds, () => (uid ? isTauntHeld(uid) : false), () => false);
  const tauntShown = card.keywords.includes('T') && !tauntHeld;
  // WARM THE SHIELD FRAME WHILE THE BEAM FLIES (owner 2026-11-13: "the card is switching over to the taunt frame a
  // bit late"). The frame image is only mounted once the hold lifts, so without this its fetch and decode START at
  // the landing and the frame shows a beat after it.
  useEffect(() => { if (tauntHeld) requestArt(publicArt(tauntFrameFile(card.tribe, card.tribe2, !!card.golden)), 'now'); }, [tauntHeld, card.tribe, card.tribe2, card.golden]);
  // (The stat hold itself is read by `StatBadge`, not here: a roll re-renders the two badges, never this card.)
  /**
   * ANY stat change rolls the badge — a shop buff, a gem, a Shout, a hero power, up or down, with nothing
   * authored anywhere.
   *
   * Driven by the value CHANGING rather than by an authored effect, and that is the whole point. Routing
   * this through the FX system meant six things had to line up (a def exists, it is bound to that exact
   * moment, it has a react layer, `carries` is on, `roll` is set, the phase actually fires that cue) and
   * every one of them failed silently and identically. "The stat changed" is the only signal that is
   * universal, and the badge is the only place that always sees it.
   *
   * ── the two gates ────────────────────────────────────────────────────────────────────────────────────
   * **1. It needs a `uid`, which is what keeps it out of combat.** Only the recruit surfaces pass one;
   * `Unit` renders its `Card` without a uid (the uid lives on `Unit`'s own wrapper), so a fight's damage
   * ticks and strike beats never reach here. That is deliberate rather than incidental — combat numbers are
   * already choreographed (`score.ts` holds, damage floats, the strike beats), and an unauthored roll on
   * top of that is a second clock on the same digits. Static surfaces (EndScreen, Leaderboard, Career,
   * MinionBook) pass no uid either, so a recap board never animates.
   *
   * **2. It yields to an authored effect**, via the hold's origin (see `fx/statHold.ts`). The gem cue in
   * `Recruit` holds the SAME delta for the same commit, and React flushes layout effects child-first, so
   * this one always lands first — accumulating both would withhold +2/+2 for a +1/+1 gem. `holdStat`
   * replaces this hold with the authored one, and the shared ticker's own origin check stands down for it.
   *
   * A layout effect so the hold lands BEFORE paint: in a passive effect the new number would show for one
   * frame and then jump backwards to roll, which is worse than not rolling at all.
   *
   * `prevStats` resets when the uid changes, because React reuses a Card component across units — without
   * that, a recycled card would roll from the previous minion's numbers to this one's.
   */
  // `screen` (R-DUOS-VIEW-NOREMOUNT-01): a Duos teammate swap reuses this component for the other screen's card with the
  // SAME uid (both runs count uids from one start), so a change of screen is a recycled component too.
  const screen = useContext(ScreenContext);
  const prevStats = useRef<{ uid?: string; screen: string; attack: number; health: number }>({ uid, screen, attack: card.attack, health: card.health });
  useLayoutEffect(() => {
    const prev = prevStats.current;
    prevStats.current = { uid, screen, attack: card.attack, health: card.health };
    if (prev.uid !== uid || prev.screen !== screen || uid === undefined || !autoRoll) return;   // a recycled component, not a stat change
    const dA = card.attack - prev.attack;
    const dH = card.health - prev.health;
    if (dA === 0 && dH === 0) return;
    holdStat(uid, { attack: dA, health: dH }, { origin: 'intrinsic' });
    // NO local loop and no failsafe timer. `fx/statHold.ts` owns the clock for every hold no effect claimed
    // — one rAF for the whole board instead of one per card, and it survives this card unmounting mid-roll.
    // Its schedule-aware TTL is what force-delivers a hold nobody finished.
  }, [uid, screen, card.attack, card.health, autoRoll]);

  // Milestone tier of each SETTLED stat (0 = below the first threshold → no frame; 1..5 → a frame disc). Drives
  // the badge frame art AND the data-milestone attribute below.
  const atkMs = tierOf('attack', card.attack);
  const hpMs = tierOf('health', card.health);
  // The two badge elements. `StatBadge` renders and pops them; this card only measures them (milestones).
  const atkPopRef = useRef<HTMLSpanElement>(null);
  const hpPopRef = useRef<HTMLSpanElement>(null);
  // A persistent Pixi effect rides each badge that has reached the FINAL milestone tier (≥5000), everywhere —
  // shop, warband and combat (combat units render through this same Card). Latches on for the unit's life.
  useMilestoneBadgeFx(uid, 'attack', atkMs, () => atkPopRef.current, own);
  useMilestoneBadgeFx(uid, 'health', hpMs, () => hpPopRef.current, own);
  // The arched frame is universal now. `showText` = also render the drop-down text drawer (the "full"
  // card): on a force-full card (hover reveal / hand / right-click inspect) or when the player turns the
  // compact tiles off. At rest (compact tiles on, not force-full) it's a pure arched art tile.
  // `||` here SHORT-CIRCUITED the `useGame` call whenever `forceFull` was set — a conditionally-called hook.
  // It went unnoticed while every call site passed a constant `forceFull`, but any tree position where a card
  // renders force-full after a non-force-full one shifts the whole hook order and React throws "Should have a
  // queue" (hit 2026-07-24 adding force-full cards to the Choose One prompt). Read the store unconditionally.
  const compactCards = useGame((s) => s.compactCards);
  const showText = forceFull || (!forceCompact && !compactCards);
  // Decide the mount-pop exactly once, at mount, so a later prop change never restarts the animation.
  const [popin, setPopin] = useState(() => !suppressPop && dealIndex === undefined);
  /* Re-render when this card's art framing is dialled in the tuner. `useSyncExternalStore` rather than a
     store subscription: this module must not pull in Zustand, and the counter never moves in production
     (nothing there can write an override), so a shipped card subscribes to something permanently silent. */
  useSyncExternalStore(subscribeCardArt, cardArtVersion, cardArtVersion);
  // Drop the `popin` class once the mount-pop has played. It must not linger: `.card.popin` carries the
  // `cardpop` animation, and when a board REORDER physically moves a card's DOM node the browser RE-TRIGGERS
  // that animation — so an untouched neighbour "popped" as if it were just played (most obvious on a Battlecry
  // card like Alleycat). 500ms covers the pop (0.15s) plus the summon-delay variant (0.2s delay) with margin; a held pop
  // (`popDelay`, whose delay a destroy beat can stretch to its window, `--pop-delay`) keeps it 1.2s.
  useEffect(() => {
    if (!popin) return;
    const t = window.setTimeout(() => setPopin(false), popDelay ? 1200 : 500);
    return () => window.clearTimeout(t);
  }, [popin]);
  // STEP PROC FX (owner ask 2026-07-21) — this unit's step counter just FILLED, so its effect fired: burst the
  // spell-power flourish (arrows + mote blast) FROM the counter pill itself. One hook covers every step-based
  // card, because `cardText.stepProgress()` gives them all the same counter — Avenge, Guel, Flowing Monk, Crypt
  // Drake, Bloodbinder, the gold/buy meters, cadence cards, Spirit Pup's transform, Tara's ascend — and the
  // counter renders in BOTH phases, so this fires in the shop and in combat off the one signal.
  //
  // WHEN: the counters are cyclic (1/4 → 4/4 → 1/4) or count up to a threshold, and the effect fires as the
  // counter REACHES `total`. Two ways to see that, because a tally can advance by MORE THAN ONE in a single
  // beat and skip the full reading entirely:
  //   1. it LANDS on `total` (3/4 → 4/4) — the ordinary tick, and
  //   2. it WRAPPED (current < prev) without having been full last time — e.g. AVENGE, whose tally ticks per
  //      FRIENDLY DEATH: an AoE / cleave / death cascade kills two at once, so a 4-threshold goes 3/4 → 1/4 and
  //      never shows 4/4, yet the Avenge really did fire (owner report 2026-07-21). Guel-style spell counters
  //      tick one at a time so they rarely skip; Avenge skips constantly.
  // The `prev !== total` guard on (2) is what stops a double-fire: the ordinary 4/4 → 1/4 reset AFTER a proc is
  // a wrap too, but that proc already fired on the landing. Count-up counters (Spirit Pup, Tara) clamp at
  // `total` and never wrap, and the cadence / Refresh counters are ordinary cyclic meters since 2026-10-22 (no
  // worded countdowns) — all land on `total`, so rule (1) covers them.
  //
  // Transition-only (never on mount) so a card entering play already full doesn't burst.
  //
  // Its own config (`stepProcFxConfig`), NOT the spell-power one — same primitive, independently tunable.
  const stepCounterRef = useRef<HTMLSpanElement>(null);
  const prevStepRef = useRef<number | null>(null);
  const stepScreenRef = useRef(screen);
  // The counter's last laid-out CENTRE. Kept because one card fires its flourish as the counter DISAPPEARS
  // (see below), by which point the element is unmounted and has no rect of its own to read.
  const lastStepPtRef = useRef<{ x: number; y: number } | null>(null);
  // QUEST (minion keyword): a PAID Quest's tally is not drawn (`StepProgress.done`), so everything below reads the
  // LIVE counter only. `stepQuest` marks a Quest tally: it has its own completion (the done flare below and the
  // exclamation point over the minion, `questFx.ts`), so the every-N step burst stands down for it.
  const liveStep = card.stepProgress && !card.stepProgress.done ? card.stepProgress : undefined;
  // A plain count (no pips, tally, Gold plate or text override): it wears one of the three counter looks.
  const plainStep = !!liveStep && !liveStep.turns && !liveStep.avenge && !liveStep.gold && !liveStep.label;
  const stepCur = liveStep?.current;
  const stepTotal = liveStep?.total;
  const stepQuest = !!card.stepProgress?.quest;
  const prevStepQuestRef = useRef(false);
  // THE DONE FLARE: the moment a Quest is paid its tally reads N/N once more, flares gold and lifts away
  // (`.stepcounter.questdone`: one-shot, transform / opacity only). Fired on the change itself, in both phases, off
  // the one signal: a live Quest tally on this card became a paid one, or the card evolved out from under it. A tally
  // that simply stops (its body died mid-fight) leaves quietly. Layout effect, so the flare is in the same paint the
  // live tally leaves in.
  const [questFlare, setQuestFlare] = useState<number | null>(null);
  const questLiveRef = useRef<{ total: number; cardId: string } | null>(null);
  const questScreenRef = useRef(screen);
  const stepDone = !!card.stepProgress?.done;
  const hasStep = !!card.stepProgress;
  useLayoutEffect(() => {
    const swappedIn = questScreenRef.current !== screen; // another screen's card took this component over: a first sight
    questScreenRef.current = screen;
    const was = questLiveRef.current;
    questLiveRef.current = stepQuest && !stepDone && stepTotal !== undefined ? { total: stepTotal, cardId: card.cardId } : null;
    if (!was || swappedIn || questLiveRef.current) return;
    if (stepDone || (!hasStep && card.cardId !== was.cardId)) setQuestFlare(was.total);
  }, [stepQuest, stepDone, hasStep, stepTotal, card.cardId, screen]);
  useEffect(() => {
    if (questFlare === null) return;
    const t = window.setTimeout(() => setQuestFlare(null), QUEST_FX.tallyFlareMs);
    return () => window.clearTimeout(t);
  }, [questFlare]);
  useEffect(() => {
    // Another screen's card took this component over (a Duos teammate swap): its counter is a first sight, not a tick.
    const swappedIn = stepScreenRef.current !== screen;
    stepScreenRef.current = screen;
    const prev = swappedIn ? null : prevStepRef.current;
    prevStepRef.current = stepCur ?? null;
    const wasQuest = prevStepQuestRef.current;
    prevStepQuestRef.current = stepQuest && stepCur !== undefined;
    const el = stepCounterRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width || r.height) lastStepPtRef.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    // Living Grimoire: its meter is hidden while CHARGED, so "recharged" shows up as the counter vanishing
    // rather than as a tick landing on `total` (owner correction 2026-07-24 — a 3/3 read as still-to-fill).
    // Fire the same flourish from where the counter just was, so becoming ready still reads as an event.
    // Guarded on `prev !== null` so a card that mounts already charged doesn't burst.
    if (stepCur === undefined) {
      if (prev !== null && lastStepPtRef.current && !wasQuest) { // a Quest tally leaving has its own flare, never this burst
        const { x, y } = lastStepPtRef.current;
        pixiFx.spellPower(x, y, getStepProcFxConfig());
      }
      return;
    }
    if (stepTotal === undefined) return;
    if (stepQuest) return; // a Quest filling is the Quest-complete effect's moment, not an every-N proc
    if (!isStepProcTick(prev, stepCur, stepTotal)) return;      // see the rule (+ its tests) in stepProcFxConfig
    // A PUMMEL card (Han Gover, Goldvein — the damage-meter keyword, 2026-09-21) whose fire has an
    // authored def bound at the `pummelTrigger` kind: the replay plays that def on the medallion off the
    // engine's `pummelTrigger` event, so the generic counter-pill flourish stands down for it — the same rule
    // as a bound Shout replacing the stock medallion pulse. (Only the meter cards: every other step counter
    // keeps this cue. And only while a binding resolves, so unbinding the def restores the stock burst.)
    if (damageMeterOf(CARD_INDEX[card.cardId]) && bindingFor(card.cardId, 'pummelTrigger')) return;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return;             // not laid out (hidden/unmounted) — nothing to fire from
    pixiFx.spellPower(r.left + r.width / 2, r.top + r.height / 2, getStepProcFxConfig());
  }, [stepCur, stepTotal, stepQuest, screen]);
  // The golden-aware rules text — doubled numbers (or explicit goldenText) when shown golden.
  const shownText = card.golden ? (card.goldenText ?? doubleNums(card.text)) : card.text;
  // The rules HTML, memoized on the text it renders (perf audit 2026-08-06). Unmemoized, every Card render
  // re-ran the full pipeline — renameTerms' 23 regexes + the bold/marker passes — AND handed React a fresh
  // string, forcing a dangerouslySetInnerHTML re-parse. That cost fired on all ~22 on-screen cards at once
  // whenever a shared prop flipped (drag start/end, hero arm), inside the same frame as the drag's FLIP.
  const rulesHtmlMemo = useMemo(() => rulesHtml(shownText), [shownText]);
  // The card's primary mechanic glyph for the medallion — the first mechanic the card itself has (see
  // mechIcon.ts). `null` → a blank badge. Never the tribe.
  // Printed + GRANTED triggers (R-MEDAL-GRANTED-01), memoized on exactly what the resolver reads.
  // A travelling "On Execute given" effect holds the dagger with the aura: the gem changes when the beam lands.
  const mech = useMemo(
    () => resolveMech(executeHeld ? { ...card, keywords: card.keywords.filter((k) => k !== 'V') } : card),
    [card.cardId, card.keywords, card.text, card.grantedTriggers, executeHeld],
  );
  // Hover reveal (portalled to <body> so it floats over neighbours). In compact mode, hovering shows
  // the FULL card (art + name + rules text); any referenced cards (the token it summons / Fodder it
  // buffs / its Stray) trail off to the right of it. In full-text mode the card already shows its text,
  // so only the referenced cards appear. Rendered at full size with `forceFull` so it's readable.
  // `refPick` members form a pool; `pickIdx` (re-rolled every open, see showRefTip) picks the one shown.
  const [pickIdx, setPickIdx] = useState(0);
  const refFixed = refCards?.filter((c) => !c.refPick) ?? [];
  const refPool = refCards?.filter((c) => c.refPick) ?? [];
  const popupCards: CardView[] = [...(showText ? [] : [card]), ...refFixed, ...(refPool.length ? [refPool[pickIdx % refPool.length]!] : [])];
  const hasPopup = !noReveal && popupCards.length > 0;
  const [refPos, setRefPos] = useState<RefPopupPos | null>(null);
  const refTimer = useRef<number | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  // SECOND PASS: re-place against the popup's REAL size once it has rendered (`useFitRefPopup`, one measure per
  // open). The opening estimate is only an estimate. Its height overshoot made the bottom clamp shove a HAND
  // card's popup ~200px above the card (owner report 2026-09-09, Defender into Tower Shield), and a width that runs
  // short never flips, so a chain off a right-hand card ran off the screen (player report 2026-10-08).
  useFitRefPopup(popRef, refPos, setRefPos);
  // Open after a short hover (so it doesn't flash while skimming the board); position is measured when
  // it opens, so it tracks the card even if it popped up (hand) meanwhile. The full card is taller than
  // a compact tile, so the top is clamped to keep the popup on-screen.
  const showRefTip = (el: HTMLElement): void => {
    if (!hasPopup) return;
    if (refTimer.current) window.clearTimeout(refTimer.current);
    if (refPool.length > 1) setPickIdx(Math.floor(Math.random() * refPool.length)); // presentation only — never the sim's RNG
    refTimer.current = window.setTimeout(() => perfMonitor.measure('input:hover-preview', () => {
      // All placement math in STAGE px (stage.ts): the result is written as the portalled popup's CSS left/top.
      const r = rectToStage(el.getBoundingClientRect());
      const vp = stageViewport();
      const n = popupCards.length;
      const gap = 10;
      // The popup is `zoom`ed by --inspect-zoom (no longer set since the stage; falls back to 1) × the Layout Lab's --z-inspect-s size dial, so its
      // rendered footprint is that much bigger than a natural card — fold the SAME product into the width/height
      // estimates so it stays on-screen.
      const cs = getComputedStyle(document.documentElement);
      const zoom = (parseFloat(cs.getPropertyValue('--inspect-zoom')) || 1) * (parseFloat(cs.getPropertyValue('--z-inspect-s')) || 1);
      // Popup cards are PLATED, so the plate — not the tile — is the real footprint: `plate.scale` times the
      // card width, and `× 1.5550` tall (the art's locked aspect). Estimating off the bare tile put wide
      // popups off the right edge and let tall ones run off the bottom.
      const plateScale = getCardPlateConfig().scale;
      const cardW = r.width * zoom * plateScale;
      // The keyword definition column (KeywordDefs) is part of the cluster too — up to `min(144px, 25vw)` wide,
      // zoomed like the cards. Fold it into the width estimate so the flip/clamp keeps the WHOLE cluster on
      // screen: without it a card + referenced card + defs runs off the right edge and laps the hovered tile
      // and the right-side UI. 0 when the card references no keyword defs.
      const nDefs = detectCardKeywords(card).length;
      const defsW = nDefs > 0 ? gap + Math.min(144, vp.w * 0.25) * zoom : 0;
      const tipW = cardW * n + (n - 1) * gap + defsW; // cards laid left→right, plus the defs column
      // Placement is `refPopupLeft`'s (its own module, and its own tests): right if it fits, else left, else
      // CENTRED — never slammed against the left edge, which is what "shoved off to the left side of the
      // screen" was (owner report 2026-08-31).
      const left = refPopupLeft({ cardLeft: r.left, cardRight: r.right, tipW, viewportW: vp.w, gap });
      const flip = left < r.left;
      const estH = cardW * 1.5550; // plate aspect (800×1244) — clamp so it stays on-screen
      const top = Math.max(6, Math.min(r.top, vp.h - estH - 6));
      setRefPos({ left, top, origin: flip ? 'right' : 'left', anchorLeft: r.left, anchorRight: r.right, prefTop: r.top });
    }), showText ? 250 : 100);
  };
  const hideRefTip = (): void => {
    if (refTimer.current) { window.clearTimeout(refTimer.current); refTimer.current = null; }
    setRefPos(null);
  };
  useEffect(() => () => { if (refTimer.current) window.clearTimeout(refTimer.current); }, []);
  // While a card is being held/dragged, you're not "hovering" anything — drop any popup + don't open one.
  useEffect(() => { if (dragging) hideRefTip(); }, [dragging]);
  // Illustrated art (if any). `uid` lets multi-variant cards (Pup) pick a stable per-instance image.
  // An explicit `card.artUrl` wins over the id lookup — see `CardView.artUrl` for the one caller that needs it.
  // SKINS (2026-09-28): the nearest skin scope's art for this card id (the owner's skin; none = default art). One
  // Map.get against a map resolved once per snapshot (skins/skinArt.ts), and a context read, not a prop, so the
  // memo comparators (Card's and Unit's) are untouched. The Gilded frame + effects still paint on top: gilding is
  // the frame, never the illustration. A token has its own card id, so it never matches a parent's skin.
  const skinArtUrl = useMinionSkinMap().get(card.cardId);
  const artUrl = card.artUrl ?? (card.skinArt !== undefined ? card.skinArt || undefined : skinArtUrl) ?? artFor(card.cardId, uid, card.chosenOption);
  // NEVER SHOW UNDECODED ART (art pop-in fix 2026-09-29): until the illustration is fetched AND decoded the image
  // stays invisible over the `.art-wait` placeholder and fades in once ready; art already decoded (the preload's
  // normal case) renders exactly as before, with no fade. See artPreload.ts.
  const artFade = useArtFade(artUrl);
  // TAUNT frame: render the raster shield if the asset loads; on 404 fall back to the SVG placeholder.
  const [frameOk, setFrameOk] = useState(tauntFrameAvailable);
  const [tierArtOk, setTierArtOk] = useState(tierArtAvailable);
  // STANDARD / SPELL frames: same load-or-fallback guard. A card wears exactly one authored frame — Taunt wins
  // for a Taunt minion; every spell-like card gets the purple square; every other minion gets the oval. On 404
  // the flag flips and the card renders its original arch/spell look. The Triple Reward (`discoverspell`) is an
  // ordinary spell here: it used to be excluded and wear a bespoke gold look, but the owner wants it to "look
  // exactly like a shop spell card ... the frame, the pill location, everything" (2026-09-25).
  const [sframeOk, setSframeOk] = useState(stdFrameAvailable);
  const [pframeOk, setPframeOk] = useState(spellFrameAvailable);
  // Size the rules text from the LIVE text string (values already folded in), never by measuring the DOM.
  const txtBucket = plateTextBucket(shownText);
  const isTaunt = tauntShown;
  // A Ruby (set 2) is a spell-LIKE card: it wears the SPELL treatment (purple square frame, spell pill, no
  // stat footer / tribe line) even though it's its own class mechanically. `spellLike` gates the visual only.
  const spellLike = !!card.spell || !!card.ruby;
  // A plated card whose PRIMARY tribe has its own plate: drop the in-drawer tribe icon+label and print the
  // tribe name on the plate's bottom gem instead (owner 2026-07-25). Only on the plate itself (hand / drag),
  // never on an unplated board card, a spell, or the "All"-tribe case.
  // "ALL TYPES" is a property of the CARD DEF, so derive it here rather than trusting each projection to
  // carry it (owner report 2026-08-20: Lab Experiment / Paragon / Standard Bearer read "Neutral"). SIX
  // CardView builders dropped the flag — the Compendium, Career, Leaderboard, quest- and rune-reward
  // previews, and the sandbox editor — and any future one could forget again. Reading the def closes the
  // class instead of patching each site. The view still WINS when it sets the flag, which is what carries
  // the INSTANCE-level case (`allTribes` — an Anomaly-Reactor'd body, which no def knows about).
  const universalTribe = card.universalTribe ?? !!CARD_INDEX[card.cardId]?.universalTribe;
  // An All-type card is PLATED like any other (owner report 2026-08-20: its "ALL" sat in the drawer while
  // every neighbouring card printed its tribe on the plate's bottom gem). The old `&& !universalTribe`
  // exclusion existed only because the gem printed `TRIBE_LABEL[card.tribe]`, which reads NEUTRAL for these
  // cards — the gem now prints ALL instead, so the exclusion is obsolete and the label sits where the eye
  // already looks for it.
  // A spell's KIND prints where a minion's tribe does (owner ask 2026-10-09): a Ruby is not a Shop Spell, and a
  // Gift (a rune/hero hand-out, never in the shop) is neither. Every other spell — token spells like Ruby Blast
  // and the Triple Reward included — reads Shop Spell. Gift is read off the DEF, like `universalTribe`, so no
  // CardView builder has to remember to carry it.
  // A HERO POWER card (the hero-power Discover) is a fourth kind: its line names the hero it belongs to.
  // A WHISPER (Set 4) wears the plain SPELL medallion and colour, not the Gift crystal (owner 2026-10-13: "replace the
  // purple gift icon with the normal spell icon"); its kind line still names it (below).
  const isWhisper = !!CARD_INDEX[card.cardId]?.whisper;
  // The Whisper LOOK is read off the def, like `universalTribe`, so every surface (hand, Compendium, Scene Builder,
  // cast preview) wears the Whisper plate, not only a hand instance that carries `whisperKey`.
  const whisperLook = !!card.whisperKey || isWhisper;
  // A plate that will not load costs only ITSELF (R-MOBILE-ART-01): an equipped one gives way to the standard plate, and
  // only a missing standard plate leaves this card bare. It used to switch every plate off for the rest of the session.
  const [badPlates, setBadPlates] = useState<readonly string[]>(NO_BAD_PLATES);
  const plateLookCtx = useCardPlateLook();
  const plateLook = plateLookCtx && !card.golden && !whisperLook && !badPlates.includes(plateLookCtx.plate) ? plateLookCtx : null;
  const plateSrc = whisperLook ? (card.whisperGilded ? WHISPER_GILDED_PLATE_SRC : WHISPER_PLATE_SRC)
    : card.golden ? GILDED_PLATE_SRC
    : plateLook ? plateLook.plate
    : STANDARD_PLATE_SRC;
  const usePlate = !!plated && !badPlates.includes(plateSrc);
  // The tribe name goes on the plate's bottom gem (the rule is above).
  const tribePlated = usePlate && isTribePlated(card.tribe) && !spellLike;
  // A card-minted HAND SPELL (Tower Shield, Clue: `SET3_HAND_SPELLS`) reads as a Shop Spell with the Shop spell medallion,
  // never a Gift (owner 2026-12-02, R-HANDSPELL-LABEL-01). Its rules are unchanged: it still triggers Shop-spell effects.
  const isHandSpell = HAND_SPELL_IDS.has(card.cardId);
  const spellKindAttr = card.heroPowerOf ? 'power' : card.ruby ? 'ruby' : isWhisper || isHandSpell ? 'spell' : CARD_INDEX[card.cardId]?.gift ? 'gift' : 'spell';
  const spellKind = spellKindAttr === 'power' ? card.heroPowerOf! : spellKindAttr === 'ruby' ? 'Ruby' : spellKindAttr === 'gift' ? 'Gift' : isWhisper ? 'Whisper' : 'Shop Spell';
  const useSpellFrame = spellLike && pframeOk;
  const spellFrameSrc = whisperLook ? WHISPER_SPELL_FRAME_SRC : SPELL_FRAME_SRC;
  const useStdFrame = !spellLike && !isTaunt && sframeOk;
  // The FRAME and the hand PLATE obey the same rule as the art (art pop-in fix 2026-09-29): until decoded they are
  // invisible (the dark art-window stand-in shows) and fade in once, instead of the card flashing a bare white
  // window. Already-decoded frames — every one after the first seconds of a session — render exactly as before.
  // The oval follows the minion's own tribe(s) only (never "all tribes"): see minionFrame.ts.
  const stdFrameSrc = publicArt(minionFrameFile(card.tribe, card.tribe2, !!card.golden, frameStyle));
  const tauntFrameSrc = publicArt(tauntFrameFile(card.tribe, card.tribe2, !!card.golden));
  const frameSrc = tauntShown
    ? (frameOk ? tauntFrameSrc : undefined)
    : useStdFrame ? stdFrameSrc : useSpellFrame ? spellFrameSrc : undefined;
  const frameFade = useArtFade(frameSrc);
  // CARD PLATE cosmetic (owner 2026-10-14): the nearest skin scope's equipped plate replaces every standard plate,
  // whatever the tribe ("replace all plates"), and brings its own rules-text darkening. NEVER on a gilded card
  // ("nothing should ever changed for gilded cards") and never on a Whisper, whose plate is its Set 4 identity.
  if (plateLook?.frosted) startGlassPlate(); // Simple Glass: bend the board behind the plate (glassPlate.ts); one boolean check after the first card
  const plateFade = useArtFade(usePlate ? plateSrc : undefined);
  // (BOTH) MARKER (remade 2026-10-22, owner: "it's really sloppy right now"). A card whose Choose One will resolve as
  // BOTH branches wears a glow that traces its OWN silhouette (the plate in hand / Discover / Inspect, the frame in
  // the Shop), in the same tribe colour as its "(Both)" label, so the marker and the text read as one cue. It
  // CONVERGES onto the card once when it appears (the two sides closing in), then breathes on opacity only. A copy of
  // the existing hover-glow layers (`.cglow` / `.plateglow`), so it sits behind the opaque art and can never wash over
  // the card, and costs no particles. Styles: "(BOTH) MARKER" in styles.css.
  const bothGlow = !!card.chooseBothKey;
  const bothFrameGlow = bothGlow ? <div className="cglow bothglow" aria-hidden="true"><span className="cglow-rim" /></div> : null;
  return (
    <div
      className={`card compact${showText ? ' showtext' : ''}${popin ? ' popin' : ''}${dealIndex !== undefined ? ' deal' : ''}${popDelay ? ' popdelay' : ''}${highlight ? ' armed' : ''}${targeted ? ' targeted' : ''}${card.golden ? ' golden' : ''}${dimmed ? ' dragsrc' : ''}${spent ? ' spent' : ''}${battlecry ? ' bcasting' : ''}${tauntShown ? ' taunt' : ''}${card.keywords.includes('ST') ? ' stealth' : ''}${card.keywords.includes('DS') && !wardHeld ? ' dscard' : ''}${card.keywords.includes('R') ? ` reborncard${card.riseTint ? ` risetint-${card.riseTint}` : ''}` : ''}${card.keywords.includes('RB') ? ' rebirthcard' : ''}${card.keywords.includes('V') ? ' venomcard' : ''}${card.keywords.includes('W') ? ' flurrycard' : ''}${spellLike ? ' spellcard' : ''}${card.ruby ? ' rubycard' : ''}${useStdFrame ? ' stdframe' : ''}${useStdFrame && frameStyle === 'classic' ? ' classicframe' : ''}${useStdFrame || (isTaunt && frameOk) ? ' tribeframe' : ''}${useSpellFrame ? ' spellframe' : ''}${useSpellFrame && whisperLook ? ' whisperframe' : ''}${electrify ? ' electrify' : ''}${tripleReady ? ' tripready' : ''}${mateTriple && !tripleReady ? ' matetrip' : ''}${contraband ? ' contraband' : ''}${enchanted ? ' enchanted' : ''}${card.starform ? ' starform' : ''}${card.tribe2 ? ' dual' : ''}${locked ? ' locked' : ''}${card.onLoanKey ? ' onloan' : ''}${whisperLook ? ' whispercard' : ''}${usePlate ? ` plated plate-txt-${txtBucket}` : ''}${dissipate !== undefined ? ' whisperdissipate' : ''}`}
      data-uid={uid}
      data-tribe={card.tribe}
      /* Marks the Triple Reward for its gold ARRIVAL coalesce only (plateCoalesce.ts) — no styling keys on it;
         the card itself renders exactly as a spell (owner 2026-09-25). */
      data-triple-reward={card.cardId === 'discoverspell' ? '' : undefined}
      data-choose-both={card.chooseBothKey}
      data-on-loan={card.onLoanKey}
      data-whisper={card.whisperKey}
      style={{ '--c': `var(--t-${card.tribe})`, '--c2': `var(--t-${card.tribe2 ?? card.tribe})`,
        '--fan-rot': `${fanRot ?? 0}deg`,
        ...(dealIndex !== undefined ? { '--deal-i': dealIndex } : {}),
        ...(dissipate !== undefined ? { '--wd-delay': `${dissipate}ms` } : {}),
        /* PER-CARD art framing (🖼️ Card Art tuner). Spread inline so it beats the frame family's own
           `--artY`/`--artZoom` on specificity; a card with no override contributes nothing at all here. */
        // Framed under the BRANCH's key when a resolved Choose One is wearing branch art, falling back to
        // the card's own entry — the base and the branch are different pictures (owner ask 2026-08-28).
        ...(cardArtVars(card.cardId ? artVariantKey(card.cardId, card.chosenOption) : undefined, card.cardId) ?? {}),
        /* A card plate's own darkening (2026-10-14): inline, so it beats the Card Text tuner's :root values on THIS card. */
        ...(plateLook ? { '--ctx-box-a': plateLook.boxA, '--ctx-box-blend': plateLook.boxBlend, '--ctx-box-y': plateLook.boxY, ...(plateLook.frameX ? { '--plate-frame-x': plateLook.frameX } : {}), ...(plateLook.frameY ? { '--plate-frame-y': plateLook.frameY } : {}), ...(plateLook.interiorX ? { '--plate-interior-x': plateLook.interiorX } : {}), ...(plateLook.interiorSx ? { '--plate-interior-sx': plateLook.interiorSx } : {}), ...(plateLook.interiorSy ? { '--plate-interior-sy': plateLook.interiorSy } : {}), ...(plateLook.interiorY ? { '--plate-interior-y': plateLook.interiorY } : {}), ...(plateLook.artScale ? { '--plate-art-s': plateLook.artScale } : {}), ...(plateLook.frosted ? { '--plate-frost-mask': absoluteCssUrl(plateLook.plate) } : {}) } : {}),
        transform: handSlidePx
          ? `translateX(${handSlidePx}px) translateY(var(--hand-tuck, 0px)) rotate(var(--fan-rot, 0deg))` /* hand reorder: keep the tuck + fan tilt while parting */
          : slideDir ? `translateX(calc((var(--ccw) + 22px) * ${slideDir}))` : undefined } as CSSProperties}
      /* TOUCH (R-TOUCH-TAPINSPECT-01): a finger TAP on a card opens the Inspect overlay (touchInput.ts), except a choice
         option (Discover, Choose One: R-TOUCH-TAPSELECT-01), whose tap picks it; holding one opens its Inspect (the
         long-press right-click below), which carries Pick. A mouse click is unchanged. */
      onClick={(e) => {
        if (tapInspectAllowed(e.currentTarget)) { inspectCard(inspectViewOf(card, skinArtUrl)); return; }
        onClick?.();
      }}
      /* Card Art tuner: double-click targets this card. Only while that panel is open (`isPickingCardArt`),
         so normal play never has a hidden double-click meaning. `onDoubleClick` rather than `onClick`
         deliberately - a single click is already play/drag, and stealing it would break the board. */
      onDoubleClick={card.cardId ? (e) => {
        if (!isPickingCardArt()) return;
        e.preventDefault();
        e.stopPropagation();
        // Dial the picture that is actually on screen: tuning a resolved branch writes the BRANCH's entry,
        // not the base card's, so the two can be framed independently.
        beginEditCardArt(artVariantKey(card.cardId!, card.chosenOption));
      } : undefined}
      // Mouse only: a finger tap opens the full Inspect overlay instead (touchInput.ts), and the compatibility
      // mouseenter a tap fires would otherwise stack this reveal under it.
      onMouseEnter={(hasPopup || whisperLook) && !dragging ? (e) => {
        if (lastPointerWasTouch()) return;
        if (whisperLook) whisperRipple(e.currentTarget); // Set 4: the Whisper's hover ripple (one-shot, throttled)
        if (hasPopup) { const el = e.currentTarget; perfMonitor.measure('input:pointerenter', () => showRefTip(el)); }
      } : undefined}
      onMouseLeave={hasPopup ? () => perfMonitor.measure('input:pointerleave', hideRefTip) : undefined}
      onContextMenu={(e) => {
        e.preventDefault();
        // LIVE PINGS (R-PING-04, R-PING-09): a mouse right-click that gets here is a QUICK one and inspects (a HOLD pinged
        // before it reached the card, PingLayer's installRightHold). A phone long-press opens the ping menu in a game.
        const inspect = (): void => inspectCard(inspectViewOf(card, skinArtUrl));
        if (openCardPingMenu(e, uid != null ? String(uid) : null, inspect)) hideRefTip(); // the menu, not the hover reveal
        else inspect();
      }}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? `${card.name}, ${card.attack}/${card.health}` : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      onPointerDown={onPointerDown}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <HandLayer on={fanRot !== undefined}>
      {/* CELESTIAL alignment crescent — FIRST child so it paints behind the card body, whose opaque frame
          conceals the ring's upper half: what remains reads as an arc wrapping beneath the minion. */}
      {align && <div className={`alignarc aa-${align}`} aria-hidden="true" />}
      {/* Backplate — the ornate card body behind everything, on hand + dragged-from-hand cards only. FIRST
          child so tree order paints it behind every sibling; `.card.plated` isolates so its z-index can't
          escape into neighbouring cards. `<img decoding="sync">` rather than a CSS background so a 404 is detectable. */}
      {usePlate && (
        <>
          {/* Hover glow, plate edition — a COPY of the plate art seated behind the real one, carrying a
              static drop-shadow halo. Only its OPACITY animates (compositor-only), exactly how `.cglow`
              handles the frame; the real plate is opaque, so only the outward halo is ever visible. Same
              src, so the browser serves it from cache — no second decode. */}
          {/* (BOTH) MARKER, plate edition: see `bothFrameGlow` below. Its own copy of the plate behind the real
              one, so the white hover glow above keeps working untouched on a (Both) card. */}
          {bothGlow && <img decoding="sync" className={`plateglow bothglow${plateLook?.frame ? ' plate-framed' : ''}${plateFade.cls}`} src={plateLook?.frame ?? plateSrc} alt="" aria-hidden="true" draggable={false} />}
          <img decoding="sync" className={`plateglow${plateLook?.frame ? ' plate-framed' : ''}${plateFade.cls}`} src={plateLook?.frame ?? plateSrc} alt="" aria-hidden="true" draggable={false} />
          <img decoding="sync"
            className={`cardplate${plateLook?.frame ? ' plate-interior' : ''}${plateLook?.frosted ? ' plate-frosted' : ''}${plateFade.cls}`}
            src={plateSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            ref={plateFade.ref}
            onLoad={plateFade.onLoad}
            onError={() => { plateFade.onError(); setBadPlates((b) => [...b, plateSrc]); }}
          />
          {/* Tribe NAME on the plate's bottom gem — the tribe-plated card's tribe label lives here (no icon)
              instead of in the drawer (owner 2026-07-25). Positioned over the plate's bottom diamond. */}
          {spellLike && <div className="plate-tribe spellkind" data-kind={spellKindAttr} aria-hidden="true">{spellKind}</div>}
          {tribePlated && (
            <div className="plate-tribe" aria-hidden="true">
              {/* ALL replaces the printed tribe for an every-type card — NEUTRAL would say the opposite of
                  what it does. Plain text, no icon, exactly like every other tribe on this gem. */}
              {universalTribe ? <span>ALL</span> : (
                <>
                  <span>{TRIBE_LABEL[card.tribe]}</span>
                  {card.tribe2 && <> <span className="ctype-sep">/</span> <span>{TRIBE_LABEL[card.tribe2]}</span></>}
                </>
              )}
            </div>
          )}
        </>
      )}
      {/* Step-progress counter below step-based scalers — either "X/N to next step" (Guel 1/4, Monk 2/5, …) or a
          `label` override for cadence cards ("2 Turns" until Money Maker fires). Keyed on the shown value so each
          tick replays the compositor-only bump. Board minions only (populated by the caller). */}
      {/* TURN PIPS (R-TEXT-TURN-PIPS-01): an End of Turn cadence draws its countdown as pips in the same seat. */}
      {liveStep?.turns && (
        <span
          key={`tp${liveStep.turns.period}:${liveStep.turns.turnsLeft}`}
          ref={stepCounterRef}
          className="stepcounter cseat"
        >
          <CadenceGem countdown={liveStep.turns} name={card.name} />
        </span>
      )}
      {/* AVENGE TALLY (R-TEXT-AVENGE-TALLY-01): a stable key, so the tally itself animates each new mark as it lands. */}
      {liveStep?.avenge && !liveStep.turns && (
        <span key="avt" ref={stepCounterRef} className="stepcounter cseat">
          <AvengeTally have={liveStep.current} need={liveStep.total} name={card.name} />
        </span>
      )}
      {/* GOLD PLATE (R-TEXT-GOLD-PLATE-01): a Gold spend meter fills a plate and counts the Gold left DOWN. A stable key, so the fill slides. */}
      {liveStep?.gold && !liveStep.turns && !liveStep.avenge && (
        <span key="gp" ref={stepCounterRef} className="stepcounter cseat">
          <GoldPlate have={liveStep.current} need={liveStep.total} held={liveStep.goldHeld} name={card.name} />
        </span>
      )}
      {/* THE COUNTER LOOKS (R-TEXT-COUNTER-LOOKS-01): a Quest is the parchment plate, Pummel is hit marks, and every other
          count is diamonds. In combat the seat is keyed on the value, so each tick replays the fade in (`.ephemeral`);
          in the Shop the key is stable, so the fill slides. */}
      {plainStep && liveStep && (
        <span
          key={card.stepEphemeral ? `cl${liveStep.current}` : 'cl'}
          ref={stepCounterRef}
          className={`stepcounter cseat${card.stepEphemeral ? ' ephemeral' : ''}`}
        >
          {liveStep.quest ? <QuestPlate have={liveStep.current} need={liveStep.total} name={card.name} />
            : liveStep.pummel ? <HitMarks have={liveStep.current} need={liveStep.total} name={card.name} />
            : <StepDiamonds have={liveStep.current} need={liveStep.total} name={card.name} />}
        </span>
      )}
      {liveStep && !liveStep.turns && !liveStep.avenge && !liveStep.gold && !plainStep && (
        <span
          key={liveStep.label ?? liveStep.current}
          ref={stepCounterRef}
          className={`stepcounter${liveStep.label ? ' turns' : ''}${card.stepEphemeral ? ' ephemeral' : ''}`}
          aria-label={liveStep.label ?? `Step progress ${liveStep.current} of ${liveStep.total}`}
        >
          {liveStep.label ?? `${liveStep.current}/${liveStep.total}`}
        </span>
      )}
      {/* QUEST: the done flare (see `questFlare` above). The same counter element, full, for one short one-shot. */}
      {!liveStep && questFlare !== null && (
        <span className="stepcounter cseat questdone" aria-hidden="true"><QuestPlate have={questFlare} need={questFlare} done /></span>
      )}
      {/* Hover hit-pad — sits ahead of every real element so they all paint over it. (The decorative
          backplate is the only thing before it; that's inert — same z-index 0, but `pointer-events: none`,
          so it neither paints over this pad nor competes for the hover.) Styled only inside `.row.hand`,
          where it extends the hover area downward once the card pops up (see `.handpad` in styles.css).
          A plain element rather than a pseudo-element: `::before` is already the keyword-glow layer on
          Venomous / Reborn / triple-ready cards, and `::after` is the drawer bridge. */}
      <span className="handpad" aria-hidden="true" />
      {/* A board minion draws only the unpainted seat, except the Shop warband with the setting on (R-TIER-BADGE-BOARD-02). */}
      {card.tier !== undefined && (onBoard && !(shopWarband && boardTiersOn) ? (
        <span className="tierbadge tierseat" aria-hidden="true" />
      ) : tierArtOk && card.tier >= 1 && card.tier <= 7 ? (
        <>
          <FadeImg
            className="tierbadge tiershield"
            data-tier={card.tier}
            data-tstyle={tierStyle}
            src={publicArt(tierBadgeFile(card.tier, !!card.golden, tierStyle))}
            alt=""
            aria-hidden="true"
            draggable={false}
            onError={() => { tierArtAvailable = false; setTierArtOk(false); }}
          />
          {/* AFTER the shield: FX that anchor on the first `.tierbadge` must still find the shield. */}
          {card.tier >= 5 && <TierAura tier={card.tier} golden={!!card.golden} tstyle={tierStyle} />}
        </>
      ) : (
        <span className="tierbadge" data-tier={card.tier}>Tier {card.tier}</span>
      ))}
      {/* Disco Dan's Setlist lock — a padlock ribbon across a greyed card, captioned with the tier it unlocks at. */}
      {locked && (
        <span className="cardlock" aria-label={`Locked${lockLabel ? ` until ${lockLabel}` : ''}`}>
          <MenuMedal name="padlock" className="cardlock-ico" />{lockLabel ? <b>{lockLabel}</b> : null}
        </span>
      )}
      {/* Funeral on Loan — the "On Loan" text above the card (owner 2026-10-13). Its smoke is the Pixi loop. */}
      {card.onLoanKey && <OnLoanMark />}
      {/* cost badge — a gold coin overhanging the corner (the cost in Gold). Minions are a flat 3, so their
          cost is hidden (only shown if something has changed it off 3); spells always show their cost. */}
      {card.cost !== undefined && (card.spell || card.cost !== 3) && (
        <span className={`cost${card.costChanged ? ' discount' : ''}`}>
          <span className="costn">{card.cost}</span>
        </span>
      )}
      {/* Spell cast multiplier (Nimbus doubling / Yazzus) — a "×N" badge top-right telling you how many
          times this spell will cast right now. */}
      {card.castMult !== undefined && card.castMult > 1 && (
        <span className="castmult" aria-hidden="true">×{card.castMult}</span>
      )}
      {/* No keyword BADGES on the card — every keyword signifies through its own card-level treatment instead:
          Divine Shield via the CSS `.wardglass` energy shell OVER the frame (below), Reborn via its Pixi AURA
          (driven from `.card.reborncard` in Recruit), Taunt via the static grey `.card.taunt` border, and
          EXECUTE via the swirling rage aura. Execute's red medallion was the last one standing and came off
          2026-07-22 (owner) — with the aura shipped it was a second, louder signifier for the same keyword.
          The `execute` glyph is still used by the Compendium's keyword list. */}
      {/* Triple-ready: this tavern offer completes a triple if bought — gold arrows float up around it. */}
      {(tripleReady || mateTriple) && (
        <span className={tripleReady ? 'triparrows' : 'triparrows mate'} aria-hidden="true">
          <span className="ta" /><span className="ta" /><span className="ta" /><span className="ta" />
        </span>
      )}
      {/* The arched frame: the art, the corner attack/health badges, and the mechanic medallion. Fixed
          square so the badges/medallion always ride the arch even when the text drawer drops below. */}
      <div className="archbox">
        <div className={artFade.waiting ? 'art art-wait' : 'art'}>
          {artUrl ? (
            /* decoding="sync": paint the art WITH the frame in the same frame. `async` let the browser
               commit the card before the (already-preloaded, cached) image finished decoding — the residual
               per-mount pop-in the boot preloader couldn't fix. Decode cost is small (≤512px webp). */
            <>
              {/* MIRRORED EDGES (spike 2026-12-09): the same picture flipped on every side and corner of itself (eight copies), BEHIND it, so a minion's art (oval frame or Taunt
                  shield) can be drawn smaller than its window with no flat edge showing. See styles.css `.artmirror`. */}
              {(useStdFrame || isTaunt) && <span className={`artmirror${artFade.cls}`} aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <img key={i} src={artUrl} alt="" draggable={false} decoding="sync" />)}</span>}
              <img ref={artFade.ref} className={`artimg${artFade.cls}`} src={artUrl} alt="" draggable={false} decoding="sync" onLoad={artFade.onLoad} onError={artFade.onError} />
              {/* GLASS EDGE (spike 2026-12-09): a second copy of the same picture, shown only in the band inside the ring and
                  bent toward the rim by one shared, static SVG filter (glassEdge.ts). See styles.css `.artwarp`. */}
              {useStdFrame && GLASS_EDGE_ON && <span className={`artwarp${artFade.cls}`} style={{ filter: glassEdgeFilter() }} aria-hidden="true"><img src={artUrl} alt="" draggable={false} decoding="sync" /></span>}
            </>
          ) : (
            <Sprite name={spriteForTribe(card.tribe)} scale={5} />
          )}
          {/* SKIN FINISH (2026-12-04): the holo / gloss / emboss / sparkle layers a skin with a finish wears over its art.
              Renders nothing for any other art (one Map.get). */}
          <SkinFinishFor art={artUrl} />
          {/* Reborn — a faint ethereal aqua-green dome + rising randomized wisps (CSS, replacing the old Pixi
              wisp), clipped to the oval window. Each wisp carries its own random position/size/rise/drift. */}
          {/* REBIRTH (`RB`) — the VEIL: soft blue fire licking up over the portrait's lower edge (clipped to the window,
              z2 like Rise's dome), the over-the-card half of its look; the crown on the frame is RebirthCrown below. */}
          {card.keywords.includes('RB') && <div className="rebirth-veil" aria-hidden="true"><div className="rbv" /></div>}
          {card.keywords.includes('R') && !riseHeld && <RiseAura />}
        </div>
        {/* Card Art transform session (dev). Mounted on the CARD ROOT, not inside `.art`: the art window
            clips, so buttons parented there could never sit outside the card. The drag maths still measures
            `.art` (see CardArtEditor) because the stored offset is a % of the ART window, not the card. */}
        {/* Keyed by the ART VARIANT, not the card id: a resolved Choose One branch opens its session under
            `artVariantKey(id, chosenOption)` (see the double-click above), so comparing against the bare id never
            mounted the editor for a branch — Coppercoat Spellsword's option-2 art could not be framed at all
            (Bug Board 507425ef). Same key in, same key mounted, and the session writes the BRANCH entry. */}
        {card.cardId && editingCardArt() === artVariantKey(card.cardId, card.chosenOption) && <CardArtEditor cardId={artVariantKey(card.cardId, card.chosenOption)} />}

        {/* WARD GLASS (Divine Shield) — the "engulf the frame" layer (owner-chosen approach B, 2026-07-21).
            The `.ward` dome above is trimmed to the ART window by design, so it can never reach the gold.
            This is a SECOND dome painted OVER the frame (z4 vs the frame's z3) and clipped to the frame's own
            silhouette, so the whole card — gold included — reads as sealed inside the glass. Its FACETS live
            here rather than in the inner dome: one sphere at the frame's size means the hex must map to THAT
            sphere, not a smaller one inside the art (owner note).
            Geometry is pure CSS per frame type (oval / spell square / taunt heater), mirroring `.cframe-tint`
            so it tracks the frame at any card scale with no measuring — see styles.css "WARD GLASS". */}
        {card.keywords.includes('DS') && !wardHeld && <WardGlass resilient={card.keywords.includes('RW')} />}
        {/* Flurry (W) — wind blades swirling the card: a CSS ring stack (styles.css `.flurrycard .flurry`).
            Lives in the archbox (NOT `.art`, which clips) at z2 — above the art, below the frame — so the
            swirl orbits AROUND the card like the preview. Static gradient/mask paint from flurryConfig; only
            transform (spin + wrapper squash) and opacity (breathe) animate. Rides drag + the lunge for free. */}
        {card.keywords.includes('W') && !flurryHeld && <FlurryAura />}
        {/* Execute (V) — a swirling ring of rage: smoke, comet arcs, glints and drifting shards. Sits at z4,
            over the art AND the frame but under the badges, exactly like the Ward shell (owner ruling) — not
            Flurry's z2. Every gradient/mask/blur is static paint precomputed in executeConfig; only transform
            and opacity animate. Replaced the old lime venom rim + drip globs (2026-07-21). */}
        {card.keywords.includes('V') && !executeHeld && <ExecuteAura />}
        {/* TAUNT frame — the built shield laid OVER the portrait, whose clip (`--heater`) is traced from the same
            shield's window. If it fails to load the card shows its art with no frame. */}
        {tauntShown && frameOk && (
          <>
            {/* INNER SHADOW on the shield, as on the oval (`.cinner`). */}
            <span className={`cinner${frameFade.cls}`} aria-hidden="true" />
            {/* grounding shadow (see styles.css "GROUNDING SHADOW"): a black, blurred copy of the frame seated
                behind the art, so the shield reads as sitting on the board rather than floating. */}
            <img decoding="sync" className={`tframe tframe-img cshadow${frameFade.cls}`} src={tauntFrameSrc} alt="" aria-hidden="true" />
            {/* hover glow (see styles.css ".cglow"): a pure-teal SILHOUETTE of the frame seated behind the art
                (z0) — a masked child (the bright rim) inside a parent that casts the soft bloom. Not a frame-PNG
                copy, so it's always teal and W/H-scalable with no gold/silver frame ever showing. */}
            {bothFrameGlow}<div className="cglow" aria-hidden="true"><span className="cglow-rim" /></div>
            <img decoding="sync"
              className={`tframe tframe-img${frameFade.cls}`}
              src={tauntFrameSrc}
              alt=""
              aria-hidden="true"
              ref={frameFade.ref}
              onLoad={frameFade.onLoad}
              onError={() => {
                frameFade.onError();
                tauntFrameAvailable = false;
                setFrameOk(false);
              }}
            />
          </>
        )}
        {/* STANDARD OVAL frame (every non-Taunt minion) — the authored gold oval laid OVER the portrait, which is
            clipped to the frame's elliptical window. Neutral gold on every tribe. See styles.css "AUTHORED FRAMES". */}
        {useStdFrame && (
          <>
            {/* INNER SHADOW (owner 2026-11-30: "a layer between the minion frame and the minion art"): one shared
                image per metal, painted by CSS (`.cinner`), above the portrait and below the ring; it wears the frame's
                fade class so it never shows before its ring has decoded. NOT a `.cframe`:
                glows and tone filters key on that class and are cast from the frame's own outline. */}
            <span className={`cinner${frameFade.cls}`} aria-hidden="true" />
            {/* grounding shadow (see styles.css "GROUNDING SHADOW") — a black, blurred copy of the oval seated
                behind the art so the card sits on the board. */}
            <img decoding="sync" className={`cframe cframe-img cshadow${frameFade.cls}`} src={stdFrameSrc} alt="" aria-hidden="true" />
            {/* hover glow (see styles.css ".cglow"): a pure-teal SILHOUETTE of the frame seated behind the art
                (z0) — a masked child (the bright rim) inside a parent that casts the soft bloom. Not a frame-PNG
                copy, so it's always teal and W/H-scalable with no gold/silver frame ever showing. */}
            {bothFrameGlow}<div className="cglow" aria-hidden="true"><span className="cglow-rim" /></div>
            <img decoding="sync"
              className={`cframe cframe-img${frameFade.cls}`}
              src={stdFrameSrc}
              alt=""
              aria-hidden="true"
              ref={frameFade.ref}
              onLoad={frameFade.onLoad}
              onError={() => {
                frameFade.onError();
                stdFrameAvailable = false;
                setSframeOk(false);
              }}
            />
            {/* colour-overlay layer (🖼️ Card Frames tuner) — a tint masked to the frame silhouette, painted OVER
                the frame img (later sibling, same z); opacity-0 no-op until --fovl-a is set/baked. */}
            <span className="cframe-tint" aria-hidden="true" />
            {/* SUNMANE'S ARC (R-FX-SUNMANE-WAVE-01): on a combat unit that has been given its Rally. Reads its own slot in
                the arc store, so it renders nothing (and costs one map lookup) on every other card. */}
            {uid && onBoard && <SunArc uid={uid} />}
          </>
        )}
        {/* SPELL ARCH frame (regular spells; the Set 4 Whisper keeps its painted arch). */}
        {useSpellFrame && (
          <>
            {/* INNER SHADOW on the arch, as on the oval (`.cinner`; the Whisper arch hides it). */}
            <span className={`cinner${frameFade.cls}`} aria-hidden="true" />
            {/* grounding shadow (see styles.css "GROUNDING SHADOW") — a black, blurred copy of the square seated
                behind the art so the spell sits on the board. */}
            <img decoding="sync" className={`cframe cframe-img cshadow${frameFade.cls}`} src={spellFrameSrc} alt="" aria-hidden="true" />
            {/* hover glow (see styles.css ".cglow"): a pure-teal SILHOUETTE of the frame seated behind the art
                (z0) — a masked child (the bright rim) inside a parent that casts the soft bloom. Not a frame-PNG
                copy, so it's always teal and W/H-scalable with no gold/silver frame ever showing. */}
            {bothFrameGlow}<div className="cglow" aria-hidden="true"><span className="cglow-rim" /></div>
            <img decoding="sync"
              className={`cframe cframe-img${frameFade.cls}`}
              src={spellFrameSrc}
              alt=""
              aria-hidden="true"
              ref={frameFade.ref}
              onLoad={frameFade.onLoad}
              onError={() => {
                frameFade.onError();
                spellFrameAvailable = false;
                setPframeOk(false);
              }}
            />
            {/* colour-overlay layer (🖼️ Card Frames tuner) — a tint masked to the frame silhouette, painted OVER
                the frame img (later sibling, same z); opacity-0 no-op until --fovl-a is set/baked. */}
            <span className="cframe-tint" aria-hidden="true" />
          </>
        )}
        {/* REBIRTH (`RB`) — soft blue-white fire burning ON the frame (z4, over the art and the gold like Ward's
            shell, under the badges), a faint glow and rising embers. Pre-rendered, pre-blurred SVG frames
            cross-faded by opacity; the shield variant follows Taunt's heater. See `RebirthCrown` + styles.css. */}
        {card.keywords.includes('RB') && <RebirthCrown shield={tauntShown} />}
        {/* Golden (tripled) marker — authored gilded badge PNG (was a CSS gold-circle + crown glyph); pairs with
            the gold arch frame so a tripled minion is instantly findable in a row. */}
        {card.golden && <span className="goldcrown" aria-hidden="true"><FadeImg className="goldcrown-img" src={GILDED_BADGE_SRC} alt="" aria-hidden="true" /></span>}
        {spellLike ? (
          <span className="ctype spell spellmed" data-med={whisperLook && spellKindAttr === 'spell' ? 'whisper' : spellKindAttr} role="img" aria-label={spellKind}>
            <FadeImg className="spellmed-img" src={spellKindAttr === 'power' ? POWER_MEDALLION_SRC : spellKindAttr === 'ruby' ? RUBY_MEDALLION_SRC : spellKindAttr === 'gift' ? GIFT_MEDALLION_SRC : whisperLook ? WHISPER_MEDALLION_SRC : SPELL_MEDALLION_SRC} alt="" aria-hidden="true" draggable={false} />
          </span>
        ) : (
          <>
            {/* Stat badges — three nodes each so FX can target them separately (docs/fx-vocabulary.md):
                the `.badge` wrapper seats the pair, `.plate` is the shape, `.value` is the digit. Plate and
                value are SIBLINGS, not nested, so the plate can scale without dragging the number. */}
            <StatBadge stat="attack" uid={uid} cardId={card.cardId} fight={!autoRoll} offer={offer === true} value={card.attack} base={card.baseAttack} floor={card.floorAttack} ms={atkMs} screen={screen} popRef={atkPopRef} />
            <StatBadge stat="health" uid={uid} cardId={card.cardId} fight={!autoRoll} offer={offer === true} value={card.health} base={card.baseHealth} floor={card.floorHealth} ms={hpMs} screen={screen} popRef={hpPopRef} />
            {/* mechanic medallion — the card's primary mechanic glyph, eclipsing the arch's base centre. Rendered
                ONLY when a mechanic resolves: no icon → no gem at all (owner ask 2026-09-22), never an empty circle.
                Epic units wear the epic badge INSTEAD of a mechanic gem, so suppress the gem for them (owner ask
                2026-09-23 — Elderhorn / Orivax carried both Choose One + epic). */}
            {mech && !isEpicUnit(card.cardId) && (() => {
              // PNG art → the hybrid img PLUS a same-shape tint overlay (🎖️ Medallions tuner; inert at amount 0).
              // `data-art` picks the overlay's mask (one stylesheet rule per art, R-PERF-MEDALLION-MASK-01: never an inline url()). SVG-glyph mechanics keep the plain <Icon>.
              const medSrc = mechMedallionSrc(mech.id);
              const medTint = mechMedallionArtTint(mech.id); // per-mechanic colour sheen (Execute → red multiply)
              return (
                <span className="cgem" aria-hidden="true">{medSrc
                  ? <><FadeImg className="cgem-img" src={medSrc} alt="" aria-hidden="true" style={{ '--cgem-art-mech': mechMedallionArtScale(mech.id), '--cgem-art-rot': `${mechMedallionArtRotate(mech.id)}deg` } as CSSProperties} /><span className="cgem-tint" data-art={mechMedallionArtId(mech.id) ?? undefined} style={{ '--cgem-art-mech': mechMedallionArtScale(mech.id), '--cgem-art-rot': `${mechMedallionArtRotate(mech.id)}deg`, ...(medTint ? { '--cgem-tint': medTint.color, '--cgem-tint-amt': medTint.amt, '--cgem-tint-blend': medTint.blend } : {}) } as CSSProperties} aria-hidden="true" /></>
                  : <Icon name={mech.glyph} />}</span>
              );
            })()}
            {/* EPIC medallion — a SEPARATE badge on "epic" units (trigger/cast multipliers: Drakko, Sylus, …).
                Own tuner (size/placement, --epic-*), always the same icon (no gild/silver), medallion drop shadow. */}
            {isEpicUnit(card.cardId) && <FadeImg className="epic-medallion" src={epicMedallionSrc(card.cardId)} alt="" aria-hidden="true" />}
          </>
        )}
        {/* WATCHER frame bloom — a one-shot light-blue ring on the whole card frame (CSS fallback for the
            Pixi `watcher-pulse` def). A direct child of `.archbox` (sibling to the frame/art layers) so its
            `inset: 0` rings the whole card; keyed on the nonce so React remounts + replays each fire. */}
        {pulseFrame ? <span key={`framepulse-${pulseFrame}`} className="framepulsering" aria-hidden="true" /> : null}
      </div>
      {/* Text drawer — drops down from the arched frame on the "full" card (hover reveal, hand, right-
          click inspect, or the always-on-text setting): name, rules text, tribe. Rendered ONLY when the
          `showtext` class would display it (perf audit 2026-08-06): it used to render unconditionally and
          sit at display:none on every resting compact tile, paying the name/desc/tribe DOM — including the
          rules-HTML parse — for tiles that never showed it. `showText` is the same prop that drives the
          class, so presence and visibility can't drift. */}
      {showText && <div className="drawer">
        {/* BACKBOX — an authored dark shape behind the text panel, darkening the plate under it so the rules
            text reads cleanly. FIRST child so tree order paints it behind every text sibling; `.drawer` keeps
            NO z-index (load-bearing — see styles.css) so this needs none either. Dialed in the 🔤 Card Text
            tuner (backbox · size/x/y/opacity/blend). */}
        {/* A GILDED card has none (owner 2026-10-15: "the gilded card no longer needs the darkening plate at all"):
            its plate is already dark behind the text. A Gilded Whisper keeps its Whisper darkening. */}
        {!(card.golden && !whisperLook) && !(plateLook && !plateLook.backbox) && (
          <FadeImg className="descbox" src={plateLook?.backbox ?? (whisperLook ? DESC_BOX_SRC : STANDARD_DESC_BOX_SRC)} alt="" aria-hidden="true" draggable={false} />
        )}
        {/* A LAYERED plate's FRAME (owner 2026-10-15): above the darkening, below the name and text, so the frame's
            flowers and vines are never darkened. Seated on the plate's own box (styles.css `.plate-frame`). */}
        {usePlate && plateLook?.frame && (
          <img decoding="sync" className="plate-frame" src={plateLook.frame} alt="" aria-hidden="true" draggable={false} />
        )}
        <CardName name={card.name} />
        {/* DIVIDER — separates the name from the rules text. Only when there IS rules text: on a vanilla card it
            would just sit between the name and the tribe line. Sized/placed by `.namediv` in styles.css. */}
        {card.text && <FadeImg className="namediv" src={NAME_DIVIDER_SRC} alt="" aria-hidden="true" draggable={false} />}
        {card.text && (
          <div className="desc">
            <span dangerouslySetInnerHTML={{ __html: rulesHtmlMemo }} />
          </div>
        )}
        {spellLike && !usePlate && <div className="dtribe spellkind" data-kind={spellKindAttr}>{spellKind}</div>}
        {!spellLike && !tribePlated && (
          <div className="dtribe">
            {/* An "All" type prints ALL rather than its printed tribe — Lab Experiment reads `neutral` in data
                but counts as every tribe, and showing NEUTRAL made it look like it took no tribal buffs. */}
            {universalTribe ? (
              <><Icon name="star" /> <span>All</span></>
            ) : (
              <>
                <Icon name={TRIBE_ICON[card.tribe]} /> <span>{TRIBE_LABEL[card.tribe]}</span>
                {card.tribe2 && (
                  <> <span className="ctype-sep">/</span> <Icon name={TRIBE_ICON[card.tribe2]} /> <span>{TRIBE_LABEL[card.tribe2]}</span></>
                )}
              </>
            )}
          </div>
        )}
      </div>}
      {/* Karwind — a Dragon just got Karwind's battlecry-triggered buff: flames sweep up the card
          (on top of the normal green buff flash), marking it as Karwind's doing. */}
      {karwind === 'flame' && (
        <span className="karwindflame" aria-hidden="true">
          <span className="kf-glow" />
          <span className="kf-tongue" style={{ '--kx': '14%', '--kd': '0.02s' } as CSSProperties} />
          <span className="kf-tongue" style={{ '--kx': '32%', '--kd': '0.05s' } as CSSProperties} />
          <span className="kf-tongue" style={{ '--kx': '50%', '--kd': '0s' } as CSSProperties} />
          <span className="kf-tongue" style={{ '--kx': '68%', '--kd': '0.04s' } as CSSProperties} />
          <span className="kf-tongue" style={{ '--kx': '86%', '--kd': '0.02s' } as CSSProperties} />
        </span>
      )}
      {/* Croupier Cia's Lucky Seat enchant treatment is the authored `cia-hp` FX (fired from
          `useCiaEnchantedFx` when a shop card enchants) — no per-card DOM element here. */}
      {/* Sable's Soulbind — a purple ring hovering ABOVE each bound minion for the turn the bond is live
          (owner ask 2026-08-16), so the pair is readable at a glance. Static shadow, opacity-only breathe. */}
      {soulbound && <span className="soulbindflash" aria-hidden="true" />}
      {soulbound && <span className="soulbindmark" aria-hidden="true" />}
      {/* Bane — a battlecry just enchanted the Fodder card type run-wide: a soft purple haze swells from
          under the card (Bane itself + any Fodder on the board it buffed), matching the other Fodder FX. */}
      {karwind === 'haze' && (
        <span className="fodderhaze" aria-hidden="true"><span className="fh-glow" /></span>
      )}
      {/* Battlecry flourish — a glowing sigil swells from *under* the card (tribe-tinted),
          with motes rising up its face, when its Battlecry fires on play. */}
      {battlecry && (
        <span className="bcryfx" aria-hidden="true">
          <span className="bc-glow" />
          <span className="bc-mote" style={{ '--a': '-22deg' } as CSSProperties} />
          <span className="bc-mote" style={{ '--a': '0deg' } as CSSProperties} />
          <span className="bc-mote" style={{ '--a': '22deg' } as CSSProperties} />
        </span>
      )}
      {/* Hover reveal — portalled to <body> so it floats above neighbouring cards. The full card first
          (in compact mode), then any referenced cards trailing to its right. All forced full-size, and
          PLATED (owner 2026-07-21): this popup is the "read the whole card" surface for shop and warband
          tiles, so it wears the same body as a hand card rather than floating as bare text over the board.
          Safe for `.card.plated`'s `isolation: isolate` — the popup is portalled to <body>, so it's never
          the element a combat lunge is transforming. */}
      {refPos && hasPopup && createPortal(
        <div className="cardref" ref={popRef} style={{ left: refPos.left, top: refPos.top } as CSSProperties}>
          <div className="cardref-shadow"><div className="cardref-inner" style={{ transformOrigin: `${refPos.origin} center` } as CSSProperties}>
            {/* When the reveal opens LEFT (flipped, origin 'right'), the cards sit nearest the hovered tile and
                the defs go on the far (outward) side, so the column never laps back over the source. Opening
                right, it's the reverse: cards first, defs on the far right. */}
            {refPos.origin === 'right' && <KeywordDefs card={card} mech={mech} />}
            {popupCards.map((rc, i) => (
              <Card key={`${rc.cardId ?? i}-${i}`} card={rc} forceFull plated />
            ))}
            {refPos.origin === 'left' && <KeywordDefs card={card} mech={mech} />}
          </div></div>
        </div>,
        stageHost(),
      )}
      </HandLayer>
    </div>
  );
});

/** The shards the orange RESILIENT layer bursts into when its first hit lands (owner 2026-09-26: "a burst/shatter
 *  effect ... really clean"): eight sharp glass slivers born ON the shell's rim, each pointing outward, that fly
 *  straight out, spin a little, shrink and fade. Few, sharp, no debris. `x`/`y` seat the sliver on the rim (% of the
 *  shell box), `w` sizes it, `r0` aims it outward; `dx`/`dy` is its flight (% of the shell box) and `spin` its turn.
 *  Only transform + opacity animate (one-shot, `wgshardfly` on the wrapper, `wgshardspin` on the sliver). */
const SHARD_A = 'polygon(50% 0%, 100% 34%, 70% 100%, 22% 86%, 0% 28%)';
const SHARD_B = 'polygon(38% 0%, 100% 52%, 58% 100%, 0% 64%)';
const SHARD_C = 'polygon(52% 0%, 88% 66%, 34% 100%, 6% 44%)';
const RESIL_SHARDS: readonly { x: string; y: string; w: string; r0: string; dx: string; dy: string; spin: string; shape: string }[] = [
  { x: '44%', y: '4%', w: '17%', r0: '-8deg', dx: '-5%', dy: '-34%', spin: '-40deg', shape: SHARD_A },
  { x: '81%', y: '16%', w: '14%', r0: '42deg', dx: '20%', dy: '-22%', spin: '55deg', shape: SHARD_B },
  { x: '96%', y: '48%', w: '19%', r0: '88deg', dx: '36%', dy: '-1%', spin: '-30deg', shape: SHARD_C },
  { x: '83%', y: '82%', w: '14%', r0: '134deg', dx: '22%', dy: '22%', spin: '48deg', shape: SHARD_A },
  { x: '48%', y: '96%', w: '18%', r0: '182deg', dx: '-1%', dy: '35%', spin: '-52deg', shape: SHARD_B },
  { x: '16%', y: '81%', w: '13%', r0: '228deg', dx: '-22%', dy: '19%', spin: '36deg', shape: SHARD_C },
  { x: '4%', y: '45%', w: '16%', r0: '276deg', dx: '-33%', dy: '-3%', spin: '-44deg', shape: SHARD_A },
  { x: '22%', y: '14%', w: '14%', r0: '322deg', dx: '-18%', dy: '-24%', spin: '60deg', shape: SHARD_B },
];

/**
 * WARD GLASS — the energy shell (see styles.css "WARD GLASS"). A RESILIENT Ward (`RW`, owner 2026-09-26) wears the
 * same shell re-tinted red-and-orange (`.resil` swaps the shell's colour vars) with a clean orange outline. When the
 * Resilient layer's first hit strips `RW` (combat's `wardDowngrade`), the shell reverts to the plain Ward at once and
 * the orange layer plays ONE clean shatter on top (owner 2026-09-26, "a burst/shatter effect ... really clean"): a
 * hot flare of the orange rim, its outline kicks outward, and eight sharp slivers fly off the rim and fade (~400 ms).
 * The Pixi `resilient-ward-shatter` sparks fire with it (aura channel). Transform/opacity only; the layer unmounts on
 * its animation end. No loop touches a paint property.
 */
const WardGlass = memo(function WardGlass({ resilient }: { resilient: boolean }) {
  const was = useRef(resilient);
  const [crack, setCrack] = useState(0);
  const screen = useContext(ScreenContext);
  const wasScreen = useRef(screen);
  useEffect(() => {
    // Not on a Duos teammate swap: the other screen's card with this uid never had this ward (R-DUOS-VIEW-NOREMOUNT-01).
    if (was.current && !resilient && wasScreen.current === screen) setCrack((n) => n + 1);
    was.current = resilient;
    wasScreen.current = screen;
  }, [resilient, screen]);
  return (
    <div className={`wardglass${resilient ? ' resil' : ''}`} aria-hidden="true">
      <div className="wg-fill" />
      <div className="wg-hex" />
      <div className="wg-sheen" />
      <div className="wg-rim" />
      {resilient && <div className="wg-resil-rim" />}
      {crack > 0 && (
        <div key={crack} className="wg-crack" onAnimationEnd={(e) => { if (e.target === e.currentTarget) setCrack(0); }}>
          <div className="wg-flash" />
          <div className="wg-burstring" />
          {RESIL_SHARDS.map((sh, i) => (
            <div key={i} className="wg-shardfly" style={{ '--dx': sh.dx, '--dy': sh.dy } as CSSProperties}>
              <div className="wg-shard" style={{ left: sh.x, top: sh.y, width: sh.w, clipPath: sh.shape, '--r0': sh.r0, '--spin': sh.spin } as CSSProperties} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

/**
 * EXECUTE (V) aura — the swirling ring of rage. Layers are GENERATED (the counts are dials), so unlike Ward
 * this can't ride on CSS vars alone: a tuner change has to rebuild the DOM. `useSyncExternalStore` subscribes
 * to executeConfig's snapshot, which is a stable frozen reference that only changes when the DEV tuner writes.
 * In production nothing ever notifies, so every card renders the module-load snapshot once and never again.
 */
/** The STATIC-PAINT half of an Execute layer's inline style (gameplay perf pass 2026-10-09): its gradient, band
 *  mask, blur and opacity go on a plain child, and the animated element keeps only its motion. A filter or mask on
 *  an element that is itself a COMPOSITED, animating layer (`will-change: transform`) is re-applied by the GPU
 *  compositor as a render pass on every frame; on a non-composited child it is rasterised once into the moving
 *  layer's texture. Same picture: CSS applies an element's filter / mask / opacity in its local space BEFORE its
 *  transform, which is exactly what the parent's transform does to the child's painted result. Memoised per style
 *  object, so the split runs once per config build, not per render. */
const PAINT_KEYS = ['background', 'WebkitMaskImage', 'maskImage', 'filter', 'opacity'] as const;
const paintSplits = new WeakMap<CSSProperties, [CSSProperties, CSSProperties]>();
function splitPaint(style: CSSProperties): [CSSProperties, CSSProperties] {
  const hit = paintSplits.get(style);
  if (hit) return hit;
  const motion: Record<string, unknown> = { ...style };
  const paint: Record<string, unknown> = {};
  for (const k of PAINT_KEYS) if (k in motion) { paint[k] = motion[k]; delete motion[k]; }
  const out: [CSSProperties, CSSProperties] = [motion as CSSProperties, paint as CSSProperties];
  paintSplits.set(style, out);
  return out;
}

/** FUNERAL ON LOAN marker (owner 2026-10-13): the words "On Loan" above a borrowed hand card. Plain text with a
 *  dark drop shadow, no pill. The smoke is NOT drawn here: it is the owner-authored `funeral-on-loan` Pixi loop,
 *  bound to the card's `data-on-loan` hook by `useOnLoanFx`. */
const OnLoanMark = memo(function OnLoanMark() {
  return (
    <span className="cardloan" aria-label="On Loan. If you play it this turn, it is destroyed and its Echo triggers.">
      <b className="cardloan-tag">On Loan</b>
    </span>
  );
});

/**
 * SET 4 WHISPER HOVER RIPPLE (owner 2026-10-14: "can you give it some sort of ripple effect when moused over"). On a
 * mouse ENTER (never per move) the card's art window gets the `wripple` class, which plays ONE spectral ripple (rings
 * of the Whisper hue scaling out and fading: transform + opacity only, `styles.css`), and the class comes off when that
 * animation ends. Throttled: a card that rippled less than `WHISPER_RIPPLE_GAP_MS` ago, or is still rippling, does not
 * restart. No layout read, no timer, nothing runs when nothing is hovered.
 */
const WHISPER_RIPPLE_GAP_MS = 400;
const lastWhisperRipple = new WeakMap<Element, number>();
function whisperRipple(card: Element): void {
  const art = card.querySelector('.art');
  if (!art || art.classList.contains('wripple')) return;
  const now = performance.now();
  if (now - (lastWhisperRipple.get(art) ?? -Infinity) < WHISPER_RIPPLE_GAP_MS) return;
  lastWhisperRipple.set(art, now);
  art.classList.add('wripple');
  const done = (ev: Event): void => {
    if ((ev as AnimationEvent).animationName !== 'whisperripple') return;
    art.classList.remove('wripple');
    art.removeEventListener('animationend', done);
  };
  art.addEventListener('animationend', done);
}

// KWFX-LIVE-BEGIN (the authored aura markup: a change here needs a re-bake, scripts/kwfx/capture.mjs)
const ExecuteAura = memo(function ExecuteAura() {
  const { cfg, layers, box } = useSyncExternalStore(subscribeExecute, getExecuteSnapshot, getExecuteSnapshot);
  // The BAKED aura (kwfx/kwfx.ts): one picture on one layer, captured from the live markup below.
  const live = useAuraLive('execute');
  const baked = useMemo<CSSProperties>(() => ({ ...KWFX_BOX.execute, top: `${cfg.y}%` }), [cfg.y]);
  if (!live) return <div className="kwfx kwfx-execute" aria-hidden="true" style={baked} />;
  return (
    <div className="execute" aria-hidden="true" style={box}>
      <div className="ex-breathe">
        {layers.smoke.map((ring, i) => (
          <div key={`s${i}`} className="ex-smoke" style={ring.ring}>
            {ring.blobs.map((b, j) => {
              const [motion, paint] = splitPaint(b);
              return <div key={j} className="ex-blob" style={motion}><div className="ex-blob-paint" style={paint} /></div>;
            })}
          </div>
        ))}
        {layers.arcs.length > 0 && (
          <div className="ex-arcwrap" style={layers.arcWrap}>
            {layers.arcs.map((a, i) => {
              const [motion, paint] = splitPaint(a);
              return <div key={i} className="ex-arc" style={motion}><div className="ex-arc-paint" style={paint} /></div>;
            })}
          </div>
        )}
        {layers.glints.map((g, i) => (
          <div key={`g${i}`} className="ex-glint" style={g} />
        ))}
        {layers.shards.map((s, i) => {
          // The shard's blur moves from the drifting wrapper (a composited group, so a GPU blur pass per shard per
          // frame) onto a plain paint child of each moving piece, where it rasterises once (perf 2026-10-09).
          const [outer, paint] = splitPaint(s.outer);
          return (
            <div key={`d${i}`} className="ex-shard" style={outer}>
              {/* tail first so the diamond paints on top of its own streak */}
              {s.tail && <div className="ex-shardtail" style={s.tail}><div className="ex-shard-paint" style={paint} /></div>}
              <div className="ex-shardbody" style={s.body}><div className="ex-shard-paint" style={paint} /></div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

/** A seeded generator for the auras' scatter (mulberry32, a local copy: presentation only). SEEDED, not Math.random, so
 *  the wisps and embers are the same set on every load: the baked pictures (kwfx/kwfx.ts) are a capture of exactly this
 *  set, and `scripts/kwfx/compare.mjs` can difference the live aura against its picture frame for frame. */
function auraRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rebirth embers — a fixed scattered set (seeded; presentation-only jitter), capped by the tuner's count.
 *  Each rises off the crown's upper arc (`left` across the top, `top` near the rim) and drifts sideways by `ex`. */
const emberRnd = auraRng(0x52424d42);
const REBIRTH_EMBERS = Array.from({ length: 12 }, (_, i) => ({
  left: (50 + (((i * 37) % 12) / 11 - 0.5) * 40 + (emberRnd() - 0.5) * 6).toFixed(1) + '%',
  top: (28 + emberRnd() * 10).toFixed(1) + '%',
  delay: (-emberRnd() * 2.6).toFixed(2) + 's',
  dur: (1.7 + emberRnd() * 1.1).toFixed(2) + 's',
  ex: ((emberRnd() - 0.5) * 22).toFixed(0) + '%',
}));

/** The REBIRTH crown: a glow, CROWN_FRAMES pre-rendered flame frames (`--rb-crown-N`, or `--rb-crown-s-N` on a
 *  Taunt shield; rebirthConfig.ts) that cross-fade in turn, and a few embers. Memoised on its one prop. */
const RebirthCrown = memo(function RebirthCrown({ shield }: { shield: boolean }) {
  // The BAKED crown (kwfx/kwfx.ts): glow, flame frames and embers as one picture on one layer.
  const live = useAuraLive('rebirth');
  if (!live) return <div className={`kwfx kwfx-rebirth${shield ? ' shield' : ''}`} aria-hidden="true" style={shield ? KWFX_BOX.rebirthShield : KWFX_BOX.rebirth} />;
  return (
    <div className={`rebirth-crown${shield ? ' shield' : ''}`} aria-hidden="true">
      <div className="rbc-glow" />
      <div className="rbc-flames">
        {Array.from({ length: CROWN_FRAMES }, (_, k) => (
          <div key={k} className="rbc-frame" style={{ backgroundImage: `var(--rb-crown-${shield ? 's-' : ''}${k})`, animationDelay: `calc(var(--rb-flicker, 0.9s) * ${(-k / CROWN_FRAMES).toFixed(3)})` } as CSSProperties} />
        ))}
      </div>
      <div className="rbc-embers">
        {REBIRTH_EMBERS.slice(0, getRebirthConfig().emberCount).map((e, i) => (
          <div key={i} className="rbc-ember" style={{ left: e.left, top: e.top, animationDelay: e.delay, animationDuration: e.dur, '--ex': e.ex } as CSSProperties} />
        ))}
      </div>
    </div>
  );
});

/** Reborn wisps — a fixed randomized set (generated once at module load) of rising ethereal spirit wisps. Each
 *  carries its own position / size / rise / sideways-drift so they read as an organic cloud, not a line. Count +
 *  ranges mirror the tuner (fx/reborn-css-preview.html): count 27, spread 38%, size 27%±35%, rise 320%±, wx ±22px.
 *  The jitter is presentation-only and SEEDED (`auraRng`): the same cloud on every load. */
const wispRnd = auraRng(0x52495345);
const REBORN_WISPS = Array.from({ length: 27 }, () => ({
  left: (50 + (wispRnd() - 0.5) * 38).toFixed(1) + '%',
  bottom: (wispRnd() * 16).toFixed(1) + '%',
  delay: (-wispRnd() * 10.3).toFixed(2) + 's',
  size: (27 * (0.65 + wispRnd() * 0.7)).toFixed(1) + '%',
  rise: (320 * (0.8 + wispRnd() * 0.45)).toFixed(0) + '%',
  wx: ((wispRnd() - 0.5) * 44).toFixed(0) + 'px',
}));

/** RISE (`R`) aura: the dome and its rising wisps. Players see the BAKED capture (kwfx/kwfx.ts: one picture, one
 *  layer, no CSS animation); the live markup below is the authored look the capture is made from, and what renders
 *  on a phone or while retuning. Lives inside `.art`, so the portrait's window clips either one. */
const RiseAura = memo(function RiseAura() {
  const live = useAuraLive('rise');
  if (!live) return <div className="kwfx kwfx-rise" aria-hidden="true" style={KWFX_BOX.rise} />;
  return (
    <div className="reborn" aria-hidden="true">
      <div className="reborn-dome" />
      <div className="reborn-wisps">
        {REBORN_WISPS.map((w, i) => (
          <div
            key={i}
            className="wisp"
            style={{ left: w.left, bottom: w.bottom, animationDelay: w.delay, '--wisp-size': w.size, '--wisp-rise': w.rise, '--wx': w.wx } as CSSProperties}
          />
        ))}
      </div>
    </div>
  );
});

/** FLURRY (`W`) aura: the wind-blade ring stack. Baked for players exactly like `RiseAura`; the live rings below are
 *  the authored look (flurryConfig). */
const FLURRY_BAKED_STYLE: CSSProperties = { ...KWFX_BOX.flurry, top: `${FLURRY.y}%` };
const FlurryAura = memo(function FlurryAura() {
  const live = useAuraLive('flurry');
  if (!live) return <div className="kwfx kwfx-flurry" aria-hidden="true" style={FLURRY_BAKED_STYLE} />;
  return (
    <div className="flurry" aria-hidden="true" style={flurryBoxStyle()}>
      <div className={FLURRY.pulse > 0 ? 'fl-breathe' : 'fl-breathe steady'}>
        {FLURRY_RINGS.map((r, i) => (
          <div key={i} className="fl-ring-wrap" style={flurryWrapStyle(r)}>
            <div className="fl-ring" style={flurryRingStyle(r)}><div className="fl-ring-paint" style={flurryRingPaintStyle(r)} /></div>
          </div>
        ))}
      </div>
    </div>
  );
});
// KWFX-LIVE-END

