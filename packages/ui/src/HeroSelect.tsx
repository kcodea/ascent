import { RosslerRuleText } from './rossler/RosslerFaces'; // Rossler's face words are hover terms (owner 2026-12-03)
import { lazy, Suspense, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { getHero, activeRift, heroTip, heroRerollCandidates, SHOW_HERO_TIPS, type HeroReroll } from '@game/sim';
import type { Tribe } from '@game/core';
import { RiftPill } from './RiftPill';
import { heroPowerArt } from './art';
import { SharpImg } from './SharpImg';
import { FadeImg } from './FadeImg';
import { heroPortrait, useLiveLoadout } from './skins/skins';
import { PortraitFrame, pfClass, usePortraitFrame } from './portraitFrame/PortraitFrame';
import { Icon } from './Icon';
import { sfx } from './sfx';
import { heroRerollPoolOf, useGame } from './store';
import {
  ceremonyReduce, CEREMONY_IDLE, ceremonyActive, ceremonyAcceptsClicks,
} from './hero-select/heroCeremonyMachine';
import { snapshotRect } from './hero-select/heroCeremonyGeometry';
import { rectToStage } from './stage';
import { ceremonyTiming } from './hero-select/heroCeremonyTiming';
import { HSC_REPLAY_EVENT } from './hero-select/heroCeremonyTunerConfig';
import { HeroSelectCeremony } from './hero-select/HeroSelectCeremony';
import { prewarmHeroCeremonyFx } from './hero-select/HeroCeremonyPixi';
import { VersusHeroTimer } from './versus/VersusHeroTimer';
import { crumb } from './crashLog';
import { lockVersusHeroPick, markVersusPickShown, rerollVersusHero, useVersus, useVersusTimeoutHero, versusRerollCandidates } from './versus/versusStore';
import type { HeroSelectFrame } from './versus/spectatorView';
import { setOwnHeroPick } from './hero-select/ownHeroPick';
import { leaveTeammateHero, useSpectate } from './versus/spectate';
import { isRankedDuosRaw } from './versus/rankedDuosView';
import { partyHomeOn, usePartyHome } from './partyHome/partyHomeFlag';
import { heroShowcaseOn, useHeroShowcase } from './hero-select/heroShowcaseFlag';
import { heroSelectEyebrow } from './hero-select/heroSelectEyebrow';
import { HeroPowerLine } from './hero-select/HeroPowerLine';
import { LocationGround } from './locationReveal/LocationGround';
import { touchUi } from './touchUi';
import { LocationPosters } from './locationReveal/LocationPosters';
import { postersFor } from './locationReveal/locations';
import { runTribesForSeed, versusModeIsDuos, normalizeVersusOptions } from '@game/sim';
import { pendingLocation, pendingTribes } from './locationReveal/pendingLocation';
import { versusLocation } from './locationReveal/versusReveal';
import ringArt from './hero-select/heroportrait.png';
import { ringRelativeToDefault } from './portraitFrame/portraitFrameConfig';
import './locationReveal/locationReveal.css';
import { ArmorMedal, HealthMedal } from './menuIcons';

/** THE PARTY HOME SKIN (hero-select/HeroSelectPhSkin.tsx): the shell's backdrop and the new look's stylesheet, loaded
 *  lazily and fetched at once, so the screen never opens before its look has landed. */
const loadPhSkin = () => import('./hero-select/HeroSelectPhSkin');
const HeroSelectPhSkin = lazy(loadPhSkin);
if (partyHomeOn()) void loadPhSkin();

/** THE SHOWCASE BODY (hero-select/HeroShowcase.tsx; owner 2026-11-16, live 2026-11-17): tiles,
 *  the Compendium's hero card and a Select Hero button in place of the three banners. Lazy like the skin, so the banner (touch UI)
 *  path loads nothing new. */
const loadShowcase = () => import('./hero-select/HeroShowcase').then((m) => ({ default: m.HeroShowcase }));
const HeroShowcase = lazy(loadShowcase);
if (heroShowcaseOn() && partyHomeOn()) void loadShowcase();

/** THE "ALL HEROES" WINDOW (hero-select/HeroBrowseWindow.tsx, owner 2026-11-17): on the whole-roster grid, with the showcase
 *  switch on, a card click opens the showcase's card in a window instead of picking. Lazy for the same reason. */
const loadBrowseWindow = () => import('./hero-select/HeroBrowseWindow');
const HeroBrowseWindow = lazy(loadBrowseWindow);
const HeroBrowseGrid = lazy(() => loadBrowseWindow().then((m) => ({ default: m.HeroBrowseGrid })));
if (heroShowcaseOn() && partyHomeOn()) void loadBrowseWindow();

/**
 * A WATCHED Hero Select (owner 2026-10-26: "hero select should be spectatable"; R-SPECTATE-HEROSELECT-01, and the Duos
 * teammate's choices, R-DUOS-HEROSELECT-01): the SAME screen drawn from another player's frame, read only. Their three
 * heroes (hover still shows each power), their re-roll (the buttons while it is unused, inert; the swap when they spend
 * it), their pick (the full ceremony, which never launches), the Versus clock. Nothing on it acts.
 */
export interface HeroSelectWatch {
  frame: HeroSelectFrame;
  /** Run the ceremony's Pixi layer (off when the player's own Hero Select may run one underneath: Duos). */
  fx: boolean;
  /** The Versus clock: 'drive' it (the only Hero Select on screen), 'show' its face (another screen drives it), 'none'. */
  clock: 'drive' | 'show' | 'none';
  /** The heading, when "Select Your Hero" would be wrong (R-DUOS-HEROSELECT-TITLE-01): the Duos teammate's choices are
   *  not mine to select. Absent = the screen's own heading. */
  title?: string;
}

/** How long a re-roll's swap plays (the old portrait's dissolve, then the new one's coalesce); matches styles.css. */
const REROLL_SWAP_MS = 700;

/** Opens the Compendium over Hero Select: the store's own `toggleBook`, as the corner button and the C key do (and, like C,
 *  a Settings page open at the time gives way to the book). */
function openCompendium(): void {
  const st = useGame.getState();
  if (st.showBook) return;
  sfx.pulse();
  if (st.settingsOpen) st.closeSettings();
  st.toggleBook();
}

/**
 * Pre-run hero picker. Shows whenever the store has `heroChoices` (first load + after a
 * game over). Picking one starts a fresh run as that hero. This is the first slice of the
 * eventual Title → Mode → Hero flow — a single store flag drives it, no router.
 *
 * SELECTION CEREMONY (hero-select-ceremony-blueprint.md): a click no longer creates the run. It commits
 * the ceremony machine (local useReducer — heroChoices stays set the whole time, so this component stays
 * mounted); HeroSelectCeremony choreographs the presentation; the run is created only when Start Game
 * routes through the Game-owned launch curtain (`requestLaunch` → `pickHero`).
 */
export function HeroSelect({ watch }: { watch?: HeroSelectWatch } = {}) {
  const ownChoices = useGame((s) => s.heroChoices);
  // A watched screen's offer is one array per distinct offer (a frame re-sent unchanged never resets the ceremony).
  const watchOfferKey = watch ? watch.frame.offer.join('|') : null;
  const watchOffer = useMemo(() => (watch ? [...watch.frame.offer] : null), [watchOfferKey]);
  const choices = watch ? watchOffer : ownChoices;
  // SKINS: the heroes you can pick wear the skins you have equipped for them.
  const loadout = useLiveLoadout();
  // The portrait-frames tuner's ring (null = today's rounded gold card frame). With one on, the card goes round.
  const ownFrame = usePortraitFrame('self');
  const openTitle = useGame((s) => s.openTitle);
  const ownMode = useGame((s) => s.pendingMode);
  const mode = watch ? watch.frame.mode : ownMode;
  // WHERE THE GAME IS PLAYED: a watched screen's location is the one the player sent with it (R-LOCATION-19), a live match's is
  // its set's, any other game's its own.
  const ownLocation = useGame((s) => (watch || s.heroChoices === null ? null : pendingLocation(s)));
  const matchSet = useVersus((s) => s.match?.set_id ?? null);
  const location = watch?.frame.setId ? versusLocation(watch.frame.setId) : mode === 'versus' ? versusLocation(matchSet) : ownLocation;
  // Its tribes, still hanging (R-LOCATION-08): a live match's are this player's own run's. One string, so nothing re-renders for it.
  const ownTribes = useGame((s) => (watch || s.heroChoices === null || s.pendingMode === 'versus' ? '' : pendingTribes(s).join(' ')));
  const matchSeed = useVersus((s) => (s.match && s.priv?.match_id === s.match.id ? Number(s.priv.run_seed) : null));
  const duosMatch = useVersus((s) => !!s.match?.options && versusModeIsDuos(normalizeVersusOptions(s.match.options).mode));
  const posters = useMemo(() => {
    if (!location || watch) return [];
    const ts = mode === 'versus' ? (matchSeed === null ? [] : runTribesForSeed(matchSeed, location.setId)) : (ownTribes ? ownTribes.split(' ') as Tribe[] : []);
    return postersFor(location, ts);
  }, [location, watch, mode, matchSeed, ownTribes]);
  const profile = useGame((s) => s.profile);
  // THE PARTY HOME LOOK (DEV switch, off by default): the same screen and behaviour in the shell's language.
  const ph = usePartyHome() && !!HeroSelectPhSkin;
  // The party home's banner has no portrait ring: the hero melts into the flag's cloth (owner 2026-11-06: "remove the portrait
  // frame from this part").
  const frame = ph ? null : ownFrame;
  const gauntletStage = useGame((s) => s.pendingGauntletStage);
  const [ceremony, dispatch] = useReducer(ceremonyReduce, CEREMONY_IDLE);
  // THE HERO RE-ROLL (owner 2026-10-15, R-HERO-REROLL-01): one per hero select, any slot. Solo modes draw it locally
  // (seeded, `rerollHero`); Versus asks the server (`rerollVersusHero`). The controls show only while it is unused AND
  // there is a hero left to draw (Practice / Gauntlet already show their whole pool, so they never get one).
  const ownReroll = useGame((s) => s.heroReroll);
  const watchRerollKey = watch?.frame.reroll ? JSON.stringify(watch.frame.reroll) : null;
  const watchReroll = useMemo(() => (watch?.frame.reroll ? { ...watch.frame.reroll } : null), [watchRerollKey]);
  const heroReroll = watch ? watchReroll : ownReroll;
  const pendingSeed = useGame((s) => s.pendingSeed);
  const practiceDraft = useGame((s) => s.practiceDraft);
  // OPPONENTS FIRST (R-RANKED-OPPONENTS-FIRST-01): a ranked entry's re-roll draws from the heroes its table leaves free.
  const rankedEntry = useGame((s) => s.rankedEntry);
  const rerollHero = useGame((s) => s.rerollHero);
  const versusCanReroll = useVersus((s) => mode === 'versus' && !!choices && versusRerollCandidates(s).length > 0);
  const versusRerollPending = useVersus((s) => s.rerollPending);
  // RANKED DUOS (lead 2026-10-26): the two live teammates never play the same hero, so the hero my teammate picked is
  // taken on my screen (the server refuses it too, `hero_taken`).
  const rankedDuos = useVersus((s) => mode === 'versus' && !!s.match?.group && isRankedDuosRaw(s.match.group.raw));
  const mateTaken = useSpectate((s) => (rankedDuos && !watch ? s.matePick ?? null : null));
  const soloCanReroll = useMemo(
    () => !!choices && mode !== 'versus' && !heroReroll
      && heroRerollCandidates(choices, heroRerollPoolOf({ pendingMode: mode, pendingSeed, practiceDraft, rankedEntry })).length > 0,
    [choices, mode, heroReroll, pendingSeed, practiceDraft, rankedEntry],
  );
  // The swap plays for the re-roll the player just pressed (never for one restored with a resumed ranked entry): the
  // slot is armed on press, and `animatedReroll` remembers the last re-roll already shown.
  const [armedSlot, setArmedSlot] = useState<number | null>(null);
  const [animatedReroll, setAnimatedReroll] = useState<HeroReroll | null>(heroReroll);
  // A watched re-roll plays its swap when it arrives (the player pressed it); one restored at mount does not.
  const swapping = heroReroll && heroReroll !== animatedReroll && (watch || armedSlot === heroReroll.slot) ? heroReroll : null;
  // The choice cards, by index — the ceremony snapshots + animates them but never owns their DOM.
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // THE SHOWCASE BODY (live since 2026-11-17, on phones since 2026-12-16; a DEV switch keeps the banners): it needs the party home's tokens, and the Practice / Gauntlet browse
  // grid (more than six offered, `browse` below) keeps today's cards. Derived up here so the hooks below stay ABOVE the
  // `!choices` early return.
  // `showcaseOn` is the switch alone (no offer needed): the selection tracking below must also see the offer go null at a pick.
  const showcaseOn = useHeroShowcase() && ph;
  const showcase = showcaseOn && !!choices && choices.length <= 6;
  // THE WHOLE-ROSTER GRID with the switch on (Practice "All heroes", Gauntlet): the grid stays, and a card click opens the
  // showcase's card in a window (HeroBrowseWindow) instead of picking. `openIndex` is the hero on show, an index into the
  // grid's alphabetical list (`shown`); null = closed. Never on a watched screen (nobody spectates these modes).
  const browseShowcase = showcaseOn && !!choices && choices.length > 6 && !watch;
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const openNow = browseShowcase ? openIndex : null;
  // The tile lit in the grid: the hero on show, and still that hero after the window closes (where the player was).
  const [litIndex, setLitIndex] = useState<number | null>(null);
  if (openNow !== null && litIndex !== openNow) setLitIndex(openNow);
  // The selected offer (an index, so a re-roll of the selected slot keeps it selected). A new offer (mount, or more than
  // one slot changed) starts on the first hero; a single-slot change (a re-roll) keeps it. Adjusted while rendering, so the
  // card never paints a frame of the old selection.
  const [selected, setSelected] = useState(0);
  // A FORCED jump (the Versus clock's pick, a watched pick) shows its hero on the card without the card's entrance
  // (`phi-in` scales it for 0.22 s), so the splash art is measured at its settled size (root class `hss-snap`). A
  // player's own selection clears it, and the card re-keys with its entrance as usual.
  const [snapJump, setSnapJump] = useState(false);
  const [offerSeen, setOfferSeen] = useState(choices);
  // Only with the showcase switch on (switch off, nothing reads the selection: no extra re-render per offer). Keyed on the
  // switch, not `showcase`, so the offer going null at a pick is SEEN: null on either side counts as a whole new offer, and
  // the next offer (even the same three heroes) starts on the first hero. Turned on after the offer moved, the stale
  // `offerSeen` is compared like any other change.
  if (showcaseOn && offerSeen !== choices) {
    setOfferSeen(choices);
    setOpenIndex(null); // the "All heroes" window belongs to the offer it was opened on
    setLitIndex(null);
    const moved = !offerSeen || !choices || offerSeen.length !== choices.length
      ? Infinity : choices.filter((id, i) => id !== offerSeen[i]).length;
    // (A new offer also drops a forced jump's `hss-snap`: it belongs to that jump, not to the offer after it.)
    if (moved > 1) { setSelected(0); setSnapJump(false); }
  }
  // The ceremony's showcase source: the card's splash art box, and the tile slots that leave at the dismiss beat.
  const splashArtRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  // HeroSelect renders null (but stays MOUNTED) once pickHero clears heroChoices — so the machine must be
  // reset whenever a new offer arrives, or a finished `launching` state would eat every click next run.
  useEffect(() => { dispatch({ type: 'reset' }); }, [choices]);
  useEffect(() => { if (!watch) crumb('hero select shown', { heroes: choices?.length ?? 0 }); }, [choices, watch]);
  // THE CEREMONY'S RENDERER IS BUILT WHILE THE CARDS ARE ON SCREEN (perf, HeroCeremonyPixi `prewarmHeroCeremonyFx`), on idle
  // time, so the pick's own click no longer creates a WebGL context and links its shaders. Only while an offer is up
  // (this component stays mounted with none); my own screen only (a watched one builds its own, as before).
  const offerUp = !!choices && !watch;
  useEffect(() => (offerUp ? prewarmHeroCeremonyFx() : undefined), [offerUp]);
  // MY PICK, for the people watching me (R-SPECTATE-HEROSELECT-01): the hero this screen's ceremony is playing, however
  // it was chosen (a click, or the Versus clock's pick). The publishers read it; a watched screen reports nothing.
  useEffect(() => { if (!watch) setOwnHeroPick(ceremony.heroId); }, [watch, ceremony.heroId]);
  // THE RANKED HERO SELECT (owner 2026-10-11, R-RANK-06): the player confirmed a ranked lobby to get here, so Back
  // is an ABANDON that settles as an 8th. One press arms it (the label then names the cost), a second press
  // leaves; pressing anything else, or a new offer, disarms it. Every other mode's Back is free and immediate.
  // An Unranked trial's picker is never the ranked one, even while a ranked entry is owed (R-UNRANKED-01).
  const ranked = useGame((s) => !watch && s.pendingMode === 'lobby' && s.rankedEntry !== null && !s.pendingTrial);
  const abandonRankedEntry = useGame((s) => s.abandonRankedEntry);
  const [abandonArmed, setAbandonArmed] = useState(false);
  useEffect(() => { setAbandonArmed(false); }, [choices]);
  // DEV tuner "Replay" (heroCeremonyTunerConfig): re-run the ceremony with the CURRENT selection so a timing
  // change can be judged without re-clicking through Title → mode. Reset unmounts the ceremony (its cleanup
  // restores the hidden original card + cancels every animation); one frame later the same selection
  // re-commits with a fresh clock. A replay before any selection is a silent no-op. Dev builds only.
  const ceremonyRef = useRef(ceremony);
  ceremonyRef.current = ceremony;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const onReplay = () => {
      const c = ceremonyRef.current;
      if (!c.heroId || !c.sourceRect || c.phase === 'launching') return; // nothing to replay / run already leaving
      const { heroId, sourceRect, sourceIndex } = c;
      dispatch({ type: 'reset' });
      requestAnimationFrame(() => {
        dispatch({ type: 'select', heroId, rect: sourceRect, index: sourceIndex, now: performance.now() });
      });
    };
    window.addEventListener(HSC_REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(HSC_REPLAY_EVENT, onReplay);
  }, []);
  // Rifts are OPT-IN (the mode picker): only a RIFT run adopts the active rift, so only a rift run may
  // telegraph one here. Reading the live registry unconditionally would have promised Ascent players a
  // modifier their run will not actually get.
  const rift = mode === 'rift' ? activeRift() : null;
  // TWO ROWS, MEASURED. The card's height is driven by its WIDTH (a quarter of the row, with a square
  // portrait above wrapping text), so no viewport-height guess tracks it — a `34vh` clamp showed 2.34 rows at
  // 1647px wide and only 1.64 at 1280x720. So measure one real card and size the scroll box from it.
  //
  // Measured ONCE per resize via ResizeObserver, rAF-collapsed — never per frame (the repo's measure-once
  // rule). The observer watches the ROW, which changes width with the stage, and the card height follows.
  const rowRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    // `.browse` is the class the grid only carries in Practice; keying off the DOM rather than a derived
    // flag keeps this hook ABOVE the `!choices` early return (see below) — a hook after a conditional
    // return changes the hook COUNT between renders, which is exactly the crash this had on first wiring
    // ("Rendered more hooks than during the previous render", owner report 2026-08-22).
    const row = rowRef.current;
    if (!row || !row.classList.contains('browse')) return;
    let raf = 0;
    const measure = (): void => {
      raf = 0;
      const card = row.querySelector<HTMLElement>('.herocard');
      if (card) row.style.setProperty('--hs-rowh', `${card.offsetHeight}px`);
    };
    const schedule = (): void => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    const ro = new ResizeObserver(schedule);
    ro.observe(row);
    return () => { ro.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [choices]);
  // THE "ALL HEROES" WINDOW IS UP: the grid behind it takes no pointer, no keys and no Tab (`inert`). When it closes, focus
  // returns to the card of the hero last shown, and the grid scrolls that card into view only if it is outside the visible
  // rows (`block: 'nearest'`), so the player sees where they were. Not after a pick: the offer is gone by then.
  const lastOpenRef = useRef<number | null>(null);
  useEffect(() => {
    const row = rowRef.current;
    if (row) row.toggleAttribute('inert', openNow !== null);
    const last = lastOpenRef.current;
    lastOpenRef.current = openNow;
    if (openNow !== null || last === null) return;
    const card = slotRefs.current[last]?.querySelector<HTMLElement>('.hss-tile');
    if (!card || !card.isConnected) return;
    card.focus({ preventScroll: true });
    if (typeof card.scrollIntoView === 'function') card.scrollIntoView({ block: 'nearest' });
  }, [openNow]);

  // THE SHOWCASE's forced jump: select the hero first, then read the splash art a frame later (the card shows that hero
  // by then) and commit. Returns the effect cleanup, which drops the pending frame if the effect re-runs first.
  const jumpThenSelect = (heroId: string, index: number, before?: () => void): (() => void) => {
    setSelected(index);
    setSnapJump(true);
    // The lazily loaded body may not have resolved by the next frame (no art box yet): try again each frame, bounded.
    let raf = 0;
    let frames = 0;
    const tick = (): void => {
      const art = splashArtRef.current;
      if (!art) {
        if (++frames < 120) raf = requestAnimationFrame(tick);
        else crumb('hero select forced jump gave up: no splash art box', { heroId, frames }); // the pick never plays here
        return;
      }
      if (!ceremonyAcceptsClicks(ceremonyRef.current)) return;
      before?.();
      dispatch({ type: 'select', heroId, rect: snapshotRect(rectToStage(art.getBoundingClientRect())), index, now: performance.now() });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  };
  // VERSUS: the 20 s ran out before a pick, so the server chose (ruling 2). Play the ordinary ceremony for its hero.
  const timeoutHero = useVersusTimeoutHero();
  useEffect(() => {
    if (watch || mode !== 'versus' || !timeoutHero || !choices || !ceremonyAcceptsClicks(ceremony)) return;
    const index = choices.indexOf(timeoutHero);
    // (Inside the frame: marking the pick shown clears `timeoutHero`, which re-runs this effect and would drop it.)
    if (showcase) return index < 0 ? undefined : jumpThenSelect(timeoutHero, index, () => { markVersusPickShown(); leaveTeammateHero(); });
    const card = cardRefs.current[index];
    if (index < 0 || !card) return;
    markVersusPickShown();
    leaveTeammateHero(); // Duos: the clock picked for me while I looked at my teammate's choices; my own pick shows
    dispatch({ type: 'select', heroId: timeoutHero, rect: snapshotRect(rectToStage(card.getBoundingClientRect())), index, now: performance.now() });
  }, [watch, mode, timeoutHero, choices, ceremony, showcase]);
  // A WATCHED pick: the watched player chose (or their clock did), so their ceremony plays here too, read only.
  const watchedPick = watch?.frame.picked ?? null;
  useEffect(() => {
    if (!watchedPick || !choices || !ceremonyAcceptsClicks(ceremony)) return;
    const index = choices.indexOf(watchedPick);
    if (showcase) return index < 0 ? undefined : jumpThenSelect(watchedPick, index);
    const card = cardRefs.current[index];
    if (index < 0 || !card) return;
    dispatch({ type: 'select', heroId: watchedPick, rect: snapshotRect(rectToStage(card.getBoundingClientRect())), index, now: performance.now() });
  }, [watchedPick, choices, ceremony, showcase]);

  // THE SWAP: the old portrait dissolves out (`dyingfade`, the combat death fade) while the new one coalesces in
  // (`summonpop`) under the Refresh crystal's one-shot shine (`rfb-shine`). All CSS, transform/opacity only: the Pixi
  // FX canvases sit below this screen. The outgoing image unmounts when the swap ends.
  useEffect(() => {
    if (!swapping) return;
    const done = window.setTimeout(() => { setAnimatedReroll(swapping); setArmedSlot(null); }, REROLL_SWAP_MS);
    return () => window.clearTimeout(done);
  }, [swapping]);

  // THE COMPENDIUM FROM HERO SELECT (owner ask 2026-11-20): a pick's ceremony takes the screen, so a book still open when
  // one starts (the Versus clock's own pick) closes, and the launch never plays under it.
  const ceremonyUp = ceremonyActive(ceremony);
  useEffect(() => {
    if (!ceremonyUp || watch) return;
    const st = useGame.getState();
    if (st.showBook) st.closeBook();
  }, [ceremonyUp, watch]);

  if (!choices) return null;

  // PRACTICE (owner rework 2026-08-22): the whole roster, in the SAME big cards Play uses — 4 across, two
  // rows visible, scroll for the rest. It used to shrink every card to cram 40+ onto one screen, which made
  // Practice look like a different game from the one you were about to play.
  //
  // ALPHABETICAL by display name, not roster order: this is a browse-and-find list, and roster order is
  // authoring history (`localeCompare` so accented names sort where a reader expects, not by code point).
  // `choices` itself is left alone — sorting a copy keeps the store's order (and the ceremony's index
  // bookkeeping, which reads THIS array) consistent.
  const browse = choices.length > 6;
  const shown = browse ? [...choices].sort((a, b) => getHero(a).name.localeCompare(getHero(b).name)) : choices;

  // THE PARTY HOME LOOK: the difficulty pill shows only when it tells the offers apart (three Easy heroes say nothing).
  const showDifficulty = !ph || new Set(shown.map((id) => heroTip(id)?.difficulty)).size > 1;

  const active = ceremonyActive(ceremony);
  // Ceremony click handler (both card variants): pulse + commit. sfx.heroSelect moved to the voice beat,
  // pickHero to the launch curtain (§2). Geometry is read HERE, once, at commit time (§8).
  // `el` is the ceremony's source: the clicked card, or (the showcase body) the inspect card's splash art.
  const commitPick = (id: string, index: number, el: HTMLElement): void => {
    if (watch || !ceremonyAcceptsClicks(ceremony)) return; // a watched screen picks nothing // repeats during the ceremony are ignored (§16)
    if (mode === 'versus' && versusRerollPending) return; // the slot may be about to change under the click
    if (mateTaken && id === mateTaken) { sfx.deny(); return; } // Ranked Duos: my teammate's hero
    sfx.pulse();
    if (mode === 'versus') lockVersusHeroPick(id); // VERSUS: the pick locks now, not at Start Game (the clock runs on)
    dispatch({
      type: 'select',
      heroId: id,
      rect: snapshotRect(rectToStage(el.getBoundingClientRect())), // the ceremony runs in STAGE px (stage.ts)
      index,
      now: performance.now(),
    });
  };
  const onPick = (id: string, index: number) => (e: MouseEvent<HTMLButtonElement>) => commitPick(id, index, e.currentTarget);
  // THE "ALL HEROES" WINDOW: a grid card opens it (a select, like a showcase tile: it never picks); the X, the scrim and
  // Escape close it. Dead while the ceremony runs: it has cloned and hidden the window card's splash art.
  const onOpenCard = (index: number) => (): void => {
    if (active) return;
    sfx.pulse();
    setOpenIndex(index);
  };
  const closeWindow = (): void => { if (!active) setOpenIndex(null); };
  // Its Select Hero: today's pick path, from the window card's splash art (the showcase's source). `shown` is the grid's order.
  const onBrowseConfirm = (): void => {
    const art = splashArtRef.current;
    if (art && openNow !== null) commitPick(shown[openNow]!, openNow, art);
  };
  // THE SHOWCASE BODY's Select Hero: blocked (aria-disabled, so the press still lands) by today's own guards, in their order.
  const sel = Math.min(selected, choices.length - 1);
  const showcaseBlocked = !ceremonyAcceptsClicks(ceremony) ? 'busy' as const
    : mode === 'versus' && versusRerollPending ? 'pending' as const
      : mateTaken && choices[sel] === mateTaken ? 'mate' as const : null;
  const onShowcaseSelect = (index: number): void => {
    // Dead while the ceremony runs: a change would re-key the hidden card and unmount the art element it hid.
    if (active) return;
    sfx.pulse();
    if (index === selected) return;
    setSnapJump(false);
    setSelected(index);
  };
  const onShowcaseConfirm = (): void => {
    const art = splashArtRef.current;
    if (art) commitPick(choices[sel]!, sel, art);
  };
  // THE RIPPLE (R-LOCATION-05): the hero being looked at, and the player's ring, ready before Select Hero is pressed.
  const lookedAt = showcase ? choices[sel] : openNow !== null ? shown[openNow] : undefined;
  const lookedArt = lookedAt ? heroPortrait(lookedAt, loadout) : undefined;
  const ringSrc = ownFrame ? ringRelativeToDefault(ownFrame).src : ringArt;
  // THE RE-ROLL control (R-HERO-REROLL-01): one press, any slot; every control then disappears.
  const canReroll = !active && !browse && (watch ? watch.frame.canReroll : mode === 'versus' ? versusCanReroll : soloCanReroll);
  const onReroll = (slot: number) => (): void => {
    if (!canReroll || watch) return;
    sfx.roll();
    setArmedSlot(slot);
    if (mode === 'versus') void rerollVersusHero(slot);
    else rerollHero(slot);
  };
  // The header/Back fade delay is timing-object data, not a stylesheet literal (§4).
  const rootStyle = active
    ? ({ '--hsc-header-delay': `${ceremonyTiming().headerExitDelayMs}ms` } as CSSProperties)
    : undefined;

  return (
    <div className={`heroselect${active ? ' hsc-active' : ''}${watch ? ' hswatch' : ''}${ph ? ' phhs ph-tokens' : ''}${showcase ? ` hss${snapJump ? ' hss-snap' : ''}` : ''}${browseShowcase ? ` hsb${openNow !== null ? ' hsb-open' : ''}` : ''}`} style={rootStyle} {...(watch ? { 'aria-label': 'Watching Hero Select' } : {})}>
      {ph && HeroSelectPhSkin && <Suspense fallback={null}><HeroSelectPhSkin /></Suspense>}
      {/* WHERE THE GAME IS PLAYED (owner 2026-11-24): the location's painting, blurred and alive, behind the picker. */}
      {location && <LocationGround key={location.id} location={location} art={watch ? undefined : lookedArt} ring={ringSrc} />}
      {/* Return to the main menu (owner ask 2026-09-01) — the same `.hsback` chrome the Title's mode-pick
          wears, top-left. Hidden once a pick's ceremony is running: the launch is committing, and yanking
          the screen out from under the machine mid-choreography is not a state it handles. */}
      {/* VERSUS (owner 2026-10-14): no Back here; leaving a match is the Esc menu's Concede. */}
      {/* A PHONE has no Back either (owner 2026-12-17: "Let's remove the back button from the hero select screen"): a game is
          left from its own menu, once a hero is picked. */}
      {!active && !watch && mode !== 'versus' && !(ph && touchUi().small) && (ranked ? (
        <button
          className={`hsback${abandonArmed ? ' armed' : ''}`}
          onPointerDown={() => { sfx.pulse(); if (abandonArmed) abandonRankedEntry(); else setAbandonArmed(true); }}
          onBlur={() => setAbandonArmed(false)}
          aria-description="This is a ranked lobby. Leaving now counts as an 8th place finish and costs MMR."
        >
          {abandonArmed ? 'Abandon? Counts as 8th place' : ph ? <><span className="hsback-arrow" aria-hidden="true">‹</span>Back</> : '← Main Menu'}
        </button>
      ) : (
        <button className="hsback" onPointerDown={() => { sfx.pulse(); openTitle(); }} {...(ph ? { 'aria-label': 'Back to the home screen' } : {})}>
          {ph ? <><span className="hsback-arrow" aria-hidden="true">‹</span>Back</> : '← Main Menu'}
        </button>
      ))}
      {/* THE TITLE (owner ask 2026-10-13): "Select Your Hero" IS the screen's heading now, in the Compendium's title
          treatment (the gold caps title over the painted name divider). The ASCENT lockup that sat above it is gone
          from this screen. It is the first thing in `.hsbox`, so it rides the picker's zoom and the title + heroes
          centre as one group; the run pills (Rating, Rift) sit under it as its subtitle row. */}
      <div className="hsbox">
        {ph && <span className="hs-eyebrow">{heroSelectEyebrow({ mode, ranked: !watch && rankedEntry !== null, rankedDuos, gauntletStage, watching: !!watch })}</span>}
        <h1 className="hsprompt">{watch?.title ?? 'Select Your Hero'}</h1>
        {/* Run-start telegraph for the scored non-lobby modes (Ascent, Rift): your Rating. A LOBBY telegraphs
            nothing here (owner ask 2026-08-22), Practice is unscored, and a GAUNTLET stage never moves your
            Rating, so none of them show it. The "Oath N" pill that sat beside the Rating is gone: Oath is a
            retired term (owner 2026-10-14, R-TERM-01). `profile.currentLine` is still computed, just not shown. */}
        {/* VERSUS: the 20 s pick clock, the shop's own clock face; a timeout picks one of the three at random. */}
        {mode === 'versus' && (!watch || watch.clock !== 'none') && <VersusHeroTimer drive={!watch || watch.clock === 'drive'} />}
        {mode !== 'lobby' && mode !== 'practice' && mode !== 'gauntlet' && mode !== 'versus' && (
          <div className="hsline" aria-label="Your Rating">
            <span className="hsline-rat">Rating {profile.rating}</span>
          </div>
        )}
        {/* Active "rift" patch — a limited-time global run modifier (see CONFIG.rift). Telegraphed here so
            the player knows the rules are bent before they pick. */}
        {rift && <RiftPill rift={rift} variant="hero" />}
        {/* Naming yourself now lives on the home screen (the account chip). Both modes use the SAME big card;
            Practice (every hero) adds `browse` — four across, two rows visible, scroll for the rest. */}
        {/* THE SHOWCASE BODY (DEV switch): tiles only select; Select Hero runs `commitPick` from the card's splash art. */}
        {showcase ? (
          <Suspense fallback={null}>
            <HeroShowcase
              choices={choices}
              selected={sel}
              onSelect={onShowcaseSelect}
              onConfirm={onShowcaseConfirm}
              onDenied={() => { if (showcaseBlocked === 'mate') sfx.deny(); }} // 'pending' / 'busy' stay silent, as the card's guards do
              blocked={showcaseBlocked}
              canReroll={canReroll}
              onReroll={(slot) => onReroll(slot)()}
              swapping={swapping}
              mateTaken={mateTaken}
              watching={!!watch}
              showDifficulty={showDifficulty}
              loadout={loadout}
              artRef={splashArtRef}
              slotEls={slotRefs}
            />
          </Suspense>
        ) : browseShowcase ? (
          <Suspense fallback={null}>
            <HeroBrowseGrid heroes={shown} lit={litIndex} onOpen={(i) => onOpenCard(i)()} disabled={active} loadout={loadout} gridRef={rowRef} slotEls={slotRefs} />
          </Suspense>
        ) : <div ref={rowRef} className={`hsrow${browse ? ' browse' : ''}`}>
          {shown.map((id, i) => {
            const hero = getHero(id);
            const power = hero.power;
            const art = heroPortrait(hero.id, loadout);
            const tip = heroTip(hero.id);
            // THE hero card (owner rework 2026-07-16): big framed hero art with the name pill eclipsing the
            // frame's TOP edge and the HP+Armor pill its BOTTOM edge; hovering crossfades the HERO POWER art
            // in over the portrait with the power text fading in below. Practice uses this same card in a
            // scrolling grid (2026-08-22) — the compact variant it used to render is gone.
            {
              const powArt = heroPowerArt(hero.id);
              // The slot this re-roll just swapped: the outgoing portrait rides above the incoming one while it fades.
              const swapHere = swapping && swapping.slot === i ? swapping : null;
              const oldArt = swapHere ? heroPortrait(swapHere.from, loadout) : null;
              const card = (
                <button
                  key={id}
                  ref={(el) => { cardRefs.current[i] = el; }}
                  className={`herocard big${swapHere ? ' hcswapping' : ''}${mateTaken === id ? ' hctaken' : ''}`}
                  disabled={active}
                  data-refs={`hero:${hero.id}`}
                  {...(mateTaken === id ? { 'aria-label': `${hero.name}, your teammate's pick` } : {})}
                  onClick={onPick(id, i)}
                >
                  {ph && <span className="hcrod" aria-hidden="true" />}
                  <div className={`hcframe${pfClass(frame)}`} style={frame?.hostStyle}>
                    <div className="hcname hudpill-name">{hero.name}</div>
                    {art ? <SharpImg fade className={`hcframe-art${swapHere ? ' hcswap-in' : ''}`} src={art} alt={hero.name} draggable={false} /> : <Icon name="anvil" />}
                    {oldArt && <SharpImg className="hcframe-art hcswap-out" src={oldArt} alt="" draggable={false} aria-hidden="true" />}
                    {swapHere && <span className="rfb-shine hcswap-shine" aria-hidden="true" />}
                    {powArt && <FadeImg className="hcframe-pow" src={powArt} alt="" draggable={false} aria-hidden="true" />}
                    {/* PRACTICE-ONLY heroes (owner ask 2026-08-23): withheld from Play while they are reworked.
                        These can only ever appear in THIS picker, so the note needs no mode check of its own.
                        It rides the PORTRAIT rather than the text block below it — `.hcbelow` reserves a fixed
                        height, so an extra line there spills over the card in the next row (measured). */}
                    {hero.practiceOnly && <span className="hcpractice">Not currently enabled in Play</span>}
                    {mateTaken === id && <span className="hcpractice hctaken-note">Your teammate's pick</span>}
                    <PortraitFrame frame={frame} />
                    {/* Every mode shows the Health pill (Versus too since 2026-10-26: R-VERSUS-HEALTH-01, the hero's own
                        Health and Armor are what that seat starts on). */}
                    <div className="hchp hudpill-hp">
                      {ph ? <HealthMedal /> : <Icon name="heartPill" />}
                      {hero.resolve}
                      {hero.armor > 0 && <span className="hcarmor hudpill-arm">{ph ? <ArmorMedal /> : <Icon name="armor" />}<span className="hp-armplus">+</span>{hero.armor}</span>}
                    </div>
                    {/* The hover face keeps the Health and Armor in view at the top of the flag (owner 2026-11-08,
                        R-HS-POWER-STATS-01: "i want the health and armor to still show on the hero power description"). */}
                    {ph && (
                      <div className="hchp hudpill-hp hcstats-top" aria-hidden="true">
                        <HealthMedal />
                        {hero.resolve}
                        {hero.armor > 0 && <span className="hcarmor hudpill-arm"><ArmorMedal /><span className="hp-armplus">+</span>{hero.armor}</span>}
                      </div>
                    )}
                  </div>
                  {/* One box, two crossfading faces (owner ask 2026-08-20): at rest the card answers "how hard
                      is this hero, and what is the idea"; hovering answers "what does the button actually do".
                      Both faces are absolutely positioned inside `.hcbelow`, which reserves the height — so the
                      swap never reflows the row. A hero with no authored tip simply has no resting face. */}
                  <div className="hcbelow">
                    {/* PRACTICE shows no difficulty (owner ask 2026-08-22) — you are picking a hero to try,
                        not being graded. With no resting face the power text simply stays visible (see the
                        `.hsrow.browse` rule), which is the useful thing in a browse list anyway. */}
                    {tip && !browse && showDifficulty && !ph && (
                      <div className="hcmeta" aria-hidden={false}>
                        <span className={`hcdiff d-${tip.difficulty.toLowerCase()}`}>{tip.difficulty}</span>
                        {SHOW_HERO_TIPS && <span className="hctip">{tip.tip}</span>}
                      </div>
                    )}
                    <div className="hcpw">
                      <HeroPowerLine power={power} stacked={ph} />
                    </div>
                    {/* The party home look's hover face (owner 2026-11-07, R-HS-POWER-FOCUS-01): the power's name in the hero
                        name's format, its cost, then its description, as ONE block centred low on the cloth ("lower the hero
                        power section"). A long description fills up into the portrait's foot. Opacity crossfade only; the
                        screen reader reads the power from `.hcpw` above. */}
                    {ph && (
                      <div className="hcpw-focus" aria-hidden="true">
                        <div className="hcname hudpill-name hcpw-title">{power.name}</div>
                        <div className="hcpw-titlecost">{power.passive ? 'Passive' : power.cost ? `Cost: ${power.cost}` : 'Free'}</div>
                        <RosslerRuleText className="hcpw-fbody" text={power.text} />
                        {power.unlockWave && power.unlockWave > 1 && <span className="hcpw-flock">Unlocks turn {power.unlockWave}</span>}
                      </div>
                    )}
                  </div>
                  {ph && <span className="hcfoot" aria-hidden="true" />}
                </button>
              );
              // The Practice / Gauntlet browse grid sizes its cards as direct children of the row, and never has a
              // re-roll (its offer is the whole pool), so it keeps the bare card.
              if (browse) return card;
              return (
                <div key={id} className="hcslot">
                  {/* The party home look shows the difficulty ABOVE the flag (owner 2026-11-07: "lets move the difficulty
                      rating down out of the flag to make room for the Hero Power title", then "lets move the difficulty to
                      above the flag"; R-HS-DIFF-OUT-01). The line is kept for every hero in the row so the flags stay level. */}
                  {/* The LINE is kept even when no word shows (three heroes of one difficulty): the flags then stand at the same
                      height on every offer, so my teammate's Hero Select does not jump against mine and a re-roll never
                      shifts the row (R-DUOS-HEROSELECT-TITLE-01). */}
                  {ph && <span className={`hcdiff hcdiff-out${tip && showDifficulty ? ` d-${tip.difficulty.toLowerCase()}` : ''}`}>{showDifficulty ? tip?.difficulty ?? '' : ''}</span>}
                  {card}
                  {/* Centred under the difficulty pill; the row is reserved even once the re-roll is spent. */}
                  <div className="hcreroll-slot">
                    {canReroll && (
                      <button
                        className="hcreroll gtip"
                        onClick={onReroll(i)}
                        aria-label={`Re-roll ${hero.name}. Swaps this hero for a new one. One re-roll per hero select.`}
                        data-tip="Re-roll this hero. Once per hero select."
                      >
                        <Icon name="refresh" />
                        {ph && <span className="hcreroll-lbl">Re-roll</span>}
                      </button>
                    )}
                  </div>
                </div>
              );
            }
          })}
        </div>}
        {/* VIEW COMPENDIUM (owner ask 2026-11-20): a small button under the heroes opens the same book the corner button
            and Tab open elsewhere (`toggleBook`), over this screen. Closing it lands back here with the pick untouched.
            Not on a watched screen, and gone once a pick's ceremony runs. Where the parchments hang they are the way in
            (owner 2026-11-24), and this is not shown. */}
        {!watch && !active && !(posters.length > 0 && (showcase || browseShowcase)) && (
          <button type="button" className="hsbook" onClick={openCompendium} aria-label="View Compendium">View Compendium</button>
        )}
      </div>
      {posters.length > 0 && (showcase || browseShowcase) && location && <LocationPosters location={location} tribes={posters} inert={active} duos={mode === 'versus' && duosMatch} />}
      {openNow !== null && (
        <Suspense fallback={null}>
          <HeroBrowseWindow
            heroes={shown}
            index={openNow}
            onStep={(i) => { if (!active) setOpenIndex(i); }}
            onClose={closeWindow}
            onConfirm={onBrowseConfirm}
            busy={active}
            showDifficulty={showDifficulty}
            loadout={loadout}
            artRef={splashArtRef}
          />
        </Suspense>
      )}
      {/* The ceremony overlay mounts on commit and lives until pickHero (fired by the launch curtain)
          clears heroChoices — this component then renders null and the ceremony's cleanup aborts every
          timer/animation it owns. The showcase body hands it the splash art to grow from and the tiles to send out; the
          "All heroes" window hands it its card's splash art and the grid's cards (every one leaves: none is the source). */}
      {active && <HeroSelectCeremony state={ceremony} dispatch={dispatch} cardEls={cardRefs} {...(watch ? { watch: { versus: mode === 'versus', fx: watch.fx } } : {})} {...(showcase ? { splash: { artEl: splashArtRef, exitEls: slotRefs } } : openNow !== null ? { splash: { artEl: splashArtRef, exitEls: slotRefs } } : {})} />}
    </div>
  );
}
