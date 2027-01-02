import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CRATE_TIER_FLOOR, EMOTE_SLOT_COUNT, MILESTONE_CRATE_TIER, cosmeticOf, 
  levelProgress,
  milestoneLevelOfSource, withStarterCosmetics,
  type CosmeticCategory, type CosmeticDef, type CrateRarity, type CrateRow,
} from '@game/progression';
import { tempHandle, useGame } from '../store';
import { sfx } from '../sfx';
import { MenuSidebar, SidebarHost } from '../MenuSidebar';
import { MenuMedal, type MenuMedalName } from '../menuIcons';
import { CrateOpener, type CrateQueueItem } from './CrateOpener';
import { chestTierOf, type ChestTier } from './crateFx/chestTiers';
import { warmChestArt } from './crateFx/chestArt';
import {
  aetherVisible, cratesVisible, equipCosmetic, equipTitle, setHolo, markCosmeticsSeen, mirrorFor, packsVisible, refreshCrates, useProgression, type CrateOpenOutcome,
} from './progressionStore';
import {
  albumOf, categoryLive, collectibleItems, collectionCategories, countOf, filterAlbum, hasSeenBaseline,
  isEquipped, isNew, loadSeen, ownedIds, rarityCounts, skinTargets, type RarityFilter, type ShowFilter,
} from './collectionModel';
import { skinArtOf } from '../skins/skinArt';
import { HeroPortraitRing } from '../portraitFrame/HeroPortraitRing';
import { avatarSrc, heroArt } from '../art';
import { HEROES } from '@game/sim';
import { rectToStage, type StageRect } from '../stage';
import { SkinCardPreview } from './SkinCardPreview';
import { NewRewardsPopup } from './NewRewardsPopup';
import { AetherIntroPopup, aetherIntroSeen } from './AetherIntroPopup';
import { CrateSignInGate } from './CrateSignInGate';
import { CrateShop } from './CrateShop';
import { emoteSrc } from '../emotes/emoteArt';
import { EmptyEmoteSlot } from '../emotes/EmptyEmoteSlot';
import { CARD_PLATE_LOOKS, type CardPlateLook } from '../cardPlate/cardPlateLook';
import { clearLocalEmotes, equipEmoteLocally, useEmoteSlots } from '../emotes/emoteLoadout';
import '../emotes/emotes.css';
import './collection.css';
import { takeCollectionIntent, usePhShell } from '../partyHome/shell/shellStore';
import type { CollectionPhView } from './ph/CollectionPh';

/** What draws this page (lazy): every number, list, rule and handler is computed here and handed over as one view. */
const CollectionPh = lazy(() => import('./ph/CollectionPh').then((m) => ({ default: m.CollectionPh })));

/**
 * THE COLLECTION SCREEN (owner ask 2026-09-28: "make the collection screen separate"; relaid out the same day:
 * "i think the layout is horrible. research best in class collection screens and mimic them").
 *
 * The shape, and where each idea comes from (the PR body has the full research notes):
 *   HEADER      the page title, overall completion ("6 / 16 collected", Marvel Snap's always-visible progress) and
 *               the Account Level with its XP bar.
 *   CATEGORIES  a tab strip (Legends of Runeterra's one hub with sub-tabs; the menu sidebar is already the left
 *               rail, so a second rail beside it would crowd the page). Each tab carries its icon, its owned /
 *               total count and a NEW dot (Fortnite's per-category unseen marker). The switched-off categories
 *               are locked tabs that open a tasteful "coming soon" view, not a text strip.
 *   FILTERS     Show (All / Owned / Missing) and Rarity, each with counts (Hearthstone's filter bar).
 *   ALBUM       every item of the category, owned or not, in a STABLE order (Hearthstone / Snap). Owned tiles are
 *               bright in a rarity frame; missing tiles are dimmed with the rarity still readable (Clash Royale's
 *               rarity-coloured frame; Fortnite's players asked for rarity colour back). Equipped wears a
 *               full-tile gold ring and a ribbon, not a corner tick (Fortnite). NEW until selected, or until you
 *               leave the tab; never on the equipped item; saved on the account (owner 2026-10-11). See `seenFor`.
 *               While anything is NEW the header carries "Mark all as seen", which clears every badge on every tab.
 *   DETAIL      the selected item large on a nameplate (Valorant's big preview), with a preview of it under your
 *               name, how it is found, and Equip / Take off.
 *   CRATE BAY   sealed crates always in view, whatever tab is open: the crate, the count, Open and Open all, and
 *               the next crate's level when none are sealed. It mounts the crate theatre (`CrateOpener`) as-is.
 *   SKINS       (2026-09-28) Heroes and Minions are live tabs. Their tiles show the skin's art (dimmed and blurred
 *               until owned, like a title's name) with the hero / minion it is for; the detail panel shows the art
 *               large, and Equip / "Use default art" wear it on that one target (Default is always selectable).
 *               A RETIRED item (the kill switch) is not in the album at all; see collectionModel.ts.
 *               (2026-09-30, owner: "show the default skin when the player hits use default", "add a mouseover
 *               preview of what minions/spells would look like in game", "for heroes the preview image is off")
 *               "Use default art" flips the preview to the target's DEFAULT art at once (and keeps that item
 *               selected); a hero skin previews in the in-game portrait ring (`HeroPortraitRing`); hovering a
 *               card skin's tile or art floats the real in-game `Card` wearing it (`SkinCardPreview`).
 *
 *   FRAMES      (2026-10-01, owner: "we're adding portrait skins ... we want this to replace the default portrait png
 *               when a skin is applied") Portrait Frames is a live tab. A tile shows the ring (dimmed and blurred until
 *               owned, like a skin); an OWNED frame previews around your current hero portrait (your avatar), an
 *               unowned one only as the blurred ring ("do not allow preview if you do not own the art"). Equip wears
 *               it account-wide; "Use default frame" puts the default ring back and previews it at once.
 *
 *   AETHER      (2026-10-18, spec docs/superpowers/specs/2026-10-18-aether-crate-shop-design.md: "An Aether balance is
 *               always visible") The wallet, the Chest Shop button and every purchase only while `aetherVisible`; with it
 *               off the page has none of them, but the bay still draws its sealed chest's painted picture. The header
 *               carries the wallet chip; the Crate Shop (`CrateShop.tsx`) is its own full-screen page (2026-10-20): a Chest Shop button at the top of the sidebar
 *               swaps it in for the header and the body (the menu rail and every overlay stay), and a purchase plays straight in
 *               the theatre with the answer it already has. The bay draws its first sealed chest's painted picture (`ChestPicture`). A MILESTONE crate opens in the bay like any
 *               other earned crate, in Open and in Open all (owner 2026-10-20: milestone chests are Epic and "you cannot
 *               focus those ones specifically", which retired the focus step they used to open through). With level
 *               crates retired, the bay names the next milestone level, and its odds are the first sealed crate's (its
 *               rarity floor's; none sealed, the next milestone chest's).
 *               While a purchase runs (`shopBusy`) nothing here can start a second theatre: the bay's Open and Open
 *               all, and `begin`, hold until it answers.
 *
 * A guest sees a slim save-progress row, and (owner 2026-09-29, a HARD gate) cannot open a crate: every Open goes
 * through `begin`, which shows the sign-in gate (`CrateSignInGate.tsx`) instead. Sealed crates stay in view. A guest
 * sees their Aether too, and every spend in the shop shows the same gate (R-PROG-AETHER-02).
 * Sizes are layout px (the stage scales the page on a small screen); no native tooltips; buttons take the global gauntlet cursor. Tiles are memoized with primitive props; the only
 * loops are the crate's float (transform) and two glows that breathe by OPACITY over a static paint.
 */

export function CollectionScreen(): JSX.Element | null {
  const show = useGame((s) => s.showCollection);
  return show ? <CollectionPage /> : null;
}

const EMPTY: readonly string[] = [];
/** Today's milestone floor (Epic since 2026-10-20): the next milestone chest's, and a milestone crate's that sent none. */
const MILESTONE_FLOOR: CrateRarity = CRATE_TIER_FLOOR[MILESTONE_CRATE_TIER];

/** A sealed crate's rarity floor: its own (shop, milestone), else today's milestone floor for a milestone crate, else
 *  Common (a level or Gauntlet crate rolls every rarity at the published odds). */
const floorOf = (c: CrateRow): CrateRarity => c.floor ?? (milestoneLevelOfSource(c.source) !== null ? MILESTONE_FLOOR : 'common');

type OpenFn = (crateId: string) => Promise<CrateOpenOutcome>;
/** Nothing ticked in the minion / hero picker: every one is listed. One shared object, so the view stays stable. */
const NO_TARGETS: ReadonlySet<string> = new Set();

export function CollectionPage({ reducedMotion }: { reducedMotion?: boolean }): JSX.Element {
  const mirror = useProgression((s) => s.mirror);
  const crateList = useProgression((s) => s.crateList);
  const cratesOn = useProgression(cratesVisible);
  const aetherOn = useProgression(aetherVisible);
  // THE PACK ECONOMY (2026-12-01): with packs on the Chest Shop is retired and sealed chests are frozen (no Open).
  const packsOn = useProgression(packsVisible);
  const milestoneEvery = useProgression((s) => s.economy.milestoneEvery);
  const anonymous = useGame((s) => s.account.anonymous);
  const openAccountPanel = useGame((s) => s.openAccountPanel);
  const userId = useGame((s) => s.account.userId);
  const playerName = useGame((s) => s.playerName);
  const me = mirrorFor(userId, mirror);
  // INTRODUCING AETHER (owner 2026-10-19, R-PROG-AETHER-05): the first visit once Aether is live opens with the
  // announcement (the server has paid this account's 1,000 by the time its profile exists, so it waits for `me`).
  // It goes first; the New Rewards summary (the backdated milestone chests, say) waits until it is closed.
  const wantsIntro = aetherOn && !!userId && !!me && !aetherIntroSeen(userId);
  const [introFor, setIntroFor] = useState<string | null>(null);
  useEffect(() => { if (wantsIntro && userId) setIntroFor(userId); }, [wantsIntro, userId]);
  const introUp = wantsIntro || introFor !== null;
  // STARTER items are everyone's, signed in or not (since 2026-10-15 just Zen Brian, the one starter emote).
  const ownedList = useMemo(() => withStarterCosmetics(me ? ownedIds(me) : EMPTY), [me]);
  // The emote menu by position, as the game will show it (the server's rows, this device's layer, owned emotes filling in).
  const emoteMenu = useEmoteSlots();
  const worn = useCallback((c: CosmeticDef): boolean => (c.category === 'emote' ? emoteMenu.includes(c.id) : isEquipped(c, me)), [emoteMenu, me]);
  const owned = useMemo(() => new Set(ownedList), [ownedList]);
  // The server's kill switch can retire an item or a category while the page is open: every list re-derives.
  const catalogEpoch = useProgression((s) => s.catalogEpoch);
  const categories = useMemo(() => collectionCategories(), [catalogEpoch]);

  // Opens on the list's first live category (Heroes).
  // THE PACK END SCREEN'S "Assign emote" (owner 2026-11-29) asks for the emotes on the New tab (`collectionIntent`).
  const landNewEmotes = (): boolean => usePhShell.getState().collectionIntent === 'newEmotes' && categoryLive('emote');
  const [category, setCategory] = useState<CosmeticCategory>(() => {
    if (landNewEmotes()) return 'emote';
    const list = collectionCategories();
    return list.find(categoryLive) ?? list[0]!;
  });
  const [show, setShow] = useState<ShowFilter>(() => (landNewEmotes() ? 'new' : 'all'));
  // ...read once on mount, and again whenever it is asked for while the page is already open.
  const intent = usePhShell((st) => st.collectionIntent);
  useEffect(() => {
    if (intent !== 'newEmotes') return;
    takeCollectionIntent();
    if (!categoryLive('emote')) return;
    setCategory('emote'); setShow('new'); setRarity('all'); setTarget(NO_TARGETS);
  }, [intent]);
  const [rarity, setRarity] = useState<RarityFilter>('all');
  /** THE MINION / HERO PICKER (Minions and Heroes tabs, owner 2026-11-30 and 2026-12-01): the cards or heroes ticked, whose
   *  skins are the only ones listed; none ticked = every one. */
  const [target, setTarget] = useState<ReadonlySet<string>>(NO_TARGETS);
  /** The NEW tab's list for this look (see `listedNew`): keyed by category, Show tab and Mark-all presses. */
  const [newKeep, setNewKeep] = useState<{ key: string; ids: ReadonlySet<string> }>({ key: '', ids: new Set() });
  const [newEpoch, setNewEpoch] = useState(0);
  // NEW (owner 2026-10-11: "whenever i load the game, all of my stuff that i already own shows up as 'new'", then
  // "i want to save the 'seen' on the account level"). The list lives on the ACCOUNT; this device keeps a copy.
  // `seen` is a SNAPSHOT of that copy, taken when the page opens, when the account changes and on a tab switch.
  // The tab you are on is marked seen (device + account) while you look, but the snapshot is not touched, so its
  // badges stay for this visit and are gone the next time, on every device. The account's own answer (`seenKnown`)
  // is laid over the snapshot, so a page opened before it arrived corrects itself. Re-read during render, never in
  // an effect: a mount effect would run after the view effect (twice under StrictMode) and wipe the badges.
  const seenKnown = useProgression((s) => s.seenKnown);
  const known = seenKnown && seenKnown.userId === userId ? seenKnown.ids : null;
  const readSeen = (): { ids: Set<string>; ready: boolean } => ({ ids: loadSeen(userId), ready: hasSeenBaseline(userId) });
  const [seenFor, setSeenFor] = useState(() => ({ userId, ...readSeen() }));
  if (seenFor.userId !== userId) setSeenFor({ userId, ...readSeen() });
  const seen = seenFor.ids;
  // No badge at all until this device knows what the account has seen: an empty copy means "not asked yet".
  const seenReady = seenFor.ready || known !== null;
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The crate theatre. `open` (Aether): where it asks for the reward; a shop purchase passes the answer it already has. */
  const [theatre, setTheatre] = useState<{ queue: CrateQueueItem[]; openAll: boolean; open?: OpenFn } | null>(null);
  const [gate, setGate] = useState(false);
  /** A Crate Shop purchase is in flight. */
  const [shopBusy, setShopBusy] = useState(false);
  /** The Chest Shop screen is open (Aether on only: see `shopShown`). It starts closed on every visit to the page. */
  const [shopOpen, setShopOpen] = useState(false);
  /** The skin whose target was just put back in its default art: its preview shows that default (owner 2026-09-30). */
  const [defaultShown, setDefaultShown] = useState<string | null>(null);
  /** The card-skin preview under the pointer: the card, the art to wear (undefined = default), and the anchor
   *  rect, read ONCE on pointer enter (stage px). */
  const [hover, setHover] = useState<{ cardId: string; art: string | undefined; rect: StageRect; plate?: CardPlateLook | null; equipped?: { art: string | undefined } } | null>(null);
  const closeGate = useCallback(() => setGate(false), []);
  const openGate = useCallback(() => setGate(true), []);
  const openShop = useCallback(() => { sfx.pulse(); setShopViaNav(false); setShopOpen(true); }, []);
  /** The shell's Crates tab landed here from another page: Esc on the shop belongs to the shell then, not to this page. */
  const [shopViaNav, setShopViaNav] = useState(false);
  const openShopFromNav = useCallback(() => { setShopViaNav(true); setShopOpen(true); }, []);
  const closeShop = useCallback(() => setShopOpen(false), []);
  /** A shop purchase, already bought and opened: the theatre plays it. */
  const playBought = useCallback((item: CrateQueueItem, open: OpenFn) => { setTheatre({ queue: [item], openAll: false, open }); }, []);

  useEffect(() => { void refreshCrates(); }, []);
  // Aether switched off under an open shop: back to the Collection, and it stays there if Aether returns.
  // Only on a real switch-off (on, then off): Aether still loading on the first frames must not cancel a shop the shell's
  // Crates tab asked for (it would land on the Collection with Crates lit).
  const aetherWasOn = useRef(aetherOn);
  useEffect(() => { if (aetherWasOn.current && !aetherOn) setShopOpen(false); aetherWasOn.current = aetherOn; }, [aetherOn]);
  const shopShown = shopOpen && aetherOn && !packsOn;

  const sealedRows: CrateRow[] = useMemo(() => (crateList ?? []).filter((c) => c.state === 'sealed'), [crateList]);
  const sealed: CrateQueueItem[] = useMemo(
    // Each crate opens as its tier's chest (tiered chest openings, 2026-10-19): the bay, Open all and the pop-up all read it.
    () => sealedRows.map((c) => ({ crateId: c.crateId, earnedLevel: c.earnedLevel, source: c.source, tier: chestTierOf(floorOf(c)) })),
    [sealedRows],
  );
  // Every sealed tier's chest art starts loading while the bay is on screen, so no opening loads it cold (none under
  // reduced motion: its opening never draws the art).
  useEffect(() => { if (!reducedMotion) for (const t of new Set(sealed.map((c) => c.tier))) warmChestArt(t); }, [sealed, reducedMotion]);
  // The bay's chest picture: the first sealed chest's tier; none sealed, the chest the next one will be (a milestone Epic
  // with Aether on, today's Standard chest with it off). The nothing-sealed chest is drawn dimmed (collection.css).
  const bayTier: ChestTier = sealed[0]?.tier ?? (aetherOn ? chestTierOf(MILESTONE_FLOOR) : 'standard');

  const sealedIds = useMemo(() => (crateList ? new Set(sealed.map((c) => c.crateId)) : null), [crateList, sealed]);
  // The packs still sealed, once this account's Pack Shop has been read (null before: the pop-up then lists them all).
  const packHand = useProgression((s) => (s.packShop && s.packShop.userId === userId ? s.packShop.shop?.packs ?? null : null));
  const sealedPackIds = useMemo(() => (packHand ? new Set(packHand.map((p) => p.packId)) : null), [packHand]);
  // The Titles album shows each hero title once (its golden master once owned), so both lists read ownership.
  const everything = useMemo(() => collectibleItems(undefined, owned), [catalogEpoch, owned]);
  const total = useMemo(() => countOf(everything, owned), [everything, owned]);
  const album = useMemo(() => albumOf(category, undefined, owned), [category, catalogEpoch, owned]);
  const wornId = album.find((c) => worn(c))?.id ?? null;
  const byRarity = useMemo(() => rarityCounts(album, owned), [album, owned]);
  const albumCount = useMemo(() => countOf(album, owned), [album, owned]);
  // The minions (or heroes) this album has skins for (the picker's list); none on any other tab. A pick that left the album
  // (its last skin retired while the page was open) is dropped; none left reads as "every minion".
  const targets = useMemo(() => (category === 'minion_skin' || category === 'hero_skin' ? skinTargets(album, owned) : []), [category, album, owned]);
  const targetIds = useMemo(() => {
    if (target.size === 0) return NO_TARGETS;
    const live = targets.filter((t) => target.has(t.id)).map((t) => t.id);
    return live.length === target.size ? target : new Set(live);
  }, [target, targets]);

  // CLEAR ON VIEW: everything you own on the open tab is marked seen (the snapshot keeps its badges up for now).
  useEffect(() => {
    if (seenReady) markCosmeticsSeen(userId, album.filter((c) => owned.has(c.id)).map((c) => c.id));
  }, [seenReady, userId, album, owned]);

  // The selected item: the one you picked, else what you wear, else your first owned item, else the album's first.
  // A default selection never clears a badge on screen: a PICK does at once, the rest go when you leave the tab.
  const selectedId = picked && album.some((c) => c.id === picked) ? picked
    : wornId
    ?? album.find((c) => owned.has(c.id))?.id ?? album[0]?.id ?? null;
  const selected = album.find((c) => c.id === selectedId) ?? null;

  /** Hover a card skin (its tile, or the detail panel's art): float the in-game card wearing it. Mouse / pen only
   *  (a tap is a pick), and the anchor's rect is read once here, never per frame. */
  const onHover = useCallback((id: string | null, el?: HTMLElement, asDefault?: boolean) => {
    const item = id ? cosmeticOf(id) : null;
    // OWNED SKINS ONLY (owner 2026-10-01: "do not allow preview if you do not own the art"): an unowned skin keeps its
    // locked, blurred tile and never floats its art on a card.
    // A CARD PLATE (2026-10-14) floats a sample card wearing it (owned only, the same rule), or wearing the standard
    // plate after "Use standard plate".
    // THE EQUIPPED COMPARISON (owner 2026-12-09): beside an owned item you do NOT wear, the same card as you wear it today
    // (another skin, or its default art; for a plate, the plate you wear). Not for the worn item itself, nor the
    // "default art" preview, which already is what you wear.
    const compare = !!item && !asDefault && !isEquipped(item, me);
    if (item && owned.has(item.id) && item.category === 'card_plate') {
      setHover(el ? { cardId: PLATE_SAMPLE_CARD, art: undefined, rect: rectToStage(el.getBoundingClientRect()), plate: asDefault ? null : plateLookOf(item), equipped: compare ? { art: undefined } : undefined } : null);
      return;
    }
    const cardId = item && owned.has(item.id) && item.target?.type === 'card' ? item.target.id : null;
    const wornSkin = cardId && compare ? everything.find((c) => c.target?.type === 'card' && c.target.id === cardId && isEquipped(c, me)) : undefined;
    setHover(cardId && el ? { cardId, art: asDefault ? undefined : skinArtOf(item), rect: rectToStage(el.getBoundingClientRect()), equipped: compare ? { art: wornSkin ? skinArtOf(wornSkin) : undefined } : undefined } : null);
  }, [owned, everything, me]);
  const clearHover = useCallback(() => setHover(null), []);

  const markSeen = useCallback((id: string) => {
    markCosmeticsSeen(userId, [id]);
    setSeenFor((prev) => (prev.ids.has(id) ? prev : { ...prev, ids: new Set(prev.ids).add(id) }));
  }, [userId]);

  const onPick = useCallback((id: string) => {
    sfx.pulse();
    setPicked(id);
    setDefaultShown(null);
    setError(null);
    // Only an OWNED item is marked seen: a missing one you peeked at still wears NEW the day a crate gives it.
    if (owned.has(id)) markSeen(id);
  }, [markSeen, owned]);

  /** The holographic versions this account has found, and the ones switched on (R-PROG-PACK-35). */
  const holos = useMemo(() => new Set(me?.holos ?? []), [me]);
  const holosOn = useMemo(() => new Set(me?.holosOn ?? []), [me]);
  /** Switch `item`'s holographic version on or off. The server refuses one the account has not found. */
  const onHolo = async (item: CosmeticDef, on: boolean): Promise<void> => {
    sfx.pulse();
    setBusy(true);
    setError(null);
    const ok = await setHolo(item.id, on);
    setBusy(false);
    if (!ok) setError('Could not change the holographic version. Try again.');
  };

  /** Wear `item`, or (`on` false) take it off: a title clears the title slot; a skin puts its hero / minion back in
   *  its default art; a hero attack goes back to Classic. The server checks ownership and the target either way. */
  const onEquip = async (item: CosmeticDef, on: boolean): Promise<void> => {
    sfx.pulse();
    setBusy(true);
    setError(null);
    const skin = item.category === 'hero_skin' || item.category === 'minion_skin';
    const attack = item.category === 'hero_attack';
    const frame = item.category === 'portrait_frame';
    const voice = item.category === 'announcer';
    const plate = item.category === 'card_plate';
    // Taking a skin (or a frame, or a plate) off shows the DEFAULT art at once and keeps this item selected (it would
    // otherwise jump to the next worn item); wearing one shows the skin again. A failed call puts the preview back.
    if (skin || frame || plate) { setPicked(item.id); setDefaultShown(on ? null : item.id); }
    const ok = attack || frame || voice || plate
      ? await equipCosmetic(item.category as 'hero_attack' | 'portrait_frame' | 'announcer' | 'card_plate', '', on ? item.id : null)
      : skin && item.target
      ? await equipCosmetic(item.category as 'hero_skin' | 'minion_skin', item.target.id, on ? item.id : null)
      : await equipTitle(on ? item.id : null);
    setBusy(false);
    if (!ok && (skin || frame || plate)) setDefaultShown(on ? item.id : null);
    if (!ok) setError(plate ? 'Could not change your card plate. Try again.' : voice ? 'Could not change your announcer. Try again.' : attack ? 'Could not change your hero attack. Try again.' : frame ? 'Could not change your portrait frame. Try again.' : skin ? 'Could not change your skin. Try again.' : 'Could not change your title. Try again.');
  };

  /** EMOTES (owner 2026-10-13: "Players equip up to 4 in Collections"): put an emote in a menu position (1 to 8 on
   *  screen, 0 to 7 in the loadout). The server takes it when it can; when it cannot (signed out, offline, or the
   *  emote SQL not run yet) the position is kept on this device, so it always works. The same emote leaves any other
   *  position (a swap). */
  const onPlaceEmote = async (item: CosmeticDef, position: number): Promise<void> => {
    sfx.pulse();
    setBusy(true);
    setError(null);
    const ok = await equipCosmetic('emote', String(position), item.id);
    if (ok) clearLocalEmotes(); else equipEmoteLocally(position, item.id);
    setBusy(false);
    // The emote is in its slot: a ding, a little under full volume, and that slot pops out and back (owner 2026-11-06).
    sfx.mateReadyDing(0.65);
    bounceEmoteSlot(position);
  };

  /** EVERY player-facing crate open comes through here (the bay's Open / Open all, the New rewards pop-up). A guest
   *  gets the sign-in gate instead (owner 2026-09-29); `anonymous` is read fresh each render, so the first Open
   *  after the account is created goes straight through. */
  const begin = (openAll: boolean, queue: CrateQueueItem[] = sealed): void => {
    if (!queue.length || shopBusy || packsOn) return; // a purchase in flight owns the theatre next; frozen chests never open
    sfx.pulse();
    if (anonymous) { setGate(true); return; }
    setTheatre({ queue: [...queue], openAll });
  };

  /** The single Open and Open all (the bay's AND the New rewards pop-up's): every sealed crate, milestone crates
   *  included, in the bay's order (owner 2026-10-20: a milestone crate is never focused, so it needs no step of its own).
   *  Every guest gets the gate through `begin`. */
  const openBay = (): void => { begin(false); };
  const openAllBay = (): void => { begin(true); };

  const pickCategory = (c: CosmeticCategory): void => {
    sfx.pulse(); setCategory(c); setTarget(NO_TARGETS); if (rarity === 'holo') setRarity('all'); // only minion skins have a holographic version
    setPicked(null); setDefaultShown(null); setHover(null); setError(null);
    setSeenFor((prev) => ({ ...prev, ...readSeen() })); // the tab you are leaving has been seen
  };
  /** TICK MINIONS OR HEROES (none = every one): the album lists ALL of their skins, owned and missing, so the Show tab and
   *  the rarity go back to "all". The detail column stays on its item while that item is still listed; otherwise it moves to
   *  one that is (the one worn, else the first owned, else the first). That is a default selection, so it clears no NEW badge. */
  const pickTargets = (next: ReadonlySet<string>): void => {
    sfx.pulse(); setTarget(next.size ? next : NO_TARGETS); setDefaultShown(null); setHover(null); setError(null);
    if (!next.size) return;
    setShow('all'); setRarity('all');
    const skins = album.filter((c) => !!c.target && next.has(c.target.id));
    if (selectedId && skins.some((c) => c.id === selectedId)) return;
    setPicked((skins.find((c) => worn(c)) ?? skins.find((c) => owned.has(c.id)) ?? skins[0])?.id ?? null);
  };
  const lp = levelProgress(me?.accountXp ?? 0);
  // Aether retires the per-level crate: the next one comes at the next milestone level (every `milestoneEvery`th).
  const nextCrateLevel = aetherOn ? (Math.floor(lp.level / milestoneEvery) + 1) * milestoneEvery : lp.level + 1;
  const name = playerName || tempHandle(userId);
  const live = categoryLive(category);
  /** NEW: owned, not seen yet (on this device or, per the account, on any other), and not the item you are wearing.
   *  An EMOTE in the menu still counts (owner 2026-11-29: "make the new tab show them too"): a new emote drops into an
   *  empty position by itself, so being in the menu does not mean you have looked at it. Starter emotes never do. */
  const fresh = (c: CosmeticDef): boolean =>
    seenReady && isNew(c.id, owned, seen) && !known?.has(c.id) && (c.category === 'emote' ? c.acquisition.type !== 'starter' : !worn(c));
  const newIn = (c: CosmeticCategory): number => albumOf(c, undefined, owned).filter(fresh).length;
  const anyNew = everything.some(fresh);
  // THE NEW TAB (R-COLLECTION-NEW-TAB-01): the open category's items that wear NEW. An item stays listed while you are
  // on the tab even after a pick or an Equip clears its badge, so nothing jumps out from under the pointer; the list is
  // re-read when you change category or Show tab, or press Mark all as seen.
  const newKey = `${category}|${show}|${newEpoch}`;
  const freshHere = show === 'new' ? album.filter(fresh).map((c) => c.id) : [];
  const keptNew = newKeep.key === newKey ? newKeep.ids : null;
  if (show === 'new' && (!keptNew || freshHere.some((id) => !keptNew.has(id)))) setNewKeep({ key: newKey, ids: new Set([...(keptNew ?? []), ...freshHere]) });
  const listedNew = (c: CosmeticDef): boolean => fresh(c) || !!keptNew?.has(c.id);
  const shown = filterAlbum(album, owned, show, rarity, listedNew, targetIds, holos);
  /** MARK ALL AS SEEN (owner 2026-10-11: "when a player clicks that, all 'new' pills go away"): everything you own,
   *  on every tab, at once. Unlike the view effect it also updates the snapshot, so the badges leave now. */
  const markAllSeen = (): void => {
    sfx.pulse();
    setNewEpoch((n) => n + 1);
    const ids = everything.filter((c) => owned.has(c.id)).map((c) => c.id);
    markCosmeticsSeen(userId, ids);
    setSeenFor((prev) => ({ ...prev, ids: new Set([...prev.ids, ...ids]) }));
  };

  // The pop-ups, the sign-in gate, the card-skin hover and the crate theatre: the same in either skin.
  const overlays = (
    <>
      {/* NEW REWARDS (owner 2026-09-28): what the last games awarded, summarised once, then marked seen. */}
      {introFor && <AetherIntroPopup userId={introFor} onDone={() => setIntroFor(null)} />}
      {!introUp && <NewRewardsPopup sealedIds={sealedIds} sealedPackIds={sealedPackIds} packsOn={packsOn} onOpenCrates={(all) => { if (all) openAllBay(); else openBay(); }} />}
      <CrateSignInGate open={gate} onClose={closeGate} />
      {hover && <SkinCardPreview key={`${hover.cardId}:${hover.art ?? ''}:${hover.plate === undefined ? '' : hover.plate?.id ?? 'standard'}:${hover.rect.left}:${hover.rect.top}`} cardId={hover.cardId} art={hover.art} anchor={hover.rect} plate={hover.plate} equipped={hover.equipped} />}
      {theatre && (
        <CrateOpener
          queue={theatre.queue}
          autoOpen
          openAll={theatre.openAll}
          open={theatre.open}
          reducedMotion={reducedMotion}
          className="phx"
          onClose={() => { setTheatre(null); void refreshCrates(); }}
        />
      )}
    </>
  );

  const view: CollectionPhView = {
    reducedMotion, anyNew, markAllSeen, total, aetherOn, openShop, openShopFromNav, me: !!me, level: lp, categories, category, pickCategory, owned, newIn, live,
    show, setShow, rarity, setRarity, targets, targetIds, pickTargets, albumCount, byRarity, shown, hover: !!hover, clearHover, selectedId, worn, fresh, onPick, onHover, selected,
    busy, error, playerName: name, showDefault: !!selected && defaultShown === selected.id && (busy || !isEquipped(selected, me)),
    emoteMenu, onPlaceEmote: (pos) => { if (selected) void onPlaceEmote(selected, pos); },
    onDropEmote: (id, pos) => { const it = cosmeticOf(id); if (it && it.category === 'emote' && owned.has(id)) void onPlaceEmote(it, pos); },
    onEquip: () => { if (selected) void onEquip(selected, true); }, onTakeOff: () => { if (selected) void onEquip(selected, false); },
    holos, holosOn, shownHolos: album.reduce((n, c) => n + (holos.has(c.id) ? 1 : 0), 0), onHolo: (on) => { if (selected) void onHolo(selected, on); },
    shopOffline: shopOpen && !aetherOn && !packsOn, closeShop, cratesOn, chestsFrozen: packsOn, cratesLoading: crateList === null, sealed, bayTier, nextCrateLevel, guest: anonymous, shopBusy, openBay, openAllBay,
    openAccount: () => { sfx.pulse(); openAccountPanel(); },
  };
  return (
    <SidebarHost className={`lbpage colls-page phc-host${reducedMotion ? ' colls-still' : ''}`}>
      <MenuSidebar current="collection" />
      <Suspense fallback={null}>
        {shopShown
          ? <CrateShop escToCollection={!shopViaNav} guest={anonymous} onGuest={openGate} onOpen={playBought} onBusy={setShopBusy} onBack={closeShop} reducedMotion={reducedMotion} />
          : <CollectionPh view={view} />}
      </Suspense>
      {overlays}
    </SidebarHost>
  );
}



// ── The detail panel ───────────────────────────────────────────────────────────────────────────────────────


/**
 * THE LANDING POP (owner 2026-11-06: "have the slot that successfully changed bounce out and back in really quickly once it
 * equips"): the slot grows for a moment (`[data-landed]`, a fast ease out), and taking the mark off lets its springy settle
 * transition bounce it home. Transform-only (`scale`), one frame after the placement renders.
 */
function bounceEmoteSlot(position: number): void {
  if (typeof requestAnimationFrame === 'undefined') return;
  requestAnimationFrame(() => {
    const slot = document.querySelectorAll<HTMLElement>('.colls-emote-slots')[0]?.children[position] as HTMLElement | undefined;
    if (!slot) return;
    slot.setAttribute('data-landed', '');
    slot.setAttribute('data-glow', '');
    window.setTimeout(() => { slot.removeAttribute('data-landed'); }, 110);
    window.setTimeout(() => { slot.removeAttribute('data-glow'); }, 380); // the gold flare holds a beat longer, then fades
  });
}

/**
 * YOUR EMOTE MENU as eight slots (owner 2026-10-15: "show the empty emote slots so it's obvious they have empty slots"),
 * drawn like the in-game menu: an emote's bubble, or the dashed empty-slot frame. With an OWNED emote selected each slot
 * is a button that puts it there (the one already holding it is ringed); otherwise the row is read-only.
 */
export function EmoteSlotRow({ item, owned, busy, slots, onPlace }: {
  item: CosmeticDef; owned: boolean; busy: boolean; slots?: readonly (string | null)[]; onPlace?: (position: number) => void;
}): JSX.Element {
  const row = slots ?? Array.from({ length: EMOTE_SLOT_COUNT }, () => null);
  return (
    <div className="colls-emote-slots" role="group" aria-label="Your emote menu">
      {row.map((id, i) => {
        const art = id ? emoteSrc(id) : undefined;
        const name = id ? cosmeticOf(id)?.name ?? id : null;
        if (!owned) {
          return id
            ? <span key={i} className="emote-pick" aria-label={`Slot ${i + 1}: ${name}`}>{art && <img src={art} alt="" draggable={false} decoding="sync" />}</span>
            : <EmptyEmoteSlot key={i} position={i} />;
        }
        const here = id === item.id;
        return (
          <button
            key={i} type="button" className={`emote-pick pressable${id ? '' : ' emote-slot-empty'}${here ? ' on' : ''}`} aria-pressed={here}
            disabled={busy || here} onClick={() => onPlace?.(i)}
            aria-label={here ? `${item.name} is in slot ${i + 1}` : `Put ${item.name} in slot ${i + 1}`}
          >
            <span className="colls-emote-slot-n" aria-hidden="true">{i + 1}</span>
            {art ? <img src={art} alt="" draggable={false} decoding="sync" /> : <span className="emote-slot-empty-txt" aria-hidden="true">Empty</span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A PORTRAIT FRAME's preview (owner 2026-10-01). OWNED: the frame around your current hero portrait (your avatar, else
 * the first hero), the same `HeroPortraitRing` disc every Career portrait uses, so it reads exactly as in a game; after
 * "Use default frame" it shows the default ring instead. NOT OWNED: only the ring itself, blurred, and never around a
 * portrait (owner 2026-10-01: "do not allow preview if you do not own the art").
 */
/** `bare`: the ring alone, no portrait in it (the party home's Preview toggle switched off; owner 2026-11-06). */
export function FramePreview({ item, owned, showDefault, bare = false }: { item: CosmeticDef; owned: boolean; showDefault: boolean; bare?: boolean }): JSX.Element {
  const avatar = useGame((s) => s.playerAvatar);
  const portrait = avatarSrc(avatar) ?? heroArt(HEROES[0]!.id);
  // Bare: the SAME ring with the portrait hidden, so it is exactly the size it is round a portrait at any window size.
  if (bare) {
    return (
      <div className="colls-heropreview colls-framebare" aria-label={owned ? 'Frame' : 'Locked frame'}>
        <HeroPortraitRing art={portrait} alt="" className="colls-heroring colls-framering" frameId={showDefault && owned ? null : item.id} />
      </div>
    );
  }
  return (
    <div className="colls-heropreview" aria-label={showDefault ? 'Preview, default frame' : 'Preview'}>
      <HeroPortraitRing art={portrait} alt="" className="colls-heroring colls-framering" frameId={showDefault ? null : item.id} />
      {showDefault && <span className="colls-default-tag">Default frame</span>}
    </div>
  );
}

// ── Card plates (2026-10-14) ───────────────────────────────────────────────────────────────────────────────

/** The card a plate preview floats: Impossible Todd, Set 2's longest-text minion, so the preview shows the plate, its
 *  darkening and the most rules text a card carries (owner 2026-10-18: "can you use impossible todd for the hover preview
 *  as well in the collection?"; it was Cheap Date). The Card Plate Editor previews the same card. */
export const PLATE_SAMPLE_CARD = 'dm_todd';

/** A plate item's look (art + darkening), or null for an item this client has no art for. */
export const plateLookOf = (item: CosmeticDef | null | undefined): CardPlateLook | null => {
  const key = item?.category === 'card_plate' ? item.assets.art : undefined;
  return key ? CARD_PLATE_LOOKS[key] ?? null : null;
};

// ── The crate bay (always in view) ─────────────────────────────────────────────────────────────────────────


// ── A switched-off category ────────────────────────────────────────────────────────────────────────────────


// ── Glyphs ─────────────────────────────────────────────────────────────────────────────────────────────────

export function LockGlyph(): JSX.Element {
  // The painted padlock medallion (owner art 2026-10-31); every `.colls-lock` size rule still sizes it.
  return <MenuMedal name="padlock" className="colls-lock" />;
}

const CAT_PATHS: Readonly<Record<CosmeticCategory, string>> = {
  title: 'M5 3h14v14l-7 4-7-4V3zm3 4v2h8V7H8zm0 4v2h5v-2H8z',
  announcer: 'M3 9h4l5-4v14l-5-4H3V9zm13.5-1.5a6 6 0 0 1 0 9l-1.4-1.4a4 4 0 0 0 0-6.2l1.4-1.4z',
  hero_skin: 'M12 2a8 8 0 0 0-8 8v5a3 3 0 0 0 3 3h1v3h8v-3h1a3 3 0 0 0 3-3v-5a8 8 0 0 0-8-8zm-3 8h1.5v4H9a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1zm6 0a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-1.5v-4H15z',
  minion_skin: 'M12 13c3 0 6 2.5 6 5.5 0 1.5-1.2 2.5-2.7 2.5-1.2 0-2.1-.8-3.3-.8s-2.1.8-3.3.8C7.2 21 6 20 6 18.5 6 15.5 9 13 12 13zM5 8.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm14 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm6 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  hero_attack: 'M14 3h7v7l-3.5-1L9 17l1 3-3 1-1-3 8-8.5L14 6z',
  board: 'M3 4h18v16H3V4zm2 2v5h6V6H5zm8 0v5h6V6h-6zm-8 7v5h6v-5H5zm8 0v5h6v-5h-6z',
  music: 'M9 4l11-2v13.5a3 3 0 1 1-2-2.8V6.3l-7 1.3v9.9a3 3 0 1 1-2-2.8V4z',
  portrait_frame: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm0 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  emote: 'M5 3h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-8l-5 4v-4H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm3 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm4 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm4 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  card_plate: 'M7 2h10l2 3v15l-2 2H7l-2-2V5l2-3zm1 4v6h8V6H8zm0 8v2h8v-2H8zm0 3v1h5v-1H8z',
};

/** The painted category medallions (owner art 2026-10-31). A category without art yet keeps its flat glyph. */
const CAT_ART: Partial<Record<CosmeticCategory, MenuMedalName>> = {
  hero_skin: 'heroes', minion_skin: 'minions', title: 'titles', hero_attack: 'attacks', portrait_frame: 'frames', announcer: 'announcers',
  emote: 'emotes', card_plate: 'plates',
};

export function CategoryIcon({ category }: { category: CosmeticCategory }): JSX.Element {
  const art = CAT_ART[category];
  if (art) return <MenuMedal name={art} className="colls-caticon" />;
  return <svg className="colls-caticon" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d={CAT_PATHS[category]} /></svg>;
}
