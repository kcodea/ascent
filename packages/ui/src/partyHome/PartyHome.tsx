/**
 * THE PARTY HOME, A PROTOTYPE (owner 2026-11-02, DEV only behind the "Party home (prototype)" switch; see partyHomeFlag.ts).
 *
 * Owner: "can you take inspiration from valorant's party view for our lobby and our duo's party view? should the play
 * button take you into a party screen where you select your mode (solo/duo) from there? then starting the game from that
 * screen even as a solo?" and "im wondering if we should have our main screen be this instead, with big cards with your
 * chosen portrait art like in valorant front and center, with the tabs for career etc at the top, then allowing the
 * player to invite from there". Style: the Docked lobby rail (shell/shell.css tokens). Bar: "extremely clean".
 *
 * THE SCREEN IS YOUR PARTY:
 *  - A VERSUS ROOM is a state of this screen, not a page (versusRoomHome.tsx): its seats fill the card row.
 *  - TOP: the app shell's nav (shell/PhTopNav.tsx), the same bar every menu page wears in the prototype.
 *  - UNDER IT: the mode tabs and one line on the picked mode. A mode sets the party's seats and what START does. In a
 *    party, the solo modes are dimmed with the reason (the party never silently drops a teammate).
 *  - CENTRE: one showcase card per member (chosen portrait, the mode, name, title or level, rank; Ready / In game on the
 *    others' cards), you first; an open seat per free slot points at the friends list. A card opens a small menu (your
 *    portrait and Career; a teammate's message, promote, remove). In a Duos party the team's name plate sits above the
 *    pair with Rename. Beside the cards: the mode's own options, in place (ModeOptions.tsx).
 *  - BOTTOM CENTRE: START, the one strong accent; ranked modes ask the ranked confirmation (R-RANK-06) first, in the
 *    shell's own dialog. Leave party beside it in a party.
 *  - RIGHT: the side panel (owner 2026-11-02: "i dont want the banners to move around from the room options"): two tabs,
 *    Friends (the ONE friends list) and the mode's settings (Practice, Gauntlet, Room rules). Docked at desktop size, the
 *    same drawer on a phone. The card row never moves: same place and size in every mode, START centred under it.
 *
 * STUBBED (prototype): Ready is "seated" (no server ready flag before a game), promote /
 * remove have no server call yet, and a party can only queue Ranked Duos (a server party for every mode is production work).
 *
 * PERFORMANCE: static paint; motion is one-shot transform / opacity (the cards rise in, hover lifts). At most four
 * portraits; on a phone they are the 256 px thumbnails (`heroThumb`).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { guestLimited, guestMayPlay, signInToPlay } from '../guestModes';
import { onLatestVersion, rankedLockReason, watchLatestVersion } from '../latestVersion';
import { levelProgress } from '@game/progression';
import { currentTrial, UNRANKED_OPEN, defaultTeamName, isBlockedName, LEARN_ANCIENTS, LEARN_ASCENT, NAME_BLOCKED_TEXT, TEAM_NAME_MAX, teamNameProblem, type RankPosition, type VersusModifierId, type VersusRoomOptions } from '@game/sim';
import { heroThumb } from '../art';
import { mechMedallionSrc } from '../mechMedallion';
import { Icon } from '../Icon';
import { currentUserId } from '../identity';
import { mirrorFor, useProgression } from '../progression/progressionStore';
import { RankBar } from '../rank/RankBar';
import { useCurrentRank } from '../rank/rankSource';
import { remoteEnabled } from '../remoteBoards';
import { heroPortrait } from '../skins/skins';
import { sfx } from '../sfx';
import { anyPageOpen, tempHandle, useGame } from '../store';
import { friendsAccount, inviteFriend } from '../friends/friendsStore';
import type { Friend } from '../friends/friendsRemote';
import { openDm } from '../friends/dock/dockStore';
import { canReportPlayer, openReportPlayer } from '../report/reportPlayer';
import { canBlockPlayer, openBlockPlayer } from '../block/blockPlayer';
import { DuosResultOverlay, TeamNamePanel, partyPair, usePartyTeamName } from '../versus/DuosParty';
import { defaultPartyName } from '../versus/playParty';
import { versusEnabled } from '../versus/versusFlag';
import { versusRoomRef } from '../versus/versusRemote';
import { playerCardArt, seatCardSource, useSeatData } from '../versus/versusSeatCard';
import { createRoom, enterDuosParty, isDuosParty, leaveDuosParty, openVersus, setRoomOptions, startGame, takeSeat, useVersus } from '../versus/versusStore';
import { titleContinueNote } from '../titleTextConfig';
import { withAbandonWarning } from '../rank/ratedRun';
import { PhTopNav } from './shell/PhTopNav';
import { OpenRoomsPanel, RoomRulesPanel, useVersusRoomHome } from './versusRoomHome';
import { VersusLobbyInspector } from './VersusLobbyInspector';
import { defaultRoomName, roomModeOf, roomTitleOf } from './pages/versusPh';
import { PhFriends } from './shell/PhFriends';
import { addSampleInvite, clearSampleInvites, closeRail, railShown, removeSampleInvite, setDrawerIsMode, setFriendsOpen, homeDocked, setHomeDock, setPhInvite, usePhShell } from './shell/shellStore';
import { usePhCompact } from './shell/useCompact';
import { isPhone } from '../deviceClass';
import { RailBody } from './shell/PhRail';
import { ModeCard, RankCard } from './shell/PhModeDrawer';
import { RailGroup, RailHead } from './shell/PhSocial';
import { OPEN_CARD_SELECTOR, PhButton, PhDialog, PhField, PhLeaderBadge, PhPlate, PhShowcaseBand, PhShowcaseCard, PhShowcaseGhost, PhShowcaseInvite, PhSegmented, PhTabs, phNum } from './kit';
import type { PhCardSize } from './kit';
import { GauntletPanel, PracticePanel, UnrankedPanel, stagePlayable, useGauntletStages } from './ModeOptions';
import { PhAura } from './kit/PhAura';
import { familyOf, modeHasSettings, partyFamilies, partyModeOf, partyModes, readFamilySub, rememberPartyMode, type ModeFamily, type ModeFamilyId, type PartyMode, type PartyModeId } from './partyModes';
import { setPartyDemo, usePartyDemo, usePartyRoom } from './partyHomeFlag';
import { homeMe, homeSetOptions, sampleHost, useSampleRoom } from './sampleRoom';
import { SAMPLE_MATE_ID, sampleFriends, sampleHeroes } from './sample';
import { playerVersusError, useVersusDown } from './versusCopy';
import { versusModifierName } from '../versus/versusOptionsUi';
import { usePhLayer } from './shell/usePhLayer';
import { ChangeNameDialog, selfCardMenu, type CardMenuItem } from './ChangeName';
import { OWN_CARD_TABS, useOwnCardTabbed } from './OwnCardTabs';
import { UpdateReadyNotice } from '../UpdateReadyNotice';
import { MobileUpdateNotice } from '../MobileUpdateNotice';
import { startPracticeThroughGate, startUnrankedThroughGate } from '../locationReveal/startPractice';
import './partyHome.css';
import { CupPanel } from '../aetherCup/CupPanel';
import { useShowOpponentCosmetics } from '../cosmetics/opponentCosmetics';
import { useEntered } from '../entered';

/** One lineup card's contents (PhShowcaseCard). */
interface Member {
  key: string;
  userId: string | null;
  self: boolean;
  name: string;
  art: string | undefined;
  titleId: string | null;
  /** Their Seasonal Ranked standing (yours from the profile, a teammate's from the seat read). Null: Unranked. */
  rank: RankPosition | null;
  level: number | null;
  state: 'ready' | 'in_game';
  leader: boolean;
}

/** COMPACT (phones, short windows): the same test Title.tsx uses for `html[data-ph-compact]`. The friends list becomes the
 *  nav's drawer and the cards use the phone thumbnails. (Shared with the shell: shell/useCompact.ts.) */
const useCompact = usePhCompact;

export interface PartyHomeProps {
  /** A ranked START: the title's nudge + ranked confirmation (R-RANK-06). `then` runs on "Yes" instead of the default. */
  onRankedStart: (kind: 'solo' | 'duos', then?: () => void) => void;
}

/** Back on the home from another page (PLAY in the top bar), the mode tabs slide down out from under the top bar and the line
 *  under them fades in (owner 2026-11-06: "i want this menu to slide out from below the top bar when the page loads"). The bar
 *  clips at its own top edge while it runs, so the tabs appear from behind the top bar's bottom edge. Transform and opacity only,
 *  one-shot; skipped under reduced motion. */
function slideModesIn(bar: HTMLElement | null): void {
  if (!bar || typeof bar.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const tabs = bar.querySelector<HTMLElement>('.phk-tabs');
  const desc = bar.querySelector<HTMLElement>('.ph-desc');
  bar.getAnimations?.({ subtree: true }).forEach((a) => { if (a.id === 'ph-modes-in') a.cancel(); });
  bar.style.clipPath = 'inset(0 -100vw -100vh -100vw)';
  const ease = 'cubic-bezier(0.22, 1.2, 0.36, 1)';
  const runs: Animation[] = [];
  if (tabs) {
    const a = tabs.animate([{ transform: 'translateY(-110%)' }, { transform: 'none' }], { duration: 420, easing: ease, fill: 'backwards' });
    a.id = 'ph-modes-in'; runs.push(a);
  }
  if (desc) {
    const a = desc.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 220, easing: 'ease-out', fill: 'backwards' });
    a.id = 'ph-modes-in'; runs.push(a);
  }
  const done = () => { if (!bar.getAnimations?.({ subtree: true }).some((x) => x.id === 'ph-modes-in' && x.playState === 'running')) bar.style.clipPath = ''; };
  runs.forEach((r) => { r.onfinish = done; r.oncancel = done; });
  if (!runs.length) bar.style.clipPath = '';
}

export default function PartyHome({ onRankedStart }: PartyHomeProps) {
  const startGauntlet = useGame((s) => s.startGauntlet);
  const startTutorial = useGame((s) => s.startTutorial);
  const goTo = useGame((s) => s.goTo);
  const openCosmetics = useGame((s) => s.openCosmetics);
  const playerName = useGame((s) => s.playerName);
  const playerAvatar = useGame((s) => s.playerAvatar);
  const showOpp = useShowOpponentCosmetics();
  const userId = useGame((s) => s.account.userId);
  const accountState = useGame((s) => s.account);
  const guest = useMemo(() => guestLimited(accountState), [accountState]); // R-GUEST-MODES-01
  const openAccountPanel = useGame((s) => s.openAccountPanel);
  const tabbed = useOwnCardTabbed();
  const pageOpen = useGame(anyPageOpen);
  const savedRun = useGame((s) => s.savedRun);
  const continueRun = useGame((s) => s.continueRun);
  const me = currentUserId();
  const rank = useCurrentRank();
  const progressionOn = useProgression((s) => s.capability === 'on');
  const mirror = useProgression((s) => mirrorFor(userId, s.mirror));
  const lv = progressionOn && mirror ? levelProgress(mirror.accountXp) : null;
  const demo = usePartyDemo();
  const phone = useCompact();
  // A REAL PHONE (not a short desktop window): the side menu's Play screen, with one mode button in place of the tab row (R-PHONE-SIDENAV-01).
  const sideNav = isPhone();

  // THE PARTY: a Ranked Duos room is the only server-side party today; the DEV sample party stands in for one.
  // (The DEV sample room stands in for a Versus room: sampleRoom.ts, no backend.)
  const sampleOn = usePartyRoom();
  const sampleRoom = useSampleRoom((s) => s.room);
  const liveRoom = useVersus((s) => s.room);
  const room = sampleOn ? sampleRoom : liveRoom;
  const vsError = useVersus((s) => s.error);
  const duosRoom = room && isDuosParty(room) ? room : null;
  const versusRoom = room && !isDuosParty(room) ? room : null;
  const inParty = !!duosRoom || demo;

  // ── the members: you first ──
  const seated = duosRoom ? duosRoom.members.filter((m) => m.role === 'p1' || m.role === 'p2') : [];
  const seatIds = seated.map((m) => m.userId);
  const seatData = useSeatData(seatIds, `${seatIds.join(',')}|${duosRoom?.status ?? ''}`);
  const host = duosRoom ? duosRoom.host_user_id === me : true;
  const inGame = duosRoom?.status === 'in_game';
  const members: Member[] = [{
    key: 'self', userId: me, self: true, name: playerName || tempHandle(userId), art: playerCardArt({ avatar: playerAvatar ?? null, favoriteHero: null, cosmetics: null }),
    titleId: mirror?.equippedTitleId ?? null, rank,
    level: lv?.level ?? null, state: inGame ? 'in_game' : 'ready', leader: host,
  }];
  if (duosRoom) {
    for (const m of seated) {
      if (m.userId === me) continue;
      const src = seatCardSource({ member: m, own: false, showOpp, server: seatData.get(m.userId) });
      members.push({ key: m.userId, userId: m.userId, self: false, name: src.name, art: playerCardArt(src), titleId: src.titleId, rank: src.rank, level: null,
        state: inGame ? 'in_game' : 'ready', leader: duosRoom.host_user_id === m.userId });
    }
  } else if (demo) {
    members.push({ key: 'sample-mate', userId: SAMPLE_MATE_ID, self: false, name: 'Mike', art: heroPortrait(sampleHeroes()[0], null), titleId: null,
      rank: { divisionIndex: 7, points: 40 }, level: null, state: 'ready', leader: false });
  }
  // The sample party's sent invites wait in the next open seat (DEV, no backend).
  const sampleInvites = usePhShell((s) => s.sampleInvites);
  const showLeader = members.length > 1;

  // ── the modes: in a party, only the modes that take it ──
  const modes = useMemo(() => partyModes({ versus: versusEnabled(), dev: import.meta.env.DEV }), []);
  // A VERSUS ROOM IS A STATE OF THIS SCREEN (versusRoomHome.tsx): the tabs follow it. The host can switch between the Versus
  // modes while the room is open; anything else waits until the room is left, like a party.
  const roomTab: PartyModeId | null = versusRoom ? ({ duel: 'versus', group: 'group', duos: 'vduos' } as const)[roomModeOf(versusRoom.options)] : null;
  const roomHost = !!versusRoom && versusRoom.host_user_id === homeMe() && versusRoom.status === 'open';
  const lockReason = (m: PartyMode): string | null => {
    // UNRANKED IS NOT OPEN YET (owner 2026-12-02, `UNRANKED_OPEN`): the tab stays on the bar, greyed out like any locked tab.
    if (m.id === 'unranked' && !UNRANKED_OPEN) return UNRANKED_SOON;
    if (versusRoom) {
      if (m.id === roomTab || (roomHost && m.party === 'rivals')) return null;
      if (m.party === 'rivals') return versusRoom.host_user_id === homeMe() ? 'You can change this between games.' : 'Only the host can change this.';
      return `You are in a Versus room. Leave it to play ${m.label}.`;
    }
    if (!inParty) return null;
    if (duosRoom) return m.id === 'duos' ? null : `Your party is queued for Ranked Duos. Leave the party to play ${m.label}.`;
    return m.party === 'solo' ? `${m.label} is solo. Leave the party to play it.` : null;
  };
  // Every arrival at Play starts on Ranked, the leftmost mode (owner 2026-11-08, R-PH-TAB-DEFAULT-01).
  const [picked, setPicked] = useState<PartyModeId>('ranked');
  const pickedMode = modes.find((m) => m.id === picked) ?? modes[0]!;
  const modeId: PartyModeId = roomTab ?? (lockReason(pickedMode) ? 'duos' : pickedMode.id);
  const mode = partyModeOf(modeId);
  const pick = (id: PartyModeId): void => {
    sfx.pulse(); setLockNote(null); setPicked(id); rememberPartyMode(id);
    if (versusRoom) void homeSetOptions({ v: 1, mode: id === 'versus' ? 'duel' : id === 'group' ? 'group' : 'duos', modifiers: versusRoom.options?.modifiers ?? [] } as VersusRoomOptions);
  };
  // THE TOP ROW IS THE FAMILIES: a family is locked only when every sub-mode is; picking one returns to its last sub-mode,
  // or the first it can play (Ranked in a party lands on Duos, with Solo locked in the panel).
  const families = useMemo(() => partyFamilies(modes), [modes]);
  const family = families.find((f) => f.id === familyOf(modeId).id) ?? familyOf(modeId);
  const familyReason = (f: ModeFamily): string | null => (f.subs.every((x) => lockReason(partyModeOf(x.id))) ? lockReason(partyModeOf(f.subs[0]!.id)) : null);
  const pickFamily = (id: ModeFamilyId): void => {
    const f = families.find((x) => x.id === id);
    if (!f) return;
    const open = f.subs.filter((x) => !lockReason(partyModeOf(x.id)));
    const last = readFamilySub(id);
    const to = open.find((x) => x.id === last) ?? open[0];
    if (!to) return;
    if (f.id !== family.id && !sideNav) snapStage(); // the old view slides out as the new one slides in
    pick(to.id);
  };
  const [lockNote, setLockNote] = useState<string | null>(null);
  const [hoverNote, setHoverNote] = useState<string | null>(null);
  // A locked tab's reason shows as a brief toast under the tabs, then the line returns to the mode's description.
  useEffect(() => { if (!lockNote) return undefined; const t = window.setTimeout(() => setLockNote(null), 2600); return () => window.clearTimeout(t); }, [lockNote]);
  const [demoTeam, setDemoTeam] = useState<string | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState<null | (() => void)>(null);
  // Quitting the saved game from its chip (owner 2026-11-06): a small red trash button, then a confirm.
  const [confirmQuit, setConfirmQuit] = useState(false);
  const clearRun = useGame((s) => s.clearRun);
  const slots = Math.max(mode.slots, members.length);
  const open = slots - members.length;

  // ── IN-PLACE OPTIONS (ModeOptions.tsx): the Gauntlet stage and the Versus modifier START reads ──
  const stages = useGauntletStages();
  const [stagePick, setStagePick] = useState<number | null>(null);
  const autoStage = stages.find((x) => x.state === 'available')?.n ?? stages.find((x) => stagePlayable(x.state))?.n ?? null;
  const stage = stagePick !== null && stagePlayable(stages[stagePick - 1]?.state ?? 'locked') ? stagePick : autoStage;
  const [modifier, setModifier] = useState<VersusModifierId | null>(null);
  const [roomName, setRoomName] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  // My card keeps its rank in a room, so nothing jumps when a room opens behind the screen.
  const vh = useVersusRoomHome(rootRef, phone, () => setPickerOpen(true), members[0]!.rank);
  // The tab stays on the room's mode after leaving it, and a returning member lands back in their room (the store's rejoin).
  useEffect(() => { if (roomTab) { setPicked(roomTab); rememberPartyMode(roomTab); } }, [roomTab]);
  // Joining from Open rooms: the list has done its job, so the panel shows the room's rules.
  useEffect(() => { if (versusRoom?.id) { setSideTab((t) => (t === 'rooms' ? 'settings' : t)); setLobbiesOpen(false); } }, [versusRoom?.id]);
  // THE LOBBY INSPECTOR (R-VERSUS-LOBBY-INSPECTOR-01): the Versus lobby browser, opened from the Open rooms tab, over the home.
  const [lobbiesOpen, setLobbiesOpen] = useState(false);
  useEffect(() => { if (mode.party !== 'rivals') setLobbiesOpen(false); }, [mode.party]);
  // Behind the desktop launcher a remembered Rivals mode opens Versus (its rooms read and room rejoin) only once the player
  // is in (entered.ts).
  const entered = useEntered();
  useEffect(() => { if (entered && mode.party === 'rivals' && !sampleOn && !useVersus.getState().room) openVersus('versus'); }, [entered, mode.party, sampleOn]);
  const hostName = (): string => roomName.trim() || (playerName.trim() ? `${playerName.trim()}'s ${mode.label}` : defaultRoomName('', mode.id === 'versus' ? 'duel' : mode.id === 'group' ? 'group' : 'duos'));
  const [nameOpen, setNameOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false); // your own card's Change name window
  const [teamName, setTeamName] = usePartyTeamName(duosRoom);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [seatNote, setSeatNote] = useState<string | null>(null);

  // ── START ──
  let startLabel = 'Start';
  let note: string | null = seatNote;
  let startOk = true;
  let onStart: () => void = () => undefined;
  // RANKED NEEDS THE NEWEST VERSION (R-RANKED-LATEST-01): the reason a NEW ranked game cannot start, or null.
  const rankedLock = useSyncExternalStore(onLatestVersion, rankedLockReason);
  useEffect(() => watchLatestVersion(), []);
  switch (mode.id) {
    case 'ranked': onStart = () => onRankedStart('solo'); break;
    case 'duos':
      if (demo && !duosRoom) { onStart = () => onRankedStart('duos', () => undefined); break; }
      if (inGame) { startOk = false; startLabel = 'In game'; break; }
      if (!duosRoom || members.length < 2) { startOk = false; note = note ?? 'Invite a teammate to start.'; break; }
      if (!host) { startOk = false; startLabel = 'Waiting'; note = 'Your party leader starts the game.'; break; }
      onStart = () => onRankedStart('duos', () => { void startGame(); });
      break;
    case 'versus': case 'group': case 'vduos': {
      // In a room: its START (the host's once enough sit; everyone else reads what they wait for).
      if (vh.start) { startLabel = vh.start.label; startOk = vh.start.ok; note = vh.start.note ?? note; onStart = vh.start.run; break; }
      // No room yet: START opens one behind this screen, with the tab's mode and the picked rules. Nothing navigates.
      const vmode = mode.id === 'versus' ? 'duel' : mode.id === 'group' ? 'group' : 'duos';
      // A room name the filter blocks never opens a room (R-NAME-FILTER-01; the room Worker refuses it too).
      if (isBlockedName(roomName)) { startOk = false; note = NAME_BLOCKED_TEXT; break; }
      onStart = () => { if (sampleOn) sampleHost(vmode, modifier); else void hostVersus({ v: 1, mode: vmode, modifiers: modifier ? [modifier] : [] } as VersusRoomOptions, hostName()); };
      break;
    }
    case 'practice':
      // The options are set in place: straight to the hero picker with them (the title hides as the picker opens).
      // Through the gate (owner 2026-11-24): the doors close over this screen, and it opens behind them.
      onStart = startPracticeThroughGate;
      break;
    case 'gauntlet':
      if (stage === null) { startOk = false; note = 'No stage is open yet.'; break; }
      note = `Stage ${stage}${stages[stage - 1]?.stage ? `: ${stages[stage - 1]!.stage!.name}` : ''}`;
      onStart = () => startGauntlet(stage);
      break;
    case 'unranked': {
      // UNRANKED (owner 2026-12-02, R-UNRANKED-01): START launches the current Location Trial through the gate, like Practice.
      const trial = currentTrial();
      if (!UNRANKED_OPEN) { startOk = false; note = UNRANKED_SOON; onStart = () => undefined; break; }
      if (!trial) { startOk = false; note = note ?? 'No trial is open right now.'; break; }
      note = note ?? trial.name;
      onStart = () => startUnrankedThroughGate(trial.id);
      break;
    }
    case 'learn': onStart = () => startTutorial(LEARN_ASCENT); break;
    case 'learnancients': onStart = () => startTutorial(LEARN_ANCIENTS); break;
  }

  // An older version: no NEW Ranked or Ranked Duos game. A Duos game already under way keeps its "In game" START.
  if (rankedLock && (mode.id === 'ranked' || (mode.id === 'duos' && !inGame))) { startOk = false; startLabel = 'Start'; onStart = () => undefined; note = rankedLock; }

  // THE SERVER LINE: its own line under the mode's note, so the mode's hint always shows. Only on the modes that use the
  // Versus server, cleared on a mode change and on recovery (a stale error never follows you to another mode).
  const usesServer = mode.party === 'rivals' || mode.id === 'duos';
  const vsDown = useVersusDown() && !sampleOn; // (the sample room needs no server)
  const serverName = mode.id === 'duos' ? 'Ranked Duos' : 'Versus';
  const vsCopy = usesServer ? playerVersusError(vsError) : null;
  const downLine = `${serverName} is offline right now.`;
  const issue = vsDown && usesServer ? downLine : vsCopy;
  // The server is down: START is the same dim, disabled START as a Duos party with no teammate; the line says why.
  if (vsDown && usesServer && !versusRoom && !duosRoom) { startOk = false; onStart = () => undefined; }
  // A phone has no line under the tabs: a locked tab's reason reads here.
  if (phone && lockNote) note = lockNote;
  // A phone has no room for the description line: its first sentence sits beside START when nothing else needs the slot.
  if (phone && !note && !issue) note = mode.desc.split('. ')[0]!.replace(/\.$/, '');
  // A saved game waiting: Start asks first (Ranked's own confirmation already names it).
  if (savedRun && (mode.id === 'practice' || mode.id === 'unranked' || mode.id === 'gauntlet' || mode.id === 'learn' || mode.id === 'learnancients')) {
    const go = onStart;
    onStart = () => setConfirmOverwrite(() => go);
  }
  // GUESTS PLAY PRACTICE AND LEARN ONLY (R-GUEST-MODES-01): on every other mode START is the sign-in. Not inside a room or
  // party already held, and not on a mode nobody can play yet.
  const guestLock = guest && !guestMayPlay(mode.id) && !versusRoom && !duosRoom && !demo && !sampleOn && !(mode.id === 'unranked' && !UNRANKED_OPEN);
  if (guestLock) { startOk = true; startLabel = 'Sign in'; note = signInToPlay(mode.label); onStart = openAccountPanel; }

  // ── THE ONE FRIENDS LIST's Invite for this mode (shell/shellStore) ──
  const account = friendsAccount();
  const takesParty = mode.id === 'duos';
  const full = vh.row ? vh.seatsFree === 0 : members.length + (demo ? sampleInvites.length : 0) >= mode.slots;
  const takesFriends = takesParty || mode.party === 'rivals';
  const canInvite = !(vsDown && takesFriends) && !full && (!versusRoom || versusRoom.status === 'open') && (demo || sampleOn ? takesFriends : takesFriends && account && remoteEnabled() && !inGame);
  const memberIds = vh.row ? vh.memberIds : members.map((m) => m.userId).filter((x): x is string => !!x && x !== me);
  const sendRef = useRef<(f: Friend) => void>(() => undefined);
  sendRef.current = (f: Friend): void => {
    if (demo) { sfx.pulse(); addSampleInvite(f.userId); return; }
    if (sampleOn) { sfx.pulse(); return; }
    if (mode.party === 'rivals') {
      // Versus: host the room (with the rules set here) if none is held, then invite into it.
      sfx.pulse();
      const vmode = mode.id === 'versus' ? 'duel' : mode.id === 'group' ? 'group' : 'duos';
      void (async () => {
        let r = useVersus.getState().room;
        if (!r || isDuosParty(r)) { await hostVersus({ v: 1, mode: vmode, modifiers: modifier ? [modifier] : [] } as VersusRoomOptions, hostName()); r = useVersus.getState().room; }
        if (r && !isDuosParty(r)) await inviteFriend(f.userId, 'versus_room', versusRoomRef(r));
      })();
      return;
    }
    if (!takesParty) return;
    sfx.pulse();
    void (async () => {
      let r = useVersus.getState().room;
      // THE PARTY OPENS ON THE FIRST INVITE: nothing is rated until START, which asks the ranked confirmation.
      if (!r || !isDuosParty(r)) { await enterDuosParty(defaultPartyName(playerName)); r = useVersus.getState().room; }
      if (r && isDuosParty(r)) await inviteFriend(f.userId, 'duos_party', versusRoomRef(r));
    })();
  };
  const inviteReason = vsDown && takesFriends ? downLine : full && takesFriends ? (takesParty ? 'Your party is full.' : 'Every seat is taken.')
    : takesFriends ? null
    : `${mode.label} is solo. Pick Ranked Duos to play with a friend.`;
  useEffect(() => {
    // The Friends drawer's party strip (R-PH-RAIL-02): the other members' portraits, the mode's seats, and the home's own picker.
    const party = members.filter((m) => !m.self).map((m) => ({ id: m.key, name: m.name, art: m.art ? heroThumb(m.art) : undefined }));
    setPhInvite({ can: !!canInvite, reason: inviteReason, members: memberIds, modeLabel: mode.label, send: (f) => sendRef.current(f),
      party, slots: mode.slots, pick: () => setPickerOpen(true) });
  }, [canInvite, inviteReason, memberIds.join(','), mode.label, mode.slots, members.map((m) => m.key).join(',')]);
  useEffect(() => () => { setPhInvite(null); setFriendsOpen(false); }, []);
  // The drawer closes when the screen becomes the docked layout.
  useEffect(() => { if (!phone) setFriendsOpen(false); }, [phone]);
  // A fresh mode clears the open-seat note.
  useEffect(() => { setSeatNote(null); setMenuFor(null); setPickerOpen(false); setSideTab(modeHasSettings(modeId) ? 'settings' : 'friends'); }, [modeId]);
  // A Versus error belongs to the press that made it: a new mode, or leaving the party, starts clean.
  useEffect(() => { if (useVersus.getState().error) useVersus.setState({ error: null }); }, [modeId, inParty]);
  useEffect(() => { if (!demo) clearSampleInvites(); }, [demo]);
  // A press outside the open card closes its menu. A window listener, not a catcher layer: the stage is its own stacking
  // context, so a layer over the page would sit on top of the menu and swallow its items.
  useEffect(() => {
    if (!menuFor) return undefined;
    // The open card: the showcase card's `.phs-card.phs-menu`.
    const onDown = (e: PointerEvent): void => { if (!(e.target instanceof Element) || !e.target.closest(OPEN_CARD_SELECTOR)) setMenuFor(null); };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [menuFor]);
  usePhLayer(!!menuFor, () => setMenuFor(null));
  // Esc closes an open card menu first (and only it).
  useEffect(() => {
    if (!menuFor) return undefined;
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setMenuFor(null); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [menuFor]);

  // Back from a page: the stage replays its short entrance (transform / opacity), so the hop is never a hard cut.
  const [enterKey, setEnterKey] = useState(0);
  // PHONE: a mark at the end of the mode tabs while more wait off the edge.
  const modesRef = useRef<HTMLDivElement>(null);
  // MODE CHANGE: the stage cross-fades (owner 2026-12-12; it slid in from the side from 2026-11-05 until then). Web Animations
  // on opacity only (compositor), no re-render, so it adds no cost to the switch itself.
  const stageRef = useRef<HTMLElement>(null);
  // The outgoing view: copies of the stage and the description taken on the click, before the new mode renders. They fade
  // out in place, then are removed. Copies only (inert, hidden from screen readers), so nothing in them is live.
  const ghosts = useRef<{ el: HTMLElement; host: Element }[]>([]);
  const snapStage = (): void => {
    for (const g of ghosts.current) g.el.remove();
    ghosts.current = [];
    for (const el of [stageRef.current]) {
      const host = el?.offsetParent;
      if (!el || !host) continue;
      const g = el.cloneNode(true) as HTMLElement;
      g.classList.add('ph-ghost');
      g.setAttribute('aria-hidden', 'true');
      g.inert = true;
      Object.assign(g.style, { position: 'absolute', left: `${el.offsetLeft}px`, top: `${el.offsetTop}px`, width: `${el.offsetWidth}px`,
        height: `${el.offsetHeight}px`, margin: '0', pointerEvents: 'none' });
      ghosts.current.push({ el: g, host });
    }
  };
  const prevFamilyIdx = useRef<number | null>(null);
  const familyIdx = families.findIndex((f) => f.id === family.id);
  useLayoutEffect(() => {
    const prev = prevFamilyIdx.current;
    prevFamilyIdx.current = familyIdx;
    const out = ghosts.current;
    ghosts.current = [];
    if (sideNav) return; // the mode changes under its own drawer: the stage (and the button just pressed) holds still
    if (prev === null || prev === familyIdx || familyIdx < 0 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (typeof Element.prototype.animate !== 'function') return; // (tests run without Web Animations)
    // FADE, NO SLIDE (owner 2026-12-12: "instead of the player card sliding and fading out, lets just have it fade out and in
    // when changing modes"; this replaces the 2026-11-05 side slide). The old view's copy fades out in place while the new
    // one fades in under it. Opacity only (compositor).
    for (const g of out) {
      g.host.appendChild(g.el);
      const fade = g.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' });
      fade.onfinish = fade.oncancel = () => g.el.remove();
    }
    stageRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 140, easing: 'ease-out', fill: 'backwards' });
    // The description pops in with a bounce as the new view arrives (owner 2026-11-05).
    modesRef.current?.querySelector<HTMLElement>('.ph-desc')?.animate(
      [{ transform: 'scale(0.6)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: 0.6 }, { transform: 'scale(1)', opacity: 1 }],
      { duration: 380, delay: 300, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'backwards' });
  }, [familyIdx]);
  const [moreTabs, setMoreTabs] = useState(false);
  useEffect(() => {
    const row = modesRef.current?.querySelector('.phk-tabs');
    if (!row || !phone) { setMoreTabs(false); return undefined; }
    const on = (): void => setMoreTabs(row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
    on();
    row.addEventListener('scroll', on, { passive: true });
    return () => row.removeEventListener('scroll', on);
  }, [phone, modes.length]);
  // The Compendium is its own flag (showBook), not a page; leaving it replays the entrance too (owner 2026-11-06).
  const bookOpen = useGame((s) => s.showBook);
  const covered = pageOpen || bookOpen;
  const wasPaged = useRef(covered);
  // Covered by a page, the home takes no focus.
  useLayoutEffect(() => { rootRef.current?.toggleAttribute('inert', pageOpen); }, [pageOpen]);
  // A layout effect: the replay is committed before the first paint, so the stage never shows at full opacity first.
  useLayoutEffect(() => {
    if (wasPaged.current && !covered) { setEnterKey((k) => k + 1); slideModesIn(modesRef.current); }
    wasPaged.current = covered;
  }, [covered]);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [sideTab, setSideTab] = useState<'friends' | 'settings' | 'rooms'>(() => (modeHasSettings(modeId) ? 'settings' : 'friends'));
  const friendsOpen = usePhShell((s) => s.friendsOpen);
  const friendsPulse = usePhShell((s) => s.friendsPulse);
  // The nav's Friends always lands on Friends; only the mode pill beside START opens the mode's tab.
  const toSettings = useRef(false);
  useLayoutEffect(() => {
    // On a phone the panel IS the friends drawer; on desktop Friends opens the nav's own drawer and the panel keeps its tab.
    if (phone && friendsOpen && !toSettings.current) setSideTab('friends');
    toSettings.current = false;
    if (!friendsOpen) setDrawerIsMode(false);
  }, [friendsOpen]);
  usePhLayer(phone && friendsOpen, () => setFriendsOpen(false));
  // Esc closes the phone drawer first.
  useEffect(() => {
    if (!phone || !friendsOpen) return undefined;
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setFriendsOpen(false); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [phone, friendsOpen]);
  const pulsed = useRef(friendsPulse);
  useEffect(() => { if (friendsPulse !== pulsed.current) { pulsed.current = friendsPulse; if (phone) setSideTab('friends'); } }, [friendsPulse, phone]);
  const onOpenSeat = (): void => {
    sfx.pulse();
    // The picker always opens: it lists who you can invite, or says plainly why not (signed out, offline, full).
    setPickerOpen(true);
  };

  const pair = duosRoom ? partyPair(duosRoom) : null;
  const teamLabel = pair ? teamName ?? defaultTeamName(pair[0].name, pair[1].name) : demo && mode.id === 'duos' ? demoTeam ?? defaultTeamName(members[0]!.name, 'Mike') : null;

  const cardMenu = (m: Member): CardMenuItem[] => (m.self
    ? selfCardMenu({ changeName: () => setRenameOpen(true), viewCareer: () => goTo('career'), customize: sideNav && tabbed ? () => openCosmetics('avatar') : undefined })
    : [
        { label: 'Message', run: demo || !m.userId ? undefined : () => openDm(m.userId!) },
        ...(m.userId ? [{ label: 'View Career', run: () => goTo('career') }] : []),
        // R-PLAYER-REPORT-01: every other player's card can be reported.
        ...(!demo && canReportPlayer(m.userId, userId) ? [{ label: 'Report player', run: () => openReportPlayer({ userId: m.userId!, name: m.name, source: 'party' }) }] : []),
        // R-PLAYER-BLOCK-01: and blocked (the window is the second step).
        ...(!demo && canBlockPlayer(m.userId, userId) ? [{ label: 'Block player', run: () => openBlockPlayer({ userId: m.userId!, name: m.name, source: 'party' }) }] : []),
      ].filter((it) => !!it.run));

  // PRESS ZONES on a card (owner 2026-11-24): on YOUR card (signed in), the art opens the Avatar picker and the title the Title
  // picker, the same window the tabs under it open; the rank box opens Career on every card whose menu offers View Career.
  const zone = (run: () => void) => (): void => { sfx.pulse(); setMenuFor(null); run(); };
  const ownZone = (m: Member, tab: 'avatar' | 'title'): (() => void) | undefined => (m.self && tabbed ? zone(() => openCosmetics(tab)) : undefined);
  const careerZone = (m: Member): (() => void) | undefined => (m.self || m.userId ? zone(() => goTo('career')) : undefined);

  // The state band: on the others' cards (yours only when in a game).
  const stateOf = (m: Member): boolean => !m.self || m.state === 'in_game';
  // THE SHOWCASE LINEUP (2026-11-23): one card size for the seat count (full / half / compact); the eyebrow names the mode.
  const size = cardSizeFor(slots);
  const cards: JSX.Element[] = members.map((m, i) => (
    <LineupCard key={m.key} m={m} i={i} size={size} eyebrow={mode.label} phone={phone} leader={showLeader && m.leader} showState={stateOf(m)} youLabel={m.self && slots > 1}
      rival={mode.party === 'rivals' && !m.self && (mode.id !== 'vduos' || i >= 2)} mirrored={mirroredAt(mode.id, i)} menuRight={menuRightAt(mode.id, i)}
      menuOpen={menuFor === m.key} onToggleMenu={() => { sfx.pulse(); setMenuFor((k) => (k === m.key ? null : m.key)); }}
      menu={cardMenu(m)} onPick={(run) => { sfx.pulse(); setMenuFor(null); run(); }}
      tabs={!sideNav}
      onArt={ownZone(m, 'avatar')} onTitle={ownZone(m, 'title')} onRank={careerZone(m)} />
  ));
  const pending = demo ? sampleInvites.map((id) => sampleFriends().find((f) => f.userId === id)).filter((f): f is Friend => !!f) : [];
  for (let i = 0; i < open; i++) {
    const p = pending[i];
    cards.push(p
      ? <PhShowcaseGhost key={`open-${i}`} size={size} index={members.length + i} className="pending" label={`${p.author ?? 'Friend'}, invited`}
          overlay={<button type="button" className="ph-cancelinv" onClick={() => { sfx.pulse(); removeSampleInvite(p.userId); }}>Cancel</button>}>
          <PhShowcaseInvite label="Invited" sub={p.author ?? 'Friend'} />
        </PhShowcaseGhost>
      : <OpenSeat key={`open-${i}`} i={members.length + i} size={size} onOpen={onOpenSeat} optional={mode.id === 'group' && members.length + i === 3} />);
  }
  // THE ROW: Versus 1v1 is a duel (VS between), Group a 2 x 2 grid, Versus Duos two team columns split by the VS mark.
  // Your card's tabs (Avatar / Frame / Title / Card plate) hang below it; the row reserves their height (`phs-tabbed`).
  const rowClass = (mode.id === 'versus' ? 'phs-lineup duel' : mode.id === 'group' ? 'phs-lineup grid' : mode.id === 'vduos' ? 'phs-lineup teams' : 'phs-lineup')
    + (tabbed && !sideNav && members.some((m) => m.self) ? ' phs-tabbed' : '');
  const row: JSX.Element[] = mode.id === 'versus' && cards.length === 2
    ? [cards[0]!, <span key="vs" className="phs-vs" aria-hidden="true">VS</span>, cards[1]!]
    : mode.id === 'vduos' && cards.length === 4
    ? [
        <div key="a" className="phs-team"><span className="ph-pairlbl mine">Your team</span>{cards.slice(0, 2)}</div>,
        <span key="vs" className="phs-vs" aria-hidden="true">VS</span>,
        <div key="b" className="phs-team"><span className="ph-pairlbl rival">Rivals</span>{cards.slice(2)}</div>,
      ]
    : cards;

  const openModeDrawer = (): void => { sfx.pulse(); toSettings.current = true; setDrawerIsMode(true); setSideTab('settings'); setFriendsOpen(true); };
  const rule = versusRoom ? (versusRoom.options?.modifiers ?? [])[0] ?? null : modifier;
  const actions = (
    <div className="ph-actions">
      {!phone && vh.stands}
      {sideNav && (
        <button type="button" className="ph-modepick" aria-label={`Mode: ${mode.label}. Change`} onClick={openModeDrawer}>
          <img src={modeEmblemSrc(family.id)} alt="" draggable={false} decoding="sync" />
          <span><b>{family.label}</b>{family.subs.length > 1 && <small>{phNum(family.subs.find((x) => x.id === modeId)?.label ?? '')}</small>}</span>
          <i>Change</i>
        </button>
      )}
      <div className="ph-side">
        {vh.side}
        {/* PHONE: the saved game is one plain button in this clear row; the head row stays for the team and rules. */}
        {phone && savedRun && !versusRoom && <PhButton size="s" className="ph-phonecontinue" aria-label={`Continue your saved match, ${savedRunMode(savedRun)}`} onClick={() => { sfx.pulse(); continueRun(); }}>Continue {savedRunMode(savedRun)}</PhButton>}
        {inParty && !inGame && !versusRoom && (
          <PhButton onClick={() => { sfx.pulse(); if (duosRoom) void leaveDuosParty(); else setPartyDemo(false); }}>Leave party</PhButton>
        )}
      </div>
      {vh.start?.wait ? <div className="ph-start vsr-waitplate" role="status"><span>{startLabel}</span></div> : <button type="button" className="ph-start" disabled={!startOk} onClick={() => { if (!startOk) return; sfx.pulse(); onStart(); }}>
        <span>{startLabel}</span>
      </button>}
      {/* DESKTOP AUTO-UPDATE: "Update vX downloaded", under START while the main screen is up (R-UPDATE-NOTICE-SEEN-01). */}
      <UpdateReadyNotice />
      {/* THE PHONE APP: a newer game is available / downloading / ready, same plate and spot (R-MOBILE-UPDATE-01). */}
      <MobileUpdateNotice />
      <div className="ph-side ph-side-r">
        {/* On a phone the side panel is a drawer: the mode's settings are one press from START. */}
        {phone && !sideNav && !friendsOpen && modeHasSettings(modeId) && <PhButton size="s" onClick={openModeDrawer}>Options</PhButton>}
        {(note || issue) && !(phone && friendsOpen) && (
          <span className="ph-notes" role="status">
            {note && <span className="ph-note">{note}</span>}
            {issue && <span className="ph-note ph-issue">{issue}</span>}
          </span>
        )}
      </div>
    </div>
  );
  // THE SIDE PANEL: Friends | the mode's settings. Picking a mode with settings opens its tab once; Friends is a press away.
  // The family's name: Ranked and Versus keep their sub-mode choice here, at the top of the panel.
  const settingsTitle = family.label;
  // THE MODE DRAWER (desktop, R-PH-RAIL-03, owner 2026-12-04: "update the side panel for the other options like modes etc to
  // be more in our style"): the Friends drawer's language. Each section under a gold label and hairline; the mode's own card
  // (its emblem, name, line and plain facts) under the sub-mode choice; the rank as a card; the options as plate rows. A phone
  // keeps its drawer as it was.
  const desk = !phone;
  const group = (label: string): JSX.Element | null => (desk ? <RailGroup label={label} /> : null);
  const settings = modeHasSettings(modeId) ? (
    <div className={`ph-settings${desk ? ' phr-mode' : ''}`} key={modeId}>
      {sideNav && (
        <div className="ph-fams" role="tablist" aria-label="Mode">
          {families.map((f) => {
            const reason = familyReason(f);
            return (
              <button key={f.id} type="button" role="tab" aria-selected={f.id === family.id} aria-disabled={reason ? true : undefined} className={`ph-fam${f.id === family.id ? ' on' : ''}`}
                onClick={() => { if (reason) { sfx.deny(); setLockNote(reason); } else if (f.id !== family.id) pickFamily(f.id); }}>
                <img src={modeEmblemSrc(f.id)} alt="" draggable={false} decoding="sync" />{f.label}
              </button>
            );
          })}
        </div>
      )}
      {sideNav && lockNote && <div className="ph-famnote" role="status">{lockNote}</div>}
      {desk && family.subs.length > 1 && group('Mode')}
      {family.subs.length > 1 && (
        <div className="ph-submode">
          <PhSegmented size="l" label="Mode" value={modeId} onPick={pick} onLockedHover={versusRoom ? undefined : setHoverNote} onLocked={(reason) => { sfx.deny(); setLockNote(reason); }}
            options={family.subs.map((x) => ({ value: x.id, label: phNum(x.label), reason: lockReason(partyModeOf(x.id)) ?? undefined }))} />
        </div>
      )}
      {desk && <ModeCard mode={mode} emblem={modeEmblemSrc(family.id)} />}
      {family.id === 'ranked' && (desk ? <>{group('Your rank')}<RankCard rank={rank} /></> : (
        <PhPlate heading="Your rank" className="ph-rankplate">
          {rank ? <RankBar position={rank} /> : <span className="pho-hint">Play Ranked to earn your first medal.</span>}
        </PhPlate>
      ))}
      {mode.id === 'practice' && <>{group('Practice options')}<PracticePanel /></>}
      {mode.id === 'unranked' && <>{group(currentTrial()?.rankedTable ? 'Unranked' : 'Location Trial')}<UnrankedPanel trial={currentTrial()} /></>}
      {mode.id === 'gauntlet' && <>{group('Stages')}<GauntletPanel selected={stage} onSelect={setStagePick} /></>}
      {mode.party === 'rivals' && group('Room rules')}
      {mode.party === 'rivals' && <RoomRulesPanel hasMate={members.length > 1} room={versusRoom} me={homeMe()} modifier={modifier} onModifier={setModifier} name={roomName} onName={setRoomName}
        placeholder={hostName()} />}
      {/* A phone's spectators live here (the head shows only their count), so the card row keeps its size. */}
      {phone && vh.stands && <div className="vsr-drawerstands">{vh.stands}</div>}
    </div>
  ) : null;
  // NO FRIENDS TAB ON DESKTOP: the panel shows the mode's own tabs; Friends, Chat and Alerts come from the Command Rail
  // (R-PH-RAIL-01), which swaps what this docked drawer shows. A phone keeps the Friends tab: its panel is the friends drawer.
  const tab = settings ? (!phone && sideTab === 'friends' ? 'settings' : sideTab) : 'friends';
  const sideTabs = [...(phone ? [{ id: 'friends' as const, label: 'Friends' }] : []), ...(settings ? [{ id: 'settings' as const, label: <span className="ph-settab">{sideNav ? 'Mode' : phone ? settingsTitle : 'Options'}</span> }] : []),
    ...(mode.party === 'rivals' ? [{ id: 'rooms' as const, label: 'Open rooms' }] : [])];
  // THE DOCKED DRAWER (desktop, R-PH-RAIL-01): the rail's pick, else the mode's options (Friends where the mode has none).
  // Registered with the shell while the home is on screen, so the rail lights the right button and Escape returns here.
  const hasMode = !!settings;
  // Covered by a page, the Compendium or the Pack Shop, the panel is not on screen: the rail drops MODE (R-PH-RAIL-04).
  const shopOpen = usePhShell((s) => s.packShopDoor !== 0);
  const docked = homeDocked({ phone, pageOpen, bookOpen, shopOpen });
  useEffect(() => { setHomeDock(docked ? { mode: hasMode } : null); }, [docked, hasMode]);
  useEffect(() => () => setHomeDock(null), []);
  const railPick = usePhShell(railShown);
  const homeDefault = hasMode ? 'mode' as const : 'friends' as const;
  const deskPanel = phone ? 'mode' as const : !docked ? homeDefault : railPick ?? homeDefault;
  // SIDE PANEL SLIDE (owner 2026-11-06: "can we create a slide effect for when this changes too? like the new menu slides over it
  // from the right"; "make the navy solid, no opacity"; "this section [the tabs] wont slide at all, the area underneath will").
  // When the panel's page changes (its tab, the mode family, or the rail's drawer), the page under the header slides as one solid
  // navy sheet; the header holds still above it. DIRECTION ("when on the friends section and clicking ranked it should slide over
  // the friends section from the right. but then when clicking back to friends, it should unveil the friends section underneath"):
  // a page further right (a later tab, a later rail button) slides in OVER the old page; one further left is UNVEILED as the old
  // page slides off to the right. A mode change on the same tab slides in. A rail swap runs quicker (260 ms) than a tab change.
  // The old page is a copy taken in the render that changes it (the live DOM is still the old page then); it is inert and
  // removed when the slide ends. Transform only.
  // A NEW MODE FAMILY CLOSES THE PANEL AND OPENS IT AGAIN (owner 2026-12-11: "instead of the side bar swapping to the highlighted
  // subsection, can we have it fully close off to the side and then have the new section slide in? i want more eyes to it"): the WHOLE
  // panel, header and all, slides off to the right under the rail (a copy of the old panel), then the new one slides back in from
  // there. Every other change (a panel tab, a rail drawer) keeps the page slide above.
  // The close and the open are unhurried (owner 2026-12-11: "make the slight out and in slower").
  const SIDE_OUT_MS = 380, SIDE_IN_MS = 560, SIDE_LOCK_AT = 0.45; // LOCK_AT: how far through the slide-in the lock sounds
  const sideKey = `${deskPanel}:${tab}:${family.id}`;
  const sideBodyRef = useRef<HTMLDivElement>(null);
  const sidePrevKey = useRef(sideKey);
  const sideGhost = useRef<{ el: HTMLElement; top: number; left: number; width: number; height: number; back: boolean; quick: boolean; fromTabs: boolean } | null>(null);
  const SIDE_BURST = useMemo(() => Array.from({ length: 22 }, (_, i) => 2 + ((i * 43) % 96)), []);
  const SIDE_ORDER = ['friends', 'settings', 'rooms'] as const;
  const RAIL_ORDER = ['mode', 'friends', 'chat', 'alerts'] as const;
  if (sidePrevKey.current !== sideKey) {
    const [prevRail, prevTabRaw, prevFamily] = sidePrevKey.current.split(':') as [(typeof RAIL_ORDER)[number], string, string];
    const prevTab = prevTabRaw as (typeof SIDE_ORDER)[number];
    sidePrevKey.current = sideKey;
    const el = sideBodyRef.current;
    if (el && !phone) {
      const quick = prevRail !== deskPanel;
      const fromTabs = !quick && prevFamily !== family.id;
      const src = fromTabs ? el.parentElement ?? el : el;
      const g = src.cloneNode(true) as HTMLElement;
      g.classList.add('ph-ghost');
      g.setAttribute('aria-hidden', 'true');
      g.inert = true;
      sideGhost.current = { el: g, top: src.offsetTop, left: src.offsetLeft, width: src.offsetWidth, height: src.offsetHeight, quick, fromTabs,
        back: quick ? RAIL_ORDER.indexOf(deskPanel) < RAIL_ORDER.indexOf(prevRail) : SIDE_ORDER.indexOf(tab) < SIDE_ORDER.indexOf(prevTab) };
    }
  }
  useLayoutEffect(() => {
    const g = sideGhost.current;
    sideGhost.current = null;
    const body = sideBodyRef.current;
    const panel = body?.parentElement;
    if (!g || !body || !panel || typeof Element.prototype.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    Object.assign(g.el.style, { position: 'absolute', top: `${g.top}px`, left: `${g.left}px`, width: `${g.width}px`, height: `${g.height}px`, margin: '0', pointerEvents: 'none' });
    if (g.fromTabs && panel.parentElement) {
      // CLOSE, THEN OPEN: the old panel (the copy, laid exactly over the live one) leaves to the right; the live panel waits off to
      // the right and comes back once it has gone. The rail is drawn above both, so they pass under it.
      const OUT = SIDE_OUT_MS, IN = SIDE_IN_MS;
      Object.assign(g.el.style, { gridArea: 'auto', zIndex: '3' });
      panel.parentElement.appendChild(g.el);
      const out = g.el.animate([{ transform: 'none' }, { transform: 'translateX(100%)' }], { duration: OUT, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)', fill: 'forwards' });
      const back = panel.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: IN, delay: OUT, easing: 'cubic-bezier(0.2, 0.85, 0.25, 1)', fill: 'backwards' });
      out.onfinish = out.oncancel = () => g.el.remove();
      sfx.panelSlide(OUT / 1000, IN / 1000);
      // The lock sounds as the panel LOOKS home, not when its ease-out tail ends: the slide covers nearly all its
      // distance in its first half (owner 2026-12-12: "have the lock in occur earlier"). A cancelled slide (a second
      // pick mid-flight) never locks.
      const lock = window.setTimeout(() => sfx.panelLock(), OUT + IN * SIDE_LOCK_AT + 100);
      return () => { window.clearTimeout(lock); out.cancel(); back.cancel(); };
    }
    panel.classList.add('sliding');
    const ease = g.quick ? 'cubic-bezier(0.2, 0.8, 0.2, 1)' : 'cubic-bezier(0.25, 0.8, 0.3, 1)';
    const duration = g.quick ? 260 : 420;
    let run: Animation;
    if (g.back) {
      // Back toward the mode: the old page lies on top and slides off to the right, unveiling the new one.
      g.el.style.zIndex = '2';
      panel.insertBefore(g.el, body.nextSibling);
      run = g.el.animate([{ transform: 'none' }, { transform: 'translateX(100%)' }], { duration, easing: ease, fill: 'forwards' });
    } else {
      g.el.style.zIndex = '0';
      panel.insertBefore(g.el, body); // under the live page
      run = body.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration, easing: ease });
    }
    run.onfinish = run.oncancel = () => { g.el.remove(); panel.classList.remove('sliding'); };
    return undefined;
  }, [sideKey]);
  const rooms = <div className="ph-settings"><OpenRoomsPanel onBrowse={() => setLobbiesOpen(true)} /></div>;
  // THE PANEL ANSWERS THE TAB (owner 2026-12-11: "what are better ways that we can have players connect these two sections together?",
  // then "lets do 1, 2, and 3"). 1: the mode panel's header wears the picked tab's emblem, and (owner: "instead of underlining the
  // title in the side nav, can you have the aura/motes come out from the gold line beneat for that whole section?") the blue light and
  // the motes rise from the header's own gold line, across its whole width. 2: on a new family the header flares once after the page
  // has slid in (the glint and the panel's edge glow are both gone: "i dont like the one shot glint", "i dont like the inner glow").
  // 3: the whole panel closes off to the right and slides back in (the side panel slide above). One-shot, transform and opacity
  // only; none with reduced motion.
  const headEmblem = modeEmblemSrc(family.id);
  const modeHead = (
    <span className="ph-headlit">
      <span className="ph-emblem cut" aria-hidden="true">{headEmblem && <img src={headEmblem} alt="" draggable={false} decoding="sync" />}</span>
      <span>{settingsTitle}</span>
    </span>
  );
  const pulseFamily = useRef(family.id);
  useLayoutEffect(() => {
    if (pulseFamily.current === family.id) return undefined;
    pulseFamily.current = family.id;
    const root = rootRef.current;
    if (phone || !root || typeof Element.prototype.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    // THE PULSE: once the panel has closed and slid back in (the side panel slide above), the header's light flares once.
    const landed = SIDE_OUT_MS + SIDE_IN_MS - 60;
    const flare = root.querySelector<HTMLElement>('.ph-sidepanel .phr-dockhead > .ph-headflare')?.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 800, delay: landed, easing: 'ease-out' });
    // THE OUTSIDE EDGE (owner: "can we have the edge on the outside here pulse and then glow?"): as the panel lands, the light on its
    // outer edge swells to full, then settles to its resting glow (partyHome.css `.ph-sideedge`).
    const total = landed + 900;
    const edge = root.querySelector<HTMLElement>('.ph-sidepanel:not(.ph-ghost) > .ph-sideedge')?.animate(
      [{ opacity: 0 }, { opacity: 0, offset: landed / total }, { opacity: 1, offset: (landed + 180) / total }, { opacity: 0.85 }], { duration: total, easing: 'ease-out' });
    // ...and motes burst out of it, away from the panel (owner: "have motes pulse out when it first slides into place").
    const motes = [...root.querySelectorAll<HTMLElement>('.ph-sidepanel:not(.ph-ghost) > .ph-sideburst > i')].map((m, i) => {
      const dx = -(46 + ((i * 53) % 70)), dy = ((i * 37) % 41) - 26;
      return m.animate([{ opacity: 0, transform: 'translate(0, 0) scale(0.6)' }, { opacity: 1, transform: `translate(${dx * 0.3}px, ${dy * 0.3}px) scale(1)`, offset: 0.2 }, { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.4)` }],
        { duration: 900 + ((i * 131) % 500), delay: landed - 40 + ((i * 29) % 160), easing: 'cubic-bezier(0.15, 0.7, 0.3, 1)' });
    });
    return () => { flare?.cancel(); edge?.cancel(); for (const m of motes) m.cancel(); };
  }, [family.id, phone]);
  const deskTitle = deskPanel === 'mode' ? modeHead : deskPanel === 'chat' ? 'Chat' : deskPanel === 'alerts' ? 'Alerts' : 'Friends';
  const side = phone ? (
    <aside className={`ph-sidepanel drawer${sideNav && tab === 'settings' ? ' wide' : ''}`} aria-label="Side panel">
      {(sideTabs.length > 0 || phone) && (
        <div className="ph-sidetabs">
          <PhTabs label="Panel" value={tab} onChange={(t) => { sfx.pulse(); setSideTab(t); if (t === 'rooms') setLobbiesOpen(true); }} tabs={sideTabs} />
          <button type="button" className="ph-iconbtn ph-fclose" aria-label="Close" onClick={() => { sfx.pulse(); setFriendsOpen(false); }}><Icon name="chevron" /></button>
        </div>
      )}
      <div ref={sideBodyRef} className="ph-sidebody">
        {tab === 'friends' ? <PhFriends docked embedded /> : tab === 'rooms' ? rooms : settings}
      </div>
      {sideNav && tab === 'settings' && <PhButton variant="primary" size="l" className="ph-sideconfirm" onClick={() => { sfx.pulse(); setFriendsOpen(false); }}>Confirm</PhButton>}
    </aside>
  ) : (
    <aside className="ph-sidepanel phr-docked" aria-label="Side panel">
      <i className="ph-sideedge" aria-hidden="true" />
      <span className="ph-sideburst" aria-hidden="true">{SIDE_BURST.map((y, i) => <i key={i} className={i % 5 === 2 ? 'g' : undefined} style={{ top: `${y}%` }} />)}</span>
      {/* The header holds still while the page under it slides: the drawer's title, and Back to the mode where it can go back. */}
      <div className={`ph-sidetabs phr-dockhead${deskPanel === 'mode' ? ' lit' : ''}`}>
        {deskPanel === 'mode' && <><PhAura wide /><i className="ph-headflare" aria-hidden="true" /></>}
        <RailHead title={deskTitle} onClose={deskPanel !== homeDefault ? closeRail : undefined} closeLabel="Back to mode options" />
      </div>
      <div ref={sideBodyRef} className="ph-sidebody">
        {deskPanel === 'mode' ? (
          <>
            {sideTabs.length > 1 && <div className="phr-tabs"><PhTabs label="Panel" value={tab} onChange={(t) => { sfx.pulse(); setSideTab(t); if (t === 'rooms') setLobbiesOpen(true); }} tabs={sideTabs} /></div>}
            {tab === 'rooms' ? rooms : settings}
          </>
        ) : <RailBody id={deskPanel} head={false} />}
      </div>
    </aside>
  );
  return (
    <div ref={rootRef} className={`ph${phone ? ' phone' : ''}${pageOpen ? ' paged' : ''}${vh.dragging ? ' vsr-dragging' : ''}${lobbiesOpen ? ' vli-on' : ''}`} role="region" aria-label="Your party">
      {/* This bar is the hidden place-holder (the steady nav paints, and draws the Friends drawer); it never draws a drawer itself. */}
      <PhTopNav current="home" ownDrawer />

      <div ref={modesRef} className={`ph-modes${moreTabs ? ' more' : ''}`}>
        {!sideNav && <PhTabs label="Mode" value={family.id} onChange={pickFamily} onLockedHover={versusRoom ? undefined : setHoverNote} onLocked={(_id, reason) => { sfx.deny(); if (phone) setLockNote(reason); }}
          tabs={families.map((f) => ({ id: f.id, label: <ModeLabel id={f.id} label={f.label} />, reason: familyReason(f) ?? undefined }))} />}
        {/* A locked tab's reason takes the description's own line for a moment: it never covers the stage. */}
        {/* `headed`: the stage's head slot holds a plate (the team's name, a room's rule), so the line keeps its own row
            under the tabs and is never drawn on top of that plate (R-PARTY-CAPTION-01). */}
        {/* THE AETHER CUP PANEL (owner 2026-12-02, R-CUP-06): the Ranked tab's line under the tabs, Solo and Duos alike (both
            count). A locked tab's reason still takes the line for its moment. */}
        {family.id === 'ranked' && !lockNote && !(hoverNote && !versusRoom)
          ? <CupPanel compact={phone} />
          : <span className={`ph-desc${lockNote || (hoverNote && !versusRoom) ? ' locked' : ''}${teamLabel || (mode.party === 'rivals' && (versusRoom || rule)) ? ' headed' : ''}`} role={lockNote ? 'status' : undefined}>{lockNote ?? (versusRoom ? null : hoverNote) ?? mode.desc}</span>}
      </div>

      <main ref={stageRef} className="ph-stage" key={enterKey}>
        {/* The head slot: always the same height (the team plate, a saved game, a held room), so the cards never move. */}
        <div className="ph-stagehead">
        {phone && vh.stands}
        {/* The rule shows here only when it is not the usual one (Modifier: None says that once, in the panel). */}
        {!teamLabel && mode.party === 'rivals' && (versusRoom || rule) && (
          <div className="ph-team info">
            {/* (Unranked is said once, in the line above; the rule once, here.) */}
            {versusRoom && <span className="ph-teamlbl">{roomTitleOf(versusRoom.name, roomModeOf(versusRoom.options))}</span>}
            {rule && <span className="ph-teamname">{versusRuleName(rule)}</span>}
          </div>
        )}
        {teamLabel && (
          <div className="ph-team">
            <span className="ph-teamlbl">Your team</span>
            <span className="ph-teamname">{teamLabel}</span>
            {!inGame && (duosRoom ? account : demo) && (
              <PhButton variant="plate" size="s" aria-label="Rename team" onClick={() => { sfx.pulse(); setNameOpen(true); }}>Rename</PhButton>
            )}
          </div>
        )}
        {/* (Not inside a Versus room: Continue would leave it. The plate returns with the room gone.) */}
        {!phone && savedRun && !versusRoom && (
          <div className="ph-held">
            <div className="ph-heldrow">
              <span className="ph-heldtxt"><b>Saved match</b><span>{savedRunMode(savedRun)} · {titleContinueNote(savedRun.wave)}</span></span>
              <PhButton variant="primary" size="m" onClick={() => { sfx.pulse(); continueRun(); }}>Continue</PhButton>
              <button type="button" className="ph-heldtrash" aria-label="Quit your saved match" onClick={() => { sfx.pulse(); setConfirmQuit(true); }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4l1-2zM6 9h12l-1 11a2 2 0 0 1-2 1.9H9a2 2 0 0 1-2-1.9L6 9zm3.5 2v8H11v-8H9.5zm3.5 0v8h1.5v-8H13z" /></svg>
              </button>
            </div>
          </div>
        )}
        </div>
        {/* Both rows are showcase lineups: a held Versus room's seats (versusRoomHome.tsx, in seat order), else the Play lineup. */}
        {vh.row
          ? <div className={vh.rowClass} key={mode.id}>{vh.row}</div>
          : <div className={rowClass} key={mode.id}>{row}</div>}
        {actions}
      </main>

      {!phone && side}
      {phone && friendsOpen && <><div className="ph-fcatch" aria-hidden="true" onPointerDown={() => setFriendsOpen(false)} />{side}</>}

      {lobbiesOpen && mode.party === 'rivals' && (
        <VersusLobbyInspector onClose={() => setLobbiesOpen(false)}
          onCreate={() => { setLobbiesOpen(false); setSideTab('settings'); if (startOk && !vh.start) onStart(); }} />
      )}
      {vh.layers}
      {renameOpen && <ChangeNameDialog onClose={() => setRenameOpen(false)} />}
      {pickerOpen && <InvitePicker onClose={() => setPickerOpen(false)} />}
      {nameOpen && duosRoom && <TeamNamePanel room={duosRoom} me={me} name={teamName} onSaved={setTeamName} onClose={() => setNameOpen(false)} />}
      {nameOpen && !duosRoom && demo && <SampleRename name={demoTeam} fallback={defaultTeamName(members[0]!.name, 'Mike')} onSave={(n) => { setDemoTeam(n || null); setNameOpen(false); }} onClose={() => setNameOpen(false)} />}
      {confirmOverwrite && savedRun && (
        <PhDialog label="Replace your saved match?" eyebrow="Saved match" title="Start a new match?" onClose={() => setConfirmOverwrite(null)}
          actions={<>
            <PhButton variant="primary" size="l" onClick={() => { sfx.pulse(); const go = confirmOverwrite; setConfirmOverwrite(null); go(); }}>Start new match</PhButton>
            <PhButton size="l" onClick={() => { sfx.pulse(); setConfirmOverwrite(null); }}>Keep it</PhButton>
          </>}>
          <p>{withAbandonWarning(`This replaces your saved match (${savedRunMode(savedRun)}, ${titleContinueNote(savedRun.wave)}).`, savedRun)}</p>
        </PhDialog>
      )}
      {confirmQuit && savedRun && (
        <PhDialog label="Quit your saved match?" eyebrow="Saved match" title="Quit this match?" onClose={() => setConfirmQuit(false)}
          actions={<>
            <PhButton variant="primary" size="l" onClick={() => { sfx.pulse(); setConfirmQuit(false); clearRun(); }}>Quit match</PhButton>
            <PhButton size="l" onClick={() => { sfx.pulse(); setConfirmQuit(false); }}>Keep it</PhButton>
          </>}>
          <p>{withAbandonWarning(`Your saved match (${savedRunMode(savedRun)}, ${titleContinueNote(savedRun.wave)}) will be gone for good.`, savedRun)}</p>
        </PhDialog>
      )}
      {duosRoom && <DuosResultOverlay />}
    </div>
  );
}

/** The greyed-out Unranked tab's line while `UNRANKED_OPEN` is false (owner 2026-12-02: "just grey it out"). */
const UNRANKED_SOON = 'Unranked is coming soon.';

/** A mode tab's label: the mode's medallion (owner 2026-11-05: cut-outs, no frame), then its name. Gauntlet wears the Avenge
 *  gauntlet; the rest are the owner's mode medallions (apps/web/public/medallions/mode-*.webp). */
// Unranked wears the Practice medallion for now (Practice moved into Learn 2026-12-02); it has no art of its own yet.
const MODE_MEDALLION: Record<ModeFamilyId, string> = { ranked: 'mode-ranked', unranked: 'mode-practice', versus: 'mode-versus', gauntlet: 'avenge', learn: 'mode-learn' };
/** A mode family's painted emblem (the mode tabs' medallion). */
function modeEmblemSrc(id: ModeFamilyId): string | undefined {
  return (id === 'gauntlet' ? mechMedallionSrc('avenge') : `${import.meta.env.BASE_URL}medallions/${MODE_MEDALLION[id]}.webp`) ?? undefined;
}
function ModeLabel({ id, label }: { id: ModeFamilyId; label: string }): JSX.Element {
  const art = modeEmblemSrc(id);
  return (
    <span className="ph-modelbl">
      <span className="ph-emblem cut" aria-hidden="true">{art && <img src={art} alt="" draggable={false} decoding="sync" />}</span>
      <span>{phNum(label)}</span>
    </span>
  );
}

/** Versus: host a room, set its rules, then show the room screen. A failure stays on the home and says why. */
/** A Versus rule's name (the room's modifier). */
function versusRuleName(id: VersusModifierId): string { return versusModifierName(id); }

/** A saved run's mode, in player words. */
function savedRunMode(run: { mode?: string; queue?: string } | null | undefined): string {
  const m = run?.mode;
  return m === 'lobby' ? (run?.queue === 'unranked' ? 'Unranked' : 'Ranked') : m === 'practice' ? 'Practice' : m === 'tutorial' ? 'Learn' : m === 'gauntlet' ? 'Gauntlet' : m === 'versus' ? 'Versus' : 'Game';
}

/** The sample party's Rename: a small window with the team name field (DEV, no server). */
const NAME_PROBLEM: Record<string, string> = {
  name_length: 'A team name is 2 to 16 characters.',
  name_chars: 'Use letters, numbers and single spaces only.',
};
/** The sample party's Rename: the server's own rule (teamNameProblem), Enter saves, an empty field keeps the default. */
function SampleRename({ name, fallback, onSave, onClose }: { name: string | null; fallback: string; onSave: (n: string) => void; onClose: () => void }): JSX.Element {
  const [v, setV] = useState(name ?? '');
  const problem = v.trim() ? teamNameProblem(v) : null;
  const save = (): void => { if (problem) return; sfx.pulse(); onSave(v.trim()); };
  return (
    <PhDialog label="Team name" title="Team name" onClose={onClose}
      actions={<>
        <PhButton variant="primary" size="l" disabled={!!problem} onClick={save}>Save</PhButton>
        <PhButton size="l" onClick={() => { sfx.pulse(); onClose(); }}>Cancel</PhButton>
      </>}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <PhField label="Name" value={v} placeholder="Your two names" maxLength={TEAM_NAME_MAX} showCount autoFocus={!isPhone()} onChange={(e) => setV(e.target.value)}
          error={problem ? NAME_PROBLEM[problem] : undefined} hint="Leave it empty to use your two names. Either teammate can rename between games." />
      </form>
    </PhDialog>
  );
}

/** Open a Versus room behind this screen: the host seated, the rules set. Nothing navigates; the card row IS the room. */
async function hostVersus(options: VersusRoomOptions, name: string): Promise<void> {
  await createRoom(name.slice(0, 40));
  if (!useVersus.getState().room) return;
  await setRoomOptions(options);
  await takeSeat('p1'); // the host sits in the first seat (a room opens with its host in the stands)
}

/** The invite picker an open seat opens: the online friends with Invite (the one friends list, in a window). */
function InvitePicker({ onClose }: { onClose: () => void }): JSX.Element {
  return (
    <PhDialog label="Invite a friend" title="Invite a friend" onClose={onClose}
      actions={<PhButton onClick={() => { sfx.pulse(); onClose(); }}>Done</PhButton>}>
      <div className="ph-picker"><PhFriends docked picker /></div>
    </PhDialog>
  );
}

/** The open card whose menu a press may land in without closing it (the outside-press close skips it; kit/PhShowcaseCard.tsx). */
export { OPEN_CARD_SELECTOR };

/** The card's menu opens to its RIGHT for the lineup's left column (the screen edge is on its left); every other card's opens
 *  to its left. Marked by a class from the card's POSITION (`ph-menuright`), not by structural selectors, so a wrapper (the
 *  Versus room's drag handle) or an open-seat sibling never flips it. Group's 2 x 2 has two left-column cards (0, 2); Versus
 *  Duos' left team column two (0, 1); every other row only its first card. */
export function menuRightAt(modeId: string, i: number): boolean {
  return modeId === 'group' ? i % 2 === 0 : modeId === 'vduos' ? i < 2 : i === 0;
}

/** The card size for a lineup of `seats` (filled and open): one seat full, two half, three or four compact. */
export function cardSizeFor(seats: number): PhCardSize {
  return seats <= 1 ? 'full' : seats === 2 ? 'half' : 'compact';
}

/** Mirroring is by POSITION (spec "Layouts per mode"): the card right of the VS mark in Versus 1v1 and the right-hand column in
 *  Versus Duos face the VS mark. A mode with no VS mark never mirrors. */
export function mirroredAt(modeId: string, i: number): boolean {
  return modeId === 'versus' ? i === 1 : modeId === 'vduos' ? i >= 2 : false;
}

/** A member's showcase card: the portrait, then the mode, name, title (or level) and rank; Ready / In game on the others'
 *  cards. Pressing it opens its small menu. Your own card carries its cosmetics tabs underneath (OWN_CARD_TABS). */
function LineupCard({ m, i, size, eyebrow, phone, tabs, leader, showState, youLabel, rival, mirrored, menuRight, menuOpen, onToggleMenu, menu, onPick, onArt, onTitle, onRank }: {
  m: Member; i: number; size: PhCardSize; eyebrow: string; phone: boolean; /** Your card carries its cosmetics tabs (not on a phone: too small to press there). */ tabs: boolean; leader: boolean; showState: boolean; youLabel: boolean; rival?: boolean; mirrored: boolean; menuRight: boolean;
  menuOpen: boolean; onToggleMenu: () => void; menu: { label: string; run?: () => void; soon?: boolean }[]; onPick: (run: () => void) => void;
  /** Press zones (kit PhShowcaseCard): the art, the title and the rank box each run their own action. */
  onArt?: () => void; onTitle?: () => void; onRank?: () => void;
}): JSX.Element {
  const art = phone ? heroThumb(m.art) : m.art;
  const overlay = menuOpen ? (
    <div className="ph-cardmenu" role="menu" aria-label={`${m.name} options`}>
      {menu.map((it) => (
        <button key={it.label} type="button" role="menuitem" className="ph-menuitem" disabled={!it.run}
          onClick={() => { if (it.run) onPick(it.run); }}>
          <span>{it.label}</span>{it.soon && <span className="ph-soon">Soon</span>}
        </button>
      ))}
    </div>
  ) : null;
  return (
    <PhShowcaseCard size={size} index={i} label={`${m.self ? 'You' : m.name}. Options`} name={m.name} art={art} eyebrow={eyebrow}
      titleId={m.titleId} fallbackLine={m.level != null ? `Level ${m.level}` : null} rank={m.rank} mine={m.self} rival={rival} mirrored={mirrored}
      badge={leader ? <PhLeaderBadge /> : undefined} youLabel={youLabel}
      band={showState ? <PhShowcaseBand tone={m.state}>{m.state === 'in_game' ? 'In game' : 'Ready'}</PhShowcaseBand> : undefined}
      onClick={onToggleMenu} onArt={onArt} onTitle={onTitle} onRank={onRank} haspopup expanded={menuOpen} overlay={overlay} under={m.self && tabs ? OWN_CARD_TABS : undefined}
      className={menuRight ? 'ph-menuright' : undefined} />
  );
}

/** An open seat: points at the friends list (invite from there). */
function OpenSeat({ i, size, onOpen, optional }: { i: number; size: PhCardSize; onOpen: () => void; optional?: boolean }): JSX.Element {
  return (
    <PhShowcaseGhost size={size} index={i} onClick={onOpen} label="Open seat. Invite a friend from your friends list">
      <PhShowcaseInvite sub={optional ? 'Optional seat' : undefined} />
    </PhShowcaseGhost>
  );
}
