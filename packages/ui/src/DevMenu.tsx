import { heroShowcaseOn, setHeroShowcase } from './hero-select/heroShowcaseFlag';
import { refreshWarbleOn, setRefreshWarble } from './refreshWarbleSwitch';
import { partyDemoOn, partyHomeOn, partyRoomOn, setPartyDemo, setPartyHome, setPartyRoom } from './partyHome/partyHomeFlag';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  devChatChatterOn, devChatSandboxOn, devChatTeamOn, installDevChatSandbox, setDevChatChatter, setDevChatSandbox, setDevChatTeam, devChatLongDemo,
} from './lobbyChat/devChatSandbox';
import { CHAT_BUBBLE_SPEC } from './lobbyChat/chatBubbleConfig';
import { TunerPanel } from './TunerPanel';

function ChatBubbleTuner(): JSX.Element { return <TunerPanel spec={CHAT_BUBBLE_SPEC} />; }
import { Icon } from './Icon';
import { useDevCornerSlot } from './friends/dock/FriendsDock';
import { createPortal } from 'react-dom';
import { useDevToolsSlot } from './partyHome/shell/devToolsSlot';
import { DevPanelContext } from './useDraggablePanel';
import { useGame } from './store';
import { closeSceneBuilderPanel, openSceneBuilderPanel, useSbPanel } from './sceneBuilderPanel';
import { SfxMixer } from './SfxMixer';
import { LungeTuner } from './LungeTuner';
import { CritFxTuner } from './CritFxTuner';
import { FlurrySwingTuner } from './FlurrySwingTuner';
import { CleaveFxTuner } from './CleaveFxTuner';
import { SwapFxTuner } from './SwapFxTuner';
import { SpellPowerFxTuner } from './SpellPowerFxTuner';
import { TribeBuffLooks } from './TribeBuffLooks';
import { RubyPowerFxTuner } from './RubyPowerFxTuner';
import { CardPillsTuner } from './CardPillsTuner';
import { CardArtTuner } from './CardArtTuner';
import { LobbyPanelTuner } from './LobbyPanelTuner';
import { LobbyRailLookTuner } from './LobbyRailLookTuner';
import { LobbyRailTuner2 } from './LobbyRailTuner2';
import { HealthPillTuner } from './HealthPillTuner';
import { ScoutCardTuner } from './ScoutCardTuner';
import { TitleLogoTuner } from './TitleLogoTuner';
import { LoadScreenTuner } from './LoadScreenTuner';
import { HeroDuelTuner } from './HeroDuelTuner';
import { HeroBlastTuner } from './HeroBlastTuner';
import { HeroQuakeTuner } from './HeroQuakeTuner';
import { HeroArcanaTuner } from './HeroArcanaTuner';
import { HeroBladesTuner } from './HeroBladesTuner';
import { HeroEnragedTuner } from './HeroEnragedTuner';
import { HeroPoisonTuner } from './HeroPoisonTuner';
import { HeroFrostTuner } from './HeroFrostTuner';
import { HeroHolyTuner } from './HeroHolyTuner';
import { HeroFireTuner } from './HeroFireTuner';
import { HeroUndeadTuner } from './HeroUndeadTuner';
import { HeroBeastTuner } from './HeroBeastTuner';
import { HeroBananaTuner } from './HeroBananaTuner';
import { HeroBleedTuner } from './HeroBleedTuner';
import { HeroCardsTuner } from './HeroCardsTuner';
import { HeroChessTuner } from './HeroChessTuner';
import { HeroStormTuner } from './HeroStormTuner';
import { HeroFireworksTuner } from './HeroFireworksTuner';
import { HeroCoinTuner } from './HeroCoinTuner';
import { HeroBoomerangTuner } from './HeroBoomerangTuner';
import { HeroBubbleTuner } from './HeroBubbleTuner';
import { HeroBackstabTuner } from './HeroBackstabTuner';
import { HeroBasketballTuner } from './HeroBasketballTuner';
import { HeroBaseballTuner } from './HeroBaseballTuner';
import { HeroComboTuner } from './HeroComboTuner';
import { HeroWrestleTuner } from './HeroWrestleTuner';
import { HeroSoccerTuner } from './HeroSoccerTuner';
import { HeroPongTuner } from './HeroPongTuner';
import { HeroVoidTuner } from './HeroVoidTuner';
import { HeroHorizonTuner } from './HeroHorizonTuner';
import { HeroLodeTuner } from './HeroLodeTuner';
import { HeroPrismTuner } from './HeroPrismTuner';
import { HeroSonicTuner } from './HeroSonicTuner';
import { HeroInkTuner } from './HeroInkTuner';
import { HeroStitchTuner } from './HeroStitchTuner';
import { HeroReapingTuner } from './HeroReapingTuner';
import { HeroBulletTimeTuner } from './HeroBulletTimeTuner';
import { HeroStarsTuner } from './HeroStarsTuner';
import { HeroGlassTuner } from './HeroGlassTuner';
import { HeroFoldTuner } from './HeroFoldTuner';
import { HeroWarhostTuner } from './HeroWarhostTuner';
import { DamageFormationTuner } from './DamageFormationTuner';
import { RankScreenPreview } from './rank/RankScreenPreview';
import { RulebookTriage } from './RulebookTriage';
import { BugBoard } from './BugBoard';
import { SnapshotViewer } from './snapshotViewer/SnapshotViewer';
import { QaWorkbench } from './QaWorkbench';
import { TitleVeilTuner } from './TitleVeilTuner';
import { TitleAccountTuner } from './TitleAccountTuner';
import { BoardEdgeTuner } from './BoardEdgeTuner';
import { SecondPowerTuner } from './SecondPowerTuner';
import { CombatRampTuner } from './CombatRampTuner';
import { StepProcFxTuner } from './StepProcFxTuner';
import { HeroBuffFxTuner } from './HeroBuffFxTuner';
import { AuraFxTuner } from './AuraFxTuner';
import { ShopDeathFxTuner } from './ShopDeathFxTuner';
import { EquipFxTuner } from './EquipFxTuner';
import { EquipSlotTuner } from './EquipSlotTuner';
import { MedallionTuner } from './MedallionTuner';
import { GildedBadgeTuner } from './GildedBadgeTuner';
import { CastPreviewTuner } from './CastPreviewTuner';
import { AnnouncerTuner } from './AnnouncerTuner';
import { EpicMedallionTuner } from './EpicMedallionTuner';
import { SpellMedallionTuner } from './SpellMedallionTuner';
import { MilestoneFrameTuner } from './MilestoneFrameTuner';
import { RuneLockInTuner } from './RuneLockInTuner';
import { WeldFxTuner } from './WeldFxTuner';
import { BuffFxTuner } from './BuffFxTuner';
import { InfuseFxTuner } from './InfuseFxTuner';
import { HitClatterTuner } from './HitClatterTuner';
import { AimFxTuner } from './AimFxTuner';
import { DragTuner } from './DragTuner';
import { FlipTuner } from './FlipTuner';
import { WardTuner } from './WardTuner';
import { ExecuteTuner } from './ExecuteTuner';
import { ExecuteFxTuner } from './ExecuteFxTuner';
import { TrailTuner } from './TrailTuner';
import { SmokeTuner } from './SmokeTuner';
import { FloatTuner } from './FloatTuner';
import { StepCounterTuner } from './StepCounterTuner';
import { TitleTextTuner } from './TitleTextTuner';
import { UiThemeTuner } from './UiThemeTuner';
import { TribeColorTuner } from './TribeColorTuner';
import { LayoutTuner } from './LayoutTuner';
import { ModePickTuner } from './ModePickTuner';
import { FrameTuner } from './FrameTuner';
import { BookTuner } from './BookTuner';
import { RefreshTuner } from './RefreshTuner';
import { ShopDealTuner } from './ShopDealTuner';
import { FreezeTuner } from './FreezeTuner';
import { HeroFxTuner } from './HeroFxTuner';
import { BuffDrawerTuner } from './BuffDrawerTuner';
import { ReplayRailTuner } from './ReplayRailTuner';
import { HeroCeremonyTuner } from './HeroCeremonyTuner';
import { GoodLuckIntroTuner } from './GoodLuckIntroTuner';
import { LobbyRevealTuner } from './LobbyRevealTuner';
import { RuneforgeEntranceTuner } from './RuneforgeEntranceTuner';
import { DiscoverEntranceTuner } from './DiscoverEntranceTuner';
import { CrateFxTuner } from './CrateFxTuner';
import { PortraitFrameTuner } from './PortraitFrameTuner';
import { TooltipTuner } from './TooltipTuner';
import { ScreenWipeTuner } from './ScreenWipeTuner';
import { PhonePopTuner } from './PhonePopTuner';
import { CrystalFuseTuner } from './CrystalFuseTuner';
import { GateEnterTuner } from './GateEnterTuner';
import { RuneforgeLookTuner } from './RuneforgeLookTuner';
import { OpponentsBackplateTuner } from './OpponentsBackplateTuner';
import { RuneSheenTuner } from './RuneSheenTuner';
import { FinishStudio } from './skinFinish/FinishStudio';
import { CombatCtlTuner } from './CombatCtlTuner';
import { GlowTuner } from './GlowTuner';
import { AlignArcTuner } from './AlignArcTuner';
import { CardPlateTuner } from './CardPlateTuner';
import { CardPlateEditorTuner } from './CardPlateEditorTuner';
import { PackLabTuner } from './progression/packOpening/PackLabTuner';
import { PackShopLab } from './progression/packShop/PackShopLab';
import { BackgroundTuner } from './BackgroundTuner';
import { CardTextTuner } from './CardTextTuner';
import { PlateDissolveTuner } from './PlateDissolveTuner';
import { HandSummonTuner } from './HandSummonTuner';
import { RosslerHealTuner } from './RosslerHealTuner'; // Rossler's Handsome restoration (2026-12-03)
import { DuosPassTuner } from './versus/DuosPassTuner';
import { PlateCoalesceTuner } from './PlateCoalesceTuner';
import { EndTurnTuner } from './EndTurnTuner';
import { HeroPowerTuner } from './HeroPowerTuner';
import { AncientsTuner } from './ancients/AncientsTuner';
import { AncientTendrilTester } from './AncientTendrilTester';
import { GlassEdgeTuner } from './GlassEdgeTuner';
import { QuestFxLab } from './QuestFxLab';
import { RebirthTuner } from './RebirthTuner';
import { DiceRollTuner } from './DiceRollTuner';
import { TavernUpTuner } from './TavernUpTuner';
import { HeroPanelTuner } from './HeroPanelTuner';
import { VersusBotsTuner } from './versus/VersusBotsTuner';
import { pixiFx } from './pixiFx';
import { perfMonitor } from './perfMonitor';
import { popInEnabled, setPopInSticky, startPopIn } from './popInFlag';
import { FxWorkbench } from './fx/ui/Workbench';
import { BeatLab } from './beatLab/BeatLab';
import { ALL_TUNER_SPECS, resetAllTuners } from './tunerAll';
import { isUiEditMode, setUiEditMode } from './uiEditor/config';

/**
 * DEV-only Dev Tuning Menu — the single 🛠️ button that indexes every tuner panel.
 *
 * The list is GROUPED by what you are tuning, filterable by typing, and driven from the keyboard. It used to
 * be 53 entries in one flat, historically-ordered column wrapped into four 174px columns (~736px wide), where
 * the two Execute panels sat 22 rows apart under the same emoji. Grouping + search is the whole point of this
 * component; the panels themselves are untouched (still draggable, still localStorage-backed).
 *
 * `key` values are LOAD-BEARING and must never change: `useDraggablePanel(key)` persists each panel's dragged
 * position under it, so renaming a key silently resets where that panel opens. Labels are free to change.
 *
 * Mounted only in dev (see Game.tsx), so the whole menu — and every tuner — is stripped from production.
 */

type Tuner = {
  key: string;
  /** Display label. Free to change; the `key` is the stable identity. */
  label: string;
  /**
   * Emoji scanning cue, unique across the tuner list. The only repeats are deliberate: each Test action in
   * "Actions" wears the same glyph as the FX it fires (✨ Spell Power, ⚡ Critical Strike, 🌬️ Flurry Swing),
   * which is a pairing rather than a collision.
   */
  icon: string;
  C: () => JSX.Element | null;
  /**
   * One line answering "what does this tune?", shown on hover and folded into search.
   * Most labels here are insider shorthand — "Weld", "Step Proc", "Trail" name the internal effect, not the
   * thing you see on the board — so the label alone can't tell you whether it's the panel you want.
   */
  hint: string;
  /** Extra search terms — old names and synonyms, so muscle memory still finds a renamed panel. */
  alt?: string;
};

type Group = { id: string; title: string; items: Tuner[] };

const GROUPS: Group[] = [
  {
    id: 'stage',
    title: 'Stage & Layout',
    items: [
      { key: 'layout', icon: '📐', label: 'Scale & Layout', C: LayoutTuner, hint: 'Global board scale and per-region card positions' },
      { key: 'background', icon: '🏞️', label: 'Background Tuner', C: BackgroundTuner, hint: 'One board background at a time: zoom and position a painted image (or size a tile), darkness, blur, tint and the board shadow, saved to the repo', alt: 'board backdrop background zoom position pan tile darkness tint blur shadow castle painted image save' },
      { key: 'frame', icon: '🖼️', label: 'Card Frames', C: FrameTuner, hint: 'The gold oval on minions and purple square on spells' },
      { key: 'cardplate', icon: '🂠', label: 'Card Plate', C: CardPlateTuner, hint: "The hand card's backplate geometry" },
      { key: 'plateeditor', icon: '🪟', label: 'Card Plate Editor', C: CardPlateEditorTuner, hint: 'One card plate cosmetic at a time: its frame and interior size and position, saved to the repo', alt: 'card plate cosmetic frame interior size position editor save' },
      { key: 'packlab', icon: '🎴', label: 'Pack Lab', C: PackLabTuner, hint: 'Open sample card packs and tune the tear, sleeve and flip feel', alt: 'pack opening tear peel sleeve flip cards chest feel tuner' },
      { key: 'packshop', icon: '🛒', label: 'Pack Shop', C: PackShopLab, hint: 'Browse the pack shelf, buy by dragging to the hand, play a pack to open it', alt: 'pack shop shelf counter hand buy aether' },
      { key: 'cardtext', icon: '🔤', label: 'Card Text', C: CardTextTuner, hint: 'Where the rules-text box sits on a card' },
      { key: 'cardpills', icon: '🏷️', label: 'Card Pills', C: CardPillsTuner, hint: 'Cost coin, tier badge, attack and health badges' },
      { key: 'medallion', icon: '🎖️', label: 'Medallions', C: MedallionTuner, hint: 'Card mechanic medallion — size, placement, and the art inset', alt: 'medallion mechanic icon size position' },
      { key: 'gildedbadge', icon: '👑', label: 'Gilded Badge', C: GildedBadgeTuner, hint: 'The golden/tripled corner badge — size and placement', alt: 'gilded crown gold triple corner badge marker' },
      { key: 'epicmedallion', icon: '✴️', label: 'Epic Medallion', C: EpicMedallionTuner, hint: 'The separate badge on epic units (trigger/cast multipliers — Drakko, Sylus, Chronos, Yazzus) — size and placement', alt: 'epic medallion multiplier repeat drakko sylus chronos yazzus badge' },
      { key: 'spellmedallion', icon: '💠', label: 'Spell Medallions', C: SpellMedallionTuner, hint: 'The crystal medallion on Shop Spell, Ruby and Gift cards — size, placement, drop shadow and glow colour, each medallion on its own', alt: 'spell ruby gift medallion crystal type pill glow shadow' },
      { key: 'milestoneframe', icon: '🏅', label: 'Milestone Badges', C: MilestoneFrameTuner, hint: 'The per-tier frame discs an Attack/Health badge sits in past 50/100/500/1000/5000 — frame size/position, the state tint, and the number size/colour', alt: 'stat badge milestone frame tier disc sword heart tint number' },
      { key: 'cardart', icon: '🖌️', label: 'Card Art', C: CardArtTuner, hint: "One card's illustration: framing inside the window, plus hue/saturation/contrast" },
      { key: 'heropanel', icon: '🧍', label: 'Hero Panel', C: HeroPanelTuner, hint: 'The bottom-left hero tray' },
      { key: 'lobbypanel', icon: '🪑', label: 'Lobby Rail', C: LobbyPanelTuner, hint: 'The 8-seat table down the right edge' },
      { key: 'opponentsbackplate', icon: '🖼️', label: 'Opponents Backplate', C: OpponentsBackplateTuner, hint: 'The gilded frame art behind the lobby rail', alt: 'lobby rail backdrop backplate frame' },
      { key: 'hudpills', icon: '❤️', label: 'HUD pills', C: HealthPillTuner, hint: 'Classic vs Gem plate for every Health pill, name pill, Tier / Freeze label, the turn timer and the Skip / Summary / End Combat buttons', alt: 'health hp pill armor shield shop tier name freeze timer clock skip summary end combat hero select look style gem' },
      { key: 'lobbyrailtuner2', icon: '🏅', label: 'Lobby Rail Tuner 2', C: LobbyRailTuner2, hint: 'The Medallions rail (C): position, scale, header, medallions, Health / Armor plate, fallen seats, backing, opponent pulse and hover card. Every control live', alt: 'lobby rail medallions position size spacing header pulse hover card tuner 2' },
      { key: 'lobbyraillook', icon: '🎨', label: 'Lobby Rail Look', C: LobbyRailLookTuner, hint: 'Colours, portraits, spacing, corners and the next-foe marker inside the rail', alt: 'lobby rail contents colours portraits next foe' },
      { key: 'scoutcard', icon: '🔎', label: 'Scout Card', C: ScoutCardTuner, hint: 'The hover/pinned opponent scouting report — box, text, portraits, rune sockets, colours', alt: 'opponent scout hover card intel report' },
      { key: 'secondpower', icon: '👥', label: 'Second Power', C: SecondPowerTuner, hint: "Void's second hero-power button — offset + scale", alt: 'void twin power position' },
      { key: 'chatbubbles', icon: '💭', label: 'Chat Bubbles', C: ChatBubbleTuner, hint: 'The springs on the chat bubbles beside faces: the pop in, the words landing, being pushed down, leaving, and the hopping typing dots. Turn on Chat sandbox + fake chatter to watch them', alt: 'chat bubble speech spring bounce pop typing dots hop squash stretch wobble' },
      { key: 'boardedge', icon: '🌫️', label: 'Board Edge', C: BoardEdgeTuner, hint: 'The colour the board fades into on an ultrawide (wider than 16:9) window', alt: 'ultrawide margin side blend' },
      { key: 'modepick', icon: '🎛️', label: 'Play Mode Screen', C: ModePickTuner, hint: 'The MODE picker — pan and zoom the art inside each mode tile', alt: 'play screen mode picker' },
      { key: 'buffdrawer', icon: '🧪', label: 'Buffs Panel', C: BuffDrawerTuner, hint: 'The run-buffs pop-out' },
      { key: 'replayrail', icon: '🎞️', label: 'Replay Rail', C: ReplayRailTuner, hint: 'The replay round rail + metrics dock' },
      { key: 'heroceremony', icon: '🎭', label: 'Hero Ceremony', C: HeroCeremonyTuner, hint: 'The hero-select ceremony timeline — every delay and duration from click to Start Game', alt: 'hero select ceremony timing' },
      { key: 'goodluckintro', icon: '🍀', label: 'Good Luck intro', C: GoodLuckIntroTuner, hint: 'The game-start intro after Start Game: the dim, the Good Luck words, the sparks and the shine, and how long each lasts. Has a ▶ replay button', alt: 'good luck intro game start dim text sparks shine clock' },
      { key: 'lobbyreveal', icon: '🎬', label: 'Lobby reveal', C: LobbyRevealTuner, hint: 'The game-start line-up after Start Game: every hero of the game shown, then flown to its rail slot. Reveal stagger, hold, fly duration, arc height and stagger, the landing, sounds. Has a ▶ Replay reveal button', alt: 'lobby reveal heroes line up fly rail build game start portraits arc stagger versus' },
      { key: 'book', icon: '📖', label: 'Compendium Palette', C: BookTuner, hint: 'Colours and scale of the card browser' },
      { key: 'runeforgelook', icon: '🔨', label: 'Runeforge Look', C: RuneforgeLookTuner, hint: 'The title plaque, Gold pill, rune tablets, footer buttons and minimize toggle — placement, size, and every colour, including the Epic variant', alt: 'rune forge tablet card kicker cost coin medallion epic' },
      { key: 'screenwipe', icon: '🌀', label: 'Screen wipe', C: ScreenWipeTuner, hint: 'The combat and shop transition: bloom and reveal durations, easing and tail speed, the wide-screen ellipse stretch, and the glowing edge (ring and leading halo). Has a ▶ Play button', alt: 'screen wipe curtain transition bloom combat shop ultrawide ellipse ring halo easing' },
      { key: 'runeforgeentrance', icon: '🔥', label: 'Runeforge entrance', C: RuneforgeEntranceTuner, hint: 'The forge opening: the rune tablets dropping in with dust, the shade and embers, the glow sweep, the Epic variant and the sound cues. Has ▶ Play (Basic) and ▶ Play (Epic) buttons', alt: 'rune forge entrance opening drop dust land squash embers glow sweep epic flare sound cue sim' },
      { key: 'discoverentrance', icon: '💫', label: 'Discover entrance', C: DiscoverEntranceTuner, hint: 'The Discover (and Choose One) opening: the option cards floating in with a soft stagger, the golden dust and glints, the shimmer and the sound cues, plus the Look: the gold title banner size and the spotlight backdrop (tint, vignette, spotlight radius and strength). Has a ▶ Play button', alt: 'discover entrance opening fly float in cards stagger dust glint sparkle shimmer whoosh sound cue choose one sim look banner title spotlight vignette backdrop tint' },
      { key: 'cratefx', icon: '🎁', label: 'Chest opening', C: CrateFxTuner, hint: 'The crate opening in the Collection: anticipation, charge, burst, reveal and settle per rarity, particle counts, shake, flash, rays, colours and the sound cues. Has ▶ Play buttons per rarity (practice crates, never the server), Replay, Slow server, Failure, Open all and 1x / 0.5x / 0.25x speed. Also the Unlock everything (dev) switch: own every Collection item on this client only, off = your real account', alt: 'crate open chest loot reward reveal collection rarity common rare epic legendary burst charge rays sound unlock everything all owned store skins titles dev override' },
      { key: 'finishstudio', icon: '🌈', label: 'Finish Studio', C: FinishStudio, hint: 'Make finishes (holo foil, glitter, glare, gloss, emboss, sparkles) and put one on any minion skin. Full screen, with a tilting preview card; Save writes them to the repo', alt: 'holographic holo foil sheen gloss emboss sparkle skin cosmetic finish texture studio pokemon' },
      { key: 'runesheen', icon: '💠', label: 'Rune Nodes', C: RuneSheenTuner, hint: 'The owned-rune node row — size/position + per-node nudges — and the glossy sheen over them', alt: 'rune sheen quest node badge row' },
      { key: 'titlelogo', icon: '🏔️', label: 'Title Logo', C: TitleLogoTuner, hint: 'The main-menu peak mark + ASCENT wordmark — size, spacing, and position', alt: 'main menu title wordmark' },
      { key: 'gateenter', icon: '🚪', label: 'Gate: ENTER word', C: GateEnterTuner, hint: 'The word under the crystal of the ranked gate: its place on the door, size, added glow (amount, blur, colour) and the colour and tint of the word itself. "Show gate" shuts the gate so you can see it', alt: 'ranked gate door crystal enter label text' },
      { key: 'titleveil', icon: '🌒', label: 'Title Veil', C: TitleVeilTuner, hint: 'The dark navy gradient behind the main menu — colour, intensity and the bowed clear zone over the floating city', alt: 'main menu background darken vignette overlay' },
      { key: 'portraitframes', icon: '⭕', label: 'Portrait frames', C: PortraitFrameTuner, hint: 'The ring every hero portrait wears: hero select, your shop and combat portrait, the opponent in combat and Now Facing, the lobby rail, the end screen, Career, the Hall, Rankings, Recent Games and match details. Pick Your frame and a frame for opponents (or Same for everyone), then fit it: frame scale, portrait scale and x/y offset, globally or per frame. Live preview at three sizes and Copy JSON', alt: 'portrait frame ring hero avatar border bronze silver gold platinum diamond ascendant rank ranked reward cosmetic' },
      { key: 'tooltips', icon: '💬', label: 'Tooltips', C: TooltipTuner, hint: 'The one shared tooltip look: title, body, pill and one-line text sizes, line height, max width and padding, live on every tooltip in the game. Pinned samples and Copy values', alt: 'tooltip tip hover text size font readable bubble popover' },
      { key: 'titleaccount', icon: '👤', label: 'Title Account', C: TitleAccountTuner, hint: 'The main-menu account corner — the portrait ring, the name plate on its bottom edge and the rank badge beneath: size + position of each', alt: 'main menu avatar portrait name plate rank badge account corner' },
      { key: 'loadscreen', icon: '⏳', label: 'Load Screen', C: LoadScreenTuner, hint: 'The boot splash — resize the AscentIcon and size/position the loading bar. "Toggle load screen" re-shows it live', alt: 'boot loading splash screen' },
      { key: 'dmgformation', icon: '🧮', label: 'Damage Formation', C: DamageFormationTuner, hint: 'How hero damage builds on screen before EVERY hero attack (Classic and every cosmetic): minion tier badges pulse left to right, their numbers flow up and merge, the hero tier joins, the full damage slams in, then it reduces to the cap under a Damage capped stamp. Pick a board (minions, tiers, hero tier, cap) and which attack follows. Has ▶ Play both directions, 1 / 4 / full board, capped and uncapped and No minions (the buttons sit at the top)', alt: 'damage formation hero attack numbers tier pulse merge join cap capped stamp combine tally' },
      { key: 'heroblast', icon: '💥', label: 'Hero Attack: Blast', C: HeroBlastTuner, hint: 'The Blast hero attack (the Arcane Barrage cosmetic): the charge, the bolts, the impact, the camera push and shake, colours and sound gains. Attack style row forces Classic or Blast in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack blast barrage bolts combine numbers damage cosmetic shake zoom' },
      { key: 'heroquake', icon: '🌋', label: 'Hero Attack: Quake', C: HeroQuakeTuner, hint: 'The Quake hero attack (the Tectonic Slam cosmetic): the hero slamming the ground, the cracks racing to the target, the eruption, the rumble, colours and sound gains, per damage tier. Attack style row forces Classic, Blast or Quake in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack quake earthquake slam cracks magma eruption rumble cosmetic tectonic' },
      { key: 'heroarcana', icon: '🔮', label: 'Hero Attack: Arcana', C: HeroArcanaTuner, hint: 'The Arcana hero attack (the Arcana cosmetic): the charge, the magic ribbons lobbed from the hero (one, two, a barrage of five), the Tier 4 vortex and explosion, ribbon width, length, glow and twist, arc height, launch stagger, the swirl, colours and sound gains, per damage tier. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack arcana magic ribbons arc lob barrage vortex swirl explosion sigil cosmetic' },
      { key: 'heroblades', icon: '🗡️', label: 'Hero Attack: Phantom Blades', C: HeroBladesTuner, hint: 'The Phantom Blades hero attack (the Phantom Blades cosmetic): spectral swords summoned round the hero, the swing to aim and the lock, the straight thrusts (one, a crossed pair, a fan of five), the stuck blades shattering, the Tier 4 greatsword and its judgement, blade size, glow, afterimages, colours and sound gains, per damage tier. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack phantom blades swords sword greatsword stab shatter thrust aim cosmetic' },
      { key: 'heroenraged', icon: '💢', label: 'Hero Attack: Enraged', C: HeroEnragedTuner, hint: 'The Enraged Strike hero attack (the Legendary version of Classic): the numbers combining, the rage aura and the windup, the lunge with its afterimages and wake, the strikes (one, a double, a flurry of three), the Tier 4 meteor and crater, the claw rips, rings, sparks and embers, the shake and zoom caps, colours and sound gains, per damage tier. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack enraged strike rage lunge classic legendary meteor afterimage claw fire aura cosmetic' },
      { key: 'heropoison', icon: '🧪', label: 'Hero Attack: Poison', C: HeroPoisonTuner, hint: 'The Poison Darts hero attack (the Venom Volley cosmetic): the ready, the darts flicked on a slight arc (one, two in quick succession, a fan of five), the thunk and stick, the venom splash, droplets, puffs and the sickly tint on the struck hero, the Tier 4 swell, implosion and toxic burst (shockwave, clouds, acid droplets, haze), dart count, stagger, speed, size and arc per tier, colours and sound gains. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack poison darts dart venom toxic acid implode implosion burst cloud splash cosmetic' },
      { key: 'herofrost', icon: '❄️', label: 'Hero Attack: Frost', C: HeroFrostTuner, hint: 'The Frost hero attack (the Frost Nova cosmetic): the icicles crystallising round the hero, the draw back and the launch, the ice-dust trails, the shatters and the frost creeping over the struck portrait (one icicle, two, a volley of five), the Tier 4 frost nova rolling across the screen (width, speed, snow, the frozen ground), the encasement and its shatter, colours and sound gains, per damage tier. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack frost ice freeze icicle nova blizzard snow shatter encase glacier cosmetic' },
      { key: 'heroholy', icon: '✨', label: 'Hero Attack: Holy', C: HeroHolyTuner, hint: 'The Holy hero attack (the Consecration cosmetic): the invoke (halo, sunburst, the prayer beam), the sigil on the target, the pillar smites (one, a double), the Tier 3 spear rain and its seeds, the Tier 4 holy sword (size, hang, fall, slam, dust, debris, shockwave) and the consecration (radius, spread speed, runes, cracks, the flames under the target, linger and fade), colours and sound gains, per damage tier. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack holy consecration sword judgement pillar light smite sigil spear rain paladin divine cosmetic' },
      { key: 'herofire', icon: '🔥', label: 'Hero Attack: Fire', C: HeroFireTuner, hint: 'The Fire hero attack (the Inferno cosmetic): the kindling round the hero, the fireballs (size, flame density, glow, the comet tail and its smoke), the bursts and the blaze on the struck portrait (one fireball, two, a volley of five), the Tier 4 summon, meteor (size, fall), detonation, fire nova, engulf and burn out, the live fire itself (turbulence, buoyancy, smoke, embers), colours and sound gains, per damage tier. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack fire inferno fireball flame meteor nova blaze burn ember smoke mage pyro cosmetic' },
      { key: 'heroundead', icon: '💀', label: 'Hero Attack: Undead', C: HeroUndeadTuner, hint: 'The Undead hero attack (the Grave Call cosmetic): the raise (the grave circle, the smoke ring, wisps spiralling in), the skulls (the shriek, size, arc, wobble, afterimages, shed wisps, the bite echo, bone shards), the wisps (life, wander, size, the swarm bend), the Tier 3 hands (size, ring, rise, drag) and wisp swarm, the Tier 4 grave rift (length, tear, cracks) and maw (size, rise, lift, shriek, lunge, chomp, growth) and the mist wave (reach, puffs), colours and sound gains, per damage tier. Attack style row forces any style in real fights (dev only). The Play buttons (both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40)) sit at the top', alt: 'hero attack undead grave call skull skeleton hands ghost wisp necromancer rift maw chomp shriek mist spectral cosmetic' },
      { key: 'herobeast', icon: '🐺', label: 'Hero Attack: Beast', C: HeroBeastTuner, hint: 'The beast chomp rush hero attack (the Stampede cosmetic): the growl, the spirit beasts leaping in (one wolf, a staggered pair, a pack of five with dust), their manes, embers and jaws, the front jaws that chomp shut on the target (snap, size, clamp hold, bite marks), the Tier 4 colossus (rise, slam, size, the roar rings), colours and sound gains, per damage tier. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack beast stampede chomp bite jaws fangs wolf pack rush roar colossus primal feral cosmetic' },
      { key: 'herobanana', icon: '🍌', label: 'Hero Attack: Banana Cannon', C: HeroBananaTuner, hint: 'The Banana Cannon hero attack (the Oona\'s Banana Cannon cosmetic), built on King Oona\'s painted card FX: the flourish, the painted bananas spinning out (one, a double, the barrage of eight), the painted juice splats and juice bursts, the Tier 4 giant golden banana (hang, crown glint, target ring, landing as a stake), the jam (slam count, spacing, reel-back, finisher wind-up and push-in, how far it sinks, blood, juice drips) and the finale (ring of splats, shockwave, rays, banana shower), colours and sound gains, per damage tier. Play buttons at the top. Attack style row forces any style in real fights (dev only)', alt: 'hero attack banana cannon king oona painted splat juice spin barrage golden giant jam slam blood drip shower monkey ape jungle cosmetic' },
      { key: 'herobleed', icon: '🩸', label: 'Hero Attack: Bleed', C: HeroBleedTuner, hint: 'The Bleed hero attack (the Hemorrhage cosmetic): the draw, the flying crimson crescents and their afterimages, the cuts (seam, spray, the wound opening), the drips and the crimson pulse on the struck hero (one diagonal gash, a cross, a flurry ending in a claw rake), the Tier 4 heartbeat, wind-up, eight accelerating zips across the screen, held tension and bloody explosion (zip count, acceleration, explosion size), colours and sound gains, per damage tier. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (buttons at the top)', alt: 'hero attack bleed gash slash cut claw rake blood hemorrhage wound crescent nova cosmetic' },
      { key: 'herocards', icon: '🃏', label: 'Hero Attack: Card Shark', C: HeroCardsTuner, hint: 'The Card Shark hero attack (an Epic, three looks): Tier 1 flicks one Ace spinning into the struck hero, where it sticks edge first; Tier 2 throws three Aces thunk thunk thunk; Tier 3 deals a royal flush into a fanned hand, flips it, turns it gold and fires all five together into a burst of card confetti. Card size, spin, stick, the deal / flip / gold timing, the hand, confetti, colours and sound gains, per look. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack cards card shark playing card deal flick royal flush poker ace gold confetti epic cosmetic' },
      { key: 'herochess', icon: '♟️', label: 'Hero Attack: Checkmate (chess, Epic)', C: HeroChessTuner, hint: 'The Chess hero attack (the Checkmate cosmetic, an Epic). Play it in either direction at each tier.' },
      { key: 'herostorm', icon: '⚡', label: 'Hero Attack: Storm Call', C: HeroStormTuner, hint: 'The Storm Call hero attack (an Epic, three looks): Tier 1 arcs one crackling bolt into the struck hero with a zap; Tier 2 throws a forked bolt that strikes twice and leaves the portrait jittering with static; Tier 3 calls a storm cloud over the target that rumbles and drops one thick strike (screen flash, a ring of sparks, lingering static). Bolt width, glow, jag and crackle rate, the fork, the static, the cloud, colours and sound gains, per look. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack storm lightning bolt thunder electric static zap spark cloud fork epic cosmetic' },
      { key: 'herofireworks', icon: '🎆', label: 'Hero Attack: Grand Finale (fireworks, Epic)', C: HeroFireworksTuner, hint: 'The Fireworks hero attack (the Grand Finale cosmetic, an Epic). Play it in either direction at each tier.' },
      { key: 'herocoin', icon: '🪙', label: 'Hero Attack: Coin (Rare)', C: HeroCoinTuner, hint: 'The Coin Flick hero attack (the Pocket Change cosmetic, a Rare with two tiers): the ready, the coin (size, flip speed, afterimages, glint), the ping sparkle, the Tier 1 carom and the Tier 2 ricochet volley and coin shower, colours and sound gains, per tier (Tier 1 = shared tiers 1-2, Tier 2 = shared tiers 3-4 and knockouts). Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack coin flick gold ping ding ricochet shower rare cosmetic' },
      { key: 'heroboomerang', icon: '🪃', label: 'Hero Attack: Boomerang (Rare)', C: HeroBoomerangTuner, hint: 'The Boomerang hero attack (the Come Back Around cosmetic, a Rare with two tiers): the wind back, the flight out and home (curve, speed, spin, whirl blur, teal trail), the thwack (star, chips), the catch pop, one boomerang (Tier 1) or two on crossing paths (Tier 2), colours and sound gains. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack boomerang wood thwack catch curve trail rare cosmetic' },
      { key: 'herobubble', icon: '🫧', label: 'Hero Attack: Bubble (Rare)', C: HeroBubbleTuner, hint: 'The Bubble Pop hero attack (the Bubble Trouble cosmetic, a Rare with two tiers): the blow, the drift (float, wobble), the engulf and strain, the pop (droplets, tiny bubbles, the Tier 2 splash ring), the Tier 2 stream of little bubbles, colours and sound gains. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack bubble soap pop iridescent splash droplets rare cosmetic' },
      { key: 'herobackstab', icon: '🗡️', label: 'Hero Attack: Backstab (Rare)', C: HeroBackstabTuner, hint: 'The Backstab hero attack (the Shadow Step cosmetic, a Rare with two tiers): the striker PORTRAIT vanishes into smoke, steps out behind the target and stabs back toward home (Tier 1), or lunges, then stabs from the side, then from behind (Tier 2); vanish, step out, draw back, stab and hold timings, the step-out distance, the smoke and the slash, colours and sound gains. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack backstab stealth shadow smoke dagger stab lunge rogue rare cosmetic' },
      { key: 'herobasketball', icon: '🏀', label: 'Hero Attack: Basketball', C: HeroBasketballTuner, hint: 'The Basketball hero attack (the Nothing But Net cosmetic, four tiers): the striker PORTRAIT plays ball. Tier 1 a dribble and a jump shot that swishes through a net on the target; Tier 2 a slide to mid court and a fadeaway; Tier 3 a scoot up court, a pass from the right, a pump fake, a dribble back and a pull-up three; Tier 4 two threes (from the slot, then off a pass up court), then a chest pass off the backboard, a crouch, an epic launch to catch the rebound in the air at half court in slow mo, and one flying slam into an explosion (the backboard shatters). Per-tier dials, the moves, the hoop, and a clip / gain / pitch row per sound (whistle, dribble, sneakers, swish, rim, slam, crowd ooh). Has Play buttons', alt: 'hero attack basketball three pointer alley oop slam swish fadeaway cosmetic' },
      { key: 'herobaseball', icon: '⚾', label: 'Hero Attack: Baseball', C: HeroBaseballTuner, hint: 'The Baseball hero attack (the Charge the Mound cosmetic, four tiers): the TARGET pitches and the striker bats; both portraits move. Tier 1 a line drive straight back up the middle; Tier 2 a hot shot (rolled: a screaming liner, a one-hop grounder, or a foul tip that boomerangs into its back); Tier 3 a slow-mo moonshot with a bat flip, off the top of the screen and down onto the pitcher (HOME RUN); Tier 4 the batter is beaned, slams the bat down, charges the mound and wins a fast dust-cloud brawl (POW, BAM, SMACK) ending in a haymaker (YER OUT!). Per-tier dials, the plays, the slow mo, a Variation row and a clip / gain / pitch row per sound. Has Play buttons', alt: 'hero attack baseball pitcher batter home run moonshot beanball brawl charge the mound cosmetic' },
      { key: 'herocombo', icon: '🕹️', label: 'Hero Attack: Flawless (fighting game)', C: HeroComboTuner, hint: 'The Fighting Game hero attack (the Flawless cosmetic, a Legendary). Play it in either direction at each tier.' },
      { key: 'herowrestle', icon: '🤼', label: 'Hero Attack: Top Rope (wrestling)', C: HeroWrestleTuner, hint: 'The Wrestling hero attack (the Top Rope cosmetic, a Legendary). Play it in either direction at each tier.' },
      { key: 'herosoccer', icon: '⚽', label: 'Hero Attack: Soccer', C: HeroSoccerTuner, hint: 'The Soccer hero attack (the Golazo cosmetic, four tiers): the striker PORTRAIT plays football into a goal on the target, and the net bulges on every goal. Tier 1 keepy-uppies and a volley; Tier 2 a jog to the corner flag and a corner (rolled: the Olimpico straight in, a cross and a header, or a short corner one-two); Tier 3 a breakaway past defenders (rolled: stepovers, a nutmeg or a rainbow flick) and a slow-mo finish; Tier 4 a flick sky high, a sprint, a backward flip and a slow-mo bicycle kick, a thunderbolt into an exploding net, and a knee slide. Per-tier dials, the moves, the goal, the slow mo, and a clip / gain / pitch row per sound (whistle, kick, touch, net, post, crowd ooh and roar, commentator). Variation row forces the roll. Has Play buttons', alt: 'hero attack soccer football goal corner kick header breakaway nutmeg bicycle kick golazo cosmetic' },
      { key: 'heropong', icon: '🏓', label: 'Hero Attack: Ping Pong (Legendary)', C: HeroPongTuner, hint: 'The Ping Pong (Legendary) hero attack. Play it in either direction at each tier.' },
      { key: 'herovoid', icon: '🕳️', label: 'Hero Attack: Void', C: HeroVoidTuner, hint: 'The Void hero attack (the Void cosmetic, Legendary): the charge, the dark orbs lobbed from the hero (one, two, five), the Tier 4 black hole that drags both portraits in, the collapse and the blast, the camera, the colours and every sound cue. Play it in either direction at each tier.' },
      { key: 'herohorizon', icon: '🕳️', label: 'Hero Attack: Event Horizon (Legendary)', C: HeroHorizonTuner, hint: 'The Event Horizon (Legendary) hero attack. Play it in either direction at each tier.' },
      { key: 'herolode', icon: '🧲', label: 'Hero Attack: Lodestone (Epic)', C: HeroLodeTuner, hint: 'The Lodestone (Epic) hero attack. Play it in either direction at each tier.' },
      { key: 'heroprism', icon: '🔺', label: 'Hero Attack: Prismatic (Epic)', C: HeroPrismTuner, hint: 'The Prismatic (Epic) hero attack. Play it in either direction at each tier.' },
      { key: 'herosonic', icon: '🔊', label: 'Hero Attack: Sound Barrier (Rare)', C: HeroSonicTuner, hint: 'The Sound Barrier (Rare) hero attack. Play it in either direction at each tier.' },
      { key: 'heroink', icon: '🖌️', label: 'Hero Attack: Inkstroke (Rare)', C: HeroInkTuner, hint: 'The Inkstroke (Rare) hero attack. Play it in either direction at each tier.' },
      { key: 'herostitch', icon: '🧵', label: 'Hero Attack: Soul Stitch (Ancient)', C: HeroStitchTuner, hint: 'The Soul Stitch hero attack (the Ancient of Bonds attack, an Ancient with four tiers): crystal needles on violet soul thread stitch the target to the striker. Tier 1 a needle pierces, the thread hangs taut, a tug and a snap; Tier 2 three needles cross-stitch an X and the threads snap through; Tier 3 five pins at the points of a star, the target stretched toward the hero until they rip out; Tier 4 the two heroes laced together, the target dragged halfway across the board into a gold heart-knot that ties shut, a strike and the knot bursts. Needle, thread, pull, pins, heart-knot, colours and sound per cue. Attack style row forces any style in real fights (dev only). Has ▶ Play both directions at Tier 1 (3) / Tier 2 (8) / Tier 3 (12) / Tier 4 (40) (the buttons sit at the top)', alt: 'hero attack soul stitch needle thread sew pin pinned stretch knot heart bound bonds ancient soulbind violet crystal' },
      { key: 'heroreaping', icon: '💀', label: 'Hero Attack: The Reaping (Ancient of Death)', C: HeroReapingTuner, hint: 'The Reaping hero attack (the Ancient of Death, an Ancient). Play it in either direction at each tier.' },
      { key: 'herobullettime', icon: '⏳', label: 'Hero Attack: Timebreak (Ancient)', C: HeroBulletTimeTuner, hint: 'The Timebreak hero attack (the Ancient of Time, Ancient): CUTTING THROUGH TIME. Gold clock-hand blades tear cuts through the air and crawl in dramatic slow motion round the target (afterimages, a clock dial sweeping, a ripple), then time snaps back to full speed and they land. Tier 1 one blade; Tier 2 three round the target; Tier 3 a spiral volley and a finger snap; Tier 4 dozens of blades in a dome and a 3-2-1, collapsing in one massive gold and violet impact. Everything centres on the target; full colour. Per-tier dials, the dome, the slow motion (crawl, FX speed, tears, afterimages), colours and a clip / gain / pitch row per sound. Has Play buttons for all four tiers and the Knockout at the top', alt: 'hero attack bullet time slow motion cutting through time clock blades dome countdown ancient knockout cosmetic' },
      { key: 'herostars', icon: '✨', label: 'Hero Attack: Written in the Stars (Ancient)', C: HeroStarsTuner, hint: 'The Written in the Stars hero attack (the Written in the Stars cosmetic, an Ancient). Play it in either direction at each tier.' },
      { key: 'heroglass', icon: '🪟', label: 'Hero Attack: Fourth Wall (Epic)', C: HeroGlassTuner, hint: 'The Glass hero attack (the Fourth Wall cosmetic, an Epic; its Knockout buttons are tuner-only). Play it in either direction at each tier.' },
      { key: 'herofold', icon: '📄', label: 'Hero Attack: Fold (Ancient)', C: HeroFoldTuner, hint: 'The Fold (Ancient) hero attack. Play it in either direction at each tier.' },
      { key: 'herowarhost', icon: '⚔️', label: 'Hero Attack: Warhost (Ancient of War)', C: HeroWarhostTuner, hint: 'The Warhost hero attack (the Ancient of War, an Ancient with a Knockout variant). Play it in either direction at each tier.' },
      { key: 'heroduel', icon: '⚔️', label: 'Hero Duel', C: HeroDuelTuner, hint: 'The post-combat sequence after the damage formation: foe portrait, attack pill, and the winning hero lunge. Has Test buttons', alt: 'combat end hero attack strike pill' },
      { key: 'rankscreen', icon: '🎖️', label: 'Rank Screen', C: RankScreenPreview, hint: 'The post-game medal rank screen — plays every fixture state on the MMR ladder (gain, loss, division up, medal up, division down, medal down, Bronze floor, into Ascendant IV, Ascendant IV uncapped, pending, retryable, rejected, unrated) plus the pending → confirmed arrival, the rank-up and down-rank FX hits and the Continue cross-fade', alt: 'medal mmr rank end screen placement promotion division points bar' },
    ],
  },
  {
    id: 'buttons',
    title: 'Buttons',
    items: [
      { key: 'refreshbtn', icon: '🔄', label: 'Refresh', C: RefreshTuner, hint: 'The refresh crystal', alt: 'reroll' },
      { key: 'shopdeal', icon: '🂠', label: 'Shop Deal', C: ShopDealTuner, hint: 'Refresh deal animation' },
      { key: 'freezebtn', icon: '❄️', label: 'Freeze', C: FreezeTuner, hint: "The freeze button's placement" },
      { key: 'herofx', icon: '🃏', label: 'Hero Card FX', C: HeroFxTuner, hint: "Ayse's Enchanted glow + Sable's Soulbind ring" },
      { key: 'endturnbtn', icon: '💎', label: 'End Turn', C: EndTurnTuner, hint: 'The standalone End Turn diamond', alt: 'face the omen' },
      { key: 'heropowerbtn', icon: '💠', label: 'Hero Power', C: HeroPowerTuner, hint: 'The hero power diamond' },
      { key: 'rebirth', icon: '🔥', label: 'Rebirth', C: RebirthTuner, hint: 'The Rebirth keyword: the thin ember rim + rising embers on a card, and the flame burst when it rebirths. ▶ plays the flame', alt: 'rebirth phoenix keyword ember flame' },
      { key: 'ancients', icon: '✦', label: 'Ancients', C: AncientsTuner, hint: 'The Ancients proof of concept (Scene Builder, Set 3): the meter costs, the ring, the awakening beat. ▶ plays the pick beat', alt: 'ancient meter awaken split hero power' },
      { key: 'ancienttendrils', icon: '〰️', label: 'Ancient Tendrils', C: AncientTendrilTester, hint: "Fire each Ancient's own tendril (ancient-tendril-<name>) on your board, from the hero power or from a minion", alt: 'ancient tendril genesis death fortune war time bonds buff trail test fire' },
      { key: 'glassedge', icon: '🔍', label: 'Glass Edge', C: GlassEdgeTuner, hint: 'Live sliders for the bent, colour-fringed glass edge on oval minions', alt: 'glass edge refraction dispersion splay depth bevel warp minion frame figma' },
      { key: 'diceroll', icon: '🎲', label: 'Dice', C: DiceRollTuner, hint: "The 3D die the Gambler's power and the Gamble spell roll — tumble time, hop, spins, settle", alt: 'gambler gamble roll die' },
      { key: 'tavernupbtn', icon: '🍺', label: 'Tavern Up', C: TavernUpTuner, hint: 'The tavern-upgrade stone button', alt: 'upgrade tier' },
      { key: 'combatctl', icon: '🎚️', label: 'Combat Controls', C: CombatCtlTuner, hint: 'Look of the Summary pill, End Combat pill and Skip button — shape, colours, outline, text size', alt: 'summary skip end combat pill replay hud' },
    ],
  },
  {
    id: 'feel',
    title: 'Card Feel',
    items: [
      { key: 'drag', icon: '🎴', label: 'Drag Feel', C: DragTuner, hint: 'Weight, tilt and lag while dragging a card' },
      { key: 'phonepop', icon: '📱', label: 'Phone hand pop', C: PhonePopTuner, hint: 'Phones: how tall a pressed hand card grows and where its foot sits (read on the next press)', alt: 'phone mobile hand pop press card height foot touch' },
      { key: 'flip', icon: '🔀', label: 'Reposition', C: FlipTuner, hint: 'The slide when cards make room or close a gap', alt: 'flip slide reorder' },
      { key: 'glow', icon: '🔆', label: 'Hover Glow', C: GlowTuner, hint: 'The bright rim when you hover or select a card' },
      { key: 'alignarc', icon: '🌗', label: 'Alignment Arc', C: AlignArcTuner, hint: 'The Celestial Dawn/Dusk crescent beneath each minion' },
    ],
  },
  {
    id: 'strikes',
    title: 'Strikes',
    items: [
      { key: 'lunge', icon: '🗡️', label: 'Lunge', C: LungeTuner, hint: "The attacker's lunge into its target" },
      { key: 'speedramp', icon: '⏩', label: 'Speed Ramp', C: CombatRampTuner, hint: 'The auto speed-up curve during combat — grace, ramp-up, ceiling, ease-down', alt: 'combat replay pacing auto ramp' },
      { key: 'critfx', icon: '⚡', label: 'Critical Strike', C: CritFxTuner, hint: 'The crimson-gold crit flourish', alt: 'crit fx' },
      { key: 'flurryswing', icon: '🌬️', label: 'Flurry Swing', C: FlurrySwingTuner, hint: "The wind-slash sparkle on a Flurry minion's extra swing", alt: 'windfury' },
      { key: 'cleavefx', icon: '🪓', label: 'Cleave Slash', C: CleaveFxTuner, hint: 'The hit-stop and red gash a Cleave attacker plays' },
      { key: 'executefx', icon: '🩸', label: 'Execute Strike', C: ExecuteFxTuner, hint: 'The one-shot crescent slash when Execute kills', alt: 'venomous poison' },
    ],
  },
  {
    id: 'buffs',
    title: 'Buffs & Auras',
    items: [
      { key: 'bufffx', icon: '⬆️', label: 'Buff', C: BuffFxTuner, hint: 'What plays on a minion when something buffs it', alt: 'stat gain' },
      { key: 'tribebufflooks', icon: '🐉', label: 'Tribe buff looks', C: TribeBuffLooks, hint: 'Switch what Dragons and Beasts play when they buff others: Uncoil or Soft Breath, Pack Run or Green Lights', alt: 'dragon beast uncoil soft breath pack run green lights armadiyo' },
      { key: 'spellpowerfx', icon: '✨', label: 'Spell Power', C: SpellPowerFxTuner, hint: 'The flourish when a spell resolves' },
      { key: 'castpreview', icon: '🔮', label: 'Cast Preview', C: CastPreviewTuner, hint: 'The spell card a rune or minion casts, floated above its caster — size, side, offset, fade, linger and opacity, separately for the shop and combat. Has a Preview test button', alt: 'spell cast preview pop card rune minion fatecarver warflame linger size opacity alpha' },
      { key: 'rubypowerfx', icon: '♦️', label: 'Ruby Power', C: RubyPowerFxTuner, hint: 'The Ruby-strength flourish', alt: 'gem' },
      { key: 'herobufffx', icon: '🎆', label: 'Hero Buff Flash', C: HeroBuffFxTuner, hint: 'The shard blast and ripple over the hero portrait' },
      { key: 'aurafx', icon: '🌊', label: 'Aura Wave', C: AuraFxTuner, hint: 'The run-wide tribe-aura wave across the board' },
      { key: 'infusefx', icon: '🍖', label: 'Fodder Infusion', C: InfuseFxTuner, hint: 'The tendrils that send Fodder to the shop', alt: 'consume' },
      { key: 'hitclatter', icon: '🪨', label: 'Hit Clatter', C: HitClatterTuner, hint: 'How a struck card tumbles, the aftershock of a large or massive hit, and how long a big kill rings out. Has test buttons for each size', alt: 'hit struck damage impact rattle tumble aftershock shake death wait' },
      { key: 'weldfx', icon: '🔩', label: 'Weld', C: WeldFxTuner, hint: 'An Attachment fusing onto its host minion', alt: 'magnetize attach' },
      { key: 'shopdeathfx', icon: '💀', label: 'Shop Death & Echo', C: ShopDeathFxTuner, hint: 'Deaths and Echo bursts in the shop — timings, position, and how long a borrowed minion lingers', alt: 'destroy funeral graverobber deathrattle' },
      { key: 'equipfx', icon: '⚒️', label: 'Equip FX & Clang', C: EquipFxTuner, hint: 'The equip burst on the source and the slot, and the metallic clang — their relative timing', alt: 'equipment bloodpot frank sfx' },
      { key: 'runelockin', icon: '🔒', label: 'Rune Lock-In', C: RuneLockInTuner, hint: 'Every beat of the rune lock-in ceremony — the slide, the others clearing, the gold clamp, the flash, the fade, and the clang. Carries ▶ replay buttons, so no Runeforge wave needed', alt: 'rune ceremony lock in clamp flash clang timing animation runeforge' },
      { key: 'equipslot', icon: '🧪', label: 'Equipment Slot', C: EquipSlotTuner, hint: 'The whole Equipment block — its seat, the frame around the button, the cost / name / uses readouts, and the hover selector rail', alt: 'bloodpot position placement layout frame cost pill name pill selector rail hover' },
    ],
  },
  {
    id: 'counters',
    title: 'Counters & Progress',
    items: [
      { key: 'stepprocfx', icon: '🧮', label: 'Step Proc', C: StepProcFxTuner, hint: 'The flourish when a step counter fills' },
      { key: 'questfx', icon: '📜', label: 'Quest FX', C: QuestFxLab, hint: 'Replay the Quest tally, the Quest complete effect and the evolve, in the Shop and in a staged fight (either side)', alt: 'quest minion keyword tally complete evolve replay test fire sparky town crier silverback' },
      { key: 'stepcounter', icon: '📈', label: 'Step Counter', C: StepCounterTuner, hint: 'The X/N numbers under a step-scaler card' },
      { key: 'titletext', icon: '🔤', label: 'Title Text', C: TitleTextTuner, hint: 'Reword the front page — wordmark and every menu plaque' },
      { key: 'uitheme', icon: '🎨', label: 'UI Theme', C: UiThemeTuner, hint: 'Ninety colour themes (Basic on top, a shortlist star), grouped by colour scheme, for every tooltip and HUD pill at once' },
      { key: 'tribecolors', icon: '🎭', label: 'Tribe Colours', C: TribeColorTuner, hint: 'The hue behind every tribe — Celestial + Spirit first (they had none), then the eight established tribes', alt: 'celestial spirit tribe colour color hue accent plate gem name label' },
      { key: 'crystalfuse', icon: '🔷', label: 'Crystal Fuse', C: CrystalFuseTuner, hint: 'The end-of-turn crystal fuse' },
    ],
  },
  {
    id: 'plate',
    title: 'Plate FX',
    items: [
      { key: 'platedissolve', icon: '🌀', label: 'Dissolve', C: PlateDissolveTuner, hint: "What plays when a hand card's backplate leaves", alt: 'plate' },
      { key: 'platecoalesce', icon: '🪄', label: 'Coalesce', C: PlateCoalesceTuner, hint: 'What plays when a card is generated into hand', alt: 'plate' },
      { key: 'handsummon', icon: '🃏', label: 'Hand Summon', C: HandSummonTuner, hint: 'A minion summoned from the hand (Spirits, Waking Reserve): pick Lift and land / Quick fly / Spirit pull, every timing and size, the landing ring, dust and sound. Live. ▶ Preview plays it on screen', alt: 'summon from hand spirit ghost lift fly pull landing' },
      { key: 'rosslerheal', icon: '💛', label: 'Rossler Heal', C: RosslerHealTuner, hint: "Rossler's Handsome restoration: the power gathering, the gold comets to each healed ally, the flash, warm glow, ring, wink and sparks. Live. ▶ Preview plays it on screen", alt: 'rossler handsome heal restore avenge hero power' },
      { key: 'duospass', icon: '✈', label: 'Duos Pass', C: DuosPassTuner, hint: 'The Duos pass on both screens: the card dissolving into a stream into your teammate portrait, the coin, the portrait pop, and the stream out of it that coalesces into your hand. Timings, stream speed and colours. Live. ▶ Send / ▶ Arrive play it on screen', alt: 'versus duos pass teammate stream coalesce dissolve arrival card' },
    ],
  },
  {
    id: 'status',
    title: 'Status & World',
    items: [
      { key: 'ward', icon: '🔵', label: 'Ward Dome', C: WardTuner, hint: 'The glassy energy shell on a warded card', alt: 'divine shield' },
      { key: 'execute', icon: '☠️', label: 'Execute Aura', C: ExecuteTuner, hint: 'The rage aura on an Execute minion', alt: 'venomous poison' },
      { key: 'swapfx', icon: '↔️', label: 'Swap', C: SwapFxTuner, hint: 'The Displacement exchange arrows', alt: 'displacement' },
      { key: 'trail', icon: '🌠', label: 'Trail', C: TrailTuner, hint: 'The wisp trail behind a moving card' },
      { key: 'smoke', icon: '🌫️', label: 'Strike pulse', C: SmokeTuner, hint: 'The energy rings that ripple out of a melee clack', alt: 'smoke dust impact' },
      { key: 'float', icon: '🔢', label: 'Damage Float', C: FloatTuner, hint: 'The −N pills that pop over a struck unit' },
      { key: 'aimfx', icon: '🎯', label: 'Hero Aim', C: AimFxTuner, hint: 'The targeting line and its activation spark' },
    ],
  },
  {
    id: 'versus',
    title: 'Versus',
    items: [
      { key: 'versusbots', icon: '🤝', label: 'Versus Bots + Duos', C: VersusBotsTuner, hint: 'Up to three bots in your room, and buttons that force each Duos mechanic: passes, refusals, the teammate view, hand-offs, Health and Armor, the clock',
        alt: 'versus duos bot teammate pass refuse handoff tag team health armor concede group test' },
    ],
  },
  {
    id: 'audio',
    title: 'Audio',
    items: [
      { key: 'sfx', icon: '🎛️', label: 'Mixing Desk', C: SfxMixer, hint: 'Per-sample volumes, buses and compression', alt: 'sfx sound volume' },
      { key: 'announcer', icon: '📣', label: 'Announcer', C: AnnouncerTuner, hint: 'Per-event voice line volume and timing offset, with a ▶ to hear each line', alt: 'announcer voice line volume timing offset delay vo' },
    ],
  },
];

const ALL: Tuner[] = GROUPS.flatMap((g) => g.items);

/** One-shot actions — they fire or open something rather than toggling a persistent panel. */
type Action = { id: string; icon: string; label: string; hint: string; run: () => void; live?: () => boolean };

export function DevMenu() {
  const [open, setOpen] = useState(false);
  // The corner-row square this button takes (R-DEV-CORNER-01); the dropdown hangs above it.
  const devSlot = useDevCornerSlot();
  // Under the party-home shell the button lives in the dock's Dev Tools section (partyHome/shell/devToolsSlot.ts).
  const toolsSlot = useDevToolsSlot();
  const slotStyle = useMemo(() => ({ '--cd-slot': devSlot }) as CSSProperties, [devSlot]);
  const [shown, setShown] = useState<Set<string>>(new Set());
  const [wbOpen, setWbOpen] = useState(false);
  const [blOpen, setBlOpen] = useState(false);
  const [rbOpen, setRbOpen] = useState(false);
  const [bugOpen, setBugOpen] = useState(false);
  const [snapOpen, setSnapOpen] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => installDevChatSandbox(), []);

  const toggle = (key: string): void =>
    setShown((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // Close one tuner panel — invoked by that panel's ✕ button (via DevPanelContext). No-op if already closed.
  // Individual panels close ONLY via their ✕, or via "Close all" below; a click outside them does NOT dismiss.
  const close = useCallback((key: string): void =>
    setShown((s) => { if (!s.has(key)) return s; const n = new Set(s); n.delete(key); return n; }), []);

  const actions: Action[] = useMemo(() => [
    { id: 'perf', icon: '📊', label: 'Perf HUD',
      hint: 'Frame-health overlay. ON BY DEFAULT in dev clients since 2026-08-29; toggling here is remembered, so an explicit off stays off across reloads. Also available in prod via ?perf=1',
      run: () => {
        const on = !perfMonitor.isRunning;
        try { localStorage.setItem('ascent.perf', on ? '1' : '0'); } catch { /* ignore */ }
        (window as unknown as { __perfHud?: (on?: boolean) => void }).__perfHud?.(on);
      },
      live: () => perfMonitor.isRunning },
    { id: 'popin', icon: '🖼️', label: 'Art Pop-in Probe',
      hint: 'Logs every image that was not ready when it reached the screen, with why (network, revalidate, not in the plan, re-decode). A small panel copies the report; window.__popin has it too. Also in prod via ?popin=1. Remembered: turn it off here and it stops on the next load',
      run: () => { const on = !popInEnabled(); setPopInSticky(on); if (on) startPopIn(); },
      live: () => popInEnabled() },
    { id: 'perfscreen', icon: '📈', label: 'Perf Analytics',
      hint: 'Findings, per-phase breakdown, jank timeline and run-over-run comparison — plus a report to paste to Claude',
      run: () => { useGame.getState().openPerf(); } },
    { id: 'partyhome', icon: '🎉', label: 'Party home',
      hint: 'The game\'s UI. Turn it off here to compare the old screens (DEV only; production has no way off). Remembered on this machine',
      run: () => setPartyHome(!partyHomeOn()), live: () => partyHomeOn() },
    { id: 'heroshowcase', icon: '🖼️', label: 'Hero Select: showcase layout',
      hint: 'The Hero Select showcase layout players get. Turn it off here to compare the older three-banner layout (DEV only; production has no way off). Remembered on this machine',
      run: () => setHeroShowcase(!heroShowcaseOn()), live: () => heroShowcaseOn() },
    { id: 'partydemo', icon: '👥', label: 'Party home: sample party',
      hint: 'Fill the party home with a sample teammate and sample friends (no backend or second account needed). Start does nothing with it on',
      run: () => setPartyDemo(!partyDemoOn()), live: () => partyDemoOn() },
    { id: 'partyroom', icon: '⚔️', label: 'Party home: sample room',
      hint: 'A mocked Versus room on the party home (host, guest, an open seat, spectators, rules, Open rooms). No backend. The mode tabs cycle 1v1, Group, Duos',
      run: () => setPartyRoom(!partyRoomOn()), live: () => partyRoomOn() },
    { id: 'refreshwarble', icon: '🌊', label: 'Helpful Refresh: warble',
      hint: 'Smart Refreshes (Season 1 rune), Mike\'s version: the ordinary Shop deals in, then warbles into the helpful one. On by default. Off = the older flash with sparks, to compare. Remembered on this machine',
      run: () => setRefreshWarble(!refreshWarbleOn()), live: () => refreshWarbleOn() },
    { id: 'chatsandbox', icon: '🗨️', label: 'Chat sandbox',
      hint: 'Lobby chat in any game, Practice included, with no second browser: a pretend chat server on this machine answers the real chat panel. Remembered on this machine',
      run: () => setDevChatSandbox(!devChatSandboxOn()), live: () => devChatSandboxOn() },
    { id: 'chatsandboxbots', icon: '🤖', label: 'Chat sandbox: fake chatter',
      hint: 'Three made-up spectators sit in the stands and chat every few seconds (typing dots, bubbles, emotes, replies to you). Needs Chat sandbox on',
      run: () => setDevChatChatter(!devChatChatterOn()), live: () => devChatChatterOn() },
    { id: 'chatsandboxteam', icon: '👫', label: 'Chat sandbox: Team tab',
      hint: 'Give the sandbox chat a Team tab, as a Duos game has. Needs Chat sandbox on',
      run: () => setDevChatTeam(!devChatTeamOn()), live: () => devChatTeamOn() },
    { id: 'chatsandboxlong', icon: '📜', label: 'Chat sandbox: long message',
      hint: 'The top spectator sends a long three-bubble message and the one under them answers while it is up: watch the rows slide down to make room. Turns Chat sandbox on if it is off (in a game)',
      run: () => devChatLongDemo() },
    { id: 'testfx', icon: '✨', label: 'Test FX', hint: 'Fire the spell-power flourish once on the board', run: () => pixiFx.test() },
    { id: 'testcrit', icon: '⚡', label: 'Test Crit', hint: 'Fire the critical-strike flourish once', run: () => pixiFx.testCrit() },
    { id: 'testflurry', icon: '🌬️', label: 'Test Flurry', hint: 'Fire the flurry wind-slash once', run: () => pixiFx.testFlurry() },
    { id: 'workbench', icon: '🎨', label: 'FX Workbench', hint: 'Author effects and bind them to combat moments', run: () => setWbOpen(true) },
    { id: 'uiedit', icon: '🎛️', label: 'UI Edit Mode', hint: 'Direct-manipulation editor for in-run UI',
      run: () => setUiEditMode(!isUiEditMode()), live: () => isUiEditMode() },
    // The Scene Builder panel's way back after its ✕ (R-SB-PANEL-CLOSE-01): in a sandbox it shows / hides the panel
    // (the run keeps going either way); on the title it starts a sandbox. Anywhere else it does nothing, so it can
    // never throw away a run in flight.
    { id: 'scenebuilder', icon: '🏗️', label: 'Scene Builder', hint: 'Show or hide the Scene Builder panel. On the title, starts a Scene Builder game',
      run: () => {
        const g = useGame.getState();
        if (g.run.sandbox) { if (useSbPanel.getState().closed) openSceneBuilderPanel(); else closeSceneBuilderPanel(); }
        else if (g.showTitle) { openSceneBuilderPanel(); g.startSceneBuilder(); }
      },
      live: () => !!useGame.getState().run.sandbox && !useSbPanel.getState().closed },
    { id: 'beatlab', icon: '🥁', label: 'Beat Lab', hint: 'Read-only viewer: the source-attributed trigger/consequence tree of the last action', run: () => setBlOpen(true) },
    { id: 'rulebook', icon: '📜', label: 'Rulebook Triage', hint: "The owner's ruling board — Doc Bot's queues as clickable Approve/Revise/Reject cards; clicks write decisions.json", run: () => setRbOpen(true) },
    { id: 'bugboard', icon: '🐛', label: 'Bug Board', hint: 'The bug inbox — triage player reports, hand-pick a stack, send the work order to Claude', run: () => setBugOpen(true) },
    { id: 'snapshots', icon: '🗂️', label: 'Snapshot Viewer', hint: 'Every recorded run in the lobby snapshot pool, round by round with real cards. Mark runs, rounds or minions to remove or change, then send the edits to Claude', run: () => { setSnapOpen(true); setOpen(false); } }, // close the menu: it sits above the viewer's run list
    { id: 'qaworkbench', icon: '🔬', label: 'QA Workbench', hint: "Doc Bot's review surface — findings inbox, content detail, trace comparison, interaction matrix, text queue", run: () => setQaOpen(true) },
    // Destructive and irreversible, so it asks first and names the number — and it says what it does NOT touch,
    // because "reset the tuners" could reasonably be read as including the audio levels.
    {
      id: 'resetall', icon: '♻️', label: 'Reset all tuners',
      hint: `Put every one of the ${ALL_TUNER_SPECS.length} tuner panels back to its shipped values`,
      run: () => {
        const ok = window.confirm(
          `Reset all ${ALL_TUNER_SPECS.length} tuner panels to the shipped values?\n\n`
          + 'Every value you have dialled on this machine is discarded — across every panel, not just the open '
          + 'ones. This cannot be undone.\n\n'
          + 'The SFX Mixing Desk is not affected.',
        );
        if (ok) resetAllTuners();
      },
    },
  ], []);

  // Filter across label, group title and the `alt` synonyms, so an old name still finds its panel.
  const needle = q.trim().toLowerCase();
  const groups = useMemo(() => {
    if (!needle) return GROUPS;
    return GROUPS
      .map((g) => ({
        ...g,
        items: g.items.filter((t) =>
          `${t.label} ${t.hint} ${t.alt ?? ''} ${g.title}`.toLowerCase().includes(needle)),
      }))
      .filter((g) => g.items.length > 0);
  }, [needle]);

  // The FX Workbench is PINNED to the very top of the menu (owner ask): always shown, never filtered by the
  // search. It's pulled out of the normal Actions list here and rendered above the groups below — its run()
  // still lives in `actions`, so keyboard `activate()` finds it as usual.
  const pinnedAction = useMemo(() => actions.find((a) => a.id === 'workbench'), [actions]);
  const visibleActions = useMemo(
    () => actions
      .filter((a) => a.id !== 'workbench')
      .filter((a) => !needle || `${a.label} ${a.hint}`.toLowerCase().includes(needle)),
    [actions, needle],
  );

  // The keyboard walks ONE flat sequence over whatever is currently visible: tuners first, then actions.
  const flat = useMemo(
    () => [
      ...(pinnedAction ? [{ kind: 'action' as const, id: pinnedAction.id }] : []),
      ...groups.flatMap((g) => g.items.map((t) => ({ kind: 'tuner' as const, id: t.key }))),
      ...visibleActions.map((a) => ({ kind: 'action' as const, id: a.id })),
    ],
    [groups, visibleActions, pinnedAction],
  );

  useEffect(() => { setCursor(0); }, [needle]);
  useEffect(() => { if (open) searchRef.current?.focus(); else { setQ(''); setCursor(0); } }, [open]);

  // Keep the highlighted row in view while arrowing through a scrolling list.
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector('.devmenu-item.cursor')?.scrollIntoView({ block: 'nearest' });
  }, [cursor, open]);

  const activate = (i: number): void => {
    const hit = flat[i];
    if (!hit) return;
    if (hit.kind === 'tuner') toggle(hit.id);
    else actions.find((a) => a.id === hit.id)?.run();
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') { setOpen(false); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, flat.length - 1)); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); return; }
    if (e.key === 'Enter') { e.preventDefault(); activate(cursor); }
  };

  // Click-outside closes the DEV TUNING DROPDOWN itself (not the tuner panels): a pointerdown outside the menu
  // and its 🛠️ toggle collapses the list. Only active while the dropdown is open.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent): void => {
      const t = e.target as Element | null;
      if (t?.closest('.devmenu, .devmenu-btn')) return;
      setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  // Running index into `flat`, so each rendered row knows its keyboard position. The pinned FX Workbench (when
  // present) is flat[0], so the group rows start counting from 0 → their first `row += 1` lands on 1.
  let row = pinnedAction ? 0 : -1;

  return (
    <>
      {/* A corner-row square (R-DEV-CORNER-01): the row's plaque, the gear glyph, the game's hover bubble. In the party-home
          dock's Dev Tools section when that is on screen. */}
      {(() => {
        const btn = (
          <button
            type="button"
            className={`devmenu-btn cornerdev gtip${shown.size ? ' has-open' : ''}`}
            style={slotStyle}
            data-tip={open ? undefined : 'Dev tuner'}
            onClick={() => setOpen((o) => !o)}
            aria-label={shown.size
              ? `Dev tuning menu, ${shown.size} panel${shown.size === 1 ? '' : 's'} open`
              : 'Dev tuning menu'}
            aria-expanded={open}
          >
            <Icon name="gear" />
            {shown.size > 0 && <span className="devmenu-count" aria-hidden>{shown.size}</span>}
          </button>
        );
        return toolsSlot ? createPortal(btn, toolsSlot) : btn;
      })()}
      {open && (
        <div className="devmenu" style={slotStyle} onKeyDown={onKeyDown}>
          <div className="devmenu-top">
            <input
              ref={searchRef}
              className="devmenu-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Search ${ALL.length} tuners…`}
              spellCheck={false}
            />
            {shown.size > 0 && (
              <button className="devmenu-closeall" onClick={() => setShown(new Set())} aria-description="Close every open tuner panel">
                Close all ({shown.size})
              </button>
            )}
          </div>

          <div className="devmenu-list" ref={listRef}>
            {/* FX Workbench, pinned to the top and always visible — never filtered by the search (owner ask). */}
            {pinnedAction && (
              <div className="devmenu-group devmenu-pinned" key="pinned">
                <button
                  className={`devmenu-item action pinned${cursor === 0 ? ' cursor' : ''}${pinnedAction.live?.() ? ' on' : ''}`}
                  onPointerEnter={() => setCursor(0)}
                  onClick={pinnedAction.run}
                  aria-label={pinnedAction.hint}
                >
                  <span className="devmenu-ic" aria-hidden>{pinnedAction.icon}</span>
                  <span className="devmenu-lb">{pinnedAction.label}</span>
                  <span className="devmenu-tick" aria-hidden>▸</span>
                </button>
              </div>
            )}
            {groups.map((g) => (
              <div className="devmenu-group" key={g.id}>
                <div className="devmenu-gh">{g.title}</div>
                {g.items.map((t) => {
                  row += 1;
                  const i = row;
                  return (
                    <button
                      key={t.key}
                      className={`devmenu-item${shown.has(t.key) ? ' on' : ''}${i === cursor ? ' cursor' : ''}`}
                      onPointerEnter={() => setCursor(i)}
                      onClick={() => toggle(t.key)}
                      aria-label={t.hint}
                      aria-pressed={shown.has(t.key)}
                    >
                      <span className="devmenu-ic" aria-hidden>{t.icon}</span>
                      <span className="devmenu-lb">{t.label}</span>
                      <span className="devmenu-tick" aria-hidden>{shown.has(t.key) ? '✓' : ''}</span>
                    </button>
                  );
                })}
              </div>
            ))}

            {visibleActions.length > 0 && (
              <div className="devmenu-group" key="actions">
                <div className="devmenu-gh">Actions</div>
                {visibleActions.map((a) => {
                  row += 1;
                  const i = row;
                  return (
                    <button
                      key={a.id}
                      className={`devmenu-item action${i === cursor ? ' cursor' : ''}${a.live?.() ? ' on' : ''}`}
                      onPointerEnter={() => setCursor(i)}
                      onClick={a.run}
                      aria-label={a.hint}
                    >
                      <span className="devmenu-ic" aria-hidden>{a.icon}</span>
                      <span className="devmenu-lb">{a.label}</span>
                      <span className="devmenu-tick" aria-hidden>{a.live?.() ? '✓' : '▸'}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* An empty state has to offer the way out, not just report the dead end. */}
            {groups.length === 0 && visibleActions.length === 0 && (
              <div className="devmenu-empty">
                Nothing matches “{q.trim()}”.
                <button className="devmenu-clear" onClick={() => { setQ(''); searchRef.current?.focus(); }}>
                  Clear search
                </button>
              </div>
            )}
          </div>

          {/* Spelled out rather than glyph-only, and "select" because Enter opens or closes a panel in the
              groups above but FIRES a one-shot in Actions — "toggle" was only true for one of the two. */}
          <div className="devmenu-foot">↑ ↓ move · Enter select · Esc close</div>
        </div>
      )}
      <DevPanelContext.Provider value={{ close }}>
        {ALL.map(({ key, C }) => (shown.has(key) ? <C key={key} /> : null))}
      </DevPanelContext.Provider>
      {/* Outside the provider on purpose: `DevPanelContext` exists so a DRAGGABLE tuner panel's ✕ can close
          itself by key (see `useDraggablePanel`). The workbench is a full-screen overlay that owns its own
          close, doesn't use that hook, and has no key in the groups above — wrapping it would imply a
          relationship it doesn't have. */}
      {wbOpen && <FxWorkbench onClose={() => setWbOpen(false)} />}
      {blOpen && <BeatLab onClose={() => setBlOpen(false)} />}
      {rbOpen && <RulebookTriage onClose={() => setRbOpen(false)} />}
      {bugOpen && <BugBoard onClose={() => setBugOpen(false)} />}
      {snapOpen && <SnapshotViewer onClose={() => setSnapOpen(false)} />}
      {qaOpen && <QaWorkbench onClose={() => setQaOpen(false)} />}
      <BeatDraftBanner />
    </>
  );
}

/**
 * CHOREOGRAPHER PR 19 — the persistent "unsaved timings are pacing the real game" banner (blueprint §15).
 * Rendered by the DevMenu (always mounted in DEV) rather than the Lab, so it stays visible after the Lab
 * closes — the whole workflow is tune → close → play a real turn, and the banner is what keeps "why does the
 * game feel different" from ever being a mystery. Click it to turn the override off.
 */
function BeatDraftBanner(): React.ReactElement | null {
  const live = useGame((s) => s.beatDraftLive);
  const draft = useGame((s) => s.beatDraft);
  const setLive = useGame((s) => s.setBeatDraftLive);
  if (!live || !draft) return null;
  const n = Object.keys(draft.timings).length + Object.keys(draft.policies).length;
  return (
    <button
      onClick={() => setLive(false)}
      aria-description="Uncommitted Beat Lab draft is pacing End of Turn. Click to disable."
      style={{
        position: 'fixed', top: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 100001,
        background: 'rgba(224,179,77,0.92)', color: '#1a1408', border: '1px solid #8a6d1f', borderRadius: 6,
        font: '700 11px/1.6 ui-monospace, Consolas, monospace', padding: '2px 10px', cursor: 'pointer',
        letterSpacing: '0.06em',
      }}
    >
      ● DEV BEAT OVERRIDES ACTIVE — {n} draft key{n === 1 ? '' : 's'} pacing End of Turn (click to disable)
    </button>
  );
}
