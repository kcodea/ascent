/** The SETTINGS page (a sidebar page since 2026-10-29, R-ESC-SIDEBAR-01; it was the centred Esc modal before). Trimmed
 *  to what players actually need: combat pacing (first, owner ask 2026-10-08), audio (the MASTER row always shown, and an "Advanced Controls" button since 2026-10-08 that expands
 *  three channels, each a slider + mute: Game sounds (sfx.ts), Music (music.ts) and the Announcer (announcer.ts);
 *  collapsed by default, its open state remembered in localStorage), the opponent-cosmetics switch, the effects
 *  frame cap, and — in the Electron shell only — a fullscreen toggle + Quit game (see
 *  `desktop.ts`; the web build has no shell to close).
 *
 *  LAYOUT RULES (owner asks 2026-10-08): a button is only as wide as its label and carries nothing else; any
 *  explanation is a note on the same line, to the button's right.
 *  An on/off setting is a row with a toggle SWITCH (red track off, knob left; green track on, knob right), never a
 *  checkmark. A pick-one setting is a dropdown (`SettingSelect`), not a row of buttons.
 *
 *  The ARENA BOARD PICKER is gone (owner ask 2026-08-22). It offered three backdrops; the game ships one, and
 *  `boardConfig.ts` — whose only consumers were this menu and a side-effect import — was retired with it, so
 *  the stylesheet's `--board` is now the single source of the arena art. Resolution and board dimming went the
 *  same way in 2026-07-14. The HUD's quick-mute sits behind the enemy frame, so the dependable audio controls
 *  live here, one Escape away in any game. */

import { Fragment, lazy, Suspense, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { shownSpectatingRows, useSpectatingGroups } from './live/spectatingSettings';
import { setDmDnd, setDmInGame, useDmPopPrefs } from './friends/dm/dmInGame';
import { isDesktop, quitGame, toggleFullscreen } from './desktop';
import { getVolume, isMuted, setVolume, sfx, toggleMute } from './sfx';
import { getMusicVolume, isMusicMuted, setMusicVolume, toggleMusicMute } from './music';
import { getAnnouncerVolume, isAnnouncerMuted, setAnnouncerVolume, toggleAnnouncerMute } from './announcer';
import { getMasterVolume, isMasterMuted, setMasterVolume, toggleMasterMute } from './audio/master';
import { useGame } from './store';
import { FPS_CAP_OPTIONS, fpsCapLabel } from './fpsCap';
import { BACKDROPS, BACKDROP_IDS, getBackdrop, setBackdrop, type BackdropId, backdropThumbUrl } from './backdrop';
import { perfThresholds } from './perfMonitor';
import { MenuMedal } from './menuIcons';
import { MenuSidebar, SidebarHost } from './MenuSidebar';
import { setSpectatorEmotesOn, useSpectatorEmotePrefs } from './versus/spectatorEmotes';
import { setFilterMessages, setShowActivity, useFriendsPrefs } from './friends/friendsPrefs';
import { setLobbyChatEnabled, setSpectatorMessagesOn, useLobbyChat } from './lobbyChat/lobbyChatStore';
import { setLobbyRevealEnabled, useLobbyRevealEnabled } from './lobbyReveal/lobbyRevealStore';
import { reactiveCursorReady, setReactiveCursorEnabled, useReactiveCursorEnabled } from './reactiveCursor/reactiveCursor';
import { setBoardTierBadgesOn, useBoardTierBadgesOn } from './boardTierBadges';
import { TIER_BADGE_STYLES, TIER_BADGE_STYLE_LABELS, setTierBadgeStyle, tierBadgePreviewFile, useTierBadgeStyle } from './tierBadgeStyle';
import { MINION_FRAME_STYLES, MINION_FRAME_STYLE_LABELS, minionFramePreviewFile, setMinionFrameStyle, useMinionFrameStyle } from './minionFrameStyle';
import { publicArt } from './phoneArt';
import { setAchievementPopupsOn, useAchievementPopupsOn } from './progression/achievementToastPrefs';
import { isTouchDevice, touchText } from './touchInput';
import { TOUCH_UI_LABEL, TOUCH_UI_SIZES, setTouchUiSize, touchUi, type TouchUiSize } from './touchUi';
import { PHONE_DIAG_FLAGS, PHONE_GPU, activeDiagLabel, saveDiagFlags, storedDiagFlags, type PhoneDiagFlags } from './phoneDiag';
import { usePartyHome } from './partyHome/partyHomeFlag';
import { watchIntro } from './introFilm';

/** The app shell's version of the page (party home prototype, DEV only; lazy and null in production, like the top nav). */
const PhSettings = lazy(() => import('./partyHome/pages/PhSettings').then((m) => ({ default: m.PhSettings })));

/** THE SETTINGS PAGE (owner 2026-10-29, R-ESC-SIDEBAR-01: "have the settings panel at the bottom baked into a normal
 *  'window' just like these other pages are"). A sidebar page like Collection: the menu rail on the left with Settings
 *  current, the page title, and every section below, on the main menu and inside the in-game menu alike. Leaving a game
 *  (Save & Quit, Concede, Leave replay, ...) is no longer here: it sits at the foot of the in-game sidebar
 *  (`gameMenuParts.tsx`). Mounted only while open (the store's `settingsOpen`), like every page. */
export function SettingsPage() {
  const show = useGame((s) => s.settingsOpen);
  const shell = usePartyHome();
  if (!show) return null;
  // THE APP SHELL (party home prototype, DEV switch): the top nav (MenuSidebar swaps it in) over the shell's own page.
  if (shell && PhSettings) {
    return (
      <SidebarHost className="lbpage set-page ph-shellpage">
        <MenuSidebar current="settings" />
        <Suspense fallback={null}><PhSettings /></Suspense>
      </SidebarHost>
    );
  }
  return (
    <SidebarHost className="lbpage set-page">
      <MenuSidebar current="settings" />
      <div className="lbtopbar">
        <div className="lbtitle">
          <MenuMedal name="settings" />
          <span className="esch disp">Settings</span>
        </div>
      </div>
      <div className="lbscroll">
        <SettingsPanel />
      </div>
    </SidebarHost>
  );
}

/** Every setting, in its sections (the body of the Settings page). */
export function SettingsPanel() {
  // ACCOUNT row (owner ask 2026-09-21): Sign in / Sign out moved here from the Title's top-right chip. The
  // AccountPanel only ever renders over the Title (its own gate), so the Sign-in button is offered on the title
  // and in-game the row just says where to go; Sign out is safe anywhere (it only resets the local identity).
  const onTitle = useGame((s) => s.showTitle);
  const account = useGame((s) => s.account);
  const signOutAccount = useGame((s) => s.signOutAccount);
  const openAccountPanel = useGame((s) => s.openAccountPanel);
  const signedIn = !account.anonymous && !!account.email;
  // TOUCH UI SIZE (owner 2026-10-18, R-TOUCH-UISCALE-01): a local preference, offered on touch devices only.
  const touchDevice = isTouchDevice();
  const [touchSize, setTouchSize] = useState<TouchUiSize>(() => touchUi().size);
  const [backdrop, setBackdropPick] = useState<BackdropId>(getBackdrop);
  // Audio is owned by sfx.ts (persisted to localStorage); mirror it into local state so the slider +
  // mute button re-render as they change. Dragging the slider previews the level on release.
  const [vol, setVol] = useState(getVolume());
  const [muted, setMuted] = useState(isMuted());
  const [musicVol, setMusicVol] = useState(getMusicVolume());
  const [musicMuted, setMusicMuted] = useState(isMusicMuted());
  const [announcerVol, setAnnouncerVol] = useState(getAnnouncerVolume());
  const [announcerMuted, setAnnouncerMuted] = useState(isAnnouncerMuted());
  const [masterVol, setMasterVol] = useState(getMasterVolume());
  const [masterMuted, setMasterMuted] = useState(isMasterMuted());
  // ADVANCED CONTROLS (owner asks 2026-09-23, 2026-10-08): Master always shows; one button expands / collapses the
  // three channels under it. Collapsed by default; the choice is remembered per browser.
  const [audioOpen, setAudioOpen] = useState(readAudioPanelOpen);
  const toggleAudioPanel = (): void => {
    const next = !audioOpen;
    setAudioOpen(next);
    try { localStorage.setItem(AUDIO_PANEL_KEY, next ? '1' : '0'); } catch { /* ignore */ }
    sfx.pulse();
  };
  // Combat pacing — how fast the combat replay animates (owner moved this here from the in-combat HUD
  // 2026-08-11). Live store value; the arena's beat clock + CSS read it.
  const combatSpeed = useGame((s) => s.combatSpeed);
  const setCombatSpeed = useGame((s) => s.setCombatSpeed);
  const combatRampUp = useGame((s) => s.combatRampUp);
  const setCombatRampUp = useGame((s) => s.setCombatRampUp);
  // SKINS (owner 2026-09-28): an OPPONENT-only display switch. Your own equipped skins always show.
  const showOpponentSkins = useGame((s) => s.showOpponentSkins);
  // SPECTATOR EMOTES (owner 2026-10-16, R-SPECTATE-EMOTE-01): on by default; off hides every spectator's emote.
  const spectatorEmotesOn = useSpectatorEmotePrefs((s) => s.on);
  const showActivity = useFriendsPrefs((s) => s.showActivity);
  const filterMessages = useFriendsPrefs((s) => s.filterMessages);
  const lobbyChatOn = useLobbyChat((s) => s.enabled);
  const spectatorMsgs = useLobbyChat((s) => s.spectatorMsgs);
  const spectating = useSpectatingGroups();
  const dmPrefs = useDmPopPrefs();
  const lobbyRevealOn = useLobbyRevealEnabled();
  const reactiveCursorOn = useReactiveCursorEnabled();
  const achPopupsOn = useAchievementPopupsOn();
  const boardTiersOn = useBoardTierBadgesOn();
  const tierStyle = useTierBadgeStyle();
  const frameStyle = useMinionFrameStyle();
  const setShowOpponentSkins = useGame((s) => s.setShowOpponentSkins);
  const fpsCap = useGame((s) => s.fpsCap);
  const setFpsCap = useGame((s) => s.setFpsCap);
  const displayHz = perfThresholds().refreshHz;
  // Desktop only (see desktop.ts): the browser build has no shell to close. Two-tap confirm —
  // closing the app mid-run is the most destructive button in here.
  const [confirmQuit, setConfirmQuit] = useState(false);

  return (
      <div className="escpanel">
        {/* TWO COLUMNS on the Settings page (owner 2026-10-30: "i need the settings menu to be contained within the bounds
            of my screen without scrolling"): Combat, Audio and Cosmetics on the left; Friends onward on the right.
            styles.css sets the columns side by side on the page; anywhere else (and on touch) they simply stack. */}
        <div className="esccol">
        {/* COMBAT leads the settings (owner ask 2026-10-08): the speed is the one players reach for mid-run. */}
        <div className="escsec">Combat</div>
        <div className="escvol">
          <span className="evl">{combatRampUp ? 'Start speed' : 'Speed'}</span>
          <input
            type="range"
            min={0.5}
            max={5}
            step={0.1}
            value={combatSpeed}
            aria-label="Combat replay speed"
            onChange={(e) => setCombatSpeed(Number(e.target.value))}
          />
          <span className="evv">{combatSpeed.toFixed(1)}×</span>
        </div>
        <ToggleRow
          label="Auto-ramp speed"
          note="Long fights speed up, then ease back down for the finish."
          on={combatRampUp}
          onToggle={() => { setCombatRampUp(!combatRampUp); sfx.pulse(); }}
        />
        <div className="escsec">Audio</div>
        {/* MASTER (owner ask 2026-09-26) scales every channel (audio/master.ts); its mute leaves the channel mutes as
            they are. Under it, ADVANCED CONTROLS opens the three channels: "Game sounds" is the SFX level (sfx.ts),
            "Music" the background music (music.ts), "Announcer" the voice lines (announcer.ts). Each row is its
            slider + its mute; none touches another. */}
        <div className="escaudio">
          <AudioChannel
            label="Master"
            volume={masterVol}
            muted={masterMuted}
            onVolume={(v) => { setMasterVol(v); setMasterVolume(v); }}
            onRelease={() => sfx.buy()}
            onToggleMute={() => { const m = toggleMasterMute(); setMasterMuted(m); if (!m) sfx.pulse(); }}
          />
          <button
            className={`escbtn escdisclose pressable${audioOpen ? ' open' : ''}`}
            onPointerDown={toggleAudioPanel}
            aria-expanded={audioOpen}
            aria-controls="esc-audio-panel"
          >
            <span className="ebl">Advanced Controls</span>
            <svg className="escchev" viewBox="0 0 16 16" aria-hidden><path d="M3.5 6l4.5 4.5L12.5 6" /></svg>
          </button>
          {audioOpen && (
            <div className="escaudio-adv" id="esc-audio-panel">
              <AudioChannel
                label="Game sounds"
                volume={vol}
                muted={muted}
                onVolume={(v) => { setVol(v); setVolume(v); }}
                onRelease={() => sfx.buy()}
                onToggleMute={() => setMuted(toggleMute())}
              />
              <AudioChannel
                label="Music"
                volume={musicVol}
                muted={musicMuted}
                onVolume={(v) => { setMusicVol(v); setMusicVolume(v); }}
                onToggleMute={() => { setMusicMuted(toggleMusicMute()); sfx.pulse(); }}
              />
              <AudioChannel
                label="Announcer"
                volume={announcerVol}
                muted={announcerMuted}
                onVolume={(v) => { setAnnouncerVol(v); setAnnouncerVolume(v); }}
                onToggleMute={() => { setAnnouncerMuted(toggleAnnouncerMute()); sfx.pulse(); }}
              />
            </div>
          )}
        </div>
        {/* One switch for EVERY opponent cosmetic (2026-09-28): their skins and, since hero attacks became cosmetics,
            the attack they strike you with. Same stored setting (`showOpponentSkins`), renamed to say so. */}
        <div className="escsec">Cosmetics</div>
        <ToggleRow
          label="Show opponent cosmetics"
          note="Off shows other players in their default art and hero attack. Your own cosmetics always show."
          on={showOpponentSkins}
          onToggle={() => { setShowOpponentSkins(!showOpponentSkins); sfx.pulse(); }}
        />
        {/* REACTIVE CURSOR (owner 2026-11-27, R-CURSOR-REACTIVE-01): the cursor wears your board's main tribe. Saved on this device. */}
        {reactiveCursorReady() && <ToggleRow
          label="Reactive Cursor"
          note="Your cursor takes the look of the tribe you have the most of on your board. A tie goes to the leftmost."
          on={reactiveCursorOn}
          onToggle={() => { setReactiveCursorEnabled(!reactiveCursorOn); sfx.pulse(); }}
        />}
        <ToggleRow
          label="Spectator emotes"
          note={`Off hides the emotes of people watching your game. ${touchText('Right-click', 'Tap and hold')} a spectator in the top left to mute just them.`} /* R-TOUCH-WORDING-01 */
          on={spectatorEmotesOn}
          onToggle={() => { setSpectatorEmotesOn(!spectatorEmotesOn); sfx.pulse(); }}
        />
        {/* LOBBY CHAT (owner 2026-10-30, R-LOBBY-CHAT-01): off hides the game's chat entirely. Saved on this device. */}
        <ToggleRow
          label="Lobby chat"
          note="The chat for everyone in a game: players and spectators. Off hides it."
          on={lobbyChatOn}
          onToggle={() => { setLobbyChatEnabled(!lobbyChatOn); sfx.pulse(); }}
        />
        {/* R-LOBBY-CHAT-OPTIN-01 (owner 2026-12-03): OFF by default. */}
        <ToggleRow
          label="Let spectators message me during games"
          note="Off, you never see messages from people watching your game. Other players in a Versus game still chat with you."
          on={spectatorMsgs}
          onToggle={() => { setSpectatorMessagesOn(!spectatorMsgs); sfx.pulse(); }}
        />
        </div>
        <div className="esccol">
        {/* FRIENDS (owner 2026-10-29, R-FRIENDS-ACTIVITY-01): what friends see on my row. Saved on this device. */}
        {/* SPECTATING (owner 2026-12-03, R-SPECTATE-PREFS-01): the same rows as the shell's Social tab. */}
        {spectating.map((g) => (
          <Fragment key={g.id}>
            <div className="escsec">{g.title}</div>
            {shownSpectatingRows(g).map((r) => <ToggleRow key={r.id} label={r.label} note={r.note} on={r.on} onToggle={r.onToggle} />)}
          </Fragment>
        ))}
        <div className="escsec">Friends</div>
        <ToggleRow
          label="Show friends what I'm doing"
          note="Off shows friends only Online, or In a game with its mode."
          on={showActivity}
          onToggle={() => { setShowActivity(!showActivity); sfx.pulse(); }}
        />
        {/* DIRECT MESSAGES IN A GAME (R-DM-INGAME-01): the bubble, and Do not disturb. Saved on this device. */}
        <ToggleRow label="Show direct messages in game" note="In a game, a message pops up as a speech bubble at the top. Off, it only counts on the Friends button." on={dmPrefs.inGame}
          onToggle={() => { setDmInGame(!dmPrefs.inGame); sfx.pulse(); }} />
        <ToggleRow label="Do not disturb" note="No message pop-ups anywhere. Messages still arrive and count as unread." on={dmPrefs.dnd}
          onToggle={() => { setDmDnd(!dmPrefs.dnd); sfx.pulse(); }} />
        {/* DIRECT MESSAGES (R-DM-04): masks swear words and slurs in messages I read. Saved on this device. */}
        <ToggleRow
          label="Filter bad words in messages"
          note="Hides swear words and slurs in messages from friends and in lobby chat."
          on={filterMessages}
          onToggle={() => { setFilterMessages(!filterMessages); sfx.pulse(); }}
        />
        {/* BOARD BACKDROP (owner 2026-10-28): what lies behind the board. Each option is a preset tuned in the Layout Lab
            (backdrop.ts); the pick is saved on this device and applies at once. */}
        <div className="escsec">Board</div>
        <div className="escvol escselectrow">
          <span className="evl" id="esc-backdrop-label">Board backdrop</span>
          <SettingSelect
            labelledBy="esc-backdrop-label"
            columns={2}
            value={backdrop}
            options={BACKDROP_IDS.map((id) => ({ value: id, label: BACKDROPS[id].label, thumb: backdropThumbUrl(id) }))}
            onChange={(id) => { if (id !== backdrop) { setBackdropPick(id); setBackdrop(id); sfx.pulse(); } }}
          />
        </div>
        {/* MINION FRAME STYLE (owner 2026-12-09, R-MINION-FRAME-STYLE-01): the thin ring or the Classic oval. Saved on this device. */}
        <div className="escvol escselectrow">
          <span className="evl" id="esc-framestyle-label">Minion frames</span>
          <SettingSelect
            labelledBy="esc-framestyle-label"
            value={frameStyle}
            options={MINION_FRAME_STYLES.map((st) => ({ value: st, label: MINION_FRAME_STYLE_LABELS[st], thumb: publicArt(minionFramePreviewFile(st)) }))}
            onChange={(st) => { if (st !== frameStyle) { setMinionFrameStyle(st); sfx.pulse(); } }}
          />
        </div>
        {/* TIER MEDALLION STYLE (owner 2026-12-03, R-TIER-BADGE-STYLE-01): which art draws the tier. Saved on this device. */}
        <div className="escvol escselectrow">
          <span className="evl" id="esc-tierstyle-label">Tier medallions</span>
          <SettingSelect
            labelledBy="esc-tierstyle-label"
            value={tierStyle}
            options={TIER_BADGE_STYLES.map((st) => ({ value: st, label: TIER_BADGE_STYLE_LABELS[st], thumb: publicArt(tierBadgePreviewFile(st)) }))}
            onChange={(st) => { if (st !== tierStyle) { setTierBadgeStyle(st); sfx.pulse(); } }}
          />
        </div>
        {/* TIER MEDALLIONS ON THE BOARD (owner 2026-12-02, R-TIER-BADGE-BOARD-02). Off by default. Saved on this device. */}
        <ToggleRow
          label="Board tier medallions"
          note={'Shows each minion\x27s tier medallion on your warband in the Shop too. Off shows it only on Shop and hand cards.'}
          on={boardTiersOn}
          onToggle={() => { setBoardTierBadgesOn(!boardTiersOn); sfx.pulse(); }}
        />
        {/* THE LOBBY REVEAL (owner 2026-10-31): the game-start line-up of every hero, flown to the rail. Saved on this device. */}
        <ToggleRow
          label="Lobby reveal"
          note="Shows every player's hero at the start of a game, then builds the rail."
          on={lobbyRevealOn}
          onToggle={() => { setLobbyRevealEnabled(!lobbyRevealOn); sfx.pulse(); }}
        />
        {/* ACHIEVEMENT POP-UPS (owner 2026-11-20, R-ACH-TOAST-01): the toast as each achievement is earned. Saved on this device. */}
        <ToggleRow
          label="Achievement pop-ups"
          note="Shows each achievement as you earn it, sliding in from the left."
          on={achPopupsOn}
          onToggle={() => { setAchievementPopupsOn(!achPopupsOn); sfx.pulse(); }}
        />
        <div className="escsec">Performance</div>
        {/* EFFECTS FRAME CAP (owner ask 2026-09-04; a dropdown named "Max Frame Rate" since 2026-10-08). Caps the Pixi
            effects + GSAP clocks ONLY — CSS (hover, drag, fly-ins, floats, the wipe) runs at the display refresh and the
            app has no lever over it (Electron caps frame rate for offscreen windows only). The owner expected a
            whole-game 60 fps on a 360 Hz display and saw no change, hence the note pointing at the GPU driver's per-app
            limit. An option above the display's refresh does nothing — the window is vsynced. "Display" = uncapped. */}
        <div className="escvol escselectrow">
          <span className="evl" id="esc-fps-label">Max Frame Rate</span>
          <SettingSelect
            labelledBy="esc-fps-label"
            value={fpsCap}
            options={FPS_CAP_OPTIONS.map((cap) => ({
              value: cap,
              label: fpsCapLabel(cap, displayHz),
              dim: cap > 0 && displayHz > 0 && cap > displayHz + 1,
            }))}
            onChange={(cap) => { if (fpsCap !== cap) { setFpsCap(cap); sfx.pulse(); } }}
          />
        </div>
        {/* A phone or tablet has no GPU driver panel, so the touch wording drops that advice (R-TOUCH-WORDING-01). */}
        <div className="escnote">{touchText(
          "Caps combat effects and card motion only. The rest of the game runs at your display's refresh. To cap the whole game, use your GPU driver's per-app frame limit. Options above your display's refresh have no effect.",
          "Caps combat effects and card motion only. The rest of the game runs at your screen's refresh. Options above your screen's refresh have no effect.",
        )}</div>
        {touchDevice && (
          <>
            <div className="escsec">Display</div>
            <div className="escvol escselectrow">
              <span className="evl" id="esc-touchui-label">Touch UI size</span>
              <SettingSelect
                labelledBy="esc-touchui-label"
                value={touchSize}
                options={TOUCH_UI_SIZES.map((sz) => ({ value: sz, label: TOUCH_UI_LABEL[sz] }))}
                onChange={(sz) => { if (sz !== touchSize) { setTouchSize(sz); setTouchUiSize(sz); sfx.pulse(); } }}
              />
            </div>
            <div className="escnote">Makes buttons, tabs and text bigger on a phone or tablet.</div>
          </>
        )}
        {/* PHONE DIAGNOSTICS (R-TOUCH-GPU-MEMORY-01): switches for finding what crashes the owner's iPhone, read through
            the crash log. A Home Screen app takes no query string and keeps its own storage, so they live here. They are
            read once at launch: a change applies after Reload. Phones only (the LITE_ART path), never desktop. */}
        {touchDevice && PHONE_GPU && <PhoneDiagnostics />}
        {/* Desktop shell only. The run is saved continuously, so closing the app loses nothing — but it is
            still the one button that ends the session, hence the confirm. */}
        {isDesktop() && (
          <>
            <div className="escsec">Game</div>
            <ActionButton
              label="Toggle fullscreen"
              note="Borderless fullscreen by default. F11 does the same."
              onPress={() => { toggleFullscreen(); }}
            />
            <ActionButton
              label={confirmQuit ? 'Tap again to quit' : 'Quit game'}
              note="Closes ASCENT. Your run stays saved."
              danger={confirmQuit}
              onPress={() => { if (!confirmQuit) { setConfirmQuit(true); return; } quitGame(); }}
            />
          </>
        )}
        {onTitle && (
          <>
            <div className="escsec">Intro</div>
            <ActionButton label="Watch intro" note="Plays the opening film again." onPress={() => { sfx.pulse(); watchIntro(); }} />
          </>
        )}
        <div className="escsec">Account</div>
        {signedIn ? (
          <ActionButton
            label="Sign out"
            note={`Signed in as ${account.email}`}
            onPress={() => { sfx.pulse(); void signOutAccount(); }}
          />
        ) : onTitle ? (
          <ActionButton
            label="Sign in"
            note="Save your progress. Email only, no password."
            // The account panel paints over the page (z 540 vs 470); the page stays under it.
            onPress={() => { sfx.pulse(); openAccountPanel(); }}
          />
        ) : (
          <div className="escnote">Not signed in. Sign in from the main menu to keep your progress across devices.</div>
        )}
        </div>
      </div>
  );
}

const AUDIO_PANEL_KEY = 'ascent.audiopanel';
function readAudioPanelOpen(): boolean {
  try { return localStorage.getItem(AUDIO_PANEL_KEY) === '1'; } catch { return false; }
}

/** A button that carries only its label; its explanation is a note OUTSIDE it, on the same line to its right
 *  (owner asks 2026-10-08), tied to the button for screen readers via aria-describedby. */
function ActionButton({ label, note, primary, danger, onPress }: {
  label: string;
  note?: string;
  primary?: boolean;
  danger?: boolean;
  onPress: () => void;
}) {
  const noteId = useId();
  return (
    <div className="escline">
      <button
        className={`escbtn pressable${primary ? ' escbtn-primary' : ''}${danger ? ' danger' : ''}`}
        onPointerDown={onPress}
        aria-describedby={note ? noteId : undefined}
      >
        <span className="ebl">{label}</span>
      </button>
      {note && <div className="escnote eschint" id={noteId}>{note}</div>}
    </div>
  );
}

/** The Phone diagnostics section: one switch per `PHONE_DIAG_FLAGS` entry, stored for the next launch, and a Reload. */
function PhoneDiagnostics() {
  const [flags, setFlags] = useState<PhoneDiagFlags>(() => storedDiagFlags());
  const now = activeDiagLabel();
  const next = activeDiagLabel(flags);
  return (
    <>
      <div className="escsec">Phone diagnostics</div>
      <div className="escnote">For tracking down a crash. Each switch applies after Reload and stays on until you turn it off.</div>
      {PHONE_DIAG_FLAGS.map((f) => (
        <ToggleRow
          key={f.id}
          label={f.label}
          note={f.hint}
          on={!!flags[f.id]}
          onToggle={() => {
            const n: PhoneDiagFlags = { ...flags };
            if (n[f.id]) delete n[f.id]; else n[f.id] = 1;
            setFlags(n); saveDiagFlags(n); sfx.pulse();
          }}
        />
      ))}
      <ActionButton
        label="Reload"
        note={`On now: ${now || 'none'}. After Reload: ${next || 'none'}.`}
        onPress={() => { window.location.reload(); }}
      />
    </>
  );
}

/** An on/off setting (owner ask 2026-10-08): the whole row is the switch. OFF = knob left over a red track,
 *  ON = knob right over a green track. The knob slides on `transform` only. */
function ToggleRow({ label, note, on, onToggle }: {
  label: string;
  note?: string;
  on: boolean;
  onToggle: () => void;
}) {
  const noteId = useId();
  return (
    <div className="escline">
      <button
        className={`escbtn esctoggle pressable${on ? ' is-on' : ''}`}
        role="switch"
        aria-checked={on}
        aria-describedby={note ? noteId : undefined}
        onPointerDown={onToggle}
      >
        <span className="ebl">{label}</span>
        <span className="escswitch" aria-hidden><span className="escknob" /></span>
      </button>
      {note && <div className="escnote eschint" id={noteId}>{note}</div>}
    </div>
  );
}

/** `thumb`: a small preview image shown beside the open list for the hovered (else the chosen) option. */
export interface SettingOption<T> { value: T; label: string; dim?: boolean; thumb?: string }

/** A pick-one dropdown in the panel's navy/gold (owner ask 2026-10-08: "a dropdown select rather than a bunch of
 *  buttons"). Hand-rolled rather than a native `<select>`, whose OS popup would break the game's look and drop the
 *  gauntlet cursor. The list opens under the trigger, inside the panel (no portal: the panel already lives in the
 *  stage). Closes on a pick, on Escape, and on a press anywhere outside it (a CAPTURE listener, because the panel
 *  stops pointerdown from bubbling). Keyboard: arrows move between options, Enter / Space picks. */
export function SettingSelect<T extends string | number>({ value, options, onChange, labelledBy, columns }: {
  value: T;
  options: SettingOption<T>[];
  onChange: (v: T) => void;
  labelledBy?: string;
  /** Lay a long list out in two columns (the Board backdrop list, owner 2026-10-30). */
  columns?: 2;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((o) => o.value === value) ?? options[0]!;
  // THUMBNAIL PREVIEW (owner 2026-10-30): the option under the pointer (or focused), else the chosen one.
  const [hovered, setHovered] = useState<T | null>(null);
  const hasThumbs = options.some((o) => o.thumb);
  const shown = (hovered !== null ? options.find((o) => o.value === hovered) : undefined) ?? current;

  useEffect(() => {
    if (!open) { setHovered(null); return; }
    // Warm every preview as the list opens, so the first hover shows at once (they are ~15 KB each).
    for (const o of options) if (o.thumb) { const img = new Image(); img.decoding = 'async'; img.src = o.thumb; }
    const away = (e: PointerEvent): void => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away, true);
    // Focus the chosen option so the arrows start from it.
    listRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);

  const pick = (v: T): void => {
    setOpen(false);
    onChange(v);
    triggerRef.current?.focus();
  };
  const onListKey = (e: ReactKeyboardEvent): void => {
    const items = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = e.key === 'ArrowDown' ? Math.min(items.length - 1, at + 1) : Math.max(0, at - 1);
      items[next]?.focus();
    } else if (e.key === 'Escape') {
      // Close the list only; the menu itself stays open.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div className={`escselect${open ? ' open' : ''}`} ref={rootRef}>
      <button
        ref={triggerRef}
        className="escselect-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-labelledby={labelledBy}
        onPointerDown={() => { setOpen((o) => !o); sfx.pulse(); }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true); } }}
      >
        <span className="escselect-value">{current.label}</span>
        <svg className="escchev" viewBox="0 0 16 16" aria-hidden><path d="M3.5 6l4.5 4.5L12.5 6" /></svg>
      </button>
      {open && (
        <div className={`escselect-list${columns === 2 ? ' cols2' : ''}`} role="listbox" id={listId} aria-labelledby={labelledBy} ref={listRef} onKeyDown={onListKey}>
          {options.map((o) => (
            <button
              key={String(o.value)}
              role="option"
              aria-selected={o.value === value}
              className={`escselect-opt${o.value === value ? ' on' : ''}${o.dim ? ' dim' : ''}`}
              onPointerDown={() => pick(o.value)}
              onPointerEnter={hasThumbs ? () => setHovered(o.value) : undefined}
              onFocus={hasThumbs ? () => setHovered(o.value) : undefined}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(o.value); } }}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
      {open && hasThumbs && shown.thumb && (
        <div className="escselect-thumb" aria-hidden="true">
          <img decoding="sync" src={shown.thumb} alt="" draggable={false} />
          <span className="escselect-thumb-l">{shown.label}</span>
        </div>
      )}
    </div>
  );
}

/** One channel of the Audio section: its label, its slider (disabled while muted) and its mute pill. The global
 *  gauntlet rule paints the cursor on the button; nothing here sets its own. */
function AudioChannel({ label, volume, muted, onVolume, onRelease, onToggleMute }: {
  label: string;
  volume: number;
  muted: boolean;
  onVolume: (v: number) => void;
  onRelease?: () => void;
  onToggleMute: () => void;
}) {
  return (
    <div className="escvol">
      <span className="evl">{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={Math.round(volume * 100)}
        disabled={muted}
        aria-label={`${label} volume`}
        onChange={(e) => onVolume(Number(e.target.value) / 100)}
        onPointerUp={onRelease}
      />
      <span className="evv">{muted ? 'Off' : `${Math.round(volume * 100)}`}</span>
      <button
        className={`escmute pressable${muted ? ' on' : ''}`}
        onPointerDown={onToggleMute}
        aria-pressed={muted}
        aria-label={muted ? `Unmute ${label.toLowerCase()}` : `Mute ${label.toLowerCase()}`}
      >
        {muted ? 'Muted' : 'Mute'}
      </button>
    </div>
  );
}
