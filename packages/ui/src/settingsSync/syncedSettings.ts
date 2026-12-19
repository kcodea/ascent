/**
 * THE SETTINGS THAT FOLLOW THE ACCOUNT (R-SETTINGS-SYNC-01; the engine is `settingsSync.ts`).
 *
 * WHAT IS LISTED: the player's taste, which is the same on every computer. Audio levels and mutes, the Social tab, the
 * Game tab and the Cosmetics tab. (The three that live in the game store, combat speed, auto-ramp and opponent
 * cosmetics, are listed in store.ts beside it.)
 *
 * WHAT IS NOT, on purpose (owner 2026-12-08: "video settings per-machine"): anything about THIS machine or screen. The
 * Video tab (backdrop, tier medallions, frame rate cap, FPS counter, fullscreen, touch size, phone diagnostics), key
 * bindings (keyboards differ), and the per-person mute lists (spectators, friends, chat), which stay a device's own.
 * The emote menu is already the account's (the progression loadout).
 *
 * ADDING ONE: add a line here with a NEW id. An id is for ever (renaming it orphans what players saved), and `def`
 * must be the value a fresh install has, or a first sync reads a default as a deliberate choice.
 *
 * Everything below is a function (never a top-level value) because store.ts imports this file and several of these
 * modules import store.ts: nothing here may be read while the modules are still loading.
 */
import { DEFAULT_AUDIO_CONFIG } from '../audio/config';
import { hoverSoundsOn, setHoverSoundsOn } from '../audio/hoverSounds';
import { DEFAULT_MASTER, getMasterVolume, isMasterMuted, setMasterVolume, toggleMasterMute } from '../audio/master';
import { DEFAULT_SLIDER } from '../audio/volumeCurve';
import { getAnnouncerVolume, isAnnouncerMuted, setAnnouncerVolume, toggleAnnouncerMute } from '../announcer';
import { COSMETIC_TOGGLES, setCosmeticShown, useCosmeticVisibility, type CosmeticToggle } from '../cosmetics/cosmeticVisibility';
import { setDmDnd, setDmInGame, useDmPopPrefs } from '../friends/dm/dmInGame';
import { setFilterMessages, setShowActivity, useFriendsPrefs } from '../friends/friendsPrefs';
import { SPECTATOR_PREFS_DEFAULT, parseSpectatorPrefs, setSpectatorPrefs, useSpectatorPrefs, type SpectatorPrefs } from '../live/spectatorPrefs';
import { setLobbyChatEnabled, setSpectatorMessagesOn, useLobbyChat } from '../lobbyChat/lobbyChatStore';
import { lobbyRevealEnabled, setLobbyRevealEnabled } from '../lobbyReveal/lobbyRevealStore';
import { getMusicVolume, isMusicMuted, setMusicVolume, toggleMusicMute } from '../music';
import { achievementPopupsOn, setAchievementPopupsOn } from '../progression/achievementToastPrefs';
import { reactiveCursorEnabled, setReactiveCursorEnabled } from '../reactiveCursor/reactiveCursor';
import { getVolume, isMuted, setVolume, toggleMute } from '../sfx';
import { setSpectatorEmotesOn, useSpectatorEmotePrefs } from '../versus/spectatorEmotes';
import type { SyncedSetting } from './settingsSync';

/** An on/off setting. */
export function boolSetting(id: string, def: boolean, get: () => boolean, set: (v: boolean) => void): SyncedSetting<boolean> {
  return { id, def, get, set, parse: (raw) => (typeof raw === 'boolean' ? raw : undefined) };
}
/** A mute that only has a toggle: flipped when it differs. */
export function muteSetting(id: string, get: () => boolean, toggle: () => unknown): SyncedSetting<boolean> {
  return boolSetting(id, false, get, (v) => { if (get() !== v) toggle(); });
}
/** A number inside [min, max] (a value outside is refused, never clamped into a choice the player did not make). */
export function numberSetting(id: string, def: number, min: number, max: number, get: () => number, set: (v: number) => void): SyncedSetting<number> {
  return { id, def, get, set, parse: (raw) => (typeof raw === 'number' && Number.isFinite(raw) && raw >= min && raw <= max ? raw : undefined) };
}

/** The cosmetic categories switched OFF, in catalog order (the default: none). */
function hiddenCosmetics(): SyncedSetting<CosmeticToggle[]> {
  const get = (): CosmeticToggle[] => { const h = useCosmeticVisibility.getState().hidden; return COSMETIC_TOGGLES.filter((id) => h[id] === true); };
  return {
    id: 'cosmetics.hidden',
    def: [],
    get,
    set: (v) => { for (const id of COSMETIC_TOGGLES) setCosmeticShown(id, !v.includes(id)); },
    // A category this build does not know is dropped; the ones it knows still apply.
    parse: (raw) => (Array.isArray(raw) ? COSMETIC_TOGGLES.filter((id) => raw.includes(id)) : undefined),
  };
}

/** The Spectating switches. The Live Games rail being open is left out: a convenience of the screen it is on. */
type SpectatingValue = Omit<SpectatorPrefs, 'railOpen'>;
function spectating(): SyncedSetting<SpectatingValue> {
  // `parseSpectatorPrefs` rebuilds the object in one fixed key order, so two equal values always compare equal.
  const clean = (raw: unknown): SpectatingValue => { const { events, jumpFinal2, autoFollow, director } = parseSpectatorPrefs(raw); return { events, jumpFinal2, autoFollow, director }; };
  return {
    id: 'spectating',
    def: clean(SPECTATOR_PREFS_DEFAULT),
    get: () => clean(useSpectatorPrefs.getState()),
    set: (v) => setSpectatorPrefs(v),
    parse: (raw) => (raw && typeof raw === 'object' && !Array.isArray(raw) ? clean(raw) : undefined),
  };
}

/** Every synced setting outside the game store. Built on each call (cheap: closures only). */
export function syncedSettings(): SyncedSetting[] {
  return [
    // Audio
    numberSetting('audio.master', DEFAULT_MASTER, 0, 1, getMasterVolume, setMasterVolume),
    muteSetting('audio.masterMuted', isMasterMuted, toggleMasterMute),
    numberSetting('audio.game', DEFAULT_AUDIO_CONFIG.masterGain, 0, 1, getVolume, setVolume),
    muteSetting('audio.gameMuted', isMuted, toggleMute),
    numberSetting('audio.music', DEFAULT_SLIDER, 0, 1, getMusicVolume, setMusicVolume),
    muteSetting('audio.musicMuted', isMusicMuted, toggleMusicMute),
    numberSetting('audio.announcer', DEFAULT_SLIDER, 0, 1, getAnnouncerVolume, setAnnouncerVolume),
    muteSetting('audio.announcerMuted', isAnnouncerMuted, toggleAnnouncerMute),
    boolSetting('audio.hoverSounds', true, hoverSoundsOn, setHoverSoundsOn),
    // Game
    boolSetting('game.lobbyReveal', true, lobbyRevealEnabled, setLobbyRevealEnabled),
    boolSetting('game.achievementPopups', true, achievementPopupsOn, setAchievementPopupsOn),
    // Cosmetics
    boolSetting('cosmetics.reactiveCursor', false, reactiveCursorEnabled, setReactiveCursorEnabled),
    hiddenCosmetics(),
    // Social
    boolSetting('social.spectatorEmotes', true, () => useSpectatorEmotePrefs.getState().on, setSpectatorEmotesOn),
    boolSetting('social.lobbyChat', true, () => useLobbyChat.getState().enabled, setLobbyChatEnabled),
    boolSetting('social.spectatorMessages', false, () => useLobbyChat.getState().spectatorMsgs, setSpectatorMessagesOn),
    boolSetting('social.showActivity', true, () => useFriendsPrefs.getState().showActivity, setShowActivity),
    boolSetting('social.filterMessages', true, () => useFriendsPrefs.getState().filterMessages, setFilterMessages),
    boolSetting('social.dmInGame', true, () => useDmPopPrefs.getState().inGame, setDmInGame),
    boolSetting('social.dmDnd', false, () => useDmPopPrefs.getState().dnd, setDmDnd),
    spectating(),
  ];
}
